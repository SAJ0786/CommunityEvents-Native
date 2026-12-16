'use strict';
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const path=require('node:path');
const {createPrivateEventHandlers}=require('../backend/functions-events/invitations/private-events');
const {createPrivateEventAccess}=require('../backend/functions-events/invitations/access-policy');
const {createInvitationDelivery}=require('../backend/functions-events/invitations/delivery');
const {CONSENT_VERSION}=require('../backend/functions-events/invitations/consent');
const {createHmac}=require('node:crypto');
const projectId='demo-registration-20261012';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8398'||process.env.GCLOUD_PROJECT!==projectId)throw Error('Only the isolated demo emulator is allowed.');
const dependency=createRequire(path.join(__dirname,'../backend/functions-lifecycle/package.json'));
const admin=dependency('firebase-admin'),app=admin.initializeApp({projectId}),db=app.firestore();
const uids=['privateHost','privateGuest','privateStranger','privateAdmin'];
const request=(uid,data)=>({auth:{uid,token:{firebase:{sign_in_provider:'phone'}}},app:{appId:'synthetic-verified-app'},data});
const phoneFor=uid=>uid==='privateGuest'?'+61422222222':'+61411111111';
function token(uid){const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');return encode({alg:'none',typ:'JWT'})+'.'+encode({iss:`https://securetoken.google.com/${projectId}`,aud:projectId,sub:uid,user_id:uid,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'phone',identities:{phone:[phoneFor(uid)]}}})+'.';}
const endpoint=`http://127.0.0.1:8398/v1/projects/${projectId}/databases/(default)/documents/`;
async function run(){
 await Promise.all(uids.map(uid=>db.collection('users').doc(uid).set({fullName:'Synthetic Member',email:'synthetic@example.invalid',defaultCity:'sydney',role:uid==='privateAdmin'?'superAdmin':'user',isActive:true})));
 const handlers=createPrivateEventHandlers({db,getAuthUser:async uid=>({uid,phoneNumber:phoneFor(uid)}),phoneKeySecret:'emulator-only-private-key-1234567890123456789',enabled:()=>true,now:()=>Date.parse('2026-12-07T01:00:00Z')});
 const saved=await handlers.savePrivateEvent(request('privateHost',{createKey:'emulator-one',numbers:['0422222222'],draft:{organiserType:'private',hostName:'Synthetic Host',eventType:'Workshop',eventDate:'2026-12-10',startTime:'18:00',metroArea:'sydney',address:{fullAddress:'1 Synthetic Street, Sydney',suburb:'Sydney',state:'NSW',postcode:'2000',latitude:-33.86,longitude:151.2}}}));
 assert.equal((await handlers.getPrivateEvent(request('privateGuest',{eventId:saved.eventId}))).rights.canView,true);
 const reassigned=createPrivateEventHandlers({db,getAuthUser:async uid=>({uid,phoneNumber:uid==='privateStranger'?phoneFor('privateGuest'):phoneFor(uid)}),phoneKeySecret:'emulator-only-private-key-1234567890123456789',enabled:()=>true});
 await assert.rejects(reassigned.getPrivateEvent(request('privateStranger',{eventId:saved.eventId})),{code:'unavailable'});
 await assert.rejects(handlers.getPrivateEvent(request('privateStranger',{eventId:saved.eventId})),{code:'unavailable'});
 await Promise.all(Array.from({length:12},()=>handlers.respondToPrivateEvent(request('privateGuest',{eventId:saved.eventId,response:'going'}))));
 assert.equal((await handlers.getPrivateEvent(request('privateHost',{eventId:saved.eventId}))).totals.going,1);
 await db.collection('invitationOnlyEvents').doc('link-index').collection('links').doc('a'.repeat(64)).set({eventId:saved.eventId});
 const headers={Authorization:`Bearer ${token('privateHost')}`};
 const ownProfile=await fetch(endpoint+'users/privateHost',{headers});assert.equal(ownProfile.status,200,'Synthetic authenticated rules context must be valid');
 for(const uid of ['privateHost','privateGuest','privateAdmin']){
  const direct=await fetch(endpoint+'invitationOnlyEvents/ordinary:'+saved.eventId,{headers:{Authorization:`Bearer ${token(uid)}`}});
  assert.equal(direct.status,403,'Confidential documents must deny even authenticated direct reads');
  const shortIndex=await fetch(endpoint+'invitationOnlyEvents/link-index/links/'+'a'.repeat(64),{headers:{Authorization:`Bearer ${token(uid)}`}});assert.equal(shortIndex.status,403,'Short link lookup must remain server-only');
 }
 const forged=await fetch(endpoint+'events/forged-private',{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({fields:{createdByUserId:{stringValue:'privateHost'},visibility:{stringValue:'invitation-only'}}})});
 assert.equal(forged.status,403,'Clients cannot put private records in the public collection');
 const secret='emulator-only-private-key-1234567890123456789';
 const access=createPrivateEventAccess({db,getAuthUser:async uid=>({uid,phoneNumber:phoneFor(uid)}),phoneKeySecret:secret});
 let sendCount=0;
 const service=createInvitationDelivery({db,phoneKeySecret:secret,authoriseEvent:access.authoriseEvent,authoriseRecipient:access.authoriseRecipient,enabled:()=>true,
  limits:{currency:'AUD',maxGlobalMessagesPerDay:1,maxHostMessagesPerDay:1,maxGlobalMinorPerDay:100,maxHostMinorPerDay:100,reservationMinorPerMessage:100},
  client:{send:async()=>{sendCount++;return {state:'accepted',messageId:'wamid.synthetic'};}}});
 const existing=(await db.collection('invitationOnlyEvents').doc('ordinary:'+saved.eventId).get()).data();
 const secondId='synthetic-budget-second';await db.collection('invitationOnlyEvents').doc('ordinary:'+secondId).set({...existing,eventId:secondId});
 await service.addInvitees({actorUid:'privateHost',kind:'ordinary',eventId:secondId},[phoneFor('privateGuest')]);
 await db.collection('whatsappInvitationConsent').doc(service.phoneKey(phoneFor('privateGuest'))).set({allowed:true,scope:'event-invitations-and-reminders',noticeVersion:CONSENT_VERSION,
  recordedByUid:'privateGuest',recordedAt:1,evidenceId:'synthetic-opt-in'});
 for(const eventId of [saved.eventId,secondId])await service.queue({actorUid:'privateHost',kind:'ordinary',eventId});
 const jobIds=[saved.eventId,secondId].map(eventId=>createHmac('sha256',secret).update(`ordinary:${eventId}:${phoneFor('privateGuest')}`).digest('hex'));
 await Promise.all(jobIds.map(id=>service.deliver(id)));assert.equal(sendCount,1,'Real concurrent Firestore workers must share the atomic budget');
 const counters=await db.collection('whatsappInvitationBudgets').get();assert.equal(counters.size,2);
 for(const row of counters.docs){assert.equal(row.data().messages,1);assert.equal(row.data().reservedMinor,100);}
 await handlers.changePrivateEvent(request('privateHost',{eventId:saved.eventId,expectedRevision:1,action:'hide'}));
 for(const uid of ['privateGuest','privateAdmin'])await assert.rejects(handlers.getPrivateEvent(request(uid,{eventId:saved.eventId})),{code:'unavailable'});
 const minimal=(await handlers.listPrivateEvents(request('privateAdmin',{scope:'management'}))).events.find(row=>row.id===saved.eventId);assert.ok(minimal.moderationOnly);assert.equal(minimal.address,undefined);
 console.log('PASS isolated Firestore emulator: authenticated direct-read denial, public-write denial, private link access, concurrent attendance, atomic concurrent message/spend limits and hidden admin projection. Provider is a stub; no production data or messaging.');
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>app.delete());
