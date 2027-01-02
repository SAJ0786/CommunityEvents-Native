const test=require('node:test'),assert=require('node:assert/strict');
const {createMessagingSettings}=require('../backend/functions-events/invitations/admin-settings');
function fixture(){
 const data=new Map([['users/owner',{role:'superAdmin',active:true}],['users/member',{role:'user',active:true}],['users/city',{role:'admin',active:true}]]);
 const users=Object.fromEntries(['owner','member','city'].map(uid=>[uid,{uid,disabled:false}]));
 const ref=key=>({key,doc:id=>ref(key+'/'+id),collection:id=>ref(key+'/'+id)});
 let serial=Promise.resolve();
 const db={collection:ref,runTransaction:work=>{
  const result=serial.then(async()=>{const writes=[];let writing=false;const result=await work({get:async doc=>{assert.equal(writing,false,'All transaction reads precede writes');return {data:()=>structuredClone(data.get(doc.key))};},set:(doc,value)=>{writing=true;writes.push(()=>data.set(doc.key,structuredClone(value)));}});writes.forEach(write=>write());return result;});serial=result.catch(()=>{});return result;
 }};
 const request=(uid='owner',body={})=>({auth:{uid,token:{role:'superAdmin',firebase:{sign_in_provider:'phone'}}},app:{appId:'verified-app'},data:body});
 const now=Date.parse('2027-01-03T01:00:00Z'),api=createMessagingSettings({db,getAuthUser:async uid=>users[uid],now:()=>now});
 const save=(limits={},expectedRevision=0)=>api.setWhatsAppMessagingSettings(request('owner',{dailyMessageLimit:500,dailySpendLimitMinor:2000,expectedRevision,...limits}));
 return {data,users,request,api,save};
}
test('WhatsApp settings default to 500 messages and AUD20 without enabling sending',async()=>{
 const f=fixture(),view=await f.api.getWhatsAppMessagingSettings(f.request());
 assert.equal(view.dailyMessageLimit,500);assert.equal(view.dailySpendLimitMinor,2000);assert.equal(view.currency,'AUD');
 assert.equal(view.revision,0);assert.equal(view.sendingEnabled,false);assert.equal(view.resetTimeZone,'UTC');assert.equal(view.messagesUsed,0);
});
test('current active Super Admin, verified Auth account and App Check are mandatory, regardless of claimed role',async()=>{
 const f=fixture();for(const uid of ['member','city','missing'])await assert.rejects(f.api.getWhatsAppMessagingSettings(f.request(uid)),{code:'unauthorised'});
 await assert.rejects(f.api.getWhatsAppMessagingSettings({...f.request(),app:null}),{code:'unauthorised'});
 await assert.rejects(f.api.setWhatsAppMessagingSettings({...f.request('member'),data:{dailyMessageLimit:9999,dailySpendLimitMinor:999999,expectedRevision:0}}),{code:'unauthorised'});
 f.users.owner.disabled=true;await assert.rejects(f.save(),{code:'unauthorised'});f.users.owner.disabled=false;
 f.data.set('users/owner',{role:'superAdmin',active:false});await assert.rejects(f.save(),{code:'unauthorised'});
 assert.equal(f.data.has('whatsappInvitationControl/limits'),false);
});
test('updates persist cents accurately, create an audit record and keep already consumed usage',async()=>{
 const f=fixture(),usage={currency:'AUD',messages:12,reservedMinor:240};f.data.set('whatsappInvitationBudgets/global:2027-01-03',usage);
 const view=await f.save({dailyMessageLimit:300,dailySpendLimitMinor:1234});
 assert.equal(view.revision,1);assert.equal(view.messagesUsed,12);assert.equal(view.reservedSpendMinor,240);
 assert.deepEqual(f.data.get('whatsappInvitationBudgets/global:2027-01-03'),usage);
 assert.equal(f.data.get('whatsappInvitationControl/limits').updatedBy,'owner');
 assert.equal(f.data.get('whatsappInvitationControl/limits/history/1').previousSpendLimitMinor,2000);
});
test('stale and parallel admin edits cannot silently overwrite newer limits',async()=>{
 const f=fixture();const results=await Promise.allSettled([f.save({dailyMessageLimit:400}),f.save({dailyMessageLimit:200})]);
 assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal(results.find(row=>row.status==='rejected').reason.code,'conflict');
 await assert.rejects(f.save(),{code:'conflict'});assert.equal(f.data.get('whatsappInvitationControl/limits').revision,1);
});
test('zero caps pause sending and raising a cap never clears the independent safety pause',async()=>{
 const f=fixture();assert.equal((await f.save({dailyMessageLimit:0})).paused,true);
 assert.equal((await f.save({},1)).paused,false);
 f.data.set('whatsappInvitationControl/outbound',{paused:true,reason:'unresolved-opt-out'});
 assert.equal((await f.save({},2)).paused,true);assert.equal(f.data.get('whatsappInvitationControl/outbound').paused,true);
});
test('invalid, fractional, excessive and missing limits cannot change settings',async()=>{
 const f=fixture();for(const value of [-1,1.1,10001,'500',NaN,Infinity])await assert.rejects(f.save({dailyMessageLimit:value}),{code:'invalid-limits'});
 for(const value of [-1,0.5,1000001,'2000'])await assert.rejects(f.save({dailySpendLimitMinor:value}),{code:'invalid-limits'});
 await assert.rejects(f.save({},-1),{code:'invalid-limits'});assert.equal(f.data.has('whatsappInvitationControl/limits'),false);
});

test('non-AUD saved caps or consumption fail closed without changing settings',async()=>{
 const f=fixture();
 f.data.set('whatsappInvitationControl/limits',{dailyMessageLimit:500,dailySpendLimitMinor:2000,currency:'USD',revision:0});
 await assert.rejects(f.save(),{code:'invalid-limits'});
 f.data.delete('whatsappInvitationControl/limits');
 f.data.set('whatsappInvitationBudgets/global:2027-01-03',{currency:'USD',messages:1,reservedMinor:20});
 await assert.rejects(f.save(),{code:'unavailable'});
 assert.equal(f.data.has('whatsappInvitationControl/limits'),false);
});
