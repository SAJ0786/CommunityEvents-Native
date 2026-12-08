'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),babel=require('@babel/core');
const root=path.resolve(__dirname,'..');
function client(extra) {
 const calls=[],exports={};
 const code=babel.transformSync(fs.readFileSync(path.join(root,'src/invitations/client.js'),'utf8'),{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 vm.runInNewContext(code,{exports,require:name=>({
  'expo-constants':{expoConfig:{extra}},'@react-native-firebase/functions':{httpsCallable:(_,name)=>async data=>{calls.push({name,data});return {data:{ok:true}};}},
  '../firebase/firebase':{functions:{}},'../firebase/appCheck':{requestFirebaseAppCheckToken:async()=>{}},
  './privateClient':{createPrivateEventsClient:(invoke,{enabled})=>({get:async id=>{if(!enabled)throw Error('disabled');return invoke('getPrivateEvent',{eventId:id});}})},
 })[name]});return {exports,calls};
}
test('store-testing includes ordinary invitation UI while production and registration-private remain independent',()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'eas.json'),'utf8'));
 assert.equal(config.build['store-testing'].env.PRIVATE_EVENTS_CLIENT_ENABLED,'true');
 assert.notEqual(config.build.production.env.PRIVATE_EVENTS_CLIENT_ENABLED,'true');
 assert.equal(config.build['store-testing'].env.PRIVATE_REGISTRATION_EVENTS_CLIENT_ENABLED,'false');
 const extra=require('../app.config.js').default({config:{}}).extra;
 assert.equal(extra.privateEventsEnabled,process.env.PRIVATE_EVENTS_CLIENT_ENABLED==='true');
 assert.equal(extra.privateRegistrationEventsEnabled,process.env.PRIVATE_REGISTRATION_EVENTS_CLIENT_ENABLED==='true');
});
test('bundled rollout flags activate secure ordinary calls without activating registration or sending',async()=>{
 for(const [extra,ordinary,registration] of [[{},false,false],[{privateEventsEnabled:true},true,false],
  [{privateEventsEnabled:false,privateRegistrationEventsEnabled:true},false,false],
  [{privateEventsEnabled:true,privateRegistrationEventsEnabled:true},true,true]]) {
  const f=client(extra);assert.equal(f.exports.PRIVATE_EVENTS_ENABLED,ordinary);assert.equal(f.exports.PRIVATE_REGISTRATION_EVENTS_ENABLED,registration);
  assert.equal(f.exports.privateEvents.send,undefined);
  if(ordinary){await f.exports.privateEvents.get('example');assert.equal(f.calls.length,1);}
  else{await assert.rejects(f.exports.privateEvents.get('example'));assert.equal(f.calls.length,0);}
 }
});
