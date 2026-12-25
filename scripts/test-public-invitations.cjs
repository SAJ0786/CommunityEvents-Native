const test=require('node:test'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const {createPublicInvitations,reminderEligible,APP_CONSENT_VERSION,EVENT_CONSENT_VERSION,JOIN_VERSION}=require('../backend/functions-events/invitations/public-invitations');
const {createPrivateEventHandlers}=require('../backend/functions-events/invitations/private-events');
function fixture(){
 const secret='synthetic-only-guest-secret-1234567890123456789',time=Date.parse('2026-12-08T01:00:00Z');
 const member={fullName:'Test Member',email:'member@example.invalid',defaultCity:'sydney',role:'user'};
 const data=new Map([['users/host',member],['users/member',{...member,fullName:'Guest Member'}]]);
 const users={host:{uid:'host',phoneNumber:'+61411111111'},guest:{uid:'guest',phoneNumber:'+61422222222'},member:{uid:'member',phoneNumber:'+61433333333'}};
 function ref(key){return {key,id:key.split('/').at(-1),collection:id=>query(`${key}/${id}`),get:async()=>({exists:data.has(key),data:()=>data.get(key)}),set:async value=>data.set(key,value)};}
 function query(path){return {doc:id=>ref(`${path}/${id}`),orderBy:()=>query(path),limit:()=>query(path),get:async()=>({docs:[...data.keys()].filter(key=>key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')).map(key=>({id:key.split('/').at(-1),data:()=>data.get(key)}))})};}
 const db={collection:query,runTransaction:async work=>{let writing=false;const writes=[];const result=await work({get:async r=>{assert.equal(writing,false,'reads must precede writes');return r.get();},set:(r,v)=>{writing=true;writes.push(()=>data.set(r.key,v));},update:(r,v)=>{writing=true;writes.push(()=>data.set(r.key,{...data.get(r.key),...v}));},delete:r=>{writing=true;writes.push(()=>data.delete(r.key));}});writes.forEach(w=>w());return result;}};
 const getAuthUser=async uid=>users[uid],hash=value=>createHmac('sha256',secret).update(value).digest('hex');
 const api=createPublicInvitations({db,getAuthUser,phoneKeySecret:secret,now:()=>time});
 const privateApi=createPrivateEventHandlers({db,getAuthUser,phoneKeySecret:secret,now:()=>time,enabled:()=>true});
 const event={ownerUid:'host',eventId:'example',kind:'ordinary',visibility:'invitation-only',status:'active',accessVersion:1,revision:1,organiserType:'private',city:'sydney',hostName:'Test Host',eventType:'Dinner',eventDate:'2026-12-10',startTime:'18:00',eventSubject:'A short description',notes:'CONFIDENTIAL NOTES',address:{fullAddress:'CONFIDENTIAL VENUE'},hostPhone:'CONFIDENTIAL PHONE',creationFingerprint:'INTERNAL'};
 data.set('invitationOnlyEvents/ordinary:example',event);
 data.set('whatsappInvitationLists/'+hash('ordinary:example'),{eventId:'example',phones:[]});
 const request=(uid,params={})=>({auth:uid?{uid,token:{firebase:{sign_in_provider:'phone'}}}:null,app:{appId:'synthetic-only'},data:params});
 const token='example.'+hash('public-invitation:v1:example');
 const join=(uid='guest',extra={})=>api.joinEventInvitation(request(uid,{invite:token,accepted:true,joinVersion:JOIN_VERSION,noticeVersion:EVENT_CONSENT_VERSION,whatsappAllowed:true,...extra}));
 const guestKey=phone=>'privateEventRecipients/'+hash(phone)+'/events/example';
 return {api,privateApi,request,data,users,hash,event,token,join,guestKey,time};
}
test('only the organiser with App Check can obtain a shareable link',async()=>{const f=fixture();assert.match((await f.api.getEventInvitationLink(f.request('host',{eventId:'example'}))).url,/\/app\?invite=s\.[a-f0-9]{64}$/);await assert.rejects(f.api.getEventInvitationLink(f.request('guest',{eventId:'example'})));await assert.rejects(f.api.getEventInvitationLink({...f.request('host',{eventId:'example'}),app:null}));});
test('public preview is minimal and tampered or guessed links fail',async()=>{const f=fixture(),before=f.data.size;const p=await f.api.getEventInvitationPreview({data:{invite:f.token}});assert.deepEqual(Object.keys(p).sort(),['description','eventDate','eventId','eventType','hostName','joinVersion','notice','noticeVersion','startTime'].sort());assert.equal(f.data.size,before);for(const invite of ['example','example.'+'a'.repeat(64),f.token+'.extra'])await assert.rejects(f.api.getEventInvitationPreview({data:{invite}}));});
test('hidden, deleted, expired and closed-owner invitations reveal nothing',async()=>{for(const change of [{hidden:true},{deletedAt:1},{status:'converted'},{eventDate:'2026-01-01'}]){const f=fixture();Object.assign(f.event,change);await assert.rejects(f.api.getEventInvitationPreview({data:{invite:f.token}}));}const f=fixture();f.users.host.disabled=true;await assert.rejects(f.join());});
test('a guest without an app profile joins as Going and consent is server-recorded',async()=>{const f=fixture(),r=await f.join();assert.equal(r.response,'going');assert.equal(r.reminderAllowed,true);assert.equal(f.data.has('users/guest'),false);const g=f.data.get(f.guestKey(f.users.guest.phoneNumber));assert.equal(g.boundUid,'guest');assert.equal(g.whatsappConsent.recordedAt,f.time);assert.equal(g.whatsappConsent.scope,'event:example:reminders');assert.deepEqual(f.data.get('invitationOnlyEvents/ordinary:example/summary/attendance'),{going:1,unsure:0,notGoing:0});});
test('joining without WhatsApp permission works and does not enable reminders',async()=>{const f=fixture(),r=await f.join('guest',{whatsappAllowed:false});assert.equal(r.response,'going');assert.equal(r.reminderAllowed,false);});
test('missing verification, wrong submitted phone and forged profile phone cannot join',async()=>{const f=fixture();await assert.rejects(f.join(null));await assert.rejects(f.join('guest',{phone:'0433333333'}));f.users.guest.phoneNumber=null;await assert.rejects(f.join());});
test('joining requires explicit acceptance and current notice versions',async()=>{for(const extra of [{accepted:false},{joinVersion:'old'},{noticeVersion:'old'},{whatsappAllowed:undefined}]){const f=fixture();await assert.rejects(f.join('guest',extra));assert.equal(f.data.has(f.guestKey(f.users.guest.phoneNumber)),false);}});
test('normalised numbers deduplicate and a repeat never resets RSVP or consent',async()=>{const f=fixture();await f.join('guest',{phone:'0422 222 222'});const key=f.guestKey(f.users.guest.phoneNumber),g=f.data.get(key);g.response='notGoing';g.whatsappConsent.allowed=false;g.whatsappConsent.revokedAt=f.time;f.data.get('invitationOnlyEvents/ordinary:example/responses/guest').response='notGoing';const evidence=g.whatsappConsent.evidenceId;await f.join('guest',{phone:'+61 422 222 222'});assert.equal(f.data.get(key).response,'notGoing');assert.equal(f.data.get(key).whatsappConsent.evidenceId,evidence);assert.equal(f.data.get(key).whatsappConsent.allowed,false);assert.equal([...f.data.keys()].filter(k=>k.startsWith('privateEventRecipients/')).length,1);});
test('a reassigned number cannot take over a previous guest identity',async()=>{const f=fixture();await f.join();f.users.member.phoneNumber=f.users.guest.phoneNumber;await assert.rejects(f.join('member'),{code:'unauthorised'});});
test('a full guest list refuses a new number',async()=>{const f=fixture();f.data.set('whatsappInvitationLists/'+f.hash('ordinary:example'),{phones:Array.from({length:50},(_,i)=>'+614'+String(i).padStart(8,'0'))});await assert.rejects(f.join(),{code:'invite-limit'});});
test('web Going, app Not going and repeat enrolment keep one consistent attendance count',async()=>{const f=fixture();await f.join('member');await f.privateApi.respondToPrivateEvent(f.request('member',{eventId:'example',response:'notGoing'}));await f.join('member');assert.deepEqual(f.data.get('invitationOnlyEvents/ordinary:example/summary/attendance'),{going:0,unsure:0,notGoing:1});assert.equal(f.data.get(f.guestKey(f.users.member.phoneNumber)).response,'notGoing');assert.equal((await f.privateApi.getPrivateEvent(f.request('member',{eventId:'example'}))).response,'notGoing');});
test('legacy privacy or invitation-only consent does not answer the new app choice',async()=>{const f=fixture();f.data.set('whatsappInvitationConsent/'+f.hash(f.users.member.phoneNumber),{allowed:true,noticeVersion:'whatsapp-event-invitations-v1',recordedByUid:'member'});assert.equal((await f.api.getMyWhatsAppPreference(f.request('member'))).answered,false);});
test('app preference saves explicit acceptance and decline against current Auth identity',async()=>{const f=fixture();for(const allowed of [true,false]){await f.api.setMyWhatsAppPreference(f.request('member',{allowed,noticeVersion:APP_CONSENT_VERSION}));const p=await f.api.getMyWhatsAppPreference(f.request('member'));assert.equal(p.allowed,allowed);assert.equal(p.answered,true);}});
test('login preference preserves a concurrent saved choice and rejects an account mismatch',async()=>{const f=fixture();await f.api.setMyWhatsAppPreference(f.request('member',{allowed:true,noticeVersion:APP_CONSENT_VERSION}));const result=await f.api.setMyWhatsAppPreference(f.request('member',{allowed:false,noticeVersion:APP_CONSENT_VERSION,expectedUid:'member',onlyIfUnanswered:true}));assert.equal(result.allowed,true);await assert.rejects(f.api.setMyWhatsAppPreference(f.request('member',{allowed:false,noticeVersion:APP_CONSENT_VERSION,expectedUid:'guest'})),{code:'unauthorised'});assert.equal((await f.api.getMyWhatsAppPreference(f.request('member'))).allowed,true);});
test('web opt-out works without an app profile and suppresses broader app permission',async()=>{const f=fixture();await f.join();await f.api.setMyWhatsAppPreference(f.request('guest',{allowed:true,noticeVersion:APP_CONSENT_VERSION}));await f.api.setEventInvitationReminderPreference(f.request('guest',{invite:f.token,allowed:false}));assert.equal((await f.api.getEventInvitationGuest(f.request('guest',{invite:f.token}))).reminderAllowed,false);await f.join();assert.equal((await f.api.getMyWhatsAppPreference(f.request('guest'))).allowed,false);});
test('reminders include opted-in unanswered guests but exclude Not going, opt-outs and cancelled events',()=>{const uid='g',event={status:'active',visibility:'invitation-only'},guest={boundUid:uid,joinedAt:1,whatsappConsent:{allowed:true,recordedByUid:uid,noticeVersion:EVENT_CONSENT_VERSION}};assert.equal(reminderEligible({event,guest,uid}),true);for(const patch of [{response:'notGoing'},{boundUid:'other'},{joinedAt:null}])assert.equal(reminderEligible({event,guest:{...guest,...patch},uid}),false);assert.equal(reminderEligible({event:{...event,status:'cancelled'},guest,uid}),false);assert.equal(reminderEligible({event,guest,uid,globalConsent:{revokedAt:1}}),false);});


test('short links hide the event ID, retain 256-bit references, deduplicate and preserve legacy links',async()=>{
 const f=fixture(),id='b'.repeat(64);f.data.set('invitationOnlyEvents/ordinary:'+id,{...f.event,eventId:id});
 const first=await f.api.getEventInvitationLink(f.request('host',{eventId:id})),again=await f.api.getEventInvitationLink(f.request('host',{eventId:id}));
 assert.equal(first.url,again.url);assert.ok(!first.url.includes(id));
 const invite=new URL(first.url).searchParams.get('invite');assert.match(invite,/^s\.[a-f0-9]{64}$/);
 const legacy=id+'.'+f.hash('public-invitation:v1:'+id);assert.equal(legacy.length-invite.length,63);
 assert.equal((await f.api.getEventInvitationPreview({data:{invite}})).eventId,id);
 assert.equal((await f.api.getEventInvitationPreview({data:{invite:legacy}})).eventId,id);
 assert.equal([...f.data.keys()].filter(k=>k.startsWith('invitationOnlyEvents/link-index/links/')).length,1);
 const preview=await f.api.getEventInvitationPreview({data:{invite}});
 await f.api.joinEventInvitation(f.request('guest',{invite,accepted:true,joinVersion:preview.joinVersion,noticeVersion:preview.noticeVersion,whatsappAllowed:false}));
 assert.equal((await f.api.getEventInvitationGuest(f.request('guest',{invite}))).joined,true);
 await f.api.setEventInvitationReminderPreference(f.request('guest',{invite,allowed:false}));
 const invalid=invite.slice(0,-1)+(invite.endsWith('0')?'1':'0');await assert.rejects(f.api.getEventInvitationPreview({data:{invite:invalid}}));
 f.data.get('invitationOnlyEvents/ordinary:'+id).hidden=true;await assert.rejects(f.api.getEventInvitationPreview({data:{invite}}));
});


test('an opted-in selected app guest can receive reminders before responding, except Not going',()=>{
 const uid='guest',event={status:'active',visibility:'invitation-only'},guest={boundUid:uid,invitedAt:1},globalConsent={allowed:true,recordedByUid:uid,noticeVersion:APP_CONSENT_VERSION};
 assert.equal(reminderEligible({event,guest,globalConsent,uid}),true);
 assert.equal(reminderEligible({event,guest:{...guest,response:'notGoing'},globalConsent,uid}),false);
 assert.equal(reminderEligible({event,guest,globalConsent:{...globalConsent,revokedAt:1},uid}),false);
 assert.equal(reminderEligible({event,guest,globalConsent:{...globalConsent,recordedByUid:'other'},uid}),false);
});
