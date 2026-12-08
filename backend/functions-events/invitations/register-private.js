'use strict';
// Exports private-event storage/access only. No WhatsApp client, worker or
// webhook is registered here. PRIVATE_EVENTS_ENABLED remains a separate gate.
function registerPrivateEvents() {
  const admin=require('firebase-admin');
  const {onCall,HttpsError}=require('firebase-functions/v2/https');
  const {defineSecret}=require('firebase-functions/params');
  const {createPrivateEventHandlers}=require('./private-events');
  const phoneKey=defineSecret('PRIVATE_EVENT_PHONE_KEY');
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
