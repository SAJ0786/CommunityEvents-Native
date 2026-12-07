'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function messageBuilder() {
 const source=fs.readFileSync(path.join(root,'src/components/BulkShareScreen.js'),'utf8');
 const context={APP_OPEN_LINK:'https://communityconnect.siza.com.au/',APP_DOWNLOAD_LINK:'https://communityconnect.siza.com.au/download',
  normalizeCity:x=>x,DEFAULT_CITY:'sydney',getEventMetroArea:e=>e.metroArea||'sydney',compareEventsByDateTime:()=>0,formatEventDate:x=>x};
 vm.createContext(context);vm.runInContext(source.slice(source.indexOf('const EMPTY_FILTERS'),source.indexOf('export default'))+'\nthis.build=buildMessage;',context);
 return context.build;
}
const event={id:'one',organiserType:'private',createdByUserId:'host',eventType:'Workshop',eventDate:'2026-12-12',startTime:'18:00',
 hostName:'Synthetic Host',hostPhone:'0412345678',address:{fullAddress:'1 Confidential Road',suburb:'Sydney',state:'NSW'},notes:'Bring a notebook'};
test('manual sharing builds a message locally without a sender, token, API call or recipient upload',()=>{
 const build=messageBuilder(),text=build([{...event,organiserType:'centre'}],{role:'user'},'member','Upcoming programs');
 assert.ok(text.includes('Workshop'));assert.ok(text.includes('Upcoming programs'));
 assert.ok(text.includes('https://communityconnect.siza.com.au'));
 assert.ok(!text.includes('siza.info'));assert.ok(!text.includes('access_token'));
});
test('another members personal-event share hides the exact address and contact phone',()=>{
 const build=messageBuilder();
 for(const uid of [null,'other']) {
  const text=build([event],{role:'user'},uid,'');
  assert.ok(text.includes('Sydney'));assert.ok(!text.includes('1 Confidential Road'));assert.ok(!text.includes(event.hostPhone));
 }
 assert.ok(build([event],{role:'user'},'host','').includes('1 Confidential Road'));
});
test('brief sharing omits notes, precise addresses and phones, and preserves chronological order',()=>{
 const build=messageBuilder(),text=build([event,{...event,id:'earlier',eventDate:'2026-12-10',hostName:'Earlier Host'}],{role:'superAdmin'},'admin','','brief');
 assert.ok(!text.includes('1 Confidential Road'));assert.ok(!text.includes(event.hostPhone));assert.ok(!text.includes(event.notes));
 assert.ok(text.indexOf('Earlier Host')<text.indexOf('Synthetic Host'));
 assert.equal(build([],{role:'user'},'member',''), '');
});
