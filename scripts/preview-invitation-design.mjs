// Visual QA of the actual presentation components using a DOM adapter. This is
// not a native device test; all event/guest data below is synthetic and offline.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),web=path.resolve(root,'../community-events-deployer');
const req=createRequire(path.join(web,'package.json'));
const {createServer,transformWithEsbuild}=await import(pathToFileURL(path.join(web,'node_modules/vite/dist/node/index.js')));
const {chromium}=req('playwright');
const iconsRoot=path.join(root,'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons');
const glyphs=JSON.parse(fs.readFileSync(path.join(iconsRoot,'glyphmaps/MaterialCommunityIcons.json'),'utf8'));
const route=file=>'/@fs/'+path.join(root,file).replaceAll('\\','/');
const output=process.argv[2]||path.join(root,'../outputs/invitation-design');fs.mkdirSync(output,{recursive:true});
const native=`import React,{useEffect,useRef} from 'react';
function css(input){const s=Object.assign({},...([input].flat(Infinity).filter(Boolean))),r={};for(const [k,v] of Object.entries(s)){
 if(k==='paddingHorizontal'){r.paddingLeft=v;r.paddingRight=v;}else if(k==='paddingVertical'){r.paddingTop=v;r.paddingBottom=v;}else if(k==='marginHorizontal'){r.marginLeft=v;r.marginRight=v;}else if(k==='marginVertical'){r.marginTop=v;r.marginBottom=v;}else if(k==='lineHeight')r[k]=v+'px';else if(k==='transform')r.transform=v.map(x=>Object.entries(x).map(([k,v])=>k+'('+v+'px)').join(' ')).join(' ');else if(!k.startsWith('shadow')&&k!=='elevation')r[k]=v;
 }if(s.borderWidth||s.borderTopWidth)r.borderStyle='solid';if(s.shadowColor)r.boxShadow='0 5px 15px '+s.shadowColor+'15';return r;}
const box={display:'flex',flexDirection:'column',flexShrink:0,position:'relative',borderWidth:0,borderStyle:'solid',boxSizing:'border-box',minWidth:0,minHeight:0};
export function View({children,style,onLayout,accessibilityRole,accessibilityLabel,...rest}){const ref=useRef();useEffect(()=>{if(onLayout)onLayout({nativeEvent:{layout:{width:ref.current.getBoundingClientRect().width,height:ref.current.getBoundingClientRect().height}}});},[]);return React.createElement('div',{ref,style:{...box,...css(style)},role:accessibilityRole,'aria-label':accessibilityLabel},children);}
export function Text({children,style,accessibilityRole,accessibilityLabel}){return React.createElement('span',{style:{boxSizing:'border-box',whiteSpace:'pre-wrap',overflowWrap:'anywhere',...css(style)},'aria-label':accessibilityLabel,role:accessibilityRole==='header'?'heading':accessibilityRole,'aria-level':accessibilityRole==='header'?2:undefined},children);}
export function Pressable({children,style,onPress,disabled,accessibilityRole='button',accessibilityLabel,accessibilityState={}}){return React.createElement('div',{role:accessibilityRole,'aria-label':accessibilityLabel,'aria-selected':accessibilityState.selected,'aria-checked':accessibilityState.checked,'aria-expanded':accessibilityState.expanded,'aria-disabled':!!disabled,tabIndex:disabled?-1:0,onClick:disabled?undefined:onPress,onKeyDown:e=>{if(!disabled&&['Enter',' '].includes(e.key))onPress?.(e);},style:{...box,cursor:disabled?'default':'pointer',...css(typeof style==='function'?style({pressed:false}):style)}},children);}
export function Image({source,style}){return React.createElement('img',{src:typeof source==='string'?source:source?.uri,alt:'',style:{objectFit:'contain',...css(style)}});}
export function ScrollView({children,style,contentContainerStyle,horizontal,accessibilityRole,accessibilityLabel}){return React.createElement('div',{role:accessibilityRole,'aria-label':accessibilityLabel,style:{...box,overflowX:horizontal?'auto':'hidden',overflowY:horizontal?'hidden':'auto',...css(style)}},React.createElement('div',{style:{...box,...(horizontal?{flexDirection:'row',minWidth:'100%',width:'max-content'}:{}),...css(contentContainerStyle)}},children));}
export function TextInput({value,onChangeText,accessibilityLabel,style,placeholder,editable=true}){return React.createElement('input',{'aria-label':accessibilityLabel,disabled:!editable,value,onChange:e=>onChangeText(e.target.value),placeholder,style:css(style)});}
export function FlatList({data,renderItem,keyExtractor,ListEmptyComponent,ListFooterComponent,style,contentContainerStyle}){return React.createElement(ScrollView,{style,contentContainerStyle},data.length?data.map((item,index)=>React.cloneElement(renderItem({item,index}),{key:keyExtractor(item)})):ListEmptyComponent,ListFooterComponent);}
export function Modal({visible,children}){return visible?React.createElement('div',{style:{position:'fixed',inset:0,height:'100dvh',zIndex:1000,display:'flex',flexDirection:'column'}},children):null;}
export const Alert={alert:()=>{}},AppState={currentState:'active',addEventListener:()=>({remove:()=>{}})},Share={share:async payload=>{window.__sharedMessage=payload.message;window.__shares=(window.__shares||0)+1;}};
export const Platform={OS:'ios'},StyleSheet={create:v=>v,absoluteFill:{position:'absolute',inset:0}};
export const ActivityIndicator=()=>React.createElement('span',{role:'status'},'Loading…');
class Value{constructor(v){this.v=v;}setValue(v){this.v=v;}interpolate({inputRange,outputRange}){return outputRange[0]+(this.v-inputRange[0])/(inputRange[1]-inputRange[0])*(outputRange[1]-outputRange[0]);}}
export const Animated={Value,View,spring:(value,{toValue})=>({start:()=>value.setValue(toValue)})},PanResponder={create:()=>({panHandlers:{}})};`;
const entry=`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {View,Text} from 'react-native';import Navigation from '${route('src/components/MyEventsNavigation.js')}';import Header from '${route('src/components/MemberPageHeader.js')}';import Workspace from '${route('src/invitations/PrivateEventsScreen.js')}';import WebWorkspace from '/@fs/${path.join(web,'src/invitations/PrivateEventsWorkspace.jsx').replaceAll('\\','/')}';
import NativeLimits from '${route('src/invitations/WhatsAppMessagingSettings.js')}';import WebLimits from '/@fs/${path.join(web,'src/invitations/WhatsAppMessagingSettings.jsx').replaceAll('\\','/')}';
const fixtureParams=new URLSearchParams(location.search);const event={...(fixtureParams.has('long')?{title:'A very special community gathering for family, friends and neighbours',hostName:'A host with a longer full name for layout testing'}:{}),id:'synthetic-event',eventTypeDisplay:'Informal get together',hostName:fixtureParams.has('long')?'A host with a longer full name for layout testing':'Test Host',eventDate:'2026-12-20',startTime:'18:00',canManage:true};
const guestRows=[{phone:'+61411110001',displayName:'Preview guest',response:'going',reminderAllowed:true,state:'not-queued'},{phone:'+61411110002',displayName:'Second preview guest',response:'notGoing',reminderAllowed:true,state:'not-queued'}];
function App(){const [selected,setSelected]=useState('organising'),[filter,setFilter]=useState('all'),[scope,setScope]=useState('mine'),[detail,setDetail]=useState(null),[guests,setGuests]=useState(false),[response,setResponse]=useState('going'),[members,setMembers]=useState([]);const screen=new URLSearchParams(location.search).get('screen');
 return React.createElement('div',{style:{width:'100%',minHeight:'100vh',background:'#f3f7f6',fontFamily:'-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif',color:'#192238'}},
 screen==='limits-native'?React.createElement(NativeLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='limits-web'?React.createElement(WebLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='web'?React.createElement(WebWorkspace,{user:{uid:'synthetic-host'},profile:{role:'user'},initialScope:'manage',initialEventId:'synthetic-event'}):screen==='events'?React.createElement(View,{style:{padding:16,gap:8}},React.createElement(Header,{title:'My Events',subtitle:'Your events, registrations and private guest lists, together.',icon:'calendar-check-outline',tone:'teal'}),React.createElement(Navigation,{selected,registrationOnly:filter==='registration',organisingCount:filter==='registration'?12:131,registrationCount:1,onSelect:setSelected,onFilter:setFilter,onOpenInvitations:()=>location.href='?screen=invitations'})):
 React.createElement(Workspace,{initialScope:fixtureParams.has('admin')?'management':'mine',profile:{role:'superAdmin'},onBack:()=>{window.__returnedToAdmin=true;},onEdit:()=>{},onPublished:()=>{}}));}
createRoot(document.getElementById('root')).render(React.createElement(App));`;
const virtual={entry,native,limitsApi:`const defaults={dailyMessageLimit:500,dailySpendLimitMinor:2000,revision:0,messagesUsed:3,reservedSpendMinor:60,sendingEnabled:false,paused:false};export const messagingAdmin={get:async()=>{window.__limitReads=(window.__limitReads||0)+1;if(window.__loadLimitsFailure??new URLSearchParams(location.search).has('load-error'))throw {code:'functions/unavailable'};return window.__savedLimits||defaults;},save:async value=>{window.__limitSaves=[...(window.__limitSaves||[]),value];if(window.__saveLimitsFailure)throw {code:'functions/unavailable'};if(window.__conflictLimits)throw {code:'functions/aborted'};return window.__savedLimits={...defaults,...value,revision:value.expectedRevision+1,paused:value.dailyMessageLimit===0||value.dailySpendLimitMinor===0};}};`,diagnostics:`export const recordNonFatalError=(error,context)=>{window.__diagnostics=[...(window.__diagnostics||[]),{error,context}];};`,form:`export default function Form(){return null;}`,cities:`export const classifyMetroArea=()=>null;`,review:`import React from 'react';export default function Review({onShare}){return React.createElement('button',{onClick:onShare},'Share invitation personally');}`,safe:`import React from 'react';import {View} from 'react-native';export const SafeAreaProvider=View,SafeAreaView=View;`,registration:`export const firebaseRegistration=()=>({invitations:async()=>({events:[]})});`,clipboard:`export const setStringAsync=async text=>{if(window.__clipboardDenied)return false;window.__copied=text;window.__copies=(window.__copies||0)+1;return true;};`,invitees:`
const event=()=>({id:'synthetic-event',eventTypeDisplay:'Informal get together',hostName:new URLSearchParams(location.search).has('long')?'A host with a longer full name for layout testing':'Test Host',eventDate:'2026-12-20',startTime:'18:00',canManage:true,revision:1,address:{fullAddress:'20 Example Street, Sydney'},eventSubject:'A gathering with friends and family.',notes:'We look forward to seeing you.'});
const second=()=>({...event(),id:'synthetic-second',eventTypeDisplay:'Community dinner'});
let response='going';
export const PRIVATE_REGISTRATION_EVENTS_ENABLED=false;export const privateEvents={list:async scope=>({events:new URLSearchParams(location.search).has('empty')?[]:scope==='invited'?[event(),{...event(),id:'synthetic-received',eventTypeDisplay:'Invitation from a friend',hostName:'Another host',canManage:false}]:[event(),second()],nextCursor:null}),get:async id=>({event:id==='synthetic-second'?second():id==='synthetic-received'?{...event(),id,eventTypeDisplay:'Invitation from a friend',hostName:'Another host',canManage:false}:event(),rights:{canManage:id!=='synthetic-received',canRespond:true},response,totals:{going:1,unsure:0,notGoing:1},numbers:['+61411110001','+61411110002']}),status:async()=>({total:2,invitations:[{phone:'+61411110001',displayName:'Preview guest',response:'going',reminderAllowed:true,state:'not-queued'},{phone:'+61411110002',displayName:'Second preview guest',response:'notGoing',reminderAllowed:true,state:'not-queued'}]}),invitationLink:async id=>{if(window.__holdLinkFor===id)await new Promise(resolve=>{window.__releaseLink=resolve;});window.__linkRequests=(window.__linkRequests||0)+1;if(window.__linkFailure??new URLSearchParams(location.search).has('link-fails'))throw Object.assign(Error('Synthetic unavailable event'),{code:'functions/not-found'});return {url:'https://communityconnect.siza.com.au/app?invite=s.'+(id==='synthetic-second'?'b':'a').repeat(64)};},respond:async(id,value)=>{response=value},findInvitees:async data=>{window.__lookups=window.__lookups||[];window.__lookups.push(data);return {members:data.numbers.includes('+61411110002')?[{name:'Matched Contact',phone:'+61411110002'}]:[],sendingEnabled:false,nextCursor:null};},inviteMembers:async()=>({selected:1,sendingEnabled:false,queued:0}),change:async()=>({})};
`,contacts:`export const readInviteeContacts=async()=>({contacts:[{name:'Matched Contact',phone:'+61411110002'},{name:'Personal Contact',phone:'+61411110003'}]});`,icons:`import React from 'react';const glyphs=${JSON.stringify(glyphs)};export default function Icon({name,size,color,style}){if(!glyphs[name])throw Error('Unknown icon '+name);return React.createElement('span',{'aria-hidden':true,style:{fontFamily:'MaterialCommunityIcons',fontSize:size,lineHeight:1,color,flexShrink:0,...style}},String.fromCodePoint(glyphs[name]));}`};
const plugin={name:'native-presentation-qa',enforce:'pre',resolveId(id,importer){if(importer?.endsWith('WhatsAppMessagingSettings.js')&&id==='./messagingAdmin'||importer?.endsWith('WhatsAppMessagingSettings.jsx')&&id==='./messagingAdmin.mjs')return '\0design:limitsApi';if(importer?.endsWith('PrivateEventsScreen.js')&&id==='../services/diagnostics')return '\0design:diagnostics';if(importer?.endsWith('PrivateEventsWorkspace.jsx')){if(id==='./client.mjs')return '\0design:invitees';if(id==='../components/EventForm')return '\0design:form';if(id==='./ContactInvitationReview')return '\0design:review';if(id==='../utils/cities')return '\0design:cities';}if(id==='react-native-safe-area-context')return '\0design:safe';if(id==='expo-clipboard')return '\0design:clipboard';if(importer?.endsWith('PrivateEventsScreen.js')&&id==='../registration/firebaseRegistration')return '\0design:registration';if(importer?.endsWith('PrivateEventsScreen.js')&&id==='./client')return '\0design:invitees';if(importer?.endsWith('HostInvitationOptions.js')&&id==='./client')return '\0design:invitees';if(importer?.endsWith('HostInvitationOptions.js')&&id==='./phoneContacts')return '\0design:contacts';if(id==='/__design_entry.js')return '\0design:entry';if(id==='react-native')return '\0design:native';if(id.startsWith('@expo/vector-icons/'))return '\0design:icons';},load(id){if(id.startsWith('\0design:'))return virtual[id.slice('\0design:'.length)];},async transform(code,id){if(id.endsWith('.jsx'))return transformWithEsbuild(code,id,{loader:'jsx',jsx:'automatic'});if(id.replaceAll('\\','/').startsWith(root.replaceAll('\\','/'))&&id.endsWith('.js'))return transformWithEsbuild(code.replace("require('../../assets/logo.png')",JSON.stringify(route('assets/logo.png'))),id,{loader:'jsx',jsx:'transform'});},configureServer(server){server.middlewares.use((req,res,next)=>{if(req.url.split('?')[0]!=='/__design')return next();res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}@font-face{font-family:MaterialCommunityIcons;src:url("'+route('node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf')+'")}</style></head><body><div id="root"></div><script type="module" src="/__design_entry.js"></script></body></html>');});}};
const server=await createServer({root:web,configFile:false,plugins:[plugin],resolve:{alias:{'react/jsx-runtime':req.resolve('react/jsx-runtime'),react:req.resolve('react'),'react-dom/client':req.resolve('react-dom/client')},dedupe:['react','react-dom']},server:{host:'127.0.0.1',port:4193,strictPort:true,fs:{allow:[root,web,path.dirname(req.resolve('react'))]}},logLevel:'error'});
let browser;
try{await server.listen();browser=await chromium.launch({channel:'msedge',headless:true});
 for(const width of [320,390,768]){
  const page=await browser.newPage({viewport:{width,height:844}});page.on('pageerror',e=>console.error(e.message));page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
  page.setDefaultTimeout(60000);await page.goto('http://127.0.0.1:4193/__design?screen=events',{waitUntil:'domcontentloaded'});await page.getByRole('tab',{name:'Events I organise (131)'}).waitFor();await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:path.join(output,'my-events-'+width+'.png'),fullPage:true});
  await page.getByRole('tab',{name:'My registrations (1)'}).click();assert.equal(await page.getByRole('tab',{name:'My registrations (1)'}).getAttribute('aria-selected'),'true');
  await page.getByRole('button',{name:'Invitation-only events I host'}).click();await page.getByRole('heading',{name:'My invitations'}).waitFor();await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(output,'my-invitations-'+width+'.png'),fullPage:true});
  assert.equal(await page.getByRole('tab').count(),2,'Only Invited and Hosting tabs, including for admins');
  await page.getByRole('tab',{name:'Invited',exact:true}).click();await page.getByText('Invitation from a friend',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:/Manage invitation:/}).count(),0,'Self-hosted events are excluded from Invited');
  await page.getByRole('button',{name:/View invitation: Invitation from a friend/}).click();await page.getByRole('radio',{name:'Not going',exact:true}).click();
  await page.getByRole('button',{name:'Back to invitations',exact:true}).click();await page.getByRole('tab',{name:'Hosting',exact:true}).click();
  await page.getByRole('button',{name:/Manage invitation: Community dinner/}).click();await page.getByRole('heading',{name:'Manage invitations',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Choose event to manage',exact:true}).count(),0);
  assert.equal(await page.getByRole('tab',{name:'Hosting',exact:true}).getAttribute('aria-selected'),'true');
  await page.getByRole('button',{name:'Back to hosted events',exact:true}).click();
  await page.getByRole('button',{name:/Manage invitation: Informal get together/}).click();
  await page.getByRole('button',{name:'Choose guests from phone contacts',exact:true}).waitFor();
  assert.equal(await page.getByText('Event details',{exact:true}).count(),0,'Card opens invitation controls directly');
  await page.getByRole('button',{name:'Choose guests from phone contacts',exact:true}).click();
  await page.getByRole('checkbox',{name:'Matched Contact, +61411110002',exact:true}).click();
  await page.getByRole('checkbox',{name:'Personal Contact, +61411110003',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__lookups?.length||0),0,'Contact selection and search do not query account data');
  await page.getByRole('textbox',{name:'Search phone contacts'}).fill('0411110002');
  assert.equal(await page.getByRole('checkbox').count(),1);
  await page.getByRole('textbox',{name:'Search phone contacts'}).fill('');
  await page.getByRole('button',{name:'Check selected guests (2)',exact:true}).click();
  await page.getByText('Ready for automated invitation (1)',{exact:true}).waitFor();
  await page.getByText('Send personally (1)',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__lookups.at(-1).numbers),['+61411110002','+61411110003']);
  await page.screenshot({path:path.join(output,'contact-permission-review-'+width+'.png'),fullPage:false});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'Use this guest selection',exact:true}).click();
  await page.getByRole('button',{name:'Send eligible invitations (1)',exact:true}).waitFor();
  await page.getByRole('button',{name:'Generate personal invitation message',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__shares),1);const sharedMessage=await page.evaluate(()=>window.__sharedMessage);assert.ok(sharedMessage.startsWith('*You'));for(const label of ['*Event:*','*Host:*','*Date:*','*Time:*','*Open your invitation:*'])assert.ok(sharedMessage.includes(label));assert.match(sharedMessage,/\nhttps:\/\//);
  await page.screenshot({path:path.join(output,'invitation-detail-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'View guests, 2 of 50'}).click();await page.getByText('Guest list',{exact:true}).waitFor();await page.screenshot({path:path.join(output,'invitation-guests-'+width+'.png'),fullPage:false});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.getByRole('button',{name:'Close guest list',exact:true}).last().click();await page.getByRole('heading',{name:'Manage invitations',exact:true}).waitFor();await page.close();
 }

 for(const screen of ['invitations','web']){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.on('pageerror',e=>console.error(screen+': '+e.message));
  page.on('response',response=>{if(response.status()>=400&&!response.url().endsWith('favicon.ico'))console.error(screen+': '+response.status()+' '+response.url());});
  const open=async suffix=>{await page.goto('http://127.0.0.1:4193/__design?screen='+screen+suffix);if(screen==='invitations')await page.getByRole('button',{name:/Manage invitation: Informal get together/}).click();};
  await open('');
  const copy=page.getByRole('button',{name:'Copy invitation link',exact:true});
  if(screen==='web')await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text;}}}));
  try{await copy.click({timeout:10000});}catch(error){console.error(screen+' page: '+await page.locator('body').innerText());throw error;}await page.getByText('Invitation link copied.',{exact:true}).waitFor();assert.match(await page.evaluate(()=>window.__copied),/invite=s\.a{64}$/);
  if(screen==='invitations')await page.evaluate(()=>{window.__clipboardDenied=true;});
  else await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Denied');}}}));
  await copy.click();await page.getByText(/Automatic copying is unavailable/).waitFor();
  if(screen==='web')assert.match(await page.getByRole('textbox',{name:'Invitation link',exact:true}).inputValue(),/invite=s\.a{64}$/);
  else assert.match(await page.getByLabel('Invitation link',{exact:true}).textContent(),/invite=s\.a{64}$/);
  await open('&link-fails=1');
  await page.getByText(/This invitation is unavailable/).waitFor();
  assert.equal(await copy.getAttribute(screen==='limits-native'?React.createElement(NativeLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='limits-web'?React.createElement(WebLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='web'?'disabled':'aria-disabled'),screen==='limits-native'?React.createElement(NativeLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='limits-web'?React.createElement(WebLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='web'?'':'true');
  await page.evaluate(()=>{window.__linkFailure=false;});await page.getByRole('button',{name:'Retry invitation link',exact:true}).click();
  if(screen==='web')await page.getByRole('textbox',{name:'Invitation link',exact:true}).waitFor();else await page.getByLabel('Invitation link',{exact:true}).waitFor();
  assert.equal(await page.getByText(/This invitation is unavailable/).count(),0);
  assert.ok(await page.evaluate(()=>window.__linkRequests>=2));
  if(screen==='invitations')assert.ok(await page.evaluate(()=>window.__diagnostics?.some(row=>row.context.operation==='prepare_invitation_link'&&!JSON.stringify(row).includes('https://'))));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:path.join(output,screen+'-copy-fallback-390.png'),fullPage:true});
  await page.getByRole('button',{name:'Back to hosted events',exact:true}).click();
  await page.evaluate(()=>{window.__holdLinkFor='synthetic-event';});
  await page.getByRole('button',{name:/Manage invitation: Informal get together/}).click();
  await page.waitForFunction(()=>typeof window.__releaseLink==='function');
  await page.getByRole('button',{name:'Back to hosted events',exact:true}).click();
  await page.getByRole('button',{name:/Manage invitation: Community dinner/}).click();
  const field=screen==='limits-native'?React.createElement(NativeLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='limits-web'?React.createElement(WebLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='web'?page.getByRole('textbox',{name:'Invitation link',exact:true}):page.getByLabel('Invitation link',{exact:true});
  await field.waitFor();
  await page.evaluate(async()=>{window.__releaseLink();await new Promise(resolve=>setTimeout(resolve,0));});
  assert.match(screen==='limits-native'?React.createElement(NativeLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='limits-web'?React.createElement(WebLimits,{user:{uid:'synthetic-owner'},profile:{role:fixtureParams.has('regular')?'admin':'superAdmin'}}):screen==='web'?await field.inputValue():await field.textContent(),/invite=s\.b{64}$/,screen+' ignores a stale link response after changing events');
  await page.close();
 }

 for(const screen of ['limits-native','limits-web']){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.on('pageerror',error=>{throw error;});
  const open=async suffix=>{await page.goto('http://127.0.0.1:4193/__design?screen='+screen+suffix);};
  await open('');
  const messages=page.getByRole('textbox',{name:'Daily message limit',exact:true}),spend=page.getByRole('textbox',{name:'Daily spending limit (AUD)',exact:true});
  await page.getByText('Sending not active yet',{exact:true}).waitFor();
  assert.equal(await messages.inputValue(),'500');assert.equal(await spend.inputValue(),'20.00');
  await messages.fill('750');await spend.fill('25.50');await page.getByRole('button',{name:'Save daily limits',exact:true}).click();
  await page.getByText(/Daily WhatsApp limits saved/).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__limitSaves[0]),{dailyMessageLimit:750,dailySpendLimitMinor:2550,expectedRevision:0});
  await page.evaluate(()=>{window.__saveLimitsFailure=true;});await spend.fill('22.29');await page.getByRole('button',{name:'Save daily limits',exact:true}).click();
  await page.getByText(/WhatsApp limits could not be confirmed/).waitFor();assert.equal(await spend.inputValue(),'22.29');
  await page.evaluate(()=>{window.__saveLimitsFailure=false;window.__conflictLimits=true;});await page.getByRole('button',{name:'Save daily limits',exact:true}).click();
  await page.getByText(/Another admin changed these limits/).waitFor();assert.equal(await spend.inputValue(),'22.29');
  await page.getByRole('button',{name:'Reload current limits',exact:true}).click();await page.getByText('Sending not active yet',{exact:true}).waitFor();assert.equal(await spend.inputValue(),'25.50');
  await page.evaluate(()=>{window.__conflictLimits=false;});await messages.fill('0');await page.getByRole('button',{name:'Save daily limits',exact:true}).click();await page.getByText('Sending paused',{exact:true}).waitFor();
  for(const width of [320,390,768]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(output,screen+'-'+width+'.png'),fullPage:true});}
  await open('&load-error=1');await page.getByText(/WhatsApp limits could not be confirmed/).waitFor();
  assert.equal(screen==='limits-web'?await page.getByRole('button',{name:'Save daily limits',exact:true}).isDisabled():await page.getByRole('button',{name:'Save daily limits',exact:true}).getAttribute('aria-disabled')==='true',true);
  await page.evaluate(()=>{window.__loadLimitsFailure=false;});await page.getByRole('button',{name:'Reload current limits',exact:true}).click();await page.getByText('Sending not active yet',{exact:true}).waitFor();
  await open('&regular=1');await page.getByText(/Only Super Admins can manage/).waitFor();assert.equal(await page.evaluate(()=>window.__limitReads||0),0);assert.equal(await page.getByRole('button',{name:'Save daily limits',exact:true}).count(),0);await page.close();
 }
 const review=await browser.newPage({viewport:{width:390,height:844}});await review.goto('http://127.0.0.1:4193/__design?screen=invitations&admin=1');await review.getByRole('heading',{name:'Private event review',exact:true}).waitFor();assert.equal(await review.getByRole('tab').count(),0);await review.getByRole('button',{name:/Review event: Informal get together/}).click();await review.getByText('Event details',{exact:true}).waitFor();assert.equal(await review.getByRole('button',{name:'Choose guests from phone contacts',exact:true}).count(),0);await review.getByRole('button',{name:'Back to private event review',exact:true}).click();await review.getByRole('button',{name:'Back to Admin',exact:true}).click();assert.equal(await review.evaluate(()=>window.__returnedToAdmin),true);await review.close();
 const extra=await browser.newPage({viewport:{width:320,height:844}});
 await extra.goto('http://127.0.0.1:4193/__design?screen=invitations&long=1');await extra.getByText('A host with a longer full name for layout testing',{exact:true}).first().waitFor();assert.equal(await extra.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await extra.screenshot({path:path.join(output,'invitation-long-names-320.png'),fullPage:true});
 await extra.goto('http://127.0.0.1:4193/__design?screen=invitations&empty=1');await extra.getByText('Your next gathering starts here',{exact:true}).waitFor();await extra.screenshot({path:path.join(output,'invitation-empty-320.png'),fullPage:true});await extra.close();
 console.log('PASS presentation QA at 320/390/768px: five My Events controls, navigation, invitation cards, RSVP selection, guest tray/dismissal, contact-first multi-select, two-group consent review, two personal tabs, separate admin review, received-only filtering, card management and back navigation and personal sharing, clipboard success/denial, visible unavailable errors, retry recovery, stale-link isolation WhatsApp limit defaults, exact cents, save failures, conflicts, retry, role checks and no horizontal overflow. Screenshots: '+output);
}finally{await browser?.close();await server.close();}
