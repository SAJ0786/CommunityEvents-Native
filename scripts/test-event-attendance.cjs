const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const { createAttendanceHandlers } = require('../backend/functions-events/event-attendance');
class HttpsError extends Error { constructor(code,message) { super(message); this.code=code; } }
function fixture(options = {}) {
  const data = new Map();
  let serial = Promise.resolve();
  const ref = key => ({ key, doc:id=>ref(key+'/'+id), collection:id=>ref(key+'/'+id),
    limit:limit=>({get:async()=>({docs:[...data.keys()].filter(k=>k.startsWith(key+'/')&&k.split('/').length===key.split('/').length+1).slice(0,limit).map(k=>({...snap(ref(k)),ref:ref(k)}))})}) });
  const snap = doc=>({exists:data.has(doc.key),data:()=>data.get(doc.key)});
  const db={collection:ref,runTransaction:work=>{
    const run=serial.then(async()=>{
      let writing=false; const changes=[];
      const result=await work({get:async doc=>{assert.equal(writing,false,'all transaction reads precede writes');return snap(doc);},
        set:(doc,value)=>{writing=true;changes.push(()=>data.set(doc.key,value));},delete:doc=>{writing=true;changes.push(()=>data.delete(doc.key));}});
      changes.forEach(change=>change());return result;
    }); serial=run.catch(()=>{});return run;
  }};
  data.set('events/e',{status:'active',createdByUserId:'host',metroArea:'sydney'});
  data.set('registrationEvents/e',{status:'approved',ownerUid:'host',city:'sydney'});
  for(const [uid,profile] of Object.entries({host:{role:'user'},user:{role:'user'},admin:{role:'admin',adminCity:'sydney'},other:{role:'admin',adminCity:'melbourne'},super:{role:'superAdmin'}}))data.set('users/'+uid,profile);
  const api=createAttendanceHandlers({db,HttpsError,enabled:()=>true,...options});
  const request=(uid,values={})=>({auth:{uid,token:{firebase:{sign_in_provider:uid.startsWith('guest')?'anonymous':'phone'}}},data:{kind:'ordinary',eventId:'e',...values}});
  const set=(uid,response,expectedRevision=0,extra={})=>api.setEventAttendance(request(uid,{response,expectedRevision,requestId:`request-${uid}-${expectedRevision}`, ...extra}));
  return {data,db,api,request,set};
}
test('guests need no profile; concurrent responses, changes, retries and clears count exactly once',async()=>{
  const f=fixture();
  await Promise.all(Array.from({length:80},(_,i)=>f.set('guest'+i,'going')));
  assert.equal(f.data.get('eventAttendanceTotals/ordinary:e').going,80);
  assert.equal([...f.data.keys()].filter(key=>key.startsWith('users/guest')).length,0);
  await f.set('guest0','going'); // same operation retry
  await f.set('guest0','unsure',1);
  await f.set('guest0','unsure',1); // same operation retry
  await assert.rejects(f.set('guest0','notGoing',1,{requestId:'stale'}),{code:'aborted'});
  await f.set('guest0',null,2);
  assert.deepEqual((({going,unsure,notGoing})=>({going,unsure,notGoing}))(f.data.get('eventAttendanceTotals/ordinary:e')),{going:79,unsure:0,notGoing:0});
  assert.equal(f.data.get('eventAttendanceMembers/guest0/responses/ordinary:e').revision,3);
});
test('only owner and scoped admins get totals, client-supplied roles and UIDs are ignored',async()=>{
  const f=fixture();await f.set('guest1','going');
  for(const uid of ['guest1','user','other']) {
    const result=await f.api.getEventAttendance(f.request(uid,{role:'superAdmin',uid:'host'}));
    assert.equal(result.totals,null);assert.equal(result.canViewTotals,false);
  }
  for(const uid of ['host','admin','super']) assert.equal((await f.api.getEventAttendance(f.request(uid))).totals.going,1);
  assert.equal((await f.api.getEventAttendance(f.request('guest1'))).response,'going');
  assert.equal((await f.api.getEventAttendance(f.request('user'))).response,null);
});
test('hidden events remain owner-only even for super admins; unavailable events reject responses',async()=>{
  const f=fixture();f.data.get('events/e').hidden=true;
  for(const uid of ['guest1','user','admin','super'])await assert.rejects(f.api.getEventAttendance(f.request(uid)),{code:'not-found'});
  assert.equal((await f.api.getEventAttendance(f.request('host'))).canRespond,false);
  await assert.rejects(f.set('host','going'),{code:'failed-precondition'});
  f.data.get('events/e').hidden=false;
  for(const status of ['pending','inactive','cancelled','archived','deleted']){
    f.data.get('events/e').status=status;
    await assert.rejects(f.set('guest1','going'));
  }
  f.data.get('events/e').status='active';f.data.get('events/e').deletedAt='now';
  await assert.rejects(f.set('guest1','going'),{code:'failed-precondition'});
  f.data.get('registrationEvents/e').status='pending';
  await assert.rejects(f.set('guest1','going',0,{kind:'registration'}),{code:'not-found'});
  f.data.get('registrationEvents/e').status='cancelled';
  await assert.rejects(f.set('guest1','going',0,{kind:'registration'}),{code:'failed-precondition'});
});
test('registration intent never creates a booking and does not mix ordinary/series occurrences',async()=>{
  const f=fixture();await f.set('guest1','going');
  await f.set('guest1','notGoing',0,{kind:'registration'});
  f.data.set('events/second',{...f.data.get('events/e'),seriesId:'same'});
  await f.set('guest1','unsure',0,{eventId:'second'});
  assert.equal(f.data.get('eventAttendanceTotals/ordinary:e').going,1);
  assert.equal(f.data.get('eventAttendanceTotals/registration:e').notGoing,1);
  assert.equal(f.data.get('eventAttendanceTotals/ordinary:second').unsure,1);
  assert.equal([...f.data.keys()].some(key=>key.startsWith('registrations/')),false);
});
test('validation, active-account and release gates reject forged writes',async()=>{
  const f=fixture();
  for(const values of [{eventId:'../bad'},{kind:'bad'},{response:'maybe'},{expectedRevision:-1},{requestId:''}]) await assert.rejects(f.set('guest1','going',0,values),{code:'invalid-argument'});
  await assert.rejects(f.api.getEventAttendance({data:{kind:'ordinary',eventId:'e'}}),{code:'unauthenticated'});
  f.data.get('users/user').isActive=false;await assert.rejects(f.set('user','going'),{code:'permission-denied'});
  const disabled=createAttendanceHandlers({db:f.db,HttpsError});
  await assert.rejects(disabled.getEventAttendance(f.request('guest1')),{code:'failed-precondition'});
});
function component(file,state) {
 let index=0;const hooks=[];
 const exports={};const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),useEffect:()=>{},
  useRef:initial=>{const i=index++;return hooks[i]||(hooks[i]={current:initial||{getBoundingClientRect:()=>({left:300,bottom:140}),focus:()=>{},measureInWindow:callback=>callback(300,90,44,40)}});},
  useState:initial=>{const i=index++;if(!(i in hooks))hooks[i]=initial;return[hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;}];}};
 const code=babel.transformSync(fs.readFileSync(file,'utf8'),{configFile:false,babelrc:false,plugins:[require.resolve('@babel/plugin-transform-react-jsx'),require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;
 vm.runInNewContext(code,{exports,document:{body:{}},window:{innerWidth:390,innerHeight:844},require:name=>{
  if(name==='react')return React;
  if(name==='react-native')return {Pressable:'button',Text:'text',View:'div',Modal:'Modal',ScrollView:'ScrollView',ActivityIndicator:'Spinner',useWindowDimensions:()=>({width:390,height:844}),StyleSheet:{create:value=>value}};
  if(name==='react-dom')return {createPortal:node=>node};
  if(name==='@expo/vector-icons/MaterialCommunityIcons')return {__esModule:true,default:'NativeIcon'};
  if(name==='lucide-react')return Object.fromEntries(['ThumbsUp','CircleHelp','ThumbsDown','CircleX','Check','CircleAlert'].map(name=>[name,name]));
  if(name.includes('useEventAttendance'))return {__esModule:true,default:()=>state};
  if(name.includes('attendanceService'))return {ATTENDANCE_ENABLED:true};
  if(name.includes('attendanceModel'))return load(path.join(__dirname,'../src/attendance/attendanceModel.js'));
  if(name.includes('CompactSelect'))return {__esModule:true,default:'CompactSelect'};
  if(name.endsWith('.css'))return {};
  if(name.endsWith('/theme'))return {colors:{},radius:{},spacing:{},typography:{}};
  throw Error('Unexpected import '+name);
 }});return props=>{index=0;return exports.default(props);};
}
function nodes(node) {return Array.isArray(node)?node.flatMap(nodes):node&&node.props?(node.type==='Modal'&&!node.props.visible?[]:[node,...nodes(node.props.children)]):[];}
test('guest native and web controls preserve card state, show choice icons, and expose server totals only',async()=>{
 const files=[path.join(__dirname,'../src/components/EventAttendance.js'),path.join(__dirname,'../../community-events-deployer/src/components/EventAttendance.jsx')];
 for(const file of files){
  const choices=[];const state={loading:false,response:null,busy:false,detail:null,respond:async value=>choices.push(value),refresh:()=>{},reload:()=>{}};
  const Card=component(file,state);const event={id:'e',registrationOnly:true,status:'approved'};
  let tree=Card({event});let all=nodes(tree);
  const select=all.find(node=>(node.props['aria-label']||node.props.accessibilityLabel||'').startsWith('Your attendance response:'));assert.equal(select.props.disabled,false);
  if(file.endsWith('.js'))assert.equal(tree.props.style.position,'absolute','native control cannot add collapsed card height');
  else assert.match(tree.props.className,/--docked/);
  let stopped=false;
  (select.props.onPress||select.props.onClick)({stopPropagation:()=>stopped=true});
  tree=Card({event});
  const going=nodes(tree).find(node=>node.props.accessibilityLabel==='Going'||node.props.role==='menuitemradio'&&JSON.stringify(node.props.children).includes('Going'));
  assert.ok(going);(going.props.onPress||going.props.onClick)({stopPropagation:()=>stopped=true});
  await Promise.resolve();await Promise.resolve();
  assert.equal(stopped,true);assert.deepEqual(choices,['going']);
  state.response='going';tree=Card({event,expanded:true});assert.match(JSON.stringify(tree),/Your response/);assert.match(JSON.stringify(tree),/Complete event registration/);
  assert.equal(nodes(tree).some(node=>/responses$/.test(node.props['aria-label']||node.props.accessibilityLabel||'')),false);
  state.detail={result:{canRespond:true,totals:{going:12,unsure:3,notGoing:2}}};
  tree=Card({event,expanded:true});assert.equal(nodes(tree).filter(node=>/responses$/.test(node.props['aria-label']||node.props.accessibilityLabel||'')).length,3);
  assert.match(JSON.stringify(tree),/12/);
  tree=Card({event:{...event,status:'cancelled'},expanded:true});assert.equal(nodes(tree).find(node=>(node.props['aria-label']||node.props.accessibilityLabel||'').startsWith('Your attendance response:')).props.disabled,true);
 }
});
test('account cleanup is retry-safe, leaves other users counted, and clears removed events',async()=>{
  const f=fixture();await f.set('guest1','going');await f.set('guest2','notGoing');
  await f.api.removeAccount('guest1');await f.api.removeAccount('guest1');
  assert.equal(f.data.get('eventAttendanceTotals/ordinary:e').going,0);
  assert.equal(f.data.get('eventAttendanceTotals/ordinary:e').notGoing,1);
  f.data.delete('events/e');await f.set('guest2',null,1);
  assert.equal(f.data.get('eventAttendanceTotals/ordinary:e').notGoing,0);
});
function load(file) {
 const exports={};const code=babel.transformSync(fs.readFileSync(file,'utf8'),{configFile:false,babelrc:false,plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;
 vm.runInNewContext(code,{exports,require:name=>load(path.resolve(path.dirname(file),name+'.js'))});return exports;
}
test('shared client uses one listener, guards sessions and revisions, and retries failed watches',async()=>{
 const {createAttendanceStore}=load(path.join(__dirname,'../src/attendance/attendanceStore.js'));
 let uid='guest1',watches=0,stops=0,reads=0,next,error;
 const store=createAttendanceStore({currentUid:()=>uid,watchOwn:(_uid,n,e)=>{watches++;next=n;error=e;return()=>stops++;},read:async()=>{reads++;return{response:'going',revision:2,totals:null};},write:async()=>({response:'unsure',revision:3}),requestId:()=> 'request'});
 const stop1=store.subscribe(uid,()=>{}),stop2=store.subscribe(uid,()=>{});
 assert.equal(watches,1);assert.equal(reads,0);
 next({});await store.details(uid,{id:'e'});assert.equal(reads,1);
 next({'ordinary:e':{response:null,revision:1}});
 assert.equal(store.snapshot(uid).responses['ordinary:e'].response,'going');
 await store.respond(uid,{id:'e'},'unsure');assert.equal(store.snapshot(uid).responses['ordinary:e'].response,'unsure');
 error();await assert.rejects(store.respond(uid,{id:'e'},'going'),/Reload/);
 store.retry(uid);assert.equal(watches,2);next({'ordinary:e':{response:'unsure',revision:3}});
 assert.equal(store.snapshot(uid).error,'');
 uid='guest2';assert.equal(Object.keys(store.snapshot('guest1').responses).length,0);
 await assert.rejects(store.details('guest1',{id:'e'}),/session changed/);
 stop1();stop2();assert.equal(stops,2);
});
test('web and native share the same choice/store contract and private rules',()=>{
 const root=path.resolve(__dirname,'..');const web=path.resolve(root,'../community-events-deployer');
 for(const file of ['attendanceModel','attendanceStore'])assert.equal(fs.readFileSync(path.join(root,'src/attendance',file+'.js'),'utf8').replace("'./attendanceModel'","'./attendanceModel.mjs'"),fs.readFileSync(path.join(web,'src/attendance',file+'.mjs'),'utf8'));
 for(const file of [path.join(root,'backend/firestore.rules'),path.join(web,'firestore.rules')]){
   const rules=fs.readFileSync(file,'utf8');assert.match(rules,/match \/eventAttendanceMembers\/\{uid\}\/responses\/\{eventKey\} \{\s*allow read: if signedIn\(\) && request.auth.uid == uid;\s*allow write: if false;/);
   assert.match(rules,/match \/eventAttendanceTotals\/\{eventKey\} \{\s*allow read, write: if false;/);
 }
});

test('private registration attendance requires App Check, binds verified invitees and rejects reassigned numbers', async () => {
  const { createHmac } = require('node:crypto');
  const phone = '+61412345678', secret = 'attendance-fixture-only-secret-1234567890';
  const f = fixture({ getAuthUser: async uid => ({ uid, phoneNumber: phone }), phoneKeySecret: () => secret });
  f.data.set('registrationEvents/e', { ...f.data.get('registrationEvents/e'), visibility: 'invitation-only', organiserType: 'personal' });
  f.data.set('registrationInvitationLists/e', { phones: [phone] });
  for (const profile of f.data.values()) if (profile.role) Object.assign(profile, { fullName:'Synthetic Member', email:'member@example.invalid', defaultCity:'sydney' });
  const request = uid => ({ ...f.request(uid, { kind: 'registration' }), app: { appId: 'verified-test-app' } });
  await assert.rejects(f.api.getEventAttendance(f.request('user', { kind: 'registration' })), { code: 'not-found' });
  const result = await f.api.getEventAttendance(request('user'));
  assert.equal(result.canRespond, true); assert.equal(result.totals, null);
  const key = createHmac('sha256', secret).update(phone).digest('hex');
  assert.equal(f.data.get(`registrationInvitees/${key}/events/e`).boundUid, 'user');
  await f.api.setEventAttendance({ ...request('user'), data: { ...request('user').data, response: 'going', expectedRevision: 0, requestId: 'private-going' } });
  await assert.rejects(f.api.getEventAttendance(request('other')), { code: 'not-found' });
  assert.equal(f.data.get('eventAttendanceTotals/registration:e').going, 1);
  assert.equal((await f.api.getEventAttendance(request('host'))).totals.going, 1);
  // An invited admin's editable city is not an administrative scope grant.
  f.data.set('users/unscope', { role:'admin', defaultCity:'sydney', fullName:'Member', email:'member@example.invalid' });
  f.data.delete(`registrationInvitees/${key}/events/e`);
  assert.equal((await f.api.getEventAttendance(request('unscope'))).totals, null);
  f.data.get('users/host').isActive=false;
  await assert.rejects(f.api.getEventAttendance(request('user')), { code:'not-found' });
});
