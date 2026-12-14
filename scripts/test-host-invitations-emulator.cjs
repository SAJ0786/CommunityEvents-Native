'use strict';
const assert=require('node:assert/strict'),{createRequire}=require('node:module'),path=require('node:path'),{createHmac}=require('node:crypto');
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8398'||process.env.GCLOUD_PROJECT!=='demo-registration-20261012')throw Error('Use only the isolated demo Firestore emulator.');
const admin=createRequire(path.join(__dirname,'../backend/functions-lifecycle/package.json'))('firebase-admin');
const app=admin.initializeApp({projectId:'demo-registration-20261012'}),db=app.firestore();
const {createHostInvitations}=require('../backend/functions-events/invitations/host-invitations');
const {createPrivateEventAccess}=require('../backend/functions-events/invitations/access-policy');
const {createInvitationDelivery}=require('../backend/functions-events/invitations/delivery');
const {CONSENT_VERSION}=require('../backend/functions-events/invitations/consent');
async function run(){
 const secret='emulator-only-hybrid-invite-secret-1234567890123456',hash=v=>createHmac('sha256',secret).update(v).digest('hex');
 const users={hybridHost:{uid:'hybridHost',phoneNumber:'+61411110001'},hybridGuest:{uid:'hybridGuest',phoneNumber:'+61411110002'}};
 const getAuthUser=async uid=>users[uid],lookupPhoneUsers=async phones=>Object.values(users).filter(row=>phones.includes(row.phoneNumber));
 for(const uid of Object.keys(users))await db.doc('users/'+uid).set({fullName:'Synthetic '+uid,email:uid+'@example.invalid',defaultCity:'sydney',active:true});
 const eventId='hybrid-demo',eventRef=db.doc('invitationOnlyEvents/ordinary:'+eventId),phone=users.hybridGuest.phoneNumber;
 await eventRef.set({kind:'ordinary',eventId,accessVersion:1,ownerUid:'hybridHost',organiserType:'private',visibility:'invitation-only',status:'active',city:'sydney',hostName:'Synthetic Host',revision:1,eventDate:'2099-12-20',startTime:'18:00'});
 const consentRef=db.doc('whatsappInvitationConsent/'+hash(phone));
 await consentRef.set({allowed:true,scope:'event-invitations-and-reminders',noticeVersion:CONSENT_VERSION,recordedByUid:'hybridGuest',evidenceId:'synthetic',recordedAt:1});
 const access=createPrivateEventAccess({db,getAuthUser,phoneKeySecret:secret});let sends=0;
 const delivery=createInvitationDelivery({db,getAuthUser,phoneKeySecret:secret,authoriseEvent:access.authoriseEvent,authoriseRecipient:access.authoriseRecipient,enabled:()=>true,
  limits:{currency:'AUD',maxGlobalMessagesPerDay:100,maxHostMessagesPerDay:50,maxGlobalMinorPerDay:10000,maxHostMinorPerDay:5000,reservationMinorPerMessage:100},client:{send:async()=>{sends++;return {state:'accepted',messageId:'wamid.hybrid-synthetic'};}}});
 const api=createHostInvitations({db,getAuthUser,lookupPhoneUsers,access,phoneKeySecret:secret,queueInvitations:delivery.queue});
 const request=data=>({auth:{uid:'hybridHost',token:{firebase:{sign_in_provider:'phone'}}},app:{appId:'synthetic'},data});
 assert.equal((await api.findWhatsAppInvitees(request({numbers:[phone]}))).members.length,1);
 await Promise.all(Array.from({length:8},()=>api.inviteSelectedEventMembers(request({eventId,numbers:[phone]}))));
 assert.deepEqual((await db.doc('whatsappInvitationLists/'+hash('ordinary:'+eventId)).get()).data().phones,[phone]);
 const jobId=hash(`ordinary:${eventId}:${phone}`);await Promise.all(Array.from({length:8},()=>delivery.deliver(jobId)));assert.equal(sends,1);
 const guest=(await db.doc('privateEventRecipients/'+hash(phone)+'/events/'+eventId).get()).data();assert.equal(guest.boundUid,'hybridGuest');assert.equal(guest.response,undefined);
 assert.equal((await eventRef.get()).data().revision,2,'Concurrent selections add one member once');
 await consentRef.update({allowed:false,revokedAt:Date.now()});
 assert.equal((await api.findWhatsAppInvitees(request({source:'previous'}))).members.length,0);
 const result=await api.inviteSelectedEventMembers(request({eventId,numbers:[phone]}));assert.equal(result.queued,0);assert.equal(result.skipped,1);
 console.log('PASS isolated Firestore: eight concurrent member selections produce one UID-bound guest, one revision increment and one provider-stub send. Opt-out removes eligibility; selection does not set Going. No live messages or production records.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>app.delete());
