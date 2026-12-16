'use strict';

const { createHash, createHmac } = require('node:crypto');
const { actorFromRecords, privateEventRights } = require('./access-policy');
const { InvitationError, normalisePhone, safeId } = require('./meta-client');
const CHOICES = ['going', 'unsure', 'notGoing'];
const TEXT = { eventType: 80, customEventType: 80, eventTypeDisplay: 100, eventSubject: 160,
  hostName: 80, hostPhone: 80, hostContactOptional: 254, notes: 5000, audienceType: 80,
  speakerName: 160, prayerName: 40, prayerLabel: 80, prayerTimeZone: 100, hijriDate: 100 };

// Ordinary confidential events never enter /events until the owner explicitly
// publishes them. No sending, notifications, calendar export or public media URL.
function createPrivateEventHandlers({ db, getAuthUser, lookupPhoneUsers = async () => [], phoneKeySecret, enabled = () => false, now = () => Date.now() }) {
  if (typeof getAuthUser !== 'function' || typeof phoneKeySecret !== 'string' || phoneKeySecret.length < 32) {
    throw new InvitationError('not-configured', 'Private events are not configured.');
  }
  const hash = value => createHmac('sha256', phoneKeySecret).update(value).digest('hex');
  const ref = eventId => {
    if (!safeId(eventId)) throw new InvitationError('invalid-event', 'Choose a valid event.');
    return db.collection('invitationOnlyEvents').doc(`ordinary:${eventId}`);
  };
  const listRef = eventId => db.collection('whatsappInvitationLists').doc(hash(`ordinary:${eventId}`));
  const indexRef = phone => db.collection('privateEventRecipients').doc(hash(phone)).collection('events');
  const error = () => { throw new InvitationError('unavailable', 'Event unavailable.'); };
  async function actor(request, tx) {
    if (!enabled()) throw new InvitationError('disabled', 'Private events are not available yet.');
    if (!request.app?.appId) throw new InvitationError('app-check-required', 'Please use the current app.');
    const uid = request.auth?.uid;
    if (!safeId(uid) || request.auth.token?.firebase?.sign_in_provider === 'anonymous') error();
    const [authUser, profile] = await Promise.all([getAuthUser(uid), tx.get(db.collection('users').doc(uid))]);
    const member=profile.data();
    if(!member || typeof member.fullName!=='string' || !member.fullName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(member.email || '') || typeof member.defaultCity!=='string' || !member.defaultCity.trim())throw new InvitationError('profile-required','Complete your name, email and default city before opening invitations.');
    await cityDate(tx,member.defaultCity);
    const result = authUser?.uid === uid ? actorFromRecords(authUser, member) : null;
    if (!result) error();
    return result;
  }
  async function read(request, tx) {
    const current = await actor(request, tx), eventId = request.data?.eventId;
    const event = (await tx.get(ref(eventId))).data();
    const phones = (await tx.get(listRef(eventId))).data()?.phones || [];
    const bindingRef=current.phone&&phones.includes(current.phone)?indexRef(current.phone).doc(eventId):null;
    const binding=bindingRef?(await tx.get(bindingRef)).data():null;
    const bound=Boolean(binding?.boundUid && binding.boundUid!==current.uid);
    const permitted=bound?phones.filter(phone=>phone!==current.phone):phones;
    let rights = privateEventRights({ kind: 'ordinary', event, actor: current, invitedPhones: permitted });
    if(event?.ownerUid) {
      const ownerProfile=(await tx.get(db.collection('users').doc(event.ownerUid))).data();
      let ownerAuth;try{ownerAuth=await getAuthUser(event.ownerUid);}catch{/* Missing/disabled owner denies viewing immediately. */}
      if(!ownerAuth || !actorFromRecords(ownerAuth,ownerProfile))rights={...rights,canView:false,canManage:false,canRespond:false,canRegister:false,readOnly:true,reason:'event-unavailable'};
    }
    return { current, event, phones, rights, eventId, claim:()=>{if(bindingRef&&!binding?.boundUid&&rights.canView)tx.set(bindingRef,{eventId,kind:'ordinary',boundUid:current.uid});} };
  }
  function owner(value) {
    if (!value.rights.canManage) error();
    if (value.event.deletedAt || value.event.status !== 'active') throw new InvitationError('unavailable', 'This event cannot be changed.');
    if (value.event.revision !== value.expectedRevision) throw new InvitationError('conflict', 'The event has changed. Reload and try again.');
  }
  function cleanDraft(raw) {
    if (!raw || !['private', 'personal'].includes(raw.organiserType) || raw.organisationType && !['private','personal'].includes(raw.organisationType)) throw new InvitationError('centre-public-only', 'Only a personal event may be invitation only.');
    const result = {};
    for (const [key, maximum] of Object.entries(TEXT)) {
      const value = raw[key] ?? '';
      if (typeof value !== 'string' || value.length > maximum || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new InvitationError('invalid-event', 'An event field is invalid or too long.');
      result[key] = value.trim();
    }
    if (!result.hostName || !result.eventType) throw new InvitationError('invalid-event', 'Enter the host and event type.');
    const date = new Date(`${raw.eventDate}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.eventDate || '') || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== raw.eventDate
        || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.startTime || '') || raw.endTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.endTime)) {
      throw new InvitationError('invalid-event', 'Choose a valid event date and time.');
    }
    if (!safeId(raw.metroArea)) throw new InvitationError('invalid-event', 'Choose a valid event city.');
    const a = raw.address;
    if (!a || typeof a.fullAddress !== 'string' || !a.fullAddress.trim() || a.fullAddress.length > 500
      || typeof a.suburb !== 'string' || a.suburb.length > 100 || typeof a.state !== 'string' || !['NSW','ACT','VIC','QLD','SA','WA','NT','TAS'].includes(a.state)
      || !Number.isFinite(a.latitude) || a.latitude < -44 || a.latitude > -10 || !Number.isFinite(a.longitude) || a.longitude < 112 || a.longitude > 154) {
      throw new InvitationError('invalid-event', 'Select the complete Australian address from suggestions.');
    }
    const address = { fullAddress: a.fullAddress.trim(), suburb: a.suburb.trim(), state: a.state,
      postcode: /^\d{4}$/.test(a.postcode || '') ? a.postcode : '', latitude: a.latitude, longitude: a.longitude };
    return { ...result, organiserType: 'private', organisationType: 'private', eventDate: raw.eventDate,
      startTime: raw.startTime, endTime: raw.endTime || '', metroArea: raw.metroArea, city: raw.metroArea, address,
      timeMode: raw.timeMode === 'prayer' ? 'prayer' : 'manual', enteredAsHijri: raw.enteredAsHijri === true,
      ...Object.fromEntries(['hijriDay','hijriMonth','hijriYear','prayerOffsetMinutes'].filter(k => Number.isInteger(raw[k])).map(k => [k, raw[k]])) };
  }
  async function cityDate(tx, city) {
    const { BUNDLED_CITY_CATALOGUE, validateCityCatalogue } = await import('../cityCatalogue.mjs');
    const saved = (await tx.get(db.collection('settings').doc('cityCatalogue'))).data();
    const catalogue = saved ? validateCityCatalogue(saved) : BUNDLED_CITY_CATALOGUE;
    const zone = catalogue?.cities.find(row => row.id === city && row.enabled === true)?.timeZone;
    if (!zone) throw new InvitationError('invalid-event', 'Choose an enabled event city.');
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(now()).map(p => [p.type,p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  const selected = numbers => {
    if (!Array.isArray(numbers) || numbers.length > 100) throw new InvitationError('invalid-invitees', 'Choose at most 50 mobile numbers.');
    const phones = [...new Set(numbers.map(normalisePhone))];
    if (phones.length > 50) throw new InvitationError('invite-limit', 'Choose at most 50 unique mobile numbers.');
    return phones;
  };
  async function savePrivateEvent(request) {
    const draft = cleanDraft(request.data?.draft), creating = !request.data?.eventId;
    if (creating && !safeId(request.data?.createKey)) throw new InvitationError('invalid-event', 'A stable creation reference is required.');
    const numbers = creating ? selected(request.data?.numbers || []) : null;
    return db.runTransaction(async tx => {
      const current = await actor(request, tx);
      if (!current.phone) throw new InvitationError('unauthorised', 'Verify your Australian mobile before creating an event.');
      const eventId = creating ? createHash('sha256').update(`${current.uid}:${request.data.createKey}`).digest('hex') : request.data.eventId;
      const existing = (await tx.get(ref(eventId))).data();
      const fingerprint = createHash('sha256').update(JSON.stringify([draft,numbers])).digest('hex');
      if (existing && creating) {
        if (existing.ownerUid !== current.uid || existing.creationFingerprint !== fingerprint) throw new InvitationError('conflict', 'This creation reference has already been used.');
        return { eventId, revision: existing.revision };
      }
      if (!creating && (!existing || existing.ownerUid !== current.uid || existing.visibility !== 'invitation-only' || existing.deletedAt || existing.status !== 'active')) error();
      if (!creating && request.data.expectedRevision !== existing.revision) throw new InvitationError('conflict', 'Reload the latest event before saving.');
      if (draft.eventDate < await cityDate(tx, draft.city)) throw new InvitationError('invalid-event', 'The event cannot start before today.');
      const timestamp = now(), revision = (existing?.revision || 0) + 1;
      const quotaRef=db.collection('privateEventLimits').doc(current.uid),quota=creating?(await tx.get(quotaRef)).data():null;
      const day=new Date(timestamp).toISOString().slice(0,10);
      if (creating && quota?.day===day && quota.created>=10) throw new InvitationError('rate-limit','You can create up to 10 private events per day.');
      const matched=creating?await lookupPhoneUsers(numbers):[];
      const bindings=new Map(matched.filter(user=>safeId(user.uid)).map(user=>[user.phoneNumber,user.uid]));
      tx.set(ref(eventId), { ...existing, ...draft, eventId, kind:'ordinary', ownerUid:current.uid, createdByUserId:current.uid,
        accessVersion:1, visibility:'invitation-only', status:'active', hidden:existing?.hidden === true,
        revision, creationFingerprint:existing?.creationFingerprint || fingerprint, createdAt:existing?.createdAt || timestamp, updatedAt:timestamp });
      if (creating) {
        tx.set(quotaRef,{day,created:quota?.day===day?quota.created+1:1});
        tx.set(listRef(eventId), { kind:'ordinary', eventId, phones:numbers, updatedAt:timestamp });
        for (const phone of numbers) tx.set(indexRef(phone).doc(eventId), { eventId, kind:'ordinary',...(bindings.has(phone)?{boundUid:bindings.get(phone)}:{}) });
      }
      return { eventId, revision };
    });
  }
  async function getPrivateEvent(request) {
    return db.runTransaction(async tx => {
      const value = await read(request, tx);
      if (!value.rights.canView) {
        if (value.rights.reason === 'organiser-hidden') throw new InvitationError('unavailable', 'The organiser has chosen to hide this event.');
        error();
      }
      const { event, eventId, rights, current } = value;
      const own = (await tx.get(ref(eventId).collection('responses').doc(current.uid))).data();
      const joined = current.phone ? (await tx.get(indexRef(current.phone).doc(eventId))).data() : null;
      const { creationFingerprint, ...display } = event;
      const totals = rights.canManage || rights.canDeleteFromDashboard ? (await tx.get(ref(eventId).collection('summary').doc('attendance'))).data() || { going:0,unsure:0,notGoing:0 } : undefined;
      value.claim();
      return { event:{...display,id:eventId,invitationOnly:true}, rights, response:CHOICES.includes(own?.response) ? own.response : CHOICES.includes(joined?.response) ? joined.response : null,
        ...(totals ? {totals} : {}), ...(rights.canManage ? { numbers:value.phones } : {}) };
    });
  }
  async function listPrivateEvents(request) {
    const scope = request.data?.scope || 'invited';
    if (!['mine','invited','management'].includes(scope)) throw new InvitationError('invalid-event', 'Choose a valid invitation list.');
    const current = await db.runTransaction(tx => actor(request,tx));
    const cursor = request.data?.cursor;
    if (cursor != null && !(scope !== 'invited' && typeof cursor === 'string' && cursor.startsWith('ordinary:') ? safeId(cursor.slice(9)) : safeId(cursor))) throw new InvitationError('invalid-event', 'Invalid page reference.');
    let query;
    if (scope === 'mine') query = db.collection('invitationOnlyEvents').where('ownerUid','==',current.uid);
    else if (scope === 'invited') { if (!current.phone) return {events:[],nextCursor:null}; query = indexRef(current.phone); }
    else {
      if (current.role === 'superAdmin') query = db.collection('invitationOnlyEvents');
      else if (current.role === 'admin' && current.adminCity) query = db.collection('invitationOnlyEvents').where('city','==',current.adminCity);
      else error();
    }
    query = query.orderBy('__name__').limit(25);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get(), events = [];
    for (const snapshot of page.docs) {
      const eventId = scope === 'invited' ? snapshot.id : snapshot.data().eventId;
      if (!safeId(eventId)) continue;
      const row=await db.runTransaction(async tx => {
        const value=await read({...request,data:{eventId}},tx),{event,rights}=value;
        // A host may have joined their own link. Their event still belongs only
        // in Hosting, even when a recipient index exists for their phone.
        if (scope === 'invited' && event.ownerUid === current.uid) return null;
        if (scope === 'management' && rights.canDeleteFromDashboard && !rights.canView) {
          return {id:eventId,eventTypeDisplay:event.eventTypeDisplay,eventDate:event.eventDate,city:event.city,hidden:true,moderationOnly:true,revision:event.revision};
        } else if (rights.canView) { value.claim(); return {id:eventId,eventTypeDisplay:event.eventTypeDisplay,eventType:event.eventType,
          hostName:event.hostName,eventDate:event.eventDate,startTime:event.startTime,metroArea:event.city,
          hidden:event.hidden,invitationOnly:true,ownerUid:event.ownerUid,revision:event.revision,canManage:rights.canManage}; }
        return null;
      });
      if(row)events.push(row);
    }
    return {events,nextCursor:page.docs.length === 25 ? page.docs.at(-1).id : null};
  }
  async function addPrivateEventGuests(request) {
    const added = selected(request.data?.numbers);
    return db.runTransaction(async tx => {
      const value = await read(request,tx); owner({...value,expectedRevision:request.data.expectedRevision});
      const phones = [...new Set([...value.phones,...added])];
      if (phones.length > 50) throw new InvitationError('invite-limit','This event already has 50 invited numbers.');
      const fresh=added.filter(phone=>!value.phones.includes(phone)),matched=await lookupPhoneUsers(fresh);
      const bindings=new Map(matched.filter(user=>safeId(user.uid)).map(user=>[user.phoneNumber,user.uid]));
      const revision = value.event.revision+1;
      tx.set(listRef(value.eventId),{kind:'ordinary',eventId:value.eventId,phones,updatedAt:now()});
      for (const phone of fresh) tx.set(indexRef(phone).doc(value.eventId),{eventId:value.eventId,kind:'ordinary',...(bindings.has(phone)?{boundUid:bindings.get(phone)}:{})});
      tx.update(ref(value.eventId),{revision,updatedAt:now()});
      return {total:phones.length,revision};
    });
  }
  async function changePrivateEvent(request) {
    if (!['hide','restore','publish','delete'].includes(request.data?.action)) throw new InvitationError('invalid-event','Choose a valid event action.');
    return db.runTransaction(async tx => {
      const value = await read(request,tx), action=request.data.action;
      if (action === 'delete' && value.rights.canDeleteFromDashboard && !value.rights.canManage) {
        if (request.data.expectedRevision !== value.event.revision) throw new InvitationError('conflict','Reload before deleting.');
      } else owner({...value,expectedRevision:request.data.expectedRevision});
      if (['publish','delete'].includes(action) && request.data.confirmation !== (action === 'publish' ? 'MAKE PUBLIC' : 'DELETE EVENT')) throw new InvitationError('confirmation-required','Confirm this event action.');
      const {event,eventId}=value, revision=event.revision+1;
      if (action === 'publish') {
        if (event.hidden) throw new InvitationError('unavailable','Restore your event before making it public.');
        const publicRef = db.collection('events').doc(eventId);
        if ((await tx.get(publicRef)).exists) throw new InvitationError('conflict','The public event reference is already in use.');
        const {creationFingerprint,accessVersion,kind,eventId:unused, ...publicEvent}=event;
        tx.set(publicRef,{...publicEvent,visibility:'public',revision,createdByUserId:event.ownerUid,submittedByUserId:event.ownerUid,updatedAt:now()});
      }
      tx.update(ref(eventId),{revision,updatedAt:now(),...(action === 'delete' ? {deletedAt:now(),status:'deleted'} : action === 'publish' ? {visibility:'public',status:'converted'} : {hidden:action === 'hide'})});
      if (action === 'delete' || action === 'publish') {
        for(const phone of value.phones) tx.delete(indexRef(phone).doc(eventId));
        tx.delete(listRef(eventId));
      }
      return {eventId,revision};
    });
  }
  async function respondToPrivateEvent(request) {
    const response=request.data?.response;
    if (response !== null && !CHOICES.includes(response)) throw new InvitationError('invalid-event','Choose Going, Not sure or Not going.');
    return db.runTransaction(async tx => {
      const value=await read(request,tx);
      if (!value.rights.canView || !value.rights.canRespond) error();
      const responseRef=ref(value.eventId).collection('responses').doc(value.current.uid), summaryRef=ref(value.eventId).collection('summary').doc('attendance');
      const previous=(await tx.get(responseRef)).data(), totals=(await tx.get(summaryRef)).data() || {going:0,unsure:0,notGoing:0};
      const guestRef=value.current.phone?indexRef(value.current.phone).doc(value.eventId):null;
      const guest=guestRef?(await tx.get(guestRef)).data():null;
      if (CHOICES.some(key => !Number.isSafeInteger(totals[key]) || totals[key]<0)) throw new InvitationError('unavailable','Attendance needs administrator review.');
      if (previous?.response === response) return {response};
      if (CHOICES.includes(previous?.response)) totals[previous.response] = Math.max(0,totals[previous.response]-1);
      if (response) totals[response]++;
      value.claim();
      tx.set(responseRef,{response,updatedAt:now()});tx.set(summaryRef,totals);
      if(guestRef&&guest)tx.set(guestRef,{...guest,boundUid:value.current.uid,response,updatedAt:now()});
      return {response};
    });
  }
  return {savePrivateEvent,getPrivateEvent,listPrivateEvents,addPrivateEventGuests,changePrivateEvent,respondToPrivateEvent};
}
module.exports={createPrivateEventHandlers};
