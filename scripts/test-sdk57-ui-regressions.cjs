'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),babel=require('@babel/core');
const root=path.resolve(__dirname,'..');
function load(file,mocks={},nativeSource=false) {
 const source=fs.readFileSync(path.join(root,file),'utf8');
 const options=nativeSource?{plugins:['@babel/plugin-transform-flow-strip-types','@babel/plugin-transform-modules-commonjs']}:{plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']};
 const {code}=babel.transformSync(source,{configFile:false,babelrc:false,...options});
 const exports={},module={exports};vm.runInNewContext(code,{exports,module,__DEV__:false,require:name=>{assert.ok(name in mocks,'Unexpected import '+name);return mocks[name];}});
 return module.exports;
}
const flatten=value=>Object.assign({},...(Array.isArray(value)?value.flat(Infinity):[value]).filter(Boolean));
function installedStyleSheet(){return load('node_modules/react-native/Libraries/StyleSheet/StyleSheetExports.js',{
 '../../src/private/styles/composeStyles':(a,b)=>[a,b],'../Components/View/ReactNativeStyleAttributes':{},'./flattenStyle':flatten,
},true).default;}
test('app overlays reference only stylesheet members supported by the installed React Native version',()=>{
 const supported=new Set(Object.getOwnPropertyNames(installedStyleSheet()));
 function walk(directory){for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name);if(entry.isDirectory())walk(file);
  else if(file.endsWith('.js'))for(const match of fs.readFileSync(file,'utf8').matchAll(/StyleSheet\.([A-Za-z_$][\w$]*)/g)){
   assert.ok(supported.has(match[1]),path.relative(root,file)+' uses removed StyleSheet.'+match[1]);
  }
 }}walk(path.join(root,'src'));
});
function phoneReader({granted=true,limited=false,pages=[]}={}) {
 const requests=[];
 const sdk={Contact:{getAllDetails:async(fields,options)=>{requests.push({fields:Array.from(fields),...options});return pages[options.offset/250]||[];}},
  ContactField:{FULL_NAME:'fullName',PHONES:'phones'},requestPermissionsAsync:async()=>({granted,accessPrivileges:limited?'limited':'all'})};
 const model=load('src/invitations/model.js');
 return {requests,api:load('src/invitations/phoneContacts.js',{'expo-contacts':sdk,'./model':model})};
}
test('SDK 57 contacts read projected names/phones, including limited selection, without legacy APIs',async()=>{
 const f=phoneReader({limited:true,pages:[[{fullName:'Asim Raza',phones:[{number:'0412 345 678'},{number:'+61412345678'}]},
  {fullName:'Other',phones:[{number:'+441234567890'}]},{fullName:null,phones:[{number:'0499999999'}]}]]});
 const result=await f.api.readInviteeContacts();
 assert.equal(result.limited,true);assert.equal(result.contacts.length,2);assert.equal(result.contacts[0].name,'Asim Raza');
 assert.equal(result.contacts[0].phone,'+61412345678');assert.deepEqual(f.requests,[{fields:['fullName','phones'],limit:250,offset:0}]);
 const denied=phoneReader({granted:false});await assert.rejects(denied.api.readInviteeContacts(),{code:'contacts-permission-denied'});assert.equal(denied.requests.length,0);
});
test('contact pagination follows the new array API and retains contacts beyond the first page',async()=>{
 const first=Array.from({length:250},(_,i)=>({fullName:'Contact '+i,phones:[{number:'+614'+String(i).padStart(8,'0')}]}));
 const f=phoneReader({pages:[first,[{fullName:'Last page',phones:[{number:'0499999999'}]}]]});
 assert.equal((await f.api.readInviteeContacts()).contacts.length,251);assert.deepEqual(f.requests.map(r=>r.offset),[0,250]);
});
function picker({failure}={}) {
 let index=0,value=[],slots=[];
 const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:initial=>{const i=index++;if(!(i in slots))slots[i]=initial;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];}};
 const styles=installedStyleSheet();
 const Component=load('src/invitations/InviteePicker.js',{
  react:React,'react-native':{Pressable:'Pressable',Text:'Text',TextInput:'TextInput',View:'View',StyleSheet:styles},
  './model':load('src/invitations/model.js'),'./phoneContacts':{readInviteeContacts:async()=>{if(failure)throw failure;return {contacts:[{name:'Asim Raza',phone:'+61412345678'}],limited:true};}},
  '../theme':{colors:{},radius:{md:12},spacing:{md:12}},
 }).default;
 const render=()=>{index=0;return Component({value,onChange:next=>{value=next;}});};
 return {render,value:()=>Array.from(value)};
}
function nodes(node){if(!node||typeof node!=='object')return [];return [node,...(node.props?.children||[]).flat(Infinity).flatMap(nodes)];}
function text(node){if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return '';return (node.props?.children||[]).flat(Infinity).map(text).join('');}
function button(tree,label){const found=nodes(tree).find(n=>n.type==='Pressable'&&(n.props.accessibilityLabel===label||text(n)===label));assert.ok(found,'Missing button '+label);return found;}
test('both selection buttons remain visible; allowed contacts appear immediately and selected names/count survive mode changes',async()=>{
 const f=picker();let tree=f.render();button(tree,'Choose from contacts');button(tree,'Add mobile number');
 await button(tree,'Choose from contacts').props.onPress();tree=f.render();assert.ok(text(tree).includes('Asim Raza'));
 button(tree,'Asim Raza, +61412345678').props.onPress();tree=f.render();
 assert.deepEqual(f.value(),['+61412345678']);assert.ok(text(tree).includes('1/50'));assert.ok(text(tree).includes('Selected invitees'));assert.ok(text(tree).includes('✓ Asim Raza'));
 button(tree,'Add mobile number').props.onPress();tree=f.render();assert.ok(text(tree).includes('Asim Raza'));
 const input=nodes(tree).find(n=>n.type==='TextInput');input.props.onChangeText('0499999999');tree=f.render();button(tree,'Add to invitees').props.onPress();tree=f.render();
 assert.equal(f.value().length,2);button(tree,'Remove +61412345678').props.onPress();assert.deepEqual(f.value(),['+61499999999']);
});
test('native contacts errors produce a useful manual-entry message rather than raw SDK diagnostics',async()=>{
 const f=picker({failure:Error('Deprecated getContactsAsync internal diagnostic')});await button(f.render(),'Choose from contacts').props.onPress();
 const message=text(f.render());assert.ok(message.includes('enter a mobile number'));assert.ok(!message.includes('getContactsAsync'));
});
test('notifications cover the screen with the installed RN stylesheet API and remain dismissible',()=>{
 const StyleSheet=installedStyleSheet();assert.equal(StyleSheet.absoluteFillObject,undefined);
 let closed=0;const onSheetLayout=()=>{},requestClose=()=>closed++;
 const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),useEffect:fn=>fn()};
 const Component=load('src/components/NotificationsDrawer.js',{
  react:React,'react-native':{Animated:{View:'AnimatedView'},BackHandler:{addEventListener:()=>({remove(){}})},Pressable:'Pressable',View:'View',StyleSheet},
  'react-native-safe-area-context':{SafeAreaView:'SafeAreaView'},'../business/BusinessNotificationsScreen':'NotificationContent',
  './useMenuDrawerMotion':()=>({translateY:0,requestClose,panHandlers:{},onSheetLayout}),'./DrawerDragZone':'DragZone',
  '../theme':{colors:{},withAlpha:()=> '#889099'},
 }).default;
 assert.equal(Component({visible:false}),null);
 const tree=Component({visible:true,user:{uid:'member'}}),layer=flatten(tree.props.style);
 assert.equal(layer.position,'absolute');for(const edge of ['top','left','right','bottom'])assert.equal(layer[edge],0);
 const sheet=nodes(tree).find(n=>n.type==='AnimatedView');assert.equal(flatten(sheet.props.style).height,'85%');assert.equal(sheet.props.onLayout,onSheetLayout);
 button(tree,'Close notifications').props.onPress();assert.equal(closed,1);
});
