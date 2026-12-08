import { httpsCallable } from '@react-native-firebase/functions';
import { auth, functions } from '../firebase/firebase';
import { requestFirebaseAppCheckToken } from '../firebase/appCheck';
export const WHATSAPP_NOTICE_VERSION='whatsapp-invitations-reminders-v2';
export const WHATSAPP_NOTICE='Send me event invitations and reminders on WhatsApp from Community Connect Australia. I can opt out anytime.';
export async function getWhatsAppPreference(){await requestFirebaseAppCheckToken();return (await httpsCallable(functions,'getMyWhatsAppPreference')({})).data;}
export async function setWhatsAppPreference(allowed,{expectedUid,onlyIfUnanswered=false}={}){
 await requestFirebaseAppCheckToken();
 if(expectedUid&&auth.currentUser?.uid!==expectedUid)throw Error('Your sign-in session changed.');
 return (await httpsCallable(functions,'setMyWhatsAppPreference')({allowed,noticeVersion:WHATSAPP_NOTICE_VERSION,
  ...(expectedUid?{expectedUid,onlyIfUnanswered}:{})})).data;
}
