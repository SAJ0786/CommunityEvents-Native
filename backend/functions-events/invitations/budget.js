'use strict';
const { InvitationError } = require('./meta-client');
const {currentLimits,limitsRef}=require('./limits-policy');
// Conservative reservations, not billing estimates. Operator must configure a
// ceiling per attempt that covers the selected template's current cost. Every
// attempted send consumes a reservation, including ambiguous/failed outcomes.
async function prepareBudget({tx,db,keyFor,ownerUid,now,limits}) {
  const fields=['maxGlobalMessagesPerDay','maxHostMessagesPerDay','maxGlobalMinorPerDay','maxHostMinorPerDay','reservationMinorPerMessage'];
  if(limits?.currency!=='AUD'||fields.some(k=>!Number.isSafeInteger(limits[k])||limits[k]<=0)
      ||limits.maxGlobalMessagesPerDay>10000||limits.maxHostMessagesPerDay>10000) {
    throw new InvitationError('budget-not-configured','Sending requires explicit daily spending and message limits.');
  }
  // Read the mutable admin cap in the same transaction as consumption. A cap
  // reduction conflicts with an in-flight claim and is rechecked on retry.
  let caps;try{caps=currentLimits((await tx.get(limitsRef(db))).data());}catch{throw new InvitationError('budget-not-configured','WhatsApp daily limits need review.');}
  const day=new Date(now).toISOString().slice(0,10); // Documented UTC accounting day.
  const refs=[db.collection('whatsappInvitationBudgets').doc('global:'+day),
    db.collection('whatsappInvitationBudgets').doc('host:'+day+':'+keyFor(ownerUid))];
  const saved=await Promise.all(refs.map(async ref=>(await tx.get(ref)).data()));
  const ceilings=[[caps.dailyMessageLimit,caps.dailySpendLimitMinor],
    [Math.min(limits.maxHostMessagesPerDay,caps.dailyMessageLimit),Math.min(limits.maxHostMinorPerDay,caps.dailySpendLimitMinor)]];
  const values=saved.map((value,i)=>{
    if(value&&(value.currency!=='AUD'||!Number.isSafeInteger(value.messages)||value.messages<0||!Number.isSafeInteger(value.reservedMinor)||value.reservedMinor<0)) {
      throw new InvitationError('budget-not-configured','Spending counters need review.');
    }
    const messages=(value?.messages||0)+1,reservedMinor=(value?.reservedMinor||0)+limits.reservationMinorPerMessage;
    if(!Number.isSafeInteger(reservedMinor)||messages>ceilings[i][0]||reservedMinor>ceilings[i][1])throw new InvitationError('budget-limit','Daily invitation limit reached.');
    return {currency:'AUD',day,messages,reservedMinor,updatedAt:now};
  });
  // Caller performs all other reads before committing these alongside sending.
  return {day,reservedMinor:limits.reservationMinorPerMessage,write:()=>refs.forEach((ref,i)=>tx.set(ref,values[i]))};
}
module.exports={prepareBudget};
