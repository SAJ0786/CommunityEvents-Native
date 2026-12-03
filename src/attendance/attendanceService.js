import Constants from 'expo-constants';
import { collection, onSnapshot } from '@react-native-firebase/firestore';
import { httpsCallable } from '@react-native-firebase/functions';
import { auth, db, functions } from '../firebase/firebase';
import { createAttendanceStore } from './attendanceStore';

export const ATTENDANCE_ENABLED = Constants.expoConfig?.extra?.eventAttendanceEnabled === true;
export const attendanceStore = createAttendanceStore({
  currentUid: () => auth.currentUser?.uid || '',
  watchOwn: (uid, next, error) => onSnapshot(collection(db, 'eventAttendanceMembers', uid, 'responses'),
    snapshot => next(Object.fromEntries(snapshot.docs.map(doc => [doc.id, doc.data()]))), error),
  read: async data => (await httpsCallable(functions, 'getEventAttendance')(data)).data,
  write: async data => (await httpsCallable(functions, 'setEventAttendance')(data)).data,
  requestId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
});
