export const DEFAULT_MESSAGING_LIMITS={messages:'500',spend:'20.00'};
export function parseMessagingLimits(messages,spend){
 const count=String(messages).trim(),amount=String(spend).trim();
 if(!/^\d{1,5}$/.test(count)||Number(count)>10000)throw Error('Enter a whole number from 0 to 10,000 for daily messages.');
 if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(amount))throw Error('Enter an AUD amount with up to two decimal places, such as 20.00.');
 const [whole,fraction='']=amount.split('.'),minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(minor>1000000)throw Error('The daily spending limit must be $10,000 AUD or less.');
 return {dailyMessageLimit:Number(count),dailySpendLimitMinor:minor};
}
export function messagingLimitError(error){
 const code=String(error?.code||'').replace(/^functions\//,'');
 if(code==='aborted')return 'Another admin changed these limits. Reload the current settings, then save your changes again.';
 if(code==='permission-denied'||code==='unauthenticated')return 'Only a signed-in Super Admin can manage WhatsApp limits.';
 return 'WhatsApp limits could not be confirmed. Your entries are kept. Reload the current limits before retrying.';
}
