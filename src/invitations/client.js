import Constants from 'expo-constants';
import { httpsCallable } from '@react-native-firebase/functions';
import { functions } from '../firebase/firebase';
import { requestFirebaseAppCheckToken } from '../firebase/appCheck';
import { createPrivateEventsClient } from './privateClient';

export const PRIVATE_EVENTS_ENABLED = Constants.expoConfig?.extra?.privateEventsEnabled === true;
async function invoke(name,data) {
  await requestFirebaseAppCheckToken();
  return httpsCallable(functions,name)(data);
}
export const privateEvents = createPrivateEventsClient(invoke,{enabled:PRIVATE_EVENTS_ENABLED});
