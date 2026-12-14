'use strict';
const {createHmac}=require('node:crypto');
const {InvitationError,normalisePhone,safeId}=require('./meta-client');
const {actorFromRecords}=require('./access-policy');
const {hasCurrentConsent}=require('./consent');

// Matching is restricted to host-selected contacts or guests from that host's
// events. There is deliberately no searchable member/phone directory.
function createHostInvitations({db,getAuthUser,lookupPhoneUsers,access,phoneKeySecret,
  queueInvitations=null,now=()=>Date.now()}) {
  if(typeof phoneKeySecret!=='string'||phoneKeySecret.length<32||typeof getAuthUser!=='function'||typeof lookupPhoneUsers!=='function')throw new InvitationError('not-configured','Invitation matching is not configured.');
  const hash=value=>createHmac('sha256',phoneKeySecret).update(value).digest('hex');
  const listRef=id=>db.collection('whatsappInvitationLists').doc(hash(`ordinary:${id}`));
  const guestRef=(phone,id)=>db.collection('privateEventRecipients').doc(hash(phone)).collection('events').doc(id);
  const consentRef=phone=>db.collection('whatsappInvitationConsent').doc(hash(phone));
  const numbers=value=>{
    if(!Array.isArray(value)||value.length>50)throw new InvitationError('invalid-invitees','Choose up to 50 contacts to check.');
    return [...new Set(value.map(normalisePhone))];
  };
  const complete=profile=>typeof profile?.fullName==='string'&&Boolean(profile.fullName.trim())
    &&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email||'')&&Boolean(profile.defaultCity);
  async function actor(request){
    if(!request.app?.appId)throw new InvitationError('app-check-required','Use the current app.');
    const uid=request.auth?.uid;
    if(!safeId(uid)||request.auth.token?.firebase?.sign_in_provider==='anonymous')throw new InvitationError('unauthorised','Sign in to invite guests.');
    const [auth,profile]=await Promise.all([getAuthUser(uid),db.collection('users').doc(uid).get()]);
    const current=auth?.uid===uid&&complete(profile.data())?actorFromRecords(auth,profile.data()):null;
    if(!current?.phone)throw new InvitationError('profile-required','Complete your profile and verify your mobile number first.');
    return current;
  }
  async function rate(uid){
    const ref=db.collection('privateInviteLookupLimits').doc(uid),window=Math.floor(now()/600000);
    await db.runTransaction(async tx=>{
      const saved=(await tx.get(ref)).data(),count=saved?.window===window?saved.count:0;
      if(count>=30)throw new InvitationError('rate-limit','Please wait before checking more contacts.');
      tx.set(ref,{window,count:count+1,updatedAt:now()});
    });
  }
  async function members(phones,tx=null){
    const users=[];
    for(let offset=0;offset<phones.length;offset+=100)users.push(...await lookupPhoneUsers(phones.slice(offset,offset+100)));
    const rows=[];
    for(const auth of users){
      if(!safeId(auth.uid))continue;
      let phone;try{phone=normalisePhone(auth.phoneNumber);}catch{continue;}
      if(!phones.includes(phone))continue;
      const read=ref=>tx?tx.get(ref):ref.get();
      const [profile,consent]=await Promise.all([read(db.collection('users').doc(auth.uid)),read(consentRef(phone))]);
      const member=profile.data(),permission=consent.data();
      if(!complete(member)||actorFromRecords(auth,member)?.phone!==phone
        ||!hasCurrentConsent(permission,now())||permission.recordedByUid!==auth.uid)continue;
      rows.push({phone,name:member.fullName.trim().slice(0,100),uid:auth.uid});
    }
    return rows;
  }
  async function findWhatsAppInvitees(request){
    const current=await actor(request);await rate(current.uid);
    const data=request.data||{},source=data.source||'contacts';
    let phones,nextCursor=null,knownBindings=null;
    if(source==='contacts')phones=numbers(data.numbers);
    else if(source==='previous'){
      if(data.cursor!=null&&(!/^ordinary:[A-Za-z0-9_-]{1,128}$/.test(data.cursor)))throw new InvitationError('invalid-event','Reload previous guests.');
      let query=db.collection('invitationOnlyEvents').where('ownerUid','==',current.uid).orderBy('__name__').limit(5);
      if(data.cursor)query=query.startAfter(data.cursor);
      const page=await query.get();phones=[];knownBindings=new Map();
      for(const doc of page.docs){
        const event=doc.data();if(event.deletedAt||event.visibility!=='invitation-only'||!safeId(event.eventId))continue;
        const saved=(await listRef(event.eventId).get()).data()?.phones||[];
        for(const raw of saved.slice(0,50)){
          let phone;try{phone=normalisePhone(raw);}catch{continue;}
          const guest=(await guestRef(phone,event.eventId).get()).data();
          // A recycled number must not disclose its new owner's membership/name.
          if(!guest?.boundUid)continue;
          phones.push(phone);const uids=knownBindings.get(phone)||new Set();uids.add(guest.boundUid);knownBindings.set(phone,uids);
        }
      }
      phones=[...new Set(phones)];nextCursor=page.docs.length===5?page.docs.at(-1).id:null;
    }else throw new InvitationError('invalid-invitees','Choose contacts or previous guests.');
    const eligible=(await members(phones)).filter(row=>row.uid!==current.uid&&(!knownBindings||knownBindings.get(row.phone)?.has(row.uid)));
    return {members:eligible.map(({phone,name})=>({phone,name})).sort((a,b)=>a.name.localeCompare(b.name)),nextCursor,
      sendingEnabled:typeof queueInvitations==='function'};
  }
  async function inviteSelectedEventMembers(request){
    const current=await actor(request),selected=numbers(request.data?.numbers),eventId=request.data?.eventId;
    if(!safeId(eventId)||!selected.length)throw new InvitationError('invalid-invitees','Select at least one eligible member.');
    await rate(current.uid);
    const result=await db.runTransaction(async tx=>{
      const context={actorUid:current.uid,kind:'ordinary',eventId};await access.authoriseEvent(tx,context);
      const eventRef=db.collection('invitationOnlyEvents').doc(`ordinary:${eventId}`),event=(await tx.get(eventRef)).data();
      const list=(await tx.get(listRef(eventId))).data(),existing=list?.phones||[];
      const candidates=await members(selected,tx),eligible=[];
      for(const row of candidates){
        if(row.uid===current.uid)continue;
        const ref=guestRef(row.phone,eventId),guest=(await tx.get(ref)).data();
        if(guest?.boundUid&&guest.boundUid!==row.uid)continue;
        eligible.push({...row,ref,guest});
      }
      const phones=[...new Set([...existing,...eligible.map(row=>row.phone)])];
      if(phones.length>50)throw new InvitationError('invite-limit','This event can have at most 50 guests.');
      if(phones.length!==existing.length)tx.set(listRef(eventId),{kind:'ordinary',eventId,phones,updatedAt:now()});
      for(const row of eligible)if(!row.guest?.invitedAt||row.guest.displayName!==row.name)tx.set(row.ref,{...row.guest,eventId,kind:'ordinary',boundUid:row.uid,displayName:row.name,invitedAt:row.guest?.invitedAt||now()});
      if(phones.length!==existing.length)tx.update(eventRef,{revision:event.revision+1,updatedAt:now()});
      return {phones:eligible.map(row=>row.phone),skipped:selected.length-eligible.length};
    });
    // Rechecks consent, identity, ACL and idempotency again before queueing.
    const delivery=result.phones.length&&queueInvitations
      ?await queueInvitations({actorUid:current.uid,kind:'ordinary',eventId},result.phones):null;
    return {selected:result.phones.length,skipped:result.skipped,sendingEnabled:Boolean(queueInvitations),
      queued:delivery?.queued||0,alreadyAttempted:delivery?.alreadyAttempted||0,consentRequired:delivery?.consentRequired||0};
  }
  return {findWhatsAppInvitees,inviteSelectedEventMembers};
}
module.exports={createHostInvitations};
