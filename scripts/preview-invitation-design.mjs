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
export function Text({children,style,accessibilityRole}){return React.createElement('span',{style:{boxSizing:'border-box',whiteSpace:'pre-wrap',...css(style)},role:accessibilityRole==='header'?'heading':accessibilityRole,'aria-level':accessibilityRole==='header'?2:undefined},children);}
export function Pressable({children,style,onPress,disabled,accessibilityRole='button',accessibilityLabel,accessibilityState={}}){return React.createElement('div',{role:accessibilityRole,'aria-label':accessibilityLabel,'aria-selected':accessibilityState.selected,'aria-checked':accessibilityState.checked,'aria-expanded':accessibilityState.expanded,'aria-disabled':!!disabled,tabIndex:disabled?-1:0,onClick:disabled?undefined:onPress,onKeyDown:e=>{if(!disabled&&['Enter',' '].includes(e.key))onPress?.(e);},style:{...box,cursor:disabled?'default':'pointer',...css(typeof style==='function'?style({pressed:false}):style)}},children);}
export function Image({source,style}){return React.createElement('img',{src:typeof source==='string'?source:source?.uri,alt:'',style:{objectFit:'contain',...css(style)}});}
export function ScrollView({children,style,contentContainerStyle,horizontal,accessibilityRole,accessibilityLabel}){return React.createElement('div',{role:accessibilityRole,'aria-label':accessibilityLabel,style:{...box,overflowX:horizontal?'auto':'hidden',overflowY:horizontal?'hidden':'auto',...css(style)}},React.createElement('div',{style:{...box,...(horizontal?{flexDirection:'row',minWidth:'100%',width:'max-content'}:{}),...css(contentContainerStyle)}},children));}
export function TextInput({value,onChangeText,accessibilityLabel,style,placeholder}){return React.createElement('input',{'aria-label':accessibilityLabel,value,onChange:e=>onChangeText(e.target.value),placeholder,style:css(style)});}
export function FlatList({data,renderItem,keyExtractor,ListEmptyComponent,ListFooterComponent,style,contentContainerStyle}){return React.createElement(ScrollView,{style,contentContainerStyle},data.length?data.map((item,index)=>React.cloneElement(renderItem({item,index}),{key:keyExtractor(item)})):ListEmptyComponent,ListFooterComponent);}
export function Modal({visible,children}){return visible?React.createElement('div',{style:{position:'fixed',inset:0,height:'100dvh',zIndex:1000,display:'flex',flexDirection:'column'}},children):null;}
export const Platform={OS:'ios'},StyleSheet={create:v=>v,absoluteFill:{position:'absolute',inset:0}};
export const ActivityIndicator=()=>React.createElement('span',{role:'status'},'Loading…');
class Value{constructor(v){this.v=v;}setValue(v){this.v=v;}interpolate({inputRange,outputRange}){return outputRange[0]+(this.v-inputRange[0])/(inputRange[1]-inputRange[0])*(outputRange[1]-outputRange[0]);}}
export const Animated={Value,View,spring:(value,{toValue})=>({start:()=>value.setValue(toValue)})},PanResponder={create:()=>({panHandlers:{}})};`;
const entry=`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {View,Text} from 'react-native';import Navigation from '${route('src/components/MyEventsNavigation.js')}';import Header from '${route('src/components/MemberPageHeader.js')}';import Workspace from '${route('src/invitations/InvitationWorkspaceView.js')}';
const fixtureParams=new URLSearchParams(location.search);const event={...(fixtureParams.has('long')?{title:'A very special community gathering for family, friends and neighbours',hostName:'A host with a longer full name for layout testing'}:{}),id:'synthetic-event',eventTypeDisplay:'Informal get together',hostName:fixtureParams.has('long')?'A host with a longer full name for layout testing':'Test Host',eventDate:'2026-12-20',startTime:'18:00',canManage:true};
const guestRows=[{phone:'+61411110001',displayName:'Preview guest',response:'going',reminderAllowed:true,state:'not-queued'},{phone:'+61411110002',displayName:'Second preview guest',response:'notGoing',reminderAllowed:true,state:'not-queued'}];
function App(){const [selected,setSelected]=useState('organising'),[filter,setFilter]=useState('all'),[scope,setScope]=useState('mine'),[detail,setDetail]=useState(null),[guests,setGuests]=useState(false),[response,setResponse]=useState('going'),[members,setMembers]=useState([]);const screen=new URLSearchParams(location.search).get('screen');
 return React.createElement('div',{style:{width:'100%',minHeight:'100vh',background:'#f3f7f6',fontFamily:'-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif',color:'#192238'}},
 screen==='events'?React.createElement(View,{style:{padding:16,gap:8}},React.createElement(Header,{title:'My Events',subtitle:'Your events, registrations and private guest lists, together.',icon:'calendar-check-outline',tone:'teal'}),React.createElement(Navigation,{selected,registrationOnly:filter==='registration',organisingCount:filter==='registration'?12:131,registrationCount:1,onSelect:setSelected,onFilter:setFilter,onOpenInvitations:()=>location.href='?screen=invitations'})):
 React.createElement(Workspace,{scope,rows:fixtureParams.has('empty')?[]:[{...event,canManage:scope==='mine'}],cursor:null,eventId:detail?event.id:null,detail:detail?{event:{...event,address:{fullAddress:'20 Example Street, Sydney'},eventSubject:'A gathering with friends and family.',notes:'We look forward to seeing you.'},rights:{canManage:true,canRespond:true},response,totals:{going:1,unsure:0,notGoing:1},numbers:guestRows.map(x=>x.phone)}:null,busy:false,error:'',delivery:{total:2,invitations:guestRows},deliveryError:'',guestsOpen:guests,registrationEnabled:false,profile:{role:'superAdmin'},onBack:()=>setDetail(null),onScope:setScope,onOpen:()=>setDetail(true),onGuests:()=>setGuests(true),onCloseGuests:()=>setGuests(false),onRespond:setResponse,selectedMembers:members,onSelectedMembers:setMembers,onInviteMembers:()=>{},onEdit:()=>{},onShare:()=>{window.__shares=(window.__shares||0)+1;},onCopy:()=>{},onVisibility:()=>{},onPublish:()=>{},onDelete:()=>{}}));}
