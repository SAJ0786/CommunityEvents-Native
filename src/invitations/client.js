import Constants from 'expo-constants';
import { httpsCallable } from '@react-native-firebase/functions';
import { functions } from '../firebase/firebase';
import { requestFirebaseAppCheckToken } from '../firebase/appCheck';
import { createPrivateEventsClient } from './privateClient';

export const PRIVATE_EVENTS_ENABLED = Constants.expoConfig?.extra?.privateEventsEnabled === true;
// Registration-private endpoints have an independent rollout and secret binding.
export const PRIVATE_REGISTRATION_EVENTS_ENABLED = PRIVATE_EVENTS_ENABLED
  && Constants.expoConfig?.extra?.privateRegistrationEventsEnabled === true;
async function invoke(name,data) {
  await requestFirebaseAppCheckToken();
  return httpsCallable(functions,name)(data);
}
export const privateEvents = createPrivateEventsClient(invoke,{enabled:PRIVATE_EVENTS_ENABLED});
