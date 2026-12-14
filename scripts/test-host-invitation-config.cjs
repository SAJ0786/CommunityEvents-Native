const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function registration(env){const secrets=[];const define=(options,handler)=>({options,handler});const module={exports:{}};const source=fs.readFileSync(path.join(__dirname,'../backend/functions-events/invitations/register-private.js'),'utf8');const mocks={
 'firebase-admin':{},'firebase-functions/v2/https':{onCall:define,onRequest:define,HttpsError:Error},'firebase-functions/params':{defineSecret:name=>{secrets.push(name);return {name,value:()=> 'synthetic'};}},
 './private-events':{},'firebase-functions/v2/firestore':{onDocumentWritten:define},'firebase-functions/v2/scheduler':{onSchedule:define}};
 vm.runInNewContext(source,{module,require:id=>{assert.ok(id in mocks,id);return mocks[id];},process:{env}});return {handlers:module.exports.registerPrivateEvents(),secrets};}
test('pending Meta approval deploys only matching/selection endpoints, with enforced App Check and no Meta secrets or worker',()=>{
 const {handlers,secrets}=registration({PRIVATE_EVENTS_ENABLED:'true'});assert.equal(handlers.onWhatsAppInvitationQueued,undefined);assert.equal(handlers.whatsAppInvitationWebhook,undefined);assert.deepEqual(secrets,['PRIVATE_EVENT_PHONE_KEY']);
 for(const name of ['findWhatsAppInvitees','inviteSelectedEventMembers'])assert.equal(handlers[name].options.enforceAppCheck,true);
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
