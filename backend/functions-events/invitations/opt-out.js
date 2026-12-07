'use strict';
const {createHmac}=require('node:crypto');
const {normalisePhone}=require('./meta-client');
// Only wire to an authenticated, account-scoped webhook. Unknown identities are
// persisted and pause all outbound sends until explicitly resolved by an operator.
function createOptOutHandler({db,delivery,phoneKeySecret,now=()=>Date.now()}) {
  if(typeof phoneKeySecret!=='string'||phoneKeySecret.length<32)throw Error('Opt-out persistence is not configured.');
  return async({phone,userId,messageId})=>{
    let number;try{number=normalisePhone(phone);}catch{}
    if(number)return delivery.revokeConsent({phone:number});
    const identity=typeof userId==='string'&&userId.length<=256?userId:null;
    const message=typeof messageId==='string'&&messageId.length<=512?messageId:null;
    if(!identity&&!message)throw Error('Opt-out identity is unavailable; retry rather than acknowledge.');
    const id=createHmac('sha256',phoneKeySecret).update(identity||message).digest('hex');
    await db.runTransaction(async tx=>{
      const ref=db.collection('whatsappInvitationOptOutReview').doc(id);
      const prior=(await tx.get(ref)).data();
      tx.set(ref,{userId:identity,messageId:message,reason:'unresolved-opt-out',createdAt:prior?.createdAt||now(),updatedAt:now()});
      tx.set(db.collection('whatsappInvitationControl').doc('outbound'),{paused:true,reason:'unresolved-opt-out',updatedAt:now()});
    });
  };
}
module.exports={createOptOutHandler};