createRoot(document.getElementById('root')).render(React.createElement(App));`;
const virtual={entry,native,invitees:`export const privateEvents={findInvitees:async data=>{window.__lookups=window.__lookups||[];window.__lookups.push(data);return {members:data.source==='previous'?[{name:'Previous Guest',phone:'+61411110001'},...Array.from({length:120},(_,i)=>({name:i===119?'Last Available Member':'Available member '+i,phone:'+614'+String(10000000+i)}))]:data.numbers.includes('+61411110002')?[{name:'Matched Contact',phone:'+61411110002'}]:data.numbers.includes('+61496500001')?[{name:'New Known Guest',phone:'+61496500001'}]:[],sendingEnabled:false,nextCursor:null};}};`,contacts:`export const readInviteeContacts=async()=>({contacts:[{name:'Matched Contact',phone:'+61411110002'},{name:'Unselected Contact',phone:'+61411110003'}]});`,icons:`import React from 'react';const glyphs=${JSON.stringify(glyphs)};export default function Icon({name,size,color,style}){if(!glyphs[name])throw Error('Unknown icon '+name);return React.createElement('span',{'aria-hidden':true,style:{fontFamily:'MaterialCommunityIcons',fontSize:size,lineHeight:1,color,flexShrink:0,...style}},String.fromCodePoint(glyphs[name]));}`};
const plugin={name:'native-presentation-qa',enforce:'pre',resolveId(id,importer){if(importer?.endsWith('HostInvitationOptions.js')&&id==='./client')return '\0design:invitees';if(importer?.endsWith('HostInvitationOptions.js')&&id==='./phoneContacts')return '\0design:contacts';if(id==='/__design_entry.js')return '\0design:entry';if(id==='react-native')return '\0design:native';if(id.startsWith('@expo/vector-icons/'))return '\0design:icons';},load(id){if(id.startsWith('\0design:'))return virtual[id.slice('\0design:'.length)];},async transform(code,id){if(id.replaceAll('\\','/').startsWith(root.replaceAll('\\','/'))&&id.endsWith('.js'))return transformWithEsbuild(code.replace("require('../../assets/logo.png')",JSON.stringify(route('assets/logo.png'))),id,{loader:'jsx',jsx:'transform'});},configureServer(server){server.middlewares.use((req,res,next)=>{if(req.url.split('?')[0]!=='/__design')return next();res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}@font-face{font-family:MaterialCommunityIcons;src:url("'+route('node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf')+'")}</style></head><body><div id="root"></div><script type="module" src="/__design_entry.js"></script></body></html>');});}};
const server=await createServer({root:web,configFile:false,plugins:[plugin],resolve:{alias:{react:req.resolve('react'),'react-dom/client':req.resolve('react-dom/client')},dedupe:['react','react-dom']},server:{host:'127.0.0.1',port:4193,strictPort:true,fs:{allow:[root,web,path.dirname(req.resolve('react'))]}},logLevel:'error'});
let browser;
try{await server.listen();browser=await chromium.launch({channel:'msedge',headless:true});
 for(const width of [320,390,768]){
  const page=await browser.newPage({viewport:{width,height:844}});page.on('pageerror',e=>console.error(e.message));page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
  await page.goto('http://127.0.0.1:4193/__design?screen=events');await page.getByRole('tab',{name:'Events I organise (131)'}).waitFor();await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:path.join(output,'my-events-'+width+'.png'),fullPage:true});
  await page.getByRole('tab',{name:'My registrations (1)'}).click();assert.equal(await page.getByRole('tab',{name:'My registrations (1)'}).getAttribute('aria-selected'),'true');
  await page.getByRole('button',{name:'Invitation-only events I host'}).click();await page.getByRole('heading',{name:'My invitations'}).waitFor();await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(output,'my-invitations-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Manage invitation: Informal get together from Test Host'}).click();await page.getByRole('heading',{name:'Manage invitation'}).waitFor();
  await page.getByRole('radio',{name:'Not going',exact:true}).click();assert.equal(await page.getByRole('radio',{name:'Not going',exact:true}).getAttribute('aria-checked'),'true');
  await page.screenshot({path:path.join(output,'invitation-detail-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Choose opted-in app members',exact:true}).click();
  await page.getByRole('checkbox',{name:'Previous Guest, +61411110001'}).waitFor();
  assert.equal(await page.getByRole('checkbox').count(),121,'The list must show available users before any search, including beyond 100');
  await page.getByRole('textbox',{name:'Search invitation contacts'}).fill('Last Available Member');
  assert.equal(await page.getByRole('checkbox').count(),1);
  await page.getByRole('textbox',{name:'Search invitation contacts'}).fill('');
  assert.equal(await page.getByRole('checkbox').count(),121);
  await page.getByRole('checkbox',{name:'Previous Guest, +61411110001'}).click();
  await page.getByRole('button',{name:'Check contacts',exact:true}).click();
  await page.getByRole('checkbox',{name:'Matched Contact, +61411110002'}).click();
  await page.getByRole('button',{name:'Check selected contacts (1)',exact:true}).click();
  await page.getByRole('checkbox',{name:'Matched Contact, +61411110002'}).click();
  assert.deepEqual(await page.evaluate(()=>window.__lookups.at(-1).numbers),['+61411110002']);
  assert.equal(await page.getByText('Unselected Contact',{exact:true}).count(),0);
  await page.screenshot({path:path.join(output,'opted-in-member-picker-'+width+'.png'),fullPage:false});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const previousLookups=await page.evaluate(()=>window.__lookups.length);
  await page.getByRole('textbox',{name:'Search invitation contacts'}).fill('0411110002');
  assert.equal(await page.getByRole('checkbox').count(),1,'Local number matches a stored international number');
  await page.getByRole('textbox',{name:'Search invitation contacts'}).fill('0496500001');
  assert.equal(await page.evaluate(()=>window.__lookups.length),previousLookups,'Typing alone must not query other accounts');
  await page.getByRole('button',{name:'Check this mobile number',exact:true}).click();
  await page.getByRole('checkbox',{name:'New Known Guest, +61496500001'}).click();
  assert.deepEqual(await page.evaluate(()=>window.__lookups.at(-1).numbers),['+61496500001']);
  await page.screenshot({path:path.join(output,'known-number-match-'+width+'.png'),fullPage:false});
  await page.getByRole('button',{name:'Done · 3 selected',exact:true}).click();
  await page.getByRole('button',{name:'Invite selected members (3)',exact:true}).waitFor();
  await page.getByRole('button',{name:'Generate personal invitation message',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__shares),1);

  await page.getByRole('button',{name:'View guests, 2 of 50'}).click();await page.getByText('Guest list',{exact:true}).waitFor();await page.screenshot({path:path.join(output,'invitation-guests-'+width+'.png'),fullPage:false});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.getByRole('button',{name:'Close guest list',exact:true}).last().click();await page.getByRole('heading',{name:'Manage invitation'}).waitFor();await page.close();
 }
 const extra=await browser.newPage({viewport:{width:320,height:844}});
 await extra.goto('http://127.0.0.1:4193/__design?screen=invitations&long=1');await extra.getByText('A host with a longer full name for layout testing',{exact:true}).waitFor();assert.equal(await extra.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await extra.screenshot({path:path.join(output,'invitation-long-names-320.png'),fullPage:true});
 await extra.goto('http://127.0.0.1:4193/__design?screen=invitations&empty=1');await extra.getByText('Your next gathering starts here',{exact:true}).waitFor();await extra.screenshot({path:path.join(output,'invitation-empty-320.png'),fullPage:true});await extra.close();
 console.log('PASS presentation QA at 320/390/768px: five My Events controls, navigation, invitation cards, RSVP selection, guest tray/dismissal, eligible member multi-select, selected-only contact matching, personal sharing and no horizontal overflow. Screenshots: '+output);
}finally{await browser?.close();await server.close();}
