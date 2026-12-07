'use strict';
const {createHmac}=require('node:crypto');
function createRegistrationInvitationAccess({db,getAuthUser,lookupPhoneUsers=async()=>[],phoneKeySecret,enabled,fail}) {
  const pendingClaims=new WeakMap();
  function claim(tx,reference,value){if(!tx)return;let saved=pendingClaims.get(tx);if(!saved){saved=new Map();pendingClaims.set(tx,saved);}saved.set(reference.path || reference.key,{reference,value});}
  function flushClaims(tx,writer){const saved=pendingClaims.get(tx);if(!saved)return;for(const {reference,value} of saved.values())writer.set(reference,value);pendingClaims.delete(tx);}
  const normalise=value=>{let phone=typeof value==='string'?value.replace(/[ ().-]/g,''):'';if(/^04\d{8}$/.test(phone))phone='+61'+phone.slice(1);if(/^614\d{8}$/.test(phone))phone='+'+phone;return /^\+614\d{8}$/.test(phone)?phone:null;};
  const hash=value=>{const secret=phoneKeySecret();if(typeof secret!=='string'||secret.length<32)fail('failed-precondition','Private event identity is not configured.');return createHmac('sha256',secret).update(value).digest('hex');};
  const listRef=id=>db.collection('registrationInvitationLists').doc(id);
  const indexRef=phone=>db.collection('registrationInvitees').doc(hash(phone)).collection('events');
  const read=(tx,ref)=>tx?tx.get(ref):ref.get();
  const complete=p=>typeof p?.fullName==='string'&&p.fullName.trim()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email || '')&&typeof p.defaultCity==='string'&&p.defaultCity.trim();
  async function validCity(profile,tx){const {BUNDLED_CITY_CATALOGUE,validateCityCatalogue}=await import('./cityCatalogue.mjs');const saved=(await read(tx,db.collection('settings').doc('cityCatalogue'))).data();const c=saved?validateCityCatalogue(saved):BUNDLED_CITY_CATALOGUE;return Boolean(c?.cities.some(row=>row.id===profile.defaultCity&&row.enabled===true));}
  function numbers(values) {
    if(!Array.isArray(values)||!values.length||values.length>100)fail('invalid-argument','Choose 1 to 50 Australian mobile numbers.');
    const phones=[...new Set(values.map(value=>{const phone=normalise(value);if(!phone)fail('invalid-argument','Enter a valid Australian mobile number.');return phone;}))];
    if(phones.length>50)fail('resource-exhausted','At most 50 mobile numbers may be invited.');return phones;
  }
  async function rights(request,event,tx) {
    if(event.visibility!=='invitation-only')return {canView:true,participant:true};
    if(!enabled()||!getAuthUser||!request?.app?.appId||!request?.auth?.uid||request.auth.token?.firebase?.sign_in_provider==='anonymous')return {canView:false,participant:false};
    const uid=request.auth.uid;
    const [auth,profile,list]=await Promise.all([getAuthUser(uid),read(tx,db.collection('users').doc(uid)),read(tx,listRef(event.id))]);
    const member=profile.data();
    if(auth?.uid!==uid||auth.disabled||!member||member.isActive===false||member.active===false||member.bannedAt||member.archivedAt||member.accountDeletedAt||member.migratedToUid&&member.migratedToUid!==uid||['inactive','banned','archived','deleted','suspended'].includes(member.accountStatus))return {canView:false,participant:false};
    if(!complete(member) || !await validCity(member,tx))return {canView:false,participant:false};
    const moderator=member.role==='superAdmin'||member.role==='admin'&&member.adminCity&&member.adminCity===event.city;
    const ownerAuth=event.ownerUid===uid?auth:await getAuthUser(event.ownerUid);
    const ownerProfile=event.ownerUid===uid?member:(await read(tx,db.collection('users').doc(event.ownerUid))).data();
    if(!ownerAuth||ownerAuth.uid!==event.ownerUid||ownerAuth.disabled||!ownerProfile||ownerProfile.active===false||ownerProfile.isActive===false||ownerProfile.bannedAt||ownerProfile.archivedAt||ownerProfile.accountDeletedAt||['inactive','banned','archived','deleted','suspended'].includes(ownerProfile.accountStatus))return {canView:false,participant:false,canDelete:Boolean(moderator)};
    const owns=event.ownerUid===uid,phone=normalise(auth.phoneNumber),listed=Boolean(phone&&list.data()?.phones?.includes(phone));
    const bindingRef=listed?indexRef(phone).doc(event.id):null,binding=bindingRef?(await read(tx,bindingRef)).data():null;
    const invited=Boolean(listed&&(!binding?.boundUid || binding.boundUid===uid));
    if(invited&&!binding?.boundUid)claim(tx,bindingRef,{eventId:event.id,boundUid:uid});
    return {canView:Boolean(owns||!event.hidden&&(invited||moderator)),participant:owns||invited,canDelete:owns||Boolean(moderator)};
  }
  async function requireAccess(request,event,tx,deleteOnly=false) {
    const access=await rights(request,event,tx);
    if(!access.canView && !(deleteOnly&&access.canDelete))fail('not-found',event.hidden?'The organiser has chosen to hide this event.':'Event unavailable.');return access;
  }
  async function validateDraft(raw,current,caller,tx,eventId) {
    const visibility=raw.visibility??current?.visibility??'public';
    if(!['public','invitation-only'].includes(visibility))fail('invalid-argument','Choose public or invitation only.');
    if(visibility==='invitation-only') {
      if(!complete(caller.profile)||!await validCity(caller.profile,tx))fail('failed-precondition','Complete your name, email and enabled default city before using private invitations.');
      if(!enabled())fail('failed-precondition','Private events are not available yet.');
      if(!['private','personal'].includes(raw.organiserType) || raw.organisationType && !['private','personal'].includes(raw.organisationType))fail('invalid-argument','Centre events must be public.');
      if(current && current.visibility!=='invitation-only')fail('failed-precondition','A public event cannot become invitation only.');
      if(!current) {
        const verified=getAuthUser?await getAuthUser(caller.uid):null;
        if(!verified||verified.uid!==caller.uid||verified.disabled||!normalise(verified.phoneNumber))fail('failed-precondition','Verify your mobile number before creating invitations.');
        const phones=numbers(raw.invitedNumbers),users=await lookupPhoneUsers(phones);
        return {visibility,phones,bindings:new Map(users.map(user=>[user.phoneNumber,user.uid]))};
      }
    }
    if(current?.visibility==='invitation-only' && visibility==='public' && (caller.uid!==current.ownerUid || raw.publicationConfirmation!=='MAKE PUBLIC'))fail('failed-precondition','Only the organiser can confirm making an invitation-only event public.');
    return {visibility};
  }
  function saveList(tx,eventId,phones,bindings=new Map(),fresh=phones) {
    if(!phones)return;
    tx.set(listRef(eventId),{phones});for(const phone of fresh)tx.set(indexRef(phone).doc(eventId),{eventId,...(bindings.has(phone)?{boundUid:bindings.get(phone)}:{})});
  }
  return {rights,requireAccess,validateDraft,saveList,flushClaims,numbers,listRef,indexRef,normalise};
}
module.exports={createRegistrationInvitationAccess};
