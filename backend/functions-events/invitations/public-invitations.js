'use strict';
const {createHmac, timingSafeEqual, randomUUID}=require('node:crypto');
const {InvitationError,normalisePhone,safeId}=require('./meta-client');
const {actorFromRecords}=require('./access-policy');
const APP_CONSENT_VERSION='whatsapp-invitations-reminders-v2';
const EVENT_CONSENT_VERSION='whatsapp-event-reminders-v1';
const JOIN_VERSION='guest-going-v1';
const APP_CONSENT_TEXT='Send me event invitations and reminders on WhatsApp from Community Connect Australia. I can opt out anytime.';
const EVENT_CONSENT_TEXT='Send me WhatsApp reminders for this event from Community Connect Australia. I can unsubscribe anytime.';
const CHOICES=['going','unsure','notGoing'];
const activeConsent=(value,uid)=>value?.allowed===true&&!value.revokedAt&&value.recordedByUid===uid;
function reminderEligible({event,guest,globalConsent,uid}) {
  const opted=activeConsent(globalConsent,uid)&&globalConsent.noticeVersion===APP_CONSENT_VERSION
    ||activeConsent(guest?.whatsappConsent,uid)&&guest.whatsappConsent.noticeVersion===EVENT_CONSENT_VERSION;
  return Boolean(event?.status==='active'&&event.visibility==='invitation-only'&&!event.hidden&&!event.deletedAt
    &&(guest?.joinedAt||guest?.invitedAt)&&guest.boundUid===uid&&guest.response!=='notGoing'&&!globalConsent?.revokedAt&&opted);
}
function createPublicInvitations({db,getAuthUser,phoneKeySecret,now=()=>Date.now()}) {
  if(typeof phoneKeySecret!=='string'||phoneKeySecret.length<32)throw Error('Invitation identity key missing.');
  const hash=v=>createHmac('sha256',phoneKeySecret).update(v).digest('hex');
  const eventRef=id=>db.collection('invitationOnlyEvents').doc(`ordinary:${id}`);
  const listRef=id=>db.collection('whatsappInvitationLists').doc(hash(`ordinary:${id}`));
  const guestRef=(id,phone)=>db.collection('privateEventRecipients').doc(hash(phone)).collection('events').doc(id);
  const preferenceRef=phone=>db.collection('whatsappInvitationConsent').doc(hash(phone));
  // Server-only lookup below a virtual parent: ordinary event queries do not
  // enumerate these links, and existing recursive rules deny all client access.
  const shortLinkRef=code=>db.collection('invitationOnlyEvents').doc('link-index').collection('links').doc(code);
  const fail=()=>{throw new InvitationError('unavailable','This invitation is unavailable. Please contact the host.');};
  async function tokenId(token){
    if(typeof token!=='string'||token.length>200)fail();
    const [id,signature,...extra]=token.split('.');
    if(!safeId(id)||extra.length||!/^[a-f0-9]{64}$/.test(signature||''))fail();
    if(id==='s'){
      const target=(await shortLinkRef(signature).get()).data()?.eventId;
      if(!safeId(target))fail();
      return target;
    }
    if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(hash(`public-invitation:v1:${id}`),'hex')))fail();
    return id;
  }
  async function verified(request){
    const uid=request.auth?.uid;
    if(!safeId(uid)||request.auth?.token?.firebase?.sign_in_provider==='anonymous')throw new InvitationError('unauthorised','Verify your mobile number to continue.');
    const user=await getAuthUser(uid);
    if(user?.uid!==uid||user.disabled)throw new InvitationError('unauthorised','Verify your mobile number to continue.');
    const phone=normalisePhone(user.phoneNumber);
    if(request.data?.phone&&normalisePhone(request.data.phone)!==phone)throw new InvitationError('unauthorised','Verify the mobile number you entered.');
    const member=(await db.collection('users').doc(uid).get()).data();
    if(member&&!actorFromRecords(user,member))throw new InvitationError('unauthorised','This account is unavailable.');
    return {uid,phone,member};
  }
  async function readEvent(tx,id){
    const event=(await tx.get(eventRef(id))).data();
    if(!event||event.status!=='active'||event.hidden||event.deletedAt||event.visibility!=='invitation-only'
      ||!safeId(event.ownerUid)||Date.parse(`${event.eventDate}T23:59:59Z`)<now()-86400000)fail();
    const owner=(await tx.get(db.collection('users').doc(event.ownerUid))).data();
    let user;try{user=await getAuthUser(event.ownerUid);}catch{fail();}
    if(!actorFromRecords(user,owner))fail();
    return event;
  }
  async function getEventInvitationLink(request){
    if(!request.app?.appId)throw new InvitationError('unauthorised','Open the current app.');
    const actor=await verified(request),id=request.data?.eventId;if(!safeId(id))fail();
    return db.runTransaction(async tx=>{
      const event=await readEvent(tx,id);if(event.ownerUid!==actor.uid)fail();
      const code=hash(`public-invitation:short:v1:${id}`),ref=shortLinkRef(code),existing=(await tx.get(ref)).data();
      if(existing&&existing.eventId!==id)fail();
      if(!existing)tx.set(ref,{eventId:id,createdAt:now()});
      // /app is already registered as an iOS/Android universal link. Installed
      // apps enter directly; its web fallback opens the lightweight guest page.
      return {eventId:id,url:`https://communityconnect.siza.com.au/app?invite=s.${code}`};
    });
  }
  async function getEventInvitationPreview(request){
    const id=await tokenId(request.data?.invite);
    return db.runTransaction(async tx=>{
      const event=await readEvent(tx,id);
      // Deliberate public preview allowlist: never return location, notes, phone,
      // owner identity, recipient numbers or the internal creation fingerprint.
      return {eventId:id,eventType:event.eventTypeDisplay||event.customEventType||event.eventType,
        hostName:event.hostName,eventDate:event.eventDate,startTime:event.startTime,
        description:String(event.eventSubject||'').slice(0,160),
        noticeVersion:EVENT_CONSENT_VERSION,notice:EVENT_CONSENT_TEXT,joinVersion:JOIN_VERSION};
    });
  }
  async function getEventInvitationGuest(request){
    const id=await tokenId(request.data?.invite),actor=await verified(request);
    return db.runTransaction(async tx=>{
      await readEvent(tx,id);
      const guest=(await tx.get(guestRef(id,actor.phone))).data();
      const preference=(await tx.get(preferenceRef(actor.phone))).data();
      if(guest?.boundUid&&guest.boundUid!==actor.uid)throw new InvitationError('unauthorised','Contact the host to review this invitation.');
      return {joined:Boolean(guest?.joinedAt),response:guest?.response||null,
        reminderAllowed:!preference?.revokedAt&&(activeConsent(guest?.whatsappConsent,actor.uid)
          ||activeConsent(preference,actor.uid)&&preference.noticeVersion===APP_CONSENT_VERSION)};
    });
  }
  async function joinEventInvitation(request){
    const data=request.data||{},id=await tokenId(data.invite),actor=await verified(request);
    if(data.accepted!==true||data.joinVersion!==JOIN_VERSION)throw new InvitationError('invalid-event','Confirm that joining adds you as Going.');
    if(typeof data.whatsappAllowed!=='boolean'||data.noticeVersion!==EVENT_CONSENT_VERSION)throw new InvitationError('invalid-event','Review the WhatsApp reminder choice.');
    return db.runTransaction(async tx=>{
      const event=await readEvent(tx,id),list=(await tx.get(listRef(id))).data();
      const ref=guestRef(id,actor.phone),previous=(await tx.get(ref)).data();
      const responseRef=eventRef(id).collection('responses').doc(actor.uid),previousResponse=(await tx.get(responseRef)).data();
      const summaryRef=eventRef(id).collection('summary').doc('attendance'),summary=(await tx.get(summaryRef)).data()||{going:0,unsure:0,notGoing:0};
      const global=(await tx.get(preferenceRef(actor.phone))).data();
      if(previous?.boundUid&&previous.boundUid!==actor.uid)throw new InvitationError('unauthorised','Contact the host to review this invitation.');
      if(previous?.joinedAt)return {eventId:id,alreadyJoined:true,response:previousResponse?.response||previous.response||null};
      const phones=Array.isArray(list?.phones)?list.phones:[];
      if(!phones.includes(actor.phone)&&phones.length>=50)throw new InvitationError('invite-limit','The guest list is full. Please contact the host.');
      if(CHOICES.some(key=>!Number.isSafeInteger(summary[key])||summary[key]<0))fail();
      const response=CHOICES.includes(previousResponse?.response)?previousResponse.response:'going';
      const timestamp=now();
      const consent={allowed:data.whatsappAllowed,noticeVersion:EVENT_CONSENT_VERSION,scope:`event:${id}:reminders`,
        recordedByUid:actor.uid,recordedAt:timestamp,evidenceId:randomUUID(),source:'invitation-page',
        ...(!data.whatsappAllowed?{revokedAt:timestamp}:{})};
      tx.set(ref,{...previous,eventId:id,kind:'ordinary',boundUid:actor.uid,joinedAt:timestamp,
        response,displayName:String(actor.member?.fullName||'').slice(0,80),whatsappConsent:consent});
      if(!previousResponse?.response){summary[response]++;tx.set(responseRef,{response,updatedAt:timestamp});tx.set(summaryRef,summary);}
      if(!phones.includes(actor.phone))tx.set(listRef(id),{kind:'ordinary',eventId:id,phones:[...phones,actor.phone],updatedAt:timestamp});
      return {eventId:id,alreadyJoined:false,response,reminderAllowed:reminderEligible({event,guest:{joinedAt:timestamp,boundUid:actor.uid,response,whatsappConsent:consent},globalConsent:global,uid:actor.uid})};
    });
  }
  async function getMyWhatsAppPreference(request){
    const actor=await verified(request),saved=(await preferenceRef(actor.phone).get()).data();
    return {allowed:activeConsent(saved,actor.uid)&&saved.noticeVersion===APP_CONSENT_VERSION,
      answered:saved?.recordedByUid===actor.uid&&saved.noticeVersion===APP_CONSENT_VERSION,
      noticeVersion:APP_CONSENT_VERSION,notice:APP_CONSENT_TEXT};
  }
  async function setMyWhatsAppPreference(request){
    const actor=await verified(request),data=request.data||{};
    if(data.expectedUid!==undefined&&data.expectedUid!==actor.uid)throw new InvitationError('unauthorised','Your sign-in session changed.');
    if(typeof data.allowed!=='boolean'||data.noticeVersion!==APP_CONSENT_VERSION)throw new InvitationError('invalid-event','Review the WhatsApp preference before saving.');
    return db.runTransaction(async tx=>{
      const ref=preferenceRef(actor.phone),previous=(await tx.get(ref)).data();
      const preserve=data.onlyIfUnanswered===true&&previous?.recordedByUid===actor.uid&&previous.noticeVersion===APP_CONSENT_VERSION;
      if(!preserve)tx.set(ref,{allowed:data.allowed,noticeVersion:APP_CONSENT_VERSION,scope:'event-invitations-and-reminders',
        recordedByUid:actor.uid,recordedAt:now(),evidenceId:randomUUID(),source:data.expectedUid?'app-login':'app',...(!data.allowed?{revokedAt:now()}:{})});
      return {allowed:preserve?activeConsent(previous,actor.uid):data.allowed,answered:true,noticeVersion:APP_CONSENT_VERSION,notice:APP_CONSENT_TEXT};
    });
  }
  async function getMyLatestJoinedEvent(request){
    const actor=await verified(request);
    const rows=await db.collection('privateEventRecipients').doc(hash(actor.phone)).collection('events').orderBy('joinedAt','desc').limit(1).get();
    const guest=rows.docs[0]?.data();
    if(!guest?.joinedAt||guest.boundUid!==actor.uid||guest.joinedAt<now()-7*86400000)return {event:null};
    return db.runTransaction(async tx=>{await readEvent(tx,guest.eventId);return {event:{eventId:guest.eventId,joinedAt:guest.joinedAt}};});
  }
  async function setEventInvitationReminderPreference(request){
    const id=await tokenId(request.data?.invite),actor=await verified(request),data=request.data||{};
    if(data.allowed!==false)throw new InvitationError('invalid-event','Use the invitation form to give permission.');
    return db.runTransaction(async tx=>{
      const ref=guestRef(id,actor.phone),guest=(await tx.get(ref)).data();
      if(!guest||guest.boundUid!==actor.uid)fail();
      tx.update(ref,{whatsappConsent:{...guest.whatsappConsent,allowed:false,revokedAt:now()}});
      // A guest opting out suppresses sender-wide reminders, including app consent.
      tx.set(preferenceRef(actor.phone),{allowed:false,revokedAt:now(),recordedByUid:actor.uid,
        recordedAt:now(),evidenceId:randomUUID(),noticeVersion:APP_CONSENT_VERSION,scope:'event-invitations-and-reminders',source:'invitation-page-opt-out'});
      return {allowed:false};
    });
  }
  return {getEventInvitationLink,getEventInvitationPreview,getEventInvitationGuest,joinEventInvitation,
    getMyWhatsAppPreference,setMyWhatsAppPreference,setEventInvitationReminderPreference,getMyLatestJoinedEvent};
}
module.exports={createPublicInvitations,reminderEligible,APP_CONSENT_VERSION,APP_CONSENT_TEXT,EVENT_CONSENT_VERSION,JOIN_VERSION};
