import {httpsCallable} from '@react-native-firebase/functions';
import {functions} from '../firebase/firebase';
import {requestFirebaseAppCheckToken} from '../firebase/appCheck';
async function invoke(name,data={}){await requestFirebaseAppCheckToken();return (await httpsCallable(functions,name)(data)).data;}
export const messagingAdmin={get:()=>invoke('getWhatsAppMessagingSettings'),save:data=>invoke('setWhatsAppMessagingSettings',data)};
