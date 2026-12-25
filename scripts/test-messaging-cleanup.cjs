'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const {createMessagingCleanup}=require('../backend/functions-events/invitations/cleanup-messaging');
const secret='cleanup-test-only-1234567890123456789012345',phone='+61412345678',now=100*86400000;
const phoneKey=createHmac('sha256',secret).update(phone).digest('hex');
function fixture(enabled=true) {
 const data=new Map([['users/owner',{isActive:true}],['users/guest',{isActive:true}]]);
 const ref=key=>({key,id:key.split('/').at(-1),doc:id=>ref(key+'/'+id),
  get:async()=>({data:()=>structuredClone(data.get(key))}),set:async v=>data.set(key,structuredClone(v)),
  orderBy:()=>query(key)});
 function query(key,cursor){return {startAfter:value=>query(key,value),limit:()=>query(key,cursor),get:async()=>({docs:[...data.keys()]
  .filter(k=>k.startsWith(key+'/')&&k.split('/').length===2&&(!cursor||k.split('/')[1]>cursor)).sort().slice(0,50)
  .map(k=>({id:k.split('/')[1],ref:ref(k),data:()=>structuredClone(data.get(k))}))})};}
 const db={collection:ref,runTransaction:async work=>{
  let writes=false;const pending=[];
  const result=await work({get:async doc=>{assert.equal(writes,false);return doc.get();},
   set:(doc,v)=>{writes=true;pending.push(()=>data.set(doc.key,structuredClone(v)));},
   delete:doc=>{writes=true;pending.push(()=>data.delete(doc.key));}});
  pending.forEach(f=>f());return result;
 }};
 let changed=false,fail=false;
 const run=createMessagingCleanup({db,phoneKeySecret:secret,enabled:()=>enabled,now:()=>now,
  getAuthUser:async uid=>{if(fail)throw Error('Auth service unavailable');return {uid,phoneNumber:changed&&uid==='guest'?'+61422222222':phone};}});
 return {data,run,changePhone:()=>changed=true,failAuth:()=>fail=true};
}
test('cleanup is disabled by default gate and performs no writes',async()=>{
 const f=fixture(false),before=structuredClone(f.data);assert.deepEqual(await f.run(),{skipped:true});assert.deepEqual(f.data,before);
});
test('old messaging records lose personal data while immutable tombstones prevent duplicate resends',async()=>{
 const f=fixture();f.data.set('whatsappInvitationOutbox/old',{ownerUid:'owner',phone,eventId:'private',state:'delivered',queuedAt:1,messageId:'wamid.private'});
 f.data.set('whatsappInvitationOutbox/recent',{ownerUid:'owner',phone,state:'accepted',queuedAt:now-1000});
 f.data.set('registrationAnswers/untouched',{answer:'retained independently'});
 assert.equal((await f.run()).retired,1);assert.deepEqual(f.data.get('whatsappInvitationOutbox/old'),{state:'retired',retiredAt:now,reason:'retention'});
 assert.equal(f.data.get('whatsappInvitationOutbox/recent').state,'accepted');assert.ok(f.data.has('registrationAnswers/untouched'));
 assert.equal((await f.run()).retired,0);
});
test('closed accounts retire pending jobs and remove consent; changed numbers cannot retain old consent',async()=>{
 const f=fixture();f.data.get('users/owner').isActive=false;
 f.data.set('whatsappInvitationOutbox/pending',{ownerUid:'owner',phone,state:'pending',queuedAt:now});
 f.data.set('whatsappInvitationConsent/'+phoneKey,{recordedByUid:'guest',allowed:false,revokedAt:1});
 assert.equal((await f.run()).retired,1);assert.ok(f.data.has('whatsappInvitationConsent/'+phoneKey),'retain current-number opt-out');
 f.changePhone();assert.equal((await f.run()).consentRemoved,1);assert.ok(!f.data.has('whatsappInvitationConsent/'+phoneKey));
});
test('cleanup exposes interrupted sends for review and does not infer closure from an Auth outage',async()=>{
 const f=fixture();f.data.set('whatsappInvitationOutbox/stale',{ownerUid:'owner',phone,state:'sending',queuedAt:now,startedAt:now-700000});
 assert.equal((await f.run()).stale,1);assert.equal(f.data.get('whatsappInvitationOutbox/stale').state,'review-required');
 f.failAuth();await assert.rejects(f.run());assert.equal(f.data.get('whatsappInvitationOutbox/stale').state,'review-required');
});
test('sweeps are bounded and resume from a stored cursor',async()=>{
 const f=fixture();for(let i=0;i<51;i++)f.data.set('whatsappInvitationOutbox/'+String(i).padStart(3,'0'),{ownerUid:'owner',state:'pending',queuedAt:1});
 assert.equal((await f.run()).retired,50);assert.equal((await f.run()).retired,1);
});


test('web-only guest and unbound verified STOP suppression survive cleanup',async()=>{
 const f=fixture();f.data.delete('users/guest');
 f.data.set('whatsappInvitationConsent/'+phoneKey,{recordedByUid:'guest',allowed:false,revokedAt:1});
 assert.equal((await f.run()).consentRemoved,0);assert.ok(f.data.has('whatsappInvitationConsent/'+phoneKey));
 f.data.set('whatsappInvitationConsent/unbound-stop',{allowed:false,revokedAt:1});
 await f.run();assert.ok(f.data.has('whatsappInvitationConsent/unbound-stop'));
 f.changePhone();await f.run();assert.equal(f.data.has('whatsappInvitationConsent/'+phoneKey),false);
});
