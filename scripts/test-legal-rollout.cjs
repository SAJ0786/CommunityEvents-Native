const test=require('node:test'),assert=require('node:assert/strict');
const {createMemberRegistrationHandlers,LEGAL_VERSION}=require('../backend/functions-lifecycle/memberRegistration');
function fixture(initial={}){
 let record=initial;
 const ref={};const db={collection:()=>({doc:()=>ref}),runTransaction:async fn=>fn({
  get:async()=>({exists:true,data:()=>record,createTime:'JOINED'}),
  set:(_ref,update)=>{record={...record,...update};},
 })};
 const api=createMemberRegistrationHandlers({db,auth:{getUser:async()=>({phoneNumber:'+61400000000'})},serverTimestamp:()=> 'NOW',HttpsError:class extends Error{constructor(code,message){super(message);this.code=code;}}});
 const request=version=>({auth:{uid:'member',token:{firebase:{sign_in_provider:'phone'}}},data:{fullName:'Test Member',email:'test@example.test',defaultCity:'sydney',privacyAccepted:true,termsAccepted:true,legalVersion:version}});
 return{api,request,record:()=>record};
}
test('current clients record only the published policy revision',async()=>{
 const f=fixture();await f.api.complete(f.request(LEGAL_VERSION));
 assert.equal(LEGAL_VERSION,'2026-12-08-community-connect');assert.equal(f.record().termsVersion,LEGAL_VERSION);assert.equal(f.record().legalAcceptedAt,'NOW');
});
test('installed older clients remain usable without being credited with new consent',async()=>{
 const f=fixture();await f.api.complete(f.request('2026-09-08-community-connect'));
 assert.equal(f.record().termsVersion,'2026-09-08-community-connect');assert.equal(f.record().privacyPolicyVersion,'2026-09-08-community-connect');
});
test('legacy completion cannot downgrade an already recorded current acceptance',async()=>{
 const f=fixture({termsVersion:LEGAL_VERSION,privacyPolicyVersion:LEGAL_VERSION,legalAcceptedAt:'PREVIOUS_ACCEPTANCE'});
 await f.api.complete(f.request('2026-09-08-community-connect'));
 assert.equal(f.record().termsVersion,LEGAL_VERSION);assert.equal(f.record().legalAcceptedAt,'PREVIOUS_ACCEPTANCE');
});
test('legacy completion does not manufacture a missing current acceptance timestamp',async()=>{
 const f=fixture({termsVersion:LEGAL_VERSION,privacyPolicyVersion:LEGAL_VERSION});await f.api.complete(f.request('2026-09-08-community-connect'));
 assert.equal(f.record().legalAcceptedAt,undefined);
});
test('unknown or missing legal versions are rejected before any profile write',async()=>{
 const f=fixture();for(const v of [undefined,'invented','2026-12-09-community-connect'])await assert.rejects(f.api.complete(f.request(v)),{code:'failed-precondition'});
 assert.deepEqual(f.record(),{});
});
