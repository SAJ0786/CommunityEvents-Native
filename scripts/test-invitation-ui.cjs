const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),web=path.join(root,'../community-events-deployer');
const load=relative=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(root,relative),'utf8')).toString('base64'));
test('native and web use identical phone-selection and private-callable contracts',()=>{
  for(const [native,browser] of [['model.js','model.mjs'],['privateClient.js','privateClient.mjs']])assert.equal(fs.readFileSync(path.join(root,'src/invitations',native),'utf8').replace(/\r\n/g,'\n'),fs.readFileSync(path.join(web,'src/invitations',browser),'utf8').replace(/\r\n/g,'\n'));
});
test('contacts normalise/deduplicate, match names or local/international phones and enforce 50 atomically',async()=>{
 const {normaliseInviteePhone,addInviteeNumbers,matchingContacts}=await load('src/invitations/model.js');
 assert.equal(normaliseInviteePhone('0412 345 678'),'+61412345678');assert.deepEqual(addInviteeNumbers(['+61412345678'],['0412345678']),['+61412345678']);
 const rows=[{name:'Asim Raza',phone:'+61412345678'},{name:'Iram Rizvi',phone:'+61499999999'}];
 assert.equal(matchingContacts(rows,'asim')[0].name,'Asim Raza');assert.equal(matchingContacts(rows,'0412')[0].name,'Asim Raza');assert.equal(matchingContacts(rows,'+614999')[0].name,'Iram Rizvi');
 assert.throws(()=>addInviteeNumbers(Array.from({length:50},(_,i)=>'+614'+String(i).padStart(8,'0')),['0499999999']),/at most 50/);
 assert.throws(()=>normaliseInviteePhone('+15551234567'),/Australian/);
});

test('member search accepts local, international and formatted AU numbers without truncating the available list',async()=>{
 const {filterInviteeContacts,normaliseInviteePhone}=await load('src/invitations/model.js');
 const rows=[{name:'New Known Guest',phone:'+61496500001'},...Array.from({length:120},(_,i)=>({name:'Available member '+i,phone:'+614'+String(10000000+i)}))];
 for(const search of ['0496500001','0496','+61 496 500 001','61496500001',' new known guest '])assert.deepEqual(filterInviteeContacts(rows,search),[rows[0]]);
 assert.equal(filterInviteeContacts(rows,'').length,121);
 assert.equal(normaliseInviteePhone('0496 500 001'),rows[0].phone);
 assert.deepEqual(filterInviteeContacts(rows,'unknown person'),[]);
});

test('selected-contact review preserves local names, deduplicates AU formats and retains personal-share guests neutrally',async()=>{
 const {reviewInvitees}=await load('src/invitations/model.js');
 const result=reviewInvitees([{name:'Phone book friend',phone:'0412345678'},{name:'Duplicate',phone:'+61412345678'},{name:'Another friend',phone:'0496500001'}],[{name:'Server profile name',phone:'+61412345678'},{name:'Unselected member',phone:'+61499999999'}]);
 assert.equal(result.ready.length,1);assert.equal(result.personal.length,1);assert.equal(result.ready[0].phone,'+61412345678');assert.equal(result.personal[0].name,'Another friend');
 assert.equal(result.ready.some(row=>row.name==='Server profile name'||row.phone==='+61499999999'),false);
 assert.deepEqual(result.numbers,['+61412345678','+61496500001']);
 assert.throws(()=>reviewInvitees(Array.from({length:51},(_,i)=>({name:'Guest',phone:'+614'+String(10000000+i)})),[]),/50/);
});
test('disabled clients make no calls, sends are absent and caller identity cannot enter request envelopes',async()=>{
 const {createPrivateEventsClient}=await load('src/invitations/privateClient.js'),calls=[];
 const call=async(...args)=>{calls.push(args);return {data:{saved:true}};};
 await assert.rejects(createPrivateEventsClient(call).get('event'),/not available/);assert.equal(calls.length,0);
 const api=createPrivateEventsClient(call,{enabled:true});assert.equal(api.send,undefined);
 await api.save({createKey:'stable',draft:{hostName:'Host'},numbers:['+61412345678'],actorUid:'victim',role:'superAdmin'});
 assert.deepEqual(calls[0],['savePrivateEvent',{createKey:'stable',draft:{hostName:'Host'},numbers:['+61412345678']}]);
 await api.save({eventId:'event',expectedRevision:2,createKey:'ignored',draft:{hostName:'Host'},numbers:['ignored']});
 assert.deepEqual(calls[1],['savePrivateEvent',{eventId:'event',expectedRevision:2,draft:{hostName:'Host'}}]);
});

test('invitation link copying handles denied, missing and failed clipboards without false success',async()=>{
 const {copyInvitationText,invitationLinkUrl,invitationLinkError}=await load('src/invitations/linkActions.js');
 const url='https://communityconnect.siza.com.au/app?invite=s.'+'a'.repeat(64);
 assert.equal(invitationLinkUrl({url}),url);
 for(const bad of [undefined,'https://example.invalid/?invite=secret','javascript:alert(1)','https://communityconnect.siza.com.au/app?invite=invalid'])assert.throws(()=>invitationLinkUrl({url:bad}));
 assert.equal(await copyInvitationText(url,async text=>{assert.equal(text,url);}),true);
 assert.equal(await copyInvitationText(url,async()=>false),false);
 assert.equal(await copyInvitationText(url,async()=>{throw Error('Denied');}),false);
 assert.equal(await copyInvitationText(url),false);
 assert.match(invitationLinkError({code:'functions/not-found'}),/has not ended/);
 assert.match(invitationLinkError({code:'functions/unavailable'}),/connection/);
 assert.ok(!invitationLinkError({message:url}).includes(url));
 assert.equal(fs.readFileSync(path.join(root,'src/invitations/linkActions.js'),'utf8').replace(/\r\n/g,'\n'),fs.readFileSync(path.join(web,'src/invitations/linkActions.mjs'),'utf8').replace(/\r\n/g,'\n'));
});
