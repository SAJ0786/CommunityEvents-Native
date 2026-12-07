'use strict';
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const path=require('node:path');
const {createPrivateEventHandlers}=require('../backend/functions-events/invitations/private-events');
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
 const headers={Authorization:`Bearer ${token('privateHost')}`};
 const ownProfile=await fetch(endpoint+'users/privateHost',{headers});assert.equal(ownProfile.status,200,'Synthetic authenticated rules context must be valid');
 for(const uid of ['privateHost','privateGuest','privateAdmin']){
  const direct=await fetch(endpoint+'invitationOnlyEvents/ordinary:'+saved.eventId,{headers:{Authorization:`Bearer ${token(uid)}`}});
  assert.equal(direct.status,403,'Confidential documents must deny even authenticated direct reads');
 }
 const forged=await fetch(endpoint+'events/forged-private',{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({fields:{createdByUserId:{stringValue:'privateHost'},visibility:{stringValue:'invitation-only'}}})});
 assert.equal(forged.status,403,'Clients cannot put private records in the public collection');
 await handlers.changePrivateEvent(request('privateHost',{eventId:saved.eventId,expectedRevision:1,action:'hide'}));
 for(const uid of ['privateGuest','privateAdmin'])await assert.rejects(handlers.getPrivateEvent(request(uid,{eventId:saved.eventId})),{code:'unavailable'});
 const minimal=(await handlers.listPrivateEvents(request('privateAdmin',{scope:'management'}))).events.find(row=>row.id===saved.eventId);assert.ok(minimal.moderationOnly);assert.equal(minimal.address,undefined);
 console.log('PASS isolated Firestore emulator: authenticated direct-read denial, public-write denial, private link access, real concurrent attendance transactions and hidden admin projection. No production data or messaging.');
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>app.delete());
