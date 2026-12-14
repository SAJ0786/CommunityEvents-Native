const test=require('node:test'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const {createHostInvitations}=require('../backend/functions-events/invitations/host-invitations');
const {createInvitationDelivery}=require('../backend/functions-events/invitations/delivery');
const {CONSENT_VERSION}=require('../backend/functions-events/invitations/consent');
function fixture(active=false){
 const now=()=>Date.parse('2026-12-14T01:00:00Z'),secret='synthetic-partial-invitation-secret-123456789012345';
 const hash=v=>createHmac('sha256',secret).update(v).digest('hex');
 const profile={fullName:'Synthetic Member',email:'synthetic@example.invalid',defaultCity:'sydney'};
 const users={host:{uid:'host',phoneNumber:'+61411111111'},one:{uid:'one',phoneNumber:'+61422222222'},two:{uid:'two',phoneNumber:'+61433333333'},stranger:{uid:'stranger',phoneNumber:'+61444444444'}};
 const data=new Map(Object.keys(users).map(uid=>['users/'+uid,{...profile,fullName:uid+' member'}]));
 function ref(key){return {key,id:key.split('/').at(-1),collection:id=>query(key+'/'+id),get:async()=>({exists:data.has(key),data:()=>data.get(key)})};}
 const requestedQueries=[];
 function query(path,filters=[],limit=1000,cursor=null){return {doc:id=>ref(path+'/'+id),where:(...f)=>query(path,[...filters,f],limit,cursor),orderBy:()=>query(path,filters,limit,cursor),limit:n=>query(path,filters,n,cursor),startAfter:id=>query(path,filters,limit,id),get:async()=>{requestedQueries.push({path,filters});return {docs:[...data.entries()].filter(([key,value])=>key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')&&(!cursor||key.split('/').at(-1)>cursor)&&filters.every(([field,op,wanted])=>op==='=='&&value[field]===wanted)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([key,value])=>({id:key.split('/').at(-1),data:()=>value}))};}};}
 let chain=Promise.resolve();
 const db={collection:query,runTransaction:work=>{const job=chain.then(async()=>{let writing=false;const writes=[];const result=await work({get:async r=>{assert.equal(writing,false,'Firestore reads precede writes');return r.get();},set:(r,v)=>{writing=true;writes.push(()=>data.set(r.key,v));},update:(r,v)=>{writing=true;writes.push(()=>data.set(r.key,{...data.get(r.key),...v}));}});writes.forEach(fn=>fn());return result;});chain=job.catch(()=>{});return job;}};
 const consent=uid=>data.set('whatsappInvitationConsent/'+hash(users[uid].phoneNumber),{allowed:true,scope:'event-invitations-and-reminders',noticeVersion:CONSENT_VERSION,recordedByUid:uid,evidenceId:'synthetic',recordedAt:now()-100});
 const event={ownerUid:'host',eventId:'one',status:'active',visibility:'invitation-only',organiserType:'private',hostName:'Synthetic Host',revision:1,available:true,hidden:false};
 data.set('invitationOnlyEvents/ordinary:one',event);
 const access={authoriseEvent:async(tx,ctx)=>{const value=(await tx.get(ref('invitationOnlyEvents/ordinary:'+ctx.eventId))).data();if(!value||value.ownerUid!==ctx.actorUid||value.hidden||value.visibility!=='invitation-only'||value.status!=='active')throw Object.assign(Error('Only the host may invite'),{code:'unavailable'});return value;}};
 const sends=[],lookup=[];
 const delivery=createInvitationDelivery({db,phoneKeySecret:secret,enabled:()=>true,now,authoriseEvent:access.authoriseEvent,authoriseRecipient:async(tx,{phone,recipientUid})=>users[recipientUid]?.phoneNumber===phone&&!users[recipientUid]?.disabled,
  limits:{currency:'AUD',maxGlobalMessagesPerDay:100,maxHostMessagesPerDay:50,maxGlobalMinorPerDay:10000,maxHostMinorPerDay:5000,reservationMinorPerMessage:100},client:{send:async j=>{sends.push(j);return {state:'accepted',messageId:'wamid.synthetic'};}}});
 const api=createHostInvitations({db,access,getAuthUser:async uid=>users[uid],lookupPhoneUsers:async phones=>{lookup.push(phones);return Object.values(users).filter(u=>phones.includes(u.phoneNumber));},phoneKeySecret:secret,now,queueInvitations:active?delivery.queue:null});
 const request=(data={},uid='host')=>({auth:{uid,token:{firebase:{sign_in_provider:'phone'}}},app:{appId:'synthetic'},data});
 const listKey='whatsappInvitationLists/'+hash('ordinary:one');
 return {api,data,users,hash,consent,request,listKey,event,delivery,sends,lookup,requestedQueries};
}
test('selected contacts reveal only active verified members with current invitation opt-in; no directory is exposed',async()=>{
 const f=fixture();f.consent('one');f.consent('two');f.users.two.disabled=true;
 const found=await f.api.findWhatsAppInvitees(f.request({numbers:['0422222222','0433333333','0444444444']}));
 assert.deepEqual(found.members,[{name:'one member',phone:f.users.one.phoneNumber}]);assert.equal(found.sendingEnabled,false);
 assert.deepEqual(f.lookup,[['+61422222222','+61433333333','+61444444444']]);assert.equal(found.members[0].uid,undefined);
 const counter=f.data.get('privateInviteLookupLimits/host');assert.deepEqual(Object.keys(counter).sort(),['count','updatedAt','window']);
});
test('legacy consent, revoked consent, missing profiles and recycled identity never qualify',async()=>{
 for(const change of ['old','revoke','identity','profile']){const f=fixture();f.consent('one');const p=f.data.get('whatsappInvitationConsent/'+f.hash(f.users.one.phoneNumber));
 if(change==='old')p.noticeVersion='old';if(change==='revoke')p.revokedAt=1;if(change==='identity')p.recordedByUid='old-owner';if(change==='profile')f.data.delete('users/one');
 assert.deepEqual((await f.api.findWhatsAppInvitees(f.request({numbers:[f.users.one.phoneNumber]}))).members,[]);}
});
test('previous guests query only owned events and preserve UID bindings against recycled numbers',async()=>{
 const f=fixture();f.consent('one');f.consent('two');f.data.set(f.listKey,{phones:[f.users.one.phoneNumber,f.users.two.phoneNumber]});
 f.data.set('privateEventRecipients/'+f.hash(f.users.one.phoneNumber)+'/events/one',{boundUid:'one'});
 f.data.set('privateEventRecipients/'+f.hash(f.users.two.phoneNumber)+'/events/one',{boundUid:'former-owner'});
 f.data.set('invitationOnlyEvents/ordinary:other',{...f.event,ownerUid:'stranger',eventId:'other'});
 assert.deepEqual((await f.api.findWhatsAppInvitees(f.request({source:'previous'}))).members,[{name:'one member',phone:f.users.one.phoneNumber}]);
 assert.deepEqual(f.requestedQueries.find(q=>q.path==='invitationOnlyEvents').filters,[['ownerUid','==','host']]);
});
test('authentication, App Check, host ownership, lookup limits and bounded selection are enforced',async()=>{
 const f=fixture();await assert.rejects(f.api.findWhatsAppInvitees({...f.request({numbers:[]}),app:null}),{code:'app-check-required'});
 await assert.rejects(f.api.findWhatsAppInvitees({...f.request({numbers:[]}),auth:null}),{code:'unauthorised'});
 await assert.rejects(f.api.findWhatsAppInvitees(f.request({numbers:Array(51).fill('+61422222222')})),{code:'invalid-invitees'});
 await assert.rejects(f.api.inviteSelectedEventMembers(f.request({eventId:'one',numbers:['0422222222']},'stranger')),{code:'unavailable'});
 for(let i=0;i<29;i++)await f.api.findWhatsAppInvitees(f.request({numbers:[]}));
 await assert.rejects(f.api.findWhatsAppInvitees(f.request({numbers:[]})),{code:'rate-limit'});
});
test('approval hold saves selected eligible guests without sending, changing RSVP or duplicating the list',async()=>{
 const f=fixture();f.consent('one');const ref='privateEventRecipients/'+f.hash(f.users.one.phoneNumber)+'/events/one';
 f.data.set(ref,{boundUid:'one',response:'notGoing',joinedAt:1});
 for(let i=0;i<2;i++){const r=await f.api.inviteSelectedEventMembers(f.request({eventId:'one',numbers:['0422222222','0422222222']}));assert.equal(r.selected,1);assert.equal(r.queued,0);assert.equal(r.sendingEnabled,false);}
 assert.deepEqual(f.data.get(f.listKey).phones,['+61422222222']);assert.equal(f.data.get(ref).response,'notGoing');assert.equal(f.data.get(ref).joinedAt,1);assert.equal(f.sends.length,0);
 assert.equal([...f.data.keys()].some(k=>k.startsWith('whatsappInvitationOutbox/')),false);
});
test('opt-out after selection is rechecked and cannot add or queue the withdrawn recipient',async()=>{
 const f=fixture(true);f.consent('one');await f.api.findWhatsAppInvitees(f.request({numbers:['0422222222']}));f.data.get('whatsappInvitationConsent/'+f.hash(f.users.one.phoneNumber)).revokedAt=1;
 const result=await f.api.inviteSelectedEventMembers(f.request({eventId:'one',numbers:['0422222222']}));assert.equal(result.skipped,1);assert.equal(result.queued,0);assert.deepEqual(f.data.get(f.listKey)?.phones||[],[]);
});
test('activated queue sends only selected eligible members once, excluding other saved guests',async()=>{
 const f=fixture(true);f.consent('one');f.consent('two');f.data.set(f.listKey,{phones:['+61433333333']});
 const request=f.request({eventId:'one',numbers:['0422222222']});
 const first=await f.api.inviteSelectedEventMembers(request),again=await f.api.inviteSelectedEventMembers(request);assert.equal(first.queued,1);assert.equal(again.alreadyAttempted,1);
 const jobs=[...f.data.keys()].filter(k=>k.startsWith('whatsappInvitationOutbox/'));assert.equal(jobs.length,1);
 const id=jobs[0].split('/').at(-1);await Promise.all([f.delivery.deliver(id),f.delivery.deliver(id)]);assert.equal(f.sends.length,1);assert.equal(f.sends[0].phone,f.users.one.phoneNumber);
});
test('full guest list rejects additions atomically',async()=>{
 const f=fixture();f.consent('one');f.data.set(f.listKey,{phones:Array.from({length:50},(_,i)=>'+614'+String(i).padStart(8,'0'))});
 await assert.rejects(f.api.inviteSelectedEventMembers(f.request({eventId:'one',numbers:['0422222222']})),{code:'invite-limit'});assert.equal(f.data.get(f.listKey).phones.length,50);
});
