'use strict';
const {createPrivateEventAccess}=require('./access-policy');
const {createInvitationDelivery}=require('./delivery');
const {createMetaClient,InvitationError}=require('./meta-client');

function createMessagingRuntime({db,getAuthUser,phoneKeySecret,env=process.env,fetchImpl}){
  const enabled=()=>env.WHATSAPP_INVITATIONS_ENABLED==='true'&&env.WHATSAPP_APPROVAL_CONFIRMED==='true'&&env.WHATSAPP_WEBHOOK_ENABLED==='true';
  if(!/^\d{5,30}$/.test(env.WHATSAPP_MESSAGING_ACCOUNT_ID||''))throw new InvitationError('not-configured','Configure the real messaging account before sending.');
  if(env.WHATSAPP_TEMPLATE_APPROVED!=='true')throw new InvitationError('not-configured','An approved invitation template must be configured before sending.');
  if(!env.WHATSAPP_TEMPLATE_BUTTON_URL)throw new InvitationError('not-configured','Verify the approved template button URL before sending.');
  let limits;try{limits=JSON.parse(env.WHATSAPP_INVITATION_LIMITS||'');}catch{throw new InvitationError('not-configured','Configure invitation spending limits before sending.');}
  const required=['maxGlobalMessagesPerDay','maxHostMessagesPerDay','maxGlobalMinorPerDay','maxHostMinorPerDay','reservationMinorPerMessage'];
  if(limits?.currency!=='AUD'||required.some(k=>!Number.isSafeInteger(limits[k])||limits[k]<=0)
    ||limits.maxGlobalMessagesPerDay>10000||limits.maxHostMessagesPerDay>10000)throw new InvitationError('not-configured','Review invitation spending limits before sending.');
  const client=createMetaClient({accessToken:env.WHATSAPP_ACCESS_TOKEN,phoneNumberId:env.WHATSAPP_PHONE_NUMBER_ID,
    graphVersion:env.WHATSAPP_GRAPH_VERSION,templateName:env.WHATSAPP_INVITATION_TEMPLATE,language:env.WHATSAPP_TEMPLATE_LANGUAGE,
    templateButtonUrl:env.WHATSAPP_TEMPLATE_BUTTON_URL,...(fetchImpl?{fetchImpl}:{})});
  const access=createPrivateEventAccess({db,getAuthUser,phoneKeySecret});
  return createInvitationDelivery({db,client,authoriseEvent:access.authoriseEvent,authoriseRecipient:access.authoriseRecipient,
    limits,enabled,phoneKeySecret});
}
// Receipts and STOP must keep working before activation and while sending is
// paused. This runtime has no sending client, token, template or spend budget.
function createReceiptRuntime({db,getAuthUser,phoneKeySecret}) {
  const access=createPrivateEventAccess({db,getAuthUser,phoneKeySecret});
  return createInvitationDelivery({db,authoriseEvent:access.authoriseEvent,
    authoriseRecipient:access.authoriseRecipient,enabled:()=>false,phoneKeySecret});
}
module.exports={createMessagingRuntime,createReceiptRuntime};
