export function invitationDeliveryStatus(row) {
 const state=row?.state;
 const labels={'not-queued':'Not sent',pending:'Queued',blocked:'Paused or sending limit reached','consent-required':'Consent required',sending:'Sending',accepted:'Accepted by WhatsApp',sent:'Sent',
  delivered:'Delivered',read:'Read',failed:'Failed',rejected:'Not accepted','review-required':'Needs review',cancelled:'Cancelled',retired:'History unavailable'};
 const delivered=state==='delivered'||state==='read',read=state==='read';
 const notSent=!state||['not-queued','consent-required','pending','blocked','cancelled','retired'].includes(state);
 return {label:labels[state]||'Status unavailable',delivered,read,
  deliveredLabel:delivered?'Confirmed':notSent?'—':'Not confirmed',readLabel:read?'Confirmed':notSent?'—':'Not reported'};
}
