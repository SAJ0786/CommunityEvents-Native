const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function registration(env,extraMocks={}){const secrets=[];const define=(options,handler)=>({options,handler});const module={exports:{}};const source=fs.readFileSync(path.join(__dirname,'../backend/functions-events/invitations/register-private.js'),'utf8');const mocks={
 'firebase-admin':{},'firebase-functions/v2/https':{onCall:define,onRequest:define,HttpsError:Error},'firebase-functions/params':{defineSecret:name=>{secrets.push(name);return {name,value:()=> 'synthetic'};}},
 './private-events':{},'firebase-functions/v2/firestore':{onDocumentWritten:define},'firebase-functions/v2/scheduler':{onSchedule:define},...extraMocks};
 vm.runInNewContext(source,{module,require:id=>{assert.ok(id in mocks,id);return mocks[id];},process:{env}});return {handlers:module.exports.registerPrivateEvents(),secrets};}
test('pending Meta approval deploys only matching/selection endpoints, with enforced App Check and no Meta secrets or worker',()=>{
 const {handlers,secrets}=registration({PRIVATE_EVENTS_ENABLED:'true'});assert.equal(handlers.onWhatsAppInvitationQueued,undefined);assert.equal(handlers.whatsAppInvitationWebhook,undefined);assert.deepEqual(secrets,['PRIVATE_EVENT_PHONE_KEY']);
 for(const name of ['findWhatsAppInvitees','inviteSelectedEventMembers'])assert.equal(handlers[name].options.enforceAppCheck,true);
 for(const name of ['getWhatsAppMessagingSettings','setWhatsAppMessagingSettings']){assert.equal(handlers[name].options.enforceAppCheck,true);assert.equal(handlers[name].options.secrets,undefined);}
});
test('outbound requires independent approval, sending and webhook gates; webhook can remain active while sending is paused',()=>{
 let result=registration({WHATSAPP_INVITATIONS_ENABLED:'true'});assert.equal(result.handlers.onWhatsAppInvitationQueued,undefined);
 result=registration({WHATSAPP_INVITATIONS_ENABLED:'true',WHATSAPP_APPROVAL_CONFIRMED:'true',WHATSAPP_WEBHOOK_ENABLED:'true'});assert.ok(result.handlers.onWhatsAppInvitationQueued);assert.ok(result.handlers.cleanupWhatsAppInvitations);assert.ok(result.handlers.whatsAppInvitationWebhook);
 result=registration({WHATSAPP_INVITATIONS_ENABLED:'false',WHATSAPP_WEBHOOK_ENABLED:'true'});assert.ok(result.handlers.whatsAppInvitationWebhook);assert.equal(result.handlers.onWhatsAppInvitationQueued,undefined);
});
test('provider runtime fails closed without an approved template and explicit spending limits',()=>{
 const {createMessagingRuntime}=require('../backend/functions-events/invitations/runtime-messaging');const input={db:{},getAuthUser:async()=>{},phoneKeySecret:'synthetic-secret-12345678901234567890',env:{WHATSAPP_MESSAGING_ACCOUNT_ID:'1234567890'}};
 assert.throws(()=>createMessagingRuntime(input),{code:'not-configured'});
 assert.throws(()=>createMessagingRuntime({...input,env:{...input.env,WHATSAPP_TEMPLATE_APPROVED:'true'}}),{code:'not-configured'});
});


test('receipt-only deployment needs no sending token, template or budget and keeps cleanup active',async()=>{
 const result=registration({WHATSAPP_WEBHOOK_ENABLED:'true'});
 assert.ok(result.handlers.cleanupWhatsAppInvitations);assert.ok(!result.secrets.includes('WHATSAPP_ACCESS_TOKEN'));
 const {createReceiptRuntime}=require('../backend/functions-events/invitations/runtime-messaging');
 const service=createReceiptRuntime({db:{},getAuthUser:async()=>{},phoneKeySecret:'synthetic-receipts-only-key-12345678901234567890'});
 assert.equal(typeof service.applyStatus,'function');assert.equal(typeof service.revokeConsent,'function');
 await assert.rejects(service.deliver('a'.repeat(64)),{code:'disabled'});
});

test('worker ignores pending-to-pending, blocked and terminal writes without loading a sending runtime',async()=>{
 const {handlers}=registration({WHATSAPP_INVITATIONS_ENABLED:'true',WHATSAPP_APPROVAL_CONFIRMED:'true',WHATSAPP_WEBHOOK_ENABLED:'true'});
 const snapshot=state=>({data:()=>({state})});
 for(const [before,after] of [['pending','pending'],['pending','blocked'],['sending','accepted'],['accepted','read']])await handlers.onWhatsAppInvitationQueued.handler({data:{before:snapshot(before),after:snapshot(after)},params:{jobId:'a'.repeat(64)}});
});


test('an explicit blocked-to-pending owner retry dispatches once while status writes do not',async()=>{
 const calls=[];const {handlers}=registration({WHATSAPP_INVITATIONS_ENABLED:'true',WHATSAPP_APPROVAL_CONFIRMED:'true',WHATSAPP_WEBHOOK_ENABLED:'true'},
  {'firebase-admin':{firestore:()=>({}),auth:()=>({getUser:async()=>{}})},'./runtime-messaging':{createMessagingRuntime:()=>({deliver:async id=>calls.push(id)})}});
 const data=state=>({data:()=>({state})}),event={data:{before:data('blocked'),after:data('pending')},params:{jobId:'a'.repeat(64)}};
 await handlers.onWhatsAppInvitationQueued.handler(event);assert.equal(calls.length,1);
 event.data.before=data('pending');await handlers.onWhatsAppInvitationQueued.handler(event);assert.equal(calls.length,1);
});


test('webhook challenge can be verified before token, sending template and spending setup',async()=>{
 const {handlers}=registration({WHATSAPP_WEBHOOK_ENABLED:'true',WHATSAPP_PHONE_NUMBER_ID:'1234567890',WHATSAPP_MESSAGING_ACCOUNT_ID:'9876543210'},
  {'firebase-admin':{firestore:()=>({}),auth:()=>({getUser:async()=>{}})},'./runtime-messaging':{createReceiptRuntime:()=>({applyStatus:async()=>{}})},
   './opt-out':{createOptOutHandler:()=>async()=>{}},'./webhook':require('../backend/functions-events/invitations/webhook')});
 const response={status(code){this.code=code;return this;},send(value){this.value=value;return this;}};
 await handlers.whatsAppInvitationWebhook.handler({method:'GET',query:{'hub.mode':'subscribe','hub.verify_token':'synthetic','hub.challenge':'12345'}},response);
 assert.equal(response.code,200);assert.equal(response.value,'12345');
});
