'use strict';
const {createHmac}=require('node:crypto');
const inactive=profile=>!profile||profile.isActive===false||profile.active===false||profile.accountDeletedAt||profile.archivedAt||profile.bannedAt||['deleted','archived','banned','suspended','inactive'].includes(profile.accountStatus);
// Bounded retention sweep. Deletion is idempotent and never sends messages.
function createPrivateEventCleanup({db,phoneKeySecret,enabled=()=>false,now=()=>Date.now()}) {
  const hash=value=>createHmac('sha256',phoneKeySecret).update(value).digest('hex');
  return async()=>{
    if(!enabled())return {skipped:true};
    const state=db.collection('privateEventMaintenance').doc('cursor'),cursor=(await state.get()).data()?.cursor;
    let query=db.collection('invitationOnlyEvents').orderBy('__name__').limit(25);if(cursor)query=query.startAfter(cursor);
    const page=await query.get();let removed=0;
    for(const snapshot of page.docs) {
      const remove=await db.runTransaction(async tx=>{
        const event=(await tx.get(snapshot.ref)).data();if(!event)return false;
        const owner=(await tx.get(db.collection('users').doc(event.ownerUid))).data();
        const expired=/^\d{4}-\d{2}-\d{2}$/.test(event.eventDate) && Date.parse(`${event.eventDate}T12:00:00Z`)<now()-90*86400000;
        if(!event.deletedAt && event.status!=='converted' && !inactive(owner) && !expired)return false;
        const listRef=db.collection('whatsappInvitationLists').doc(hash(`ordinary:${event.eventId}`)),phones=(await tx.get(listRef)).data()?.phones || [];
        for(const phone of phones)tx.delete(db.collection('privateEventRecipients').doc(hash(phone)).collection('events').doc(event.eventId));
        tx.delete(listRef);
        tx.delete(db.collection('invitationOnlyEvents').doc('link-index').collection('links').doc(hash(`public-invitation:short:v1:${event.eventId}`)));
        tx.update(snapshot.ref,{deletedAt:event.deletedAt || now(),status:'deleted'});return true;
      });
      if(remove){await db.recursiveDelete(snapshot.ref);removed++;}
    }
    await state.set({cursor:page.docs.length===25?page.docs.at(-1).id:null,updatedAt:now()});return {scanned:page.docs.length,removed};
  };
}
module.exports={createPrivateEventCleanup};
