const test=require('node:test'),assert=require('node:assert/strict');
const {validateSecrets,parseConfig,install,selectAccount,copyWebhookToken}=require('./setup-whatsapp-secrets.cjs');
const input={accessToken:'synthetic-production-token-for-tests-only-123456789',appSecret:'0'.repeat(32)};
test('secure setup requires an explicitly signed-in account and never falls back to another project account',()=>{
 const first={user:{email:'other@example.test'}},community={user:{email:'community@example.test'}},accounts=[first,community];
 assert.equal(selectAccount(accounts,'community@example.test'),community);
 assert.throws(()=>selectAccount(accounts,''),/--account/);
 assert.throws(()=>selectAccount(accounts,'missing@example.test'),/not signed in/);
 assert.deepEqual(accounts,[first,community]);
});
test('secure setup validates input before external writes and parses only non-secret configuration',async()=>{
 assert.equal(validateSecrets({...input,accessToken:' '+input.accessToken+' '}).accessToken,input.accessToken);
 let called=false;await assert.rejects(install(async()=>{called=true;},{...input,appSecret:'phone-pin'}));assert.equal(called,false);
 assert.deepEqual(parseConfig('# comment\nPRIVATE_EVENTS_ENABLED = true\nWHATSAPP_TEMPLATE_LANGUAGE="en"'),{PRIVATE_EVENTS_ENABLED:'true',WHATSAPP_TEMPLATE_LANGUAGE:'en'});
});
test('webhook token is copied through the clipboard adapter without console disclosure',async()=>{
 const token='synthetic-verifier-value-for-tests-only-123456789',logs=[],original=console.log;let copied;
 try{console.log=(...args)=>logs.push(args.join(' '));await copyWebhookToken(async()=>({payload:{data:Buffer.from(token).toString('base64')}}),async value=>{copied=value;});}finally{console.log=original;}
 assert.equal(copied,token);assert.ok(!logs.join('\n').includes(token));
 await assert.rejects(copyWebhookToken(async()=>({}),async()=>assert.fail('Invalid token must not reach clipboard')));
});
test('setup sends secrets to Secret Manager but prints only status, retaining an existing verify token',async()=>{
 for(const existing of [true,false]){
  const calls=[],logs=[],original=console.log;
  const api=async(path,method='GET',body)=>{calls.push({path,method,body});if(path.endsWith('/versions'))return {versions:existing?[{state:'ENABLED'}]:[]};return method==='GET'?null:{name:'synthetic'};};
  try{console.log=(...args)=>logs.push(args.join(' '));await install(api,input);}finally{console.log=original;}
  const versions=calls.filter(c=>c.path.endsWith(':addVersion'));
  assert.equal(versions.length,existing?2:3);
  assert.equal(Buffer.from(versions[0].body.payload.data,'base64').toString(),input.accessToken);
  assert.ok(!logs.join('\n').includes(input.accessToken));assert.ok(!logs.join('\n').includes(input.appSecret));
  assert.ok(calls.every(c=>c.path.startsWith('projects/community-event-8b639/secrets')));
 }
});
