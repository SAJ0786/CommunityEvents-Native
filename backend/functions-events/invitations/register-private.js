'use strict';
// Private-event APIs and independently gated WhatsApp integration. Webhook
// verification and STOP processing can run while outbound sending remains off.
function registerPrivateEvents() {
  const admin=require('firebase-admin');
  const {onCall,HttpsError}=require('firebase-functions/v2/https');
  const {defineSecret}=require('firebase-functions/params');
  const {createPrivateEventHandlers}=require('./private-events');
  const phoneKey=defineSecret('PRIVATE_EVENT_PHONE_KEY');
  const outboundEnabled=process.env.WHATSAPP_INVITATIONS_ENABLED==='true'&&process.env.WHATSAPP_APPROVAL_CONFIRMED==='true'&&process.env.WHATSAPP_WEBHOOK_ENABLED==='true';
  const token=outboundEnabled?defineSecret('WHATSAPP_ACCESS_TOKEN'):null;
  const hostSecrets=[phoneKey,...(outboundEnabled?[token]:[])];
  const names=['savePrivateEvent','getPrivateEvent','listPrivateEvents','addPrivateEventGuests','changePrivateEvent','respondToPrivateEvent'];
  const codes={'invalid-event':'invalid-argument','invalid-phone':'invalid-argument','invalid-invitees':'invalid-argument','invite-limit':'resource-exhausted','rate-limit':'resource-exhausted','profile-required':'failed-precondition',conflict:'aborted',unavailable:'not-found',unauthorised:'permission-denied','app-check-required':'unauthenticated'};
  const handlers=Object.fromEntries(names.map(name=>[name,onCall({region:'australia-southeast1',enforceAppCheck:true,maxInstances:5,concurrency:1,timeoutSeconds:60,secrets:[phoneKey]},async request=>{
    if(process.env.PRIVATE_EVENTS_ENABLED!=='true')throw new HttpsError('failed-precondition','Private events are not available yet.');
    try {
      const handlers=createPrivateEventHandlers({db:admin.firestore(),getAuthUser:uid=>admin.auth().getUser(uid),lookupPhoneUsers:async phones=>phones.length?(await admin.auth().getUsers(phones.map(phoneNumber=>({phoneNumber})))).users:[],phoneKeySecret:phoneKey.value(),enabled:()=>true});
      return await handlers[name](request);
    } catch(error) {
      if(error.name==='HttpsError')throw error;
      if(error.code && ['disabled','not-configured','centre-public-only','confirmation-required',...Object.keys(codes)].includes(error.code))throw new HttpsError(codes[error.code] || 'failed-precondition',error.message);
      throw new HttpsError('internal','The private event request could not be completed. Please try again.');
    }
  })]));
  for(const name of ['getWhatsAppMessagingSettings','setWhatsAppMessagingSettings'])handlers[name]=onCall({region:'australia-southeast1',enforceAppCheck:true,maxInstances:3,concurrency:5,timeoutSeconds:60},async request=>{
    try{return await require('./admin-settings').createMessagingSettings({db:admin.firestore(),getAuthUser:uid=>admin.auth().getUser(uid),sendingEnabled:()=>outboundEnabled})[name](request);}
    catch(error){throw new HttpsError(error.code==='invalid-limits'?'invalid-argument':codes[error.code]||'internal',error.code?error.message:'WhatsApp settings could not be updated. Please retry.');}
  });
  for(const name of ['findWhatsAppInvitees','inviteSelectedEventMembers'])handlers[name]=onCall({region:'australia-southeast1',enforceAppCheck:true,maxInstances:5,concurrency:5,timeoutSeconds:60,secrets:hostSecrets},async request=>{
    if(process.env.PRIVATE_EVENTS_ENABLED!=='true')throw new HttpsError('failed-precondition','Private invitations are not available yet.');
    try{
      const db=admin.firestore(),getAuthUser=uid=>admin.auth().getUser(uid);
      const access=require('./access-policy').createPrivateEventAccess({db,getAuthUser,phoneKeySecret:phoneKey.value()});
      // Outbound remains off until separately deployed with reviewed provider,
      // template, spending limits and webhook/STOP configuration.
      const queueInvitations=outboundEnabled
        ?require('./runtime-messaging').createMessagingRuntime({db,getAuthUser,phoneKeySecret:phoneKey.value()}).queue:null;
      const service=require('./host-invitations').createHostInvitations({db,getAuthUser,access,phoneKeySecret:phoneKey.value(),queueInvitations,
        lookupPhoneUsers:async phones=>phones.length?(await admin.auth().getUsers(phones.map(phoneNumber=>({phoneNumber})))).users:[]});
      return await service[name](request);
    }catch(error){if(error.name==='HttpsError')throw error;throw new HttpsError(codes[error.code]||'failed-precondition',error.code?error.message:'Invitations could not be updated. Please retry.');}
  });
  if(outboundEnabled)handlers.onWhatsAppInvitationQueued=require('firebase-functions/v2/firestore').onDocumentWritten({
    document:'whatsappInvitationOutbox/{jobId}',region:'australia-southeast1',maxInstances:3,concurrency:1,secrets:hostSecrets},async event=>{
    // Only a transition into pending dispatches. Budget/pause/status writes
    // must not recursively trigger repeated delivery attempts.
    if(event.data?.after?.data?.()?.state!=='pending'||event.data?.before?.data?.()?.state==='pending')return;
    const service=require('./runtime-messaging').createMessagingRuntime({db:admin.firestore(),getAuthUser:uid=>admin.auth().getUser(uid),phoneKeySecret:phoneKey.value()});
    await service.deliver(event.params.jobId);
  });
  if(outboundEnabled||process.env.WHATSAPP_WEBHOOK_ENABLED==='true')handlers.cleanupWhatsAppInvitations=require('firebase-functions/v2/scheduler').onSchedule({schedule:'every 30 minutes',region:'australia-southeast1',maxInstances:1,timeoutSeconds:540,secrets:[phoneKey]},async()=>
    require('./cleanup-messaging').createMessagingCleanup({db:admin.firestore(),getAuthUser:uid=>admin.auth().getUser(uid),phoneKeySecret:phoneKey.value(),enabled:()=>true})());
  // Leave webhook enabled independently when outbound is paused: late receipts
  // and STOP requests must continue to be processed.
  if(process.env.WHATSAPP_WEBHOOK_ENABLED==='true'){
    const appSecret=defineSecret('WHATSAPP_APP_SECRET'),verifyToken=defineSecret('WHATSAPP_VERIFY_TOKEN');
    handlers.whatsAppInvitationWebhook=require('firebase-functions/v2/https').onRequest({region:'australia-southeast1',maxInstances:5,secrets:[phoneKey,appSecret,verifyToken]},async(req,res)=>{
      const db=admin.firestore(),service=require('./runtime-messaging').createReceiptRuntime({db,getAuthUser:uid=>admin.auth().getUser(uid),phoneKeySecret:phoneKey.value()});
      return require('./webhook').createMetaWebhook({appSecret:appSecret.value(),verifyToken:verifyToken.value(),
        phoneNumberId:process.env.WHATSAPP_PHONE_NUMBER_ID,messagingAccountId:process.env.WHATSAPP_MESSAGING_ACCOUNT_ID,onStatus:service.applyStatus,
        onOptOut:require('./opt-out').createOptOutHandler({db,delivery:service,phoneKeySecret:phoneKey.value()})})(req,res);
    });
  }
  // These web guest endpoints accept Firebase phone-auth sessions without a member
  // profile. Existing member/private-event endpoints retain App Check enforcement.
  const publicNames=['getEventInvitationPreview','getEventInvitationGuest','joinEventInvitation','setEventInvitationReminderPreference'];
  const appNames=['getEventInvitationLink','getMyWhatsAppPreference','setMyWhatsAppPreference','getMyLatestJoinedEvent'];
  for(const name of [...publicNames,...appNames])handlers[name]=onCall({region:'australia-southeast1',
    enforceAppCheck:appNames.includes(name),maxInstances:5,concurrency:10,timeoutSeconds:60,secrets:[phoneKey]},async request=>{
    if(process.env.PRIVATE_EVENTS_ENABLED!=='true')throw new HttpsError('failed-precondition','Invitations are not available yet.');
    try{return await require('./public-invitations').createPublicInvitations({db:admin.firestore(),
      getAuthUser:uid=>admin.auth().getUser(uid),phoneKeySecret:phoneKey.value()})[name](request);}
    catch(error){throw new HttpsError(codes[error.code]||'internal',codes[error.code]?error.message:'The invitation request could not be completed. Please retry.');}
  });
  handlers.getPrivateEventInvitationStatus=onCall({region:'australia-southeast1',enforceAppCheck:true,maxInstances:5,concurrency:1,timeoutSeconds:60,secrets:[phoneKey]},async request=>{
    if(process.env.PRIVATE_EVENTS_ENABLED!=='true')throw new HttpsError('failed-precondition','Private events are not available yet.');
    if(request.data?.kind!=='ordinary')throw new HttpsError('invalid-argument','Choose an invitation-only event.');
    if(!request.app?.appId||!request.auth?.uid||request.auth.token?.firebase?.sign_in_provider==='anonymous')throw new HttpsError('unauthenticated','Sign in with the current app.');
    try {
      const {createPrivateEventAccess}=require('./access-policy');
      const access=createPrivateEventAccess({db:admin.firestore(),getAuthUser:uid=>admin.auth().getUser(uid),phoneKeySecret:phoneKey.value()});
      return await require('./status').createInvitationStatus({db:admin.firestore(),access,phoneKeySecret:phoneKey.value()})({actorUid:request.auth.uid,kind:'ordinary',eventId:request.data.eventId});
    }catch(error){throw new HttpsError(codes[error.code]||'internal',error.code==='unauthorised'?'Only the organiser may view invitation delivery.':'Invitation delivery could not be loaded.');}
  });
  handlers.cleanupPrivateEvents=require('firebase-functions/v2/scheduler').onSchedule({schedule:'every 30 minutes',region:'australia-southeast1',maxInstances:1,timeoutSeconds:540,secrets:[phoneKey]},async()=>{
    if(process.env.PRIVATE_EVENTS_ENABLED!=='true')return;
    const sweep=require('./cleanup-private').createPrivateEventCleanup({db:admin.firestore(),phoneKeySecret:phoneKey.value(),enabled:()=>true});
    await sweep();
  });
  return handlers;
}
module.exports={registerPrivateEvents};
