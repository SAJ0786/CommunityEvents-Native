const test = require('node:test');
const assert = require('node:assert/strict');
const {createPrivateEventCleanup}=require('../backend/functions-events/invitations/cleanup-private');
const { createPrivateEventHandlers } = require('../backend/functions-events/invitations/private-events');
function fixture({lookupPhoneUsers=async()=>[]}={}) {
  const data=new Map([['users/host',{role:'user'}],['users/guest',{role:'user'}],['users/stranger',{role:'user'}],['users/admin',{role:'superAdmin'}]]);
  for(const [key,profile] of data)data.set(key,{fullName:'Test Member',email:'test@example.invalid',defaultCity:'sydney',...profile});
  const auth={host:{uid:'host',phoneNumber:'+61411111111'},guest:{uid:'guest',phoneNumber:'+61422222222'},stranger:{uid:'stranger',phoneNumber:'+61433333333'},admin:{uid:'admin'}};
  function ref(key) {return {key,id:key.split('/').at(-1),collection:id=>query(`${key}/${id}`),set:async value=>data.set(key,value),get:async()=>({id:key.split('/').at(-1),exists:data.has(key),data:()=>data.get(key)})};}
  function query(path,filters=[],maximum=Infinity,cursor='') {return {doc:id=>ref(`${path}/${id}`),where:(field,op,value)=>{assert.equal(op,'==');return query(path,[...filters,[field,value]],maximum,cursor);},orderBy:()=>query(path,filters,maximum,cursor),limit:n=>query(path,filters,n,cursor),startAfter:id=>query(path,filters,maximum,id),get:async()=>({docs:[...data.keys()].filter(key=>key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')&&key.slice(path.length+1)>cursor&&filters.every(([k,v])=>data.get(key)[k]===v)).sort().slice(0,maximum).map(key=>({id:key.split('/').at(-1),ref:ref(key),data:()=>data.get(key)}))})};}
  const db={collection:query,runTransaction:async work=>{
    const writes=[];let writing=false;
    const result=await work({get:async r=>{assert.equal(writing,false,'all transaction reads precede writes');return r.get();},
      set:(r,v)=>{writing=true;writes.push(()=>data.set(r.key,v));},update:(r,v)=>{writing=true;writes.push(()=>data.set(r.key,{...data.get(r.key),...v}));},delete:r=>{writing=true;writes.push(()=>data.delete(r.key));}});
    writes.forEach(w=>w());return result;
  }};
  db.recursiveDelete=async r=>{for(const key of [...data.keys()])if(key===r.key || key.startsWith(r.key+'/'))data.delete(key);};
  let enabled=true;
  const api=createPrivateEventHandlers({db,lookupPhoneUsers,getAuthUser:async uid=>auth[uid],enabled:()=>enabled,phoneKeySecret:'fixture-only-private-key-1234567890123456',now:()=>Date.parse('2026-12-07T01:00:00Z')});
  const request=(uid,params)=>({auth:{uid,token:{firebase:{sign_in_provider:'phone'}}},app:{appId:'verified-test'},data:params});
  const draft={organiserType:'private',hostName:'Host',eventType:'Gathering',eventTypeDisplay:'Gathering',eventDate:'2026-12-10',startTime:'18:00',metroArea:'sydney',
    address:{fullAddress:'1 Example St, Sydney NSW 2000',suburb:'Sydney',state:'NSW',postcode:'2000',latitude:-33.86,longitude:151.2}};
  const create=()=>api.savePrivateEvent(request('host',{createKey:'stable-key',draft,numbers:['0422222222']}));
  return {api,db,data,auth,request,draft,create,disable:()=>{enabled=false;}};
}
test('creation is confidential, retry safe and cannot be forged into another owner or a centre',async()=>{
  const f=fixture(),first=await f.create(),retry=await f.create();assert.deepEqual(first,retry);
  assert.equal([...f.data.keys()].some(k=>k.startsWith('events/')),false);
  assert.equal([...f.data.keys()].filter(k=>k.startsWith('privateEventRecipients/')).length,1);
  await assert.rejects(f.api.savePrivateEvent(f.request('host',{createKey:'centre',draft:{...f.draft,organiserType:'centre'},numbers:['0422222222']})),{code:'centre-public-only'});
  const event=(await f.api.getPrivateEvent(f.request('host',{eventId:first.eventId}))).event;
  assert.equal(event.ownerUid,'host');assert.equal(event.creationFingerprint,undefined);
});
test('only verified invited phones, owner and moderators can open a confidential link',async()=>{
  const f=fixture(),{eventId}=await f.create();
  const guest=await f.api.getPrivateEvent(f.request('guest',{eventId}));assert.equal(guest.rights.canRespond,true);assert.equal(guest.numbers,undefined);
  await assert.rejects(f.api.getPrivateEvent(f.request('stranger',{eventId})),{code:'unavailable'});
  f.data.set('users/stranger',{...f.data.get('users/stranger'),phone:'+61422222222'});
  await assert.rejects(f.api.getPrivateEvent(f.request('stranger',{eventId})),{code:'unavailable'});
  const admin=await f.api.getPrivateEvent(f.request('admin',{eventId}));assert.equal(admin.rights.canRespond,false);assert.equal(admin.numbers,undefined);
});
test('hidden old links deny invitees and admins; only owner restores; admins can delete',async()=>{
  const f=fixture(),{eventId}=await f.create();
  await f.api.changePrivateEvent(f.request('host',{eventId,action:'hide',expectedRevision:1}));
  for(const uid of ['guest','admin'])await assert.rejects(f.api.getPrivateEvent(f.request(uid,{eventId})),/organiser has chosen to hide/);
  await assert.rejects(f.api.changePrivateEvent(f.request('admin',{eventId,action:'restore',expectedRevision:2})),{code:'unavailable'});
  await f.api.changePrivateEvent(f.request('admin',{eventId,action:'delete',expectedRevision:2,confirmation:'DELETE EVENT'}));
  await assert.rejects(f.api.getPrivateEvent(f.request('host',{eventId})),{code:'unavailable'});
});
test('additions preserve the previous list and enforce the 50-number ceiling and revision',async()=>{
  const f=fixture(),{eventId}=await f.create();
  const numbers=Array.from({length:49},(_,i)=>'+614'+String(i).padStart(8,'0'));
  assert.equal((await f.api.addPrivateEventGuests(f.request('host',{eventId,numbers,expectedRevision:1}))).total,50);
  await assert.rejects(f.api.addPrivateEventGuests(f.request('host',{eventId,numbers:['0499999999'],expectedRevision:1})),{code:'conflict'});
  await assert.rejects(f.api.addPrivateEventGuests(f.request('host',{eventId,numbers:['0499999999'],expectedRevision:2})),{code:'invite-limit'});
  await assert.rejects(f.api.addPrivateEventGuests(f.request('guest',{eventId,numbers:['0499999999'],expectedRevision:2})),{code:'unavailable'});
});
test('owner explicitly publishes once; former private link is denied and re-privatising is impossible',async()=>{
  const f=fixture(),{eventId}=await f.create();
  await assert.rejects(f.api.changePrivateEvent(f.request('host',{eventId,action:'publish',expectedRevision:1})),{code:'confirmation-required'});
  await f.api.changePrivateEvent(f.request('host',{eventId,action:'publish',expectedRevision:1,confirmation:'MAKE PUBLIC'}));
  assert.equal(f.data.get('events/'+eventId).visibility,'public');
  assert.equal([...f.data.keys()].some(k=>k.startsWith('privateEventRecipients/')),false);
  await assert.rejects(f.api.savePrivateEvent(f.request('host',{eventId,expectedRevision:2,draft:f.draft})),{code:'unavailable'});
});
test('attendance is one response per verified account, totals owner-only and duplicate changes are idempotent',async()=>{
  const f=fixture(),{eventId}=await f.create();
  for(const response of ['going','going','unsure'])await f.api.respondToPrivateEvent(f.request('guest',{eventId,response}));
  const owner=await f.api.getPrivateEvent(f.request('host',{eventId}));assert.deepEqual(owner.totals,{going:0,unsure:1,notGoing:0});
  assert.equal((await f.api.getPrivateEvent(f.request('guest',{eventId}))).totals,undefined);
  await assert.rejects(f.api.respondToPrivateEvent(f.request('admin',{eventId,response:'going'})),{code:'unavailable'});
  f.disable();await assert.rejects(f.api.getPrivateEvent(f.request('host',{eventId})),{code:'disabled'});
});

test('lists recheck current access and paginate by document cursor without exposing hidden venue data to admins',async()=>{
  const f=fixture(),{eventId}=await f.create();
  assert.equal((await f.api.listPrivateEvents(f.request('guest',{scope:'invited'}))).events.length,1);
  assert.equal((await f.api.listPrivateEvents(f.request('stranger',{scope:'invited'}))).events.length,0);
  await f.api.changePrivateEvent(f.request('host',{eventId,action:'hide',expectedRevision:1}));
  assert.equal((await f.api.listPrivateEvents(f.request('guest',{scope:'invited'}))).events.length,0);
  const managed=(await f.api.listPrivateEvents(f.request('admin',{scope:'management'}))).events[0];
  assert.equal(managed.hidden,true);assert.equal(managed.address,undefined);assert.equal(managed.hostPhone,undefined);assert.equal(managed.moderationOnly,true);
  const original=f.data.get('invitationOnlyEvents/ordinary:'+eventId);
  for(let i=0;i<30;i++){const id='extra-'+String(i).padStart(2,'0');f.data.set('invitationOnlyEvents/ordinary:'+id,{...original,eventId:id});}
  const page=await f.api.listPrivateEvents(f.request('host',{scope:'mine'}));assert.equal(page.events.length,25);assert.ok(page.nextCursor.startsWith('ordinary:'));
  const next=await f.api.listPrivateEvents(f.request('host',{scope:'mine',cursor:page.nextCursor}));assert.equal(next.events.length,6);
  assert.equal(new Set([...page.events,...next.events].map(row=>row.id)).size,31);
});

test('missing App Check, disabled Auth, forged caller and past dates cannot create records',async()=>{
  const f=fixture();
  const req=f.request('host',{createKey:'safe',draft:f.draft,numbers:['0422222222']});
  await assert.rejects(f.api.savePrivateEvent({...req,app:null}),{code:'app-check-required'});
  f.auth.host.disabled=true;await assert.rejects(f.api.savePrivateEvent(req),{code:'unavailable'});f.auth.host.disabled=false;
  await assert.rejects(f.api.savePrivateEvent(f.request('host',{...req.data,draft:{...f.draft,eventDate:'2026-12-06'}})),{code:'invalid-event'});
  assert.equal([...f.data.keys()].some(key=>key.startsWith('invitationOnlyEvents/')),false);
});


test('owner account closure removes invitee viewing immediately, before the retention sweep',async()=>{
 const f=fixture(),{eventId}=await f.create();f.data.set('users/host',{accountStatus:'deleted'});
 await assert.rejects(f.api.getPrivateEvent(f.request('guest',{eventId})),{code:'unavailable'});
 assert.equal((await f.api.listPrivateEvents(f.request('guest',{scope:'invited'}))).events.length,0);
});


test('retention erases deleted events, responses and phone indexes while preserving other live events',async()=>{
 const f=fixture(),{eventId}=await f.create();
 await f.api.respondToPrivateEvent(f.request('guest',{eventId,response:'going'}));
 const event=f.data.get('invitationOnlyEvents/ordinary:'+eventId);
 f.data.set('invitationOnlyEvents/ordinary:retained',{...event,eventId:'retained'});
 await f.api.changePrivateEvent(f.request('host',{eventId,expectedRevision:1,action:'delete',confirmation:'DELETE EVENT'}));
 const shortCode=require('node:crypto').createHmac('sha256','fixture-only-private-key-1234567890123456').update('public-invitation:short:v1:'+eventId).digest('hex');
 const shortKey='invitationOnlyEvents/link-index/links/'+shortCode;f.data.set(shortKey,{eventId});
 const sweep=createPrivateEventCleanup({db:f.db,phoneKeySecret:'fixture-only-private-key-1234567890123456',enabled:()=>true,now:()=>Date.parse('2026-12-07')});
 assert.equal((await sweep()).removed,1);assert.equal(f.data.has(shortKey),false);
 assert.equal([...f.data.keys()].some(key=>key.startsWith('invitationOnlyEvents/ordinary:'+eventId)),false);
 assert.equal([...f.data.keys()].some(key=>key.startsWith('privateEventRecipients/')),false);
 assert.ok(f.data.has('invitationOnlyEvents/ordinary:retained'));assert.equal((await sweep()).removed,0);
});


test('a number reassigned to a different account cannot inherit an already claimed invitation',async()=>{
 const f=fixture(),{eventId}=await f.create();await f.api.getPrivateEvent(f.request('guest',{eventId}));
 f.auth.guest.phoneNumber=undefined;f.auth.stranger.phoneNumber='+61422222222';
 await assert.rejects(f.api.getPrivateEvent(f.request('stranger',{eventId})),{code:'unavailable'});
 await f.api.addPrivateEventGuests(f.request('host',{eventId,expectedRevision:1,numbers:['0422222222','0444444444']}));
 await assert.rejects(f.api.getPrivateEvent(f.request('stranger',{eventId})),{code:'unavailable'});
});

test('existing phone accounts are bound at creation before the guest first opens the event',async()=>{
 const f=fixture({lookupPhoneUsers:async()=>[{uid:'guest',phoneNumber:'+61422222222'}]}),{eventId}=await f.create();
 f.auth.guest.phoneNumber=undefined;f.auth.stranger.phoneNumber='+61422222222';
 await assert.rejects(f.api.getPrivateEvent(f.request('stranger',{eventId})),{code:'unavailable'});
});


test('Invited excludes self-hosted events after self-enrolment; Hosting and admin review retain them',async()=>{
 const f=fixture(),own=await f.create();
 await f.api.addPrivateEventGuests(f.request('host',{eventId:own.eventId,expectedRevision:1,numbers:['0411111111']}));
 const received=await f.api.savePrivateEvent(f.request('guest',{createKey:'other-host',draft:{...f.draft,hostName:'Another host'},numbers:['0411111111']}));
 assert.deepEqual((await f.api.listPrivateEvents(f.request('host',{scope:'invited'}))).events.map(e=>e.id),[received.eventId]);
 assert.deepEqual((await f.api.listPrivateEvents(f.request('host',{scope:'mine'}))).events.map(e=>e.id),[own.eventId]);
 const moderated=await f.api.listPrivateEvents(f.request('admin',{scope:'management'}));assert.equal(moderated.events.length,2);
 await assert.rejects(f.api.listPrivateEvents(f.request('host',{scope:'management'})),{code:'unavailable'});
});

test('Invited pagination advances past a page containing only self-hosted events',async()=>{
 const f=fixture(),own=await f.create(),crypto=require('node:crypto');
 const hash=value=>crypto.createHmac('sha256','fixture-only-private-key-1234567890123456').update(value).digest('hex');
 const prefix='privateEventRecipients/'+hash(f.auth.host.phoneNumber)+'/events/';
 const original=f.data.get('invitationOnlyEvents/ordinary:'+own.eventId);
 for(let i=0;i<25;i++){const id='a'+String(i).padStart(3,'0');f.data.set(prefix+id,{eventId:id,boundUid:'host'});f.data.set('invitationOnlyEvents/ordinary:'+id,{...original,eventId:id});}
 const id='z-received';f.data.set(prefix+id,{eventId:id,boundUid:'host'});f.data.set('invitationOnlyEvents/ordinary:'+id,{...original,eventId:id,ownerUid:'guest'});f.data.set('whatsappInvitationLists/'+hash('ordinary:'+id),{phones:[f.auth.host.phoneNumber]});
 const first=await f.api.listPrivateEvents(f.request('host',{scope:'invited'}));assert.deepEqual(first.events,[]);assert.equal(first.nextCursor,'a024');
 const second=await f.api.listPrivateEvents(f.request('host',{scope:'invited',cursor:first.nextCursor}));assert.deepEqual(second.events.map(e=>e.id),['z-received']);assert.equal(second.nextCursor,null);
});
