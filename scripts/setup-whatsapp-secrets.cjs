'use strict';
// Readiness check and owner-run secure setup. Secret payloads use direct fetch,
// never CLI arguments, environment files, request debug logs or console output.
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module'),{randomBytes}=require('node:crypto');
const project='community-event-8b639';
const secretNames=['WHATSAPP_ACCESS_TOKEN','WHATSAPP_APP_SECRET','WHATSAPP_VERIFY_TOKEN'];
async function copyWebhookToken(api,writeClipboard){
 const value=await api('projects/'+project+'/secrets/WHATSAPP_VERIFY_TOKEN/versions/latest:access');
 const token=Buffer.from(value?.payload?.data||'','base64').toString('utf8');
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('Webhook verification token is unavailable or invalid.');
 await writeClipboard(token);
 console.log('Webhook verification token copied. Paste it into Meta Verify token. Do not share it in chat.');
}
async function windowsClipboard(value){
 const {spawnSync}=require('node:child_process');
 const result=spawnSync(path.join(process.env.SystemRoot||'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),
  ['-NoProfile','-STA','-Command','Set-Clipboard -Value ([Console]::In.ReadToEnd())'],{input:value,encoding:'utf8',windowsHide:true,timeout:15000});
 if(result.error||result.status!==0)throw Error('Could not copy the verification token to the local Windows clipboard.');
}
function validateSecrets(value){
 if(typeof value?.accessToken!=='string'||value.accessToken.trim().length<40||/\s/.test(value.accessToken.trim())||!/^\s*[a-f0-9]{32}\s*$/i.test(value.appSecret||''))throw Error('Supply a production access token and the 32-character Meta App Secret using the secure prompts.');
 return {accessToken:value.accessToken.trim(),appSecret:value.appSecret.trim()};
}
function parseConfig(text){
 return Object.fromEntries([...text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*([^\r\n]*)/gm)].map(m=>[m[1],m[2].trim().replace(/^(['"])(.*)\1$/,'$2')]));
}
function validateAccountEmail(email){
 if(typeof email!=='string'||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('Specify the Community Connect Google email with --account. The default account will not be changed.');
 return email;
}
function selectAccount(accounts,email){
 validateAccountEmail(email);
 const account=accounts.find(value=>value.user?.email===email);
 if(!account)throw Error('The specified Community Connect account is not signed in to Firebase CLI.');
 return account;
}
async function googleApi(accountEmail){
 const cli=createRequire(path.join(process.env.APPDATA,'npm/node_modules/firebase-tools/package.json'));
 const account=selectAccount(cli('./lib/auth.js').getAllAccounts(),accountEmail);
 const options={project,account:accountEmail,nonInteractive:true,user:account.user,tokens:account.tokens};
 await cli('./lib/requireAuth.js').requireAuth(options);
 const token=await cli('./lib/auth.js').getAccessToken(account.tokens.refresh_token,options.authScopes);
 return async (resource,method='GET',body)=>{
  let response;
  try{response=await fetch('https://secretmanager.googleapis.com/v1/'+resource,{method,headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});}catch{throw Error('Secret Manager connection failed. No secret values were logged.');}
  if(response.status===404&&method==='GET')return null;
  if(!response.ok)throw Error('Secret Manager request failed (HTTP '+response.status+').');
  return response.json();
 };
}
async function enabled(api,name){
 const result=await api('projects/'+project+'/secrets/'+name+'/versions');
 return Boolean(result?.versions?.some(v=>v.state==='ENABLED'));
}
async function install(api,input){
 const values=validateSecrets(input);
 async function save(name,value){
  const resource='projects/'+project+'/secrets/'+name;
  if(!await api(resource))await api('projects/'+project+'/secrets?secretId='+name,'POST',{replication:{automatic:{}}});
  await api(resource+':addVersion','POST',{payload:{data:Buffer.from(value,'utf8').toString('base64')}});
  console.log(name+': stored in Secret Manager.');
 }
 await save('WHATSAPP_ACCESS_TOKEN',values.accessToken);
 await save('WHATSAPP_APP_SECRET',values.appSecret);
 if(!await enabled(api,'WHATSAPP_VERIFY_TOKEN'))await save('WHATSAPP_VERIFY_TOKEN',randomBytes(32).toString('base64url'));
 else console.log('WHATSAPP_VERIFY_TOKEN: existing enabled version retained.');
 console.log('Secrets stored. Sending remains disabled; nothing was deployed or sent.');
}
async function check(api){
 const configPath=path.join(__dirname,'../backend/functions-events/.env.community-event-8b639');
 const config=parseConfig(fs.existsSync(configPath)?fs.readFileSync(configPath,'utf8'):'');
 const missing=[];
 for(const name of secretNames)if(!await enabled(api,name))missing.push(name+' (Secret Manager)');
 for(const name of ['WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_MESSAGING_ACCOUNT_ID','WHATSAPP_GRAPH_VERSION','WHATSAPP_INVITATION_TEMPLATE','WHATSAPP_TEMPLATE_LANGUAGE','WHATSAPP_TEMPLATE_BUTTON_URL','WHATSAPP_INVITATION_LIMITS'])if(!config[name])missing.push(name);
 console.log(JSON.stringify({project,readyForProviderVerification:missing.length===0,missing,sendingConfigured:config.WHATSAPP_INVITATIONS_ENABLED==='true',webhookConfigured:config.WHATSAPP_WEBHOOK_ENABLED==='true',remindersConfigured:config.WHATSAPP_REMINDERS_ENABLED==='true',note:'Readiness is not Meta approval, template verification or a live send test.'},null,2));
}
async function main(){
 const mode=process.argv[2];if(!['--check','--install','--copy-webhook-token'].includes(mode))throw Error('Use --check, --copy-webhook-token, or run the secure PowerShell setup helper.');
 const accountIndex=process.argv.indexOf('--account'),accountEmail=accountIndex>=0?process.argv[accountIndex+1]:'';
 // Validate explicit account selection before accepting any secret input.
 validateAccountEmail(accountEmail);
 let input;
 if(mode==='--install'){let raw='';for await(const chunk of process.stdin){raw+=chunk;if(raw.length>20000)throw Error('Secure setup input is too large.');}try{input=JSON.parse(raw);}catch{throw Error('Invalid secure setup input.');}validateSecrets(input);}
 const api=await googleApi(accountEmail);if(mode==='--install')await install(api,input);else if(mode==='--copy-webhook-token')await copyWebhookToken(api,windowsClipboard);else await check(api);
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={validateSecrets,parseConfig,install,selectAccount,copyWebhookToken};
