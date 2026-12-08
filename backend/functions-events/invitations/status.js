'use strict';
const {createHmac}=require('node:crypto');
const {InvitationError,eventSuffix}=require('./meta-client');
const STATES=new Set(['pending','consent-required','sending','accepted','sent','delivered','read','failed','rejected','review-required','cancelled','retired']);
// Owner-only read projection; no sender or raw provider payloads.
function createInvitationStatus({db,access,phoneKeySecret}) {
 if(typeof phoneKeySecret!=='string'||phoneKeySecret.length<32||typeof access?.checkAccess!=='function')throw new InvitationError('not-configured','Invitation status is not configured.');
 const hash=value=>createHmac('sha256',phoneKeySecret).update(value).digest('hex');
 return context=>db.runTransaction(async tx=>{
  eventSuffix(context.kind,context.eventId);
  if(!(await access.checkAccess(tx,context)).canManage)throw new InvitationError('unauthorised','Only the organiser may view invitation delivery.');
  const list=(await tx.get(db.collection(context.kind==='registration'?'registrationInvitationLists':'whatsappInvitationLists')
   .doc(context.kind==='registration'?context.eventId:hash(`ordinary:${context.eventId}`)))).data();
  const phones=list?.phones||[];
  if(!Array.isArray(phones)||phones.length>50)throw new InvitationError('invalid-list','The invitation list needs review.');
  const invitations=[];
  for(const phone of phones) {
   const job=(await tx.get(db.collection('whatsappInvitationOutbox').doc(hash(`${context.kind}:${context.eventId}:${phone}`)))).data();
   invitations.push({phone,state:!job?'not-queued':STATES.has(job.state)?job.state:'review-required',
    updatedAt:Number.isFinite(job?.updatedAt)?job.updatedAt:Number.isFinite(job?.queuedAt)?job.queuedAt:null,
    deliveredAt:Number.isFinite(job?.deliveredAt)?job.deliveredAt:null,readAt:Number.isFinite(job?.readAt)?job.readAt:null});
  }
  return {kind:context.kind,eventId:context.eventId,total:invitations.length,invitations};
 });
}
module.exports={createInvitationStatus};
