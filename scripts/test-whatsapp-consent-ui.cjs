'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),babel=require('@babel/core');
function fixture({answered=false,allowed=false}={}){
 let cursor=0,effectDone=false,slots=[],effects=[],saves=[];
 const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return [slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];},useEffect:fn=>{if(!effectDone)effects.push(fn);}};
 const exports={},source=fs.readFileSync(path.join(__dirname,'../src/invitations/WhatsAppPreference.js'),'utf8');
 const code=babel.transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const mocks={react:React,'react-native':{ActivityIndicator:'Spinner',Pressable:'Button',Switch:'Switch',Text:'Text',View:'View',StyleSheet:{create:v=>v}},'../theme':{colors:{},radius:{},spacing:{}},'./preferenceClient':{WHATSAPP_NOTICE:'Optional WhatsApp invitations and reminders',getWhatsAppPreference:async()=>({answered,allowed}),setWhatsAppPreference:async value=>{saves.push(value);return {answered:true,allowed:value};}}};
 vm.runInNewContext(code,{exports,require:name=>{assert.ok(name in mocks,name);return mocks[name];}});
 const render=(mode='prompt',user={uid:'verified-guest'})=>{cursor=0;return exports.default({user,mode});};
 const restore=async()=>{effects.forEach(f=>f());effectDone=true;await new Promise(resolve=>setImmediate(resolve));};
 return {render,restore,saves};
}
const nodes=tree=>!tree||typeof tree!=='object'?[]:[tree,...(tree.props.children||[]).flat(Infinity).flatMap(nodes)];
const text=tree=>typeof tree==='string'?tree:typeof tree!=='object'||!tree?'':(tree.props.children||[]).flat(Infinity).map(text).join('');
test('existing app users see an unchecked optional choice and only an explicit save opts in',async()=>{
 const f=fixture();f.render();await f.restore();let tree=f.render();assert.equal(nodes(tree).find(n=>n.type==='Switch').props.value,false);assert.deepEqual(f.saves,[]);
 nodes(tree).find(n=>n.type==='Switch').props.onValueChange(true);tree=f.render();assert.deepEqual(f.saves,[]);
 await nodes(tree).find(n=>n.type==='Button'&&text(n)==='Save choice').props.onPress();assert.deepEqual(f.saves,[true]);assert.equal(f.render(),null);
});
test('declining is recorded once and does not keep prompting',async()=>{const f=fixture();f.render();await f.restore();const tree=f.render();await nodes(tree).find(n=>n.type==='Button'&&text(n)==='No thanks').props.onPress();assert.deepEqual(f.saves,[false]);assert.equal(f.render(),null);});
test('valid prior choice is reused and Profile can explicitly revoke it',async()=>{const f=fixture({answered:true,allowed:true});f.render();await f.restore();assert.equal(f.render(),null);const tree=f.render('settings');assert.equal(nodes(tree).find(n=>n.type==='Switch').props.value,true);await nodes(tree).find(n=>n.type==='Switch').props.onValueChange(false);assert.deepEqual(f.saves,[false]);assert.equal(nodes(f.render('settings')).find(n=>n.type==='Switch').props.value,false);});
test('anonymous browsing is not treated as WhatsApp permission',()=>{const f=fixture();assert.equal(f.render('prompt',{uid:'anonymous',isAnonymous:true}),null);assert.deepEqual(f.saves,[]);});
