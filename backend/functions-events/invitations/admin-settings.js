'use strict';
const {InvitationError,safeId}=require('./meta-client');
const {actorFromRecords}=require('./access-policy');
const {validateLimits,currentLimits,limitsRef}=require('./limits-policy');
function createMessagingSettings({db,getAuthUser,now=()=>Date.now(),sendingEnabled=()=>false}){
 async function user(request){
  const uid=request.auth?.uid;
  if(!request.app?.appId||!safeId(uid)||request.auth?.token?.firebase?.sign_in_provider==='anonymous')throw new InvitationError('unauthorised','Sign in as a Super Admin using the current app.');
  let auth;try{auth=await getAuthUser(uid);}catch{throw new InvitationError('unauthorised','Sign in as a Super Admin using the current app.');}
  if(auth?.uid!==uid||auth.disabled)throw new InvitationError('unauthorised','This account cannot manage WhatsApp settings.');
  return auth;
 }
 async function authorise(tx,auth){
  const profile=(await tx.get(db.collection('users').doc(auth.uid))).data();
  if(actorFromRecords(auth,profile)?.role!=='superAdmin')throw new InvitationError('unauthorised','Only Super Admins can change whole-app WhatsApp limits.');
 }
 async function read(tx,timestamp){
  const ref=limitsRef(db),saved=(await tx.get(ref)).data(),limits=currentLimits(saved),day=new Date(timestamp).toISOString().slice(0,10);
  const usage=(await tx.get(db.collection('whatsappInvitationBudgets').doc('global:'+day))).data();
  const control=(await tx.get(db.collection('whatsappInvitationControl').doc('outbound'))).data();
  if(usage&&(usage.currency!=='AUD'||!Number.isSafeInteger(usage.messages)||usage.messages<0||!Number.isSafeInteger(usage.reservedMinor)||usage.reservedMinor<0))throw new InvitationError('unavailable','Sending totals need review. Limits have not been changed.');
  const revision=saved?.revision??0;
  if(!Number.isSafeInteger(revision)||revision<0)throw new InvitationError('unavailable','Settings need review. Limits have not been changed.');
  return {ref,controlPaused:control?.paused===true,view:{...limits,currency:'AUD',revision,day,resetTimeZone:'UTC',messagesUsed:usage?.messages||0,reservedSpendMinor:usage?.reservedMinor||0,
   sendingEnabled:sendingEnabled()===true,paused:control?.paused===true||limits.dailyMessageLimit===0||limits.dailySpendLimitMinor===0}};
 }
 async function getWhatsAppMessagingSettings(request){
  const auth=await user(request);
  return db.runTransaction(async tx=>{await authorise(tx,auth);return (await read(tx,now())).view;});
 }
 async function setWhatsAppMessagingSettings(request){
  const auth=await user(request),data=request.data||{},limits=validateLimits(data);
  if(!Number.isSafeInteger(data.expectedRevision)||data.expectedRevision<0)throw new InvitationError('invalid-limits','Reload the current settings before saving.');
  return db.runTransaction(async tx=>{
   await authorise(tx,auth);const timestamp=now(),{ref,view,controlPaused}=await read(tx,timestamp);
   if(data.expectedRevision!==view.revision)throw new InvitationError('conflict','Another admin changed these limits. Reload the current settings before saving.');
   const revision=view.revision+1;if(!Number.isSafeInteger(revision))throw new InvitationError('unavailable','Settings need review.');
   tx.set(ref,{...limits,currency:'AUD',revision,updatedAt:timestamp,updatedBy:auth.uid});
   tx.set(ref.collection('history').doc(String(revision)),{...limits,currency:'AUD',revision,previousMessageLimit:view.dailyMessageLimit,previousSpendLimitMinor:view.dailySpendLimitMinor,updatedAt:timestamp,updatedBy:auth.uid});
   // Changing a cap never resets or rewrites today's consumption.
   return {...view,...limits,revision,paused:controlPaused||limits.dailyMessageLimit===0||limits.dailySpendLimitMinor===0};
  });
 }
 return {getWhatsAppMessagingSettings,setWhatsAppMessagingSettings};
}
module.exports={createMessagingSettings};
