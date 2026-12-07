'use strict';
const {actorFromRecords}=require('./access-policy');
const {createHmac}=require('node:crypto');
const DAY=86400000;
// Separate from event/registration-answer retention. Never removes answers or
// re-enables sends. Minimal immutable tombstones preserve one-send deduplication.
function createMessagingCleanup({db,getAuthUser,phoneKeySecret,enabled=()=>false,now=()=>Date.now()}) {
  if(typeof getAuthUser!=='function'||typeof phoneKeySecret!=='string'||phoneKeySecret.length<32)throw Error('Messaging cleanup identity checks are not configured.');
  const phoneKey=value=>createHmac('sha256',phoneKeySecret).update(value).digest('hex');
  async function account(tx,uid) {
    if(typeof uid!=='string'||!uid)return null;
    let auth;try{auth=await getAuthUser(uid);}catch(error){if(error.code==='auth/user-not-found')return null;throw error;}
    const profile=(await tx.get(db.collection('users').doc(uid))).data();
    return auth?.uid===uid?actorFromRecords(auth,profile):null;
  }
  return async()=>{
    if(!enabled())return {skipped:true};
    const result={scanned:0,retired:0,consentRemoved:0,stale:0};
    for(const collection of ['whatsappInvitationOutbox','whatsappInvitationConsent']) {
      const cursorRef=db.collection('privateEventMaintenance').doc(collection);
      const cursor=(await cursorRef.get()).data()?.cursor;
      let query=db.collection(collection).orderBy('__name__').limit(50);if(cursor)query=query.startAfter(cursor);
      const page=await query.get();
      for(const snapshot of page.docs) {
        result.scanned++;
        const action=await db.runTransaction(async tx=>{
          const value=(await tx.get(snapshot.ref)).data();if(!value)return null;
          if(collection==='whatsappInvitationConsent') {
            const actor=await account(tx,value.recordedByUid);
            if(!actor?.phone||phoneKey(actor.phone)!==snapshot.id){tx.delete(snapshot.ref);return 'consentRemoved';}
            return null;
          }
          if(value.state==='retired')return null;
          const owner=await account(tx,value.ownerUid);
          const old=Number.isFinite(value.queuedAt)&&value.queuedAt<now()-90*DAY;
          if(!owner||old) {
            tx.set(snapshot.ref,{state:'retired',retiredAt:now(),reason:owner?'retention':'account-closed'});return 'retired';
          }
          if(value.state==='sending'&&Number.isFinite(value.startedAt)&&value.startedAt<now()-600000){
            tx.set(snapshot.ref,{...value,state:'review-required',reason:'interrupted-delivery',updatedAt:now()});return 'stale';
          }
          return null;
        });
        if(action)result[action]++;
      }
      await cursorRef.set({cursor:page.docs.length===50?page.docs.at(-1).id:null,updatedAt:now()});
    }
    return result;
  };
}
module.exports={createMessagingCleanup};
