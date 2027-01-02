'use strict';
const {InvitationError}=require('./meta-client');
const DEFAULT_LIMITS=Object.freeze({dailyMessageLimit:500,dailySpendLimitMinor:2000});
function validateLimits(value){
 if(!Number.isSafeInteger(value?.dailyMessageLimit)||value.dailyMessageLimit<0||value.dailyMessageLimit>10000
  ||!Number.isSafeInteger(value?.dailySpendLimitMinor)||value.dailySpendLimitMinor<0||value.dailySpendLimitMinor>1000000)
  throw new InvitationError('invalid-limits','Enter 0–10,000 messages and an AUD daily budget between $0 and $10,000, with at most two decimal places.');
 return {dailyMessageLimit:value.dailyMessageLimit,dailySpendLimitMinor:value.dailySpendLimitMinor};
}
function currentLimits(saved){
 if(saved?.currency!==undefined&&saved.currency!=='AUD')throw new InvitationError('invalid-limits','WhatsApp daily limits must use AUD.');
 return saved===undefined?{...DEFAULT_LIMITS}:validateLimits(saved);
}
const limitsRef=db=>db.collection('whatsappInvitationControl').doc('limits');
module.exports={DEFAULT_LIMITS,validateLimits,currentLimits,limitsRef};
