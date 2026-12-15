import HorizontalStrip from './src/components/HorizontalStrip';
import { clearAccountDeviceAlerts } from './src/services/reminders';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  FlatList,
  Image,
  Linking,
  Alert,
  Platform,
  Pressable,
  Share,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { appVersion, appBuild } from './src/services/appVersion';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as ScreenOrientation from 'expo-screen-orientation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onIdTokenChanged, signOut } from '@react-native-firebase/auth';
import AppHeader from './src/components/AppHeaderModern';
import AccountMenuSheet from './src/components/AccountMenuSheet';
import useMenuNavigationInset from './src/components/useMenuNavigationInset';
import { isPublicPlayableLiveEvent } from './src/utils/liveVideo';
import AppErrorBoundary from './src/components/AppErrorBoundary';
import ModuleEntryScreen from './src/components/ModuleEntryScreen';
import CompleteProfileScreen from './src/components/CompleteProfileScreen';
import StoreUpdateNotice from './src/components/StoreUpdateNotice';
import BrandedStartupScreen from './src/components/BrandedStartupScreen';
import PrivateEventsScreen from './src/invitations/PrivateEventsScreen';
import WhatsAppPreference from './src/invitations/WhatsAppPreference';
import {invitationResultMessage} from './src/invitations/HostInvitationOptions';
import { PRIVATE_EVENTS_ENABLED, privateEvents } from './src/invitations/client';
import RequiredStoreUpdateGate, { useRequiredStoreVersion } from './src/components/RequiredStoreUpdateGate';
import { useCityCatalogueRefresh } from './src/services/cityCatalogue';
import { memberEntryState } from './src/utils/memberProfile';
import AuthDiagnosticReportButton from './src/components/AuthDiagnosticReportButton';
import AdminDashboardScreen from './src/components/AdminDashboardScreen';
import AzaanPlaybackController from './src/components/AzaanPlaybackController';
import NotificationsDrawer from './src/components/NotificationsDrawer';
import BottomNavigation from './src/components/BottomNavigation';
import BulkShareScreen from './src/components/BulkShareScreen';
import AddEventChoice from './src/components/AddEventChoice';
import RegistrationPrototypeScreen from './src/components/RegistrationPrototypeScreen';
import RegistrationScreen from './src/components/RegistrationScreen';
import { REGISTRATION_ENABLED, firebaseRegistration } from './src/registration/firebaseRegistration';
import { parseEventShareLink, parseInvitationLink } from './src/utils/eventLinks';
import { getWhatsAppPreference, setWhatsAppPreference } from './src/invitations/preferenceClient';
import {persistLoginWhatsAppChoice} from './src/invitations/loginConsent';
import { registrationEventFeed } from './src/registration/eventFeed';
import RegistrationEventDetails from './src/components/RegistrationEventDetails';
import CalendarScreen from './src/components/CalendarScreen';
import CreateEventForm from './src/components/CreateEventForm';
import CitySelector from './src/components/CitySelector';
import EventCard from './src/components/EventCard';
import EventDetailsModal from './src/components/EventDetailsModal';
import FeedbackScreen from './src/components/FeedbackScreen';
import FavouritesScreen from './src/components/FavouritesScreen';
import HomeFilters, { EventPresetStrip } from './src/components/HomeFilters';
import HijriCalendarScreen from './src/components/HijriCalendarScreen';
import InboxScreen from './src/components/InboxScreen';
import EventMapView from './src/components/EventMapView';
import MyEventsScreen from './src/components/MyEventsScreen';
import NativeLiveStreamModal from './src/components/NativeLiveStreamModal';
import ProfileScreen from './src/components/ProfileScreen';
import RecurringEventForm from './src/components/RecurringEventForm';
import StreamedVideosScreen from './src/components/StreamedVideosScreen';
import BusinessDirectoryModule from './src/business/BusinessDirectoryModule';
import BusinessNotificationsScreen from './src/business/BusinessNotificationsScreen';
import { listenUserNotifications } from './src/services/businessNotifications';
import { auth, confirmPhoneVerification, ensureFirebaseSession, sendPhoneVerification, setNativeDisplayName } from './src/firebase/firebase';
import { compareEventsByDateTime, createEventSubmission, createRecurringEventSeries, getFutureSeriesEvents, prepareFutureSeriesEdit, deleteEventSeries, deleteEventSubmission, getPublicEvents, getUserEventSubmissions, listenActiveEvents, prepareHomeEvents, setEventVisibility, updateEventSeries, updateEventSubmission } from './src/services/events';
import { uploadEventPoster } from './src/services/images';
import { completeMemberProfile, deleteMyAccountAndEvents, ensureUserProfile, getUserProfile, migratePhoneAccount, toggleSavedEvent, updateUserPreferences } from './src/services/users';
import { cancelFavouriteReminder, getEventReminder, initializeDefaultPrayerReminders, scheduleFavouriteReminder } from './src/services/reminders';
import { listenForDevicePushTokenChanges, registerDevicePushNotifications, unregisterDevicePushNotifications, listenForBusinessPushOpens } from './src/services/pushNotifications';
import { getNearbyPosition, nearbyLocationMessage } from './src/services/deviceLocation';
import { getPrayerLocation } from './src/utils/prayerLocations';
import { EVENT_TYPE_GROUPS } from './src/utils/eventOptions';
import { canArrangeEventNiaz, matchesEventPeriod } from './src/utils/eventBrowseOptions';
import { DEFAULT_CITY, cityLabel, getEventMetroArea, normalizeCity } from './src/utils/cities';
import { colors, quickAccess, radius, shadow, spacing, typography, withAlpha } from './src/theme';
import { friendlyError, isCallableTokenTaskError } from './src/utils/errors';
import { LEGAL_DOCUMENT_VERSION } from './src/config/legal';
import { buildAppShareContent } from './src/utils/storeLinks';
import { recordAuthenticationFailure } from './src/services/diagnostics/authFailures';
import {
  clearDiagnosticUser,
  initializeDiagnostics,
  logDiagnostic,
  recordNonFatalError,
  setDiagnosticContext,
  setDiagnosticUser,
} from './src/services/diagnostics';

const logo = require('./assets/logo.png');
const CITY_STORAGE_KEY = '@community-events/selected-city';
const MODULE_STORAGE_KEY = '@community-connect/default-module';
const AUTO_EVENT_REFRESH_MS = 60000;
const PROFILE_LOAD_TIMEOUT_MS = 15000;
const EMPTY_HOME_FILTERS = {
  organiser: '',
  eventType: '',
  audienceType: '',
  period: '',
  hostName: '',
  suburb: '',
};

// Keep Android/iOS large-text accessibility enabled while preventing extreme
// display/font zoom from breaking navigation, compact cards and form controls.
// Users can still use the OS magnifier and all text remains scalable to 135%.
// Keep Dynamic Type useful without allowing large accessibility settings to
// destroy compact cards, forms, and dashboard grids on smaller phones.
Text.defaultProps = { ...(Text.defaultProps || {}), maxFontSizeMultiplier: 1.15 };
TextInput.defaultProps = { ...(TextInput.defaultProps || {}), maxFontSizeMultiplier: 1.15 };

function withTimeout(promise, milliseconds, code = 'unavailable') {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error('The service is taking too long to respond.');
      error.code = code;
      reject(error);
    }, milliseconds);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

function localDateString(offsetDays = 0) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function eventCoordinates(event = {}) {
  const address = event.address || {};
  const latitude = Number(address.latitude ?? address.lat ?? event.latitude ?? event.lat ?? event.geo?.latitude ?? event.geo?.lat);
  const longitude = Number(address.longitude ?? address.lng ?? address.lon ?? event.longitude ?? event.lng ?? event.lon ?? event.geo?.longitude ?? event.geo?.lng);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}

function eventDistanceKm(from, event) {
  const to = eventCoordinates(event);
  if (!from || !to) return null;
  const radians = degrees => Number(degrees) * Math.PI / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function filterHomeEvents(events, query, filters) {
  let displayed = [...events];
  if (filters.period) {
    displayed = displayed.filter(event => matchesEventPeriod(event, filters.period));
  }
  if (filters.organiser) {
    displayed = displayed.filter(event => {
      const organiserType = event.organiserType || event.organisationType || 'private';
      const isPrivate = organiserType === 'private';
      return filters.organiser === 'private' ? isPrivate : !isPrivate;
    });
  }
  if (filters.eventType) {
    const communityTypes = EVENT_TYPE_GROUPS.find(group => group.key === 'community')?.eventTypes || [];
    displayed = displayed.filter(event => {
      const eventType = event.eventTypeDisplay || event.customEventType || event.eventType;
      return filters.eventType === 'Community'
        ? communityTypes.includes(eventType)
        : eventType === filters.eventType;
    });
  }
  if (filters.audienceType) {
    displayed = displayed.filter(event => {
      const audience = event.audienceType === 'Mixed Audience' ? 'Family Event' : event.audienceType;
      return audience === filters.audienceType;
    });
  }
  if (filters.hostName.trim()) {
    const host = filters.hostName.trim().toLowerCase();
    displayed = displayed.filter(event => String(event.hostName || '').toLowerCase().includes(host));
  }
  if (filters.suburb.trim()) {
    const suburb = filters.suburb.trim().toLowerCase();
    displayed = displayed.filter(event => String(event.address?.suburb || event.suburb || '').toLowerCase().includes(suburb));
  }

  if (query.trim()) {
    const stopWords = new Set(['event', 'events', 'this', 'the', 'in', 'on', 'at', 'for', 'a', 'an', 'of', 'to', 'and', 'is', 'are', 'near', 'around', 'my', 'show', 'me', 'find', 'all', 'please']);
    const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const audienceWords = { kid: 'kids', kids: 'kids', child: 'kids', children: 'kids', lady: 'ladies', ladies: 'ladies', women: 'ladies', gent: 'gents', gents: 'gents', men: 'gents', family: 'family', mixed: 'family' };
    const tokens = query.toLowerCase().split(/\s+/)
      .map(token => token.replace(/[^a-z0-9]/g, ''))
      .filter(token => token && !stopWords.has(token));
    if (tokens.length) {
      displayed = displayed.filter(event => {
        const audience = event.audienceType || event.audience || '';
        const haystack = [
          event.eventType,
          event.eventTypeDisplay,
          event.hostName,
          event.eventSubject,
          event.address?.suburb,
          event.address?.fullAddress,
          audience,
          event.speakerName,
        ].filter(Boolean).join(' ').toLowerCase();
        let eventMonth = '';
        try {
          eventMonth = months[new Date(`${event.eventDate}T00:00:00`).getMonth()] || '';
        } catch {}
        return tokens.every(token => {
          if (haystack.includes(token)) return true;
          if (months.includes(token)) return eventMonth === token;
          const audienceWord = audienceWords[token];
          if (!audienceWord) return false;
          const normalizedAudience = audience.toLowerCase();
          if (audienceWord === 'family') return normalizedAudience.includes('family') || normalizedAudience.includes('mixed');
          return normalizedAudience.includes(audienceWord);
        });
      });
    }
  }
  return displayed.sort(compareEventsByDateTime);
}

function EmptyState({ title, text }) {
  return (
    <View style={styles.loadingCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function MainApp() {
  const checkRequiredVersion = useRequiredStoreVersion();
  const cityCatalogueVersion = useCityCatalogueRefresh();
  const menuLayout = useMenuNavigationInset();
  const { width: viewportWidth, fontScale } = useWindowDimensions();
  const compactEventsLayout = viewportWidth / Math.max(fontScale, 1) < 390;
  const [appModule, setAppModule] = useState('events');
  const [preferredModule, setPreferredModule] = useState('events');
  const [directoryTab, setDirectoryTab] = useState('home');
  const [directoryFilter, setDirectoryFilter] = useState(null);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [businessListingOpen, setBusinessListingOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationsDrawerOpen, setNotificationsDrawerOpen] = useState(false);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [selectedCity, setSelectedCity] = useState(DEFAULT_CITY);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [privateTarget,setPrivateTarget] = useState(null);
  const [pendingInvitation,setPendingInvitation]=useState(null);
  const privateCreateKey=useRef(null);
  const [streamEvent, setStreamEvent] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [hostInboxThreadId, setHostInboxThreadId] = useState('');
  const [azaanManualPlayRequest, setAzaanManualPlayRequest] = useState(0);
  const [registrationTarget, setRegistrationTarget] = useState(null);
  const [registrationOnly, setRegistrationOnly] = useState(false);
  const [registrationEvents, setRegistrationEvents] = useState([]);
  const [hostRegistrationEvents, setHostRegistrationEvents] = useState([]);
  const [attendingRegistrationEvents, setAttendingRegistrationEvents] = useState([]);
  const [registrationRefresh, setRegistrationRefresh] = useState(0);
  const [registrationError, setRegistrationError] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [guestAccessGranted, setGuestAccessGranted] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileRetry, setProfileRetry] = useState(0);
  const profileRequestRef = useRef(0);
  const loginConsentRef = useRef(null);
  const [profileError, setProfileError] = useState('');
  const [savingEventId, setSavingEventId] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');
  const [editingEvent, setEditingEvent] = useState(null);
  const [myEvents, setMyEvents] = useState([]);
  const [myEventsLoading, setMyEventsLoading] = useState(true);
  const [myEventsError, setMyEventsError] = useState('');
  const [deleteBusyId, setDeleteBusyId] = useState('');
  const [deleteSeriesBusyId, setDeleteSeriesBusyId] = useState('');
  const [visibilityBusyId, setVisibilityBusyId] = useState('');
  const [homeQuery, setHomeQuery] = useState('');
  const [showHomeFilters, setShowHomeFilters] = useState(false);
  const [homeFilters, setHomeFilters] = useState(EMPTY_HOME_FILTERS);
  const [homeViewMode, setHomeViewMode] = useState('list');
  const [nearbyEventsOnly, setNearbyEventsOnly] = useState(false);
  const [eventUserLocation, setEventUserLocation] = useState(null);
  const [liveOnly, setLiveOnly] = useState(false);
  const livePulse = useRef(new Animated.Value(1)).current;
  const [createMode, setCreateMode] = useState('');
  const hasEventsRef = useRef(false);

  useEffect(() => listenUserNotifications(
    currentUser?.isAnonymous ? null : currentUser?.uid,
    rows => setNotificationUnreadCount(rows.filter(item => item.read !== true).length),
    () => setNotificationUnreadCount(0),
  ), [currentUser?.uid, currentUser?.isAnonymous]);

  const isGuest = !currentUser || currentUser.isAnonymous;

  useEffect(() => {
    initializeDiagnostics()
      .then(() => logDiagnostic('APP_NAVIGATION_READY'))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setDiagnosticContext({
      current_screen: appModule === 'directory' ? `Business:${directoryTab}` : `Events:${activeTab}`,
      feature: appModule === 'directory' ? 'business_directory' : 'events',
      authentication_state: isGuest ? 'guest' : 'authenticated',
    });
    logDiagnostic('SCREEN_CHANGED', { module: appModule, screen: appModule === 'directory' ? directoryTab : activeTab });
  }, [activeTab, appModule, directoryTab, isGuest]);

  useEffect(() => {
    if (currentUser?.uid && !currentUser.isAnonymous) setDiagnosticUser(currentUser.uid);
    else clearDiagnosticUser();
  }, [currentUser?.isAnonymous, currentUser?.uid]);

  useEffect(() => {
    let loadedUid = null;
    const unsubscribe = onIdTokenChanged(auth, user => {
      if (user?.uid && user.uid === loadedUid) return;
      if (loadedUid && loadedUid !== user?.uid) clearAccountDeviceAlerts().catch(error => recordNonFatalError(error, { feature: 'reminders', operation: 'clear_previous_account' }));
      loadedUid = user?.uid || null;
      const activeRequest = ++profileRequestRef.current;
      setCurrentUser(user);
      setAuthResolved(true);
      setProfile(null);
      setProfileError('');

      if (!user || user.isAnonymous) {
        setProfileLoading(false);
        return;
      }

      setProfileLoading(true);
      const loginConsent = loginConsentRef.current || {};
      loginConsentRef.current = null;
      const profilePromise = withTimeout((async () => {
        const authoritative = ensureUserProfile(user.uid, {
          email: user.email || '', phone: user.phoneNumber || '', phoneVerified: Boolean(user.phoneNumber), ...loginConsent,
        });
        authoritative.catch(() => {}); // Observe early failure while the independent device-cache read settles.
        // Firestore's device cache lets completed members enter immediately.
        // Still refresh authoritative roles/account state in the background.
        try {
          const cached = await getUserProfile(user.uid, { cacheOnly: true });
          if (activeRequest === profileRequestRef.current && memberEntryState(user, cached, false) === 'ready') {
            setProfile(cached); setProfileLoading(false);
          }
        } catch { /* A first login has no cached profile. */ }
        const current = await authoritative;
        if (memberEntryState(user, current, false) === 'complete-profile' && user.phoneNumber) {
          if (activeRequest === profileRequestRef.current) { setProfile(current); setProfileLoading(false); }
          try { await migratePhoneAccount(); return await getUserProfile(user.uid); }
          catch { return current; }
        }
        return current;
      })(), PROFILE_LOAD_TIMEOUT_MS);

      profilePromise
        .then(value => {
          if (activeRequest === profileRequestRef.current) setProfile(value);
        })
        .catch(err => {
          if (activeRequest === profileRequestRef.current) {
          setProfileError(friendlyError(err, 'Could not initialize your profile.'));
          }
        })
        .finally(() => {
          if (activeRequest === profileRequestRef.current) setProfileLoading(false);
        });
    });

    return () => {
      profileRequestRef.current += 1;
      unsubscribe();
    };
  }, [profileRetry]);

  useEffect(() => {
    let active = true;

    AsyncStorage.getItem(CITY_STORAGE_KEY)
      .then(value => {
        if (active && value) setSelectedCity(normalizeCity(value));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser?.uid || currentUser.isAnonymous || !profile) return undefined;
    let cancelled = false;
    let registrationPromise = null;
    // Keep registration for essential service notifications. Optional-channel
    // preferences are enforced by the server, not by deleting the device token.
    const registerPushToken = () => {
      if (cancelled || registrationPromise) return;
      registrationPromise = registerDevicePushNotifications(currentUser.uid, () => !cancelled)
        .catch(error => {
          if (!cancelled) recordNonFatalError(error, {
            feature: 'notifications',
            operation: 'register_business_push_token',
            current_screen: 'App startup',
          });
        })
        .finally(() => {
          registrationPromise = null;
        });
    };
    registerPushToken();
    if (profile.prayerRemindersEnabled !== false) {
      initializeDefaultPrayerReminders(getPrayerLocation(selectedCity || profile.defaultCity || DEFAULT_CITY))
        .catch(error => {
          if (!cancelled) recordNonFatalError(error, {
            feature: 'notifications',
            operation: 'schedule_prayer_reminders',
            current_screen: 'App startup',
          });
        });
    }
    const removeTokenListener = listenForDevicePushTokenChanges(currentUser.uid, error => {
      if (!cancelled) recordNonFatalError(error, { feature: 'notifications', operation: 'refresh_push_token' });
    });
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') registerPushToken();
    });
    return () => {
      cancelled = true;
      removeTokenListener();
      appStateSubscription.remove();
    };
  }, [
    currentUser?.isAnonymous,
    currentUser?.uid,
    profile?.businessNotificationsEnabled,
    profile?.defaultCity,
    profile?.prayerRemindersEnabled,
    profile?.pushNotificationsEnabled,
    Boolean(profile),
    selectedCity,
    cityCatalogueVersion,
  ]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(MODULE_STORAGE_KEY).then(value => {
      if (!active || !['events', 'directory'].includes(value)) return;
      setPreferredModule(value);
      setAppModule(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handlePreferredModuleChange = useCallback(module => {
    if (!['events', 'directory'].includes(module)) return;
    setPreferredModule(module);
    AsyncStorage.setItem(MODULE_STORAGE_KEY, module).catch(() => {});
  }, []);

  const loadEvents = useCallback(async ({ refresh = false, silent = false } = {}) => {
    if (!refresh && !silent) setLoading(true);
    if (!silent) setError('');

    try {
      const loaded = await getPublicEvents();
      hasEventsRef.current = loaded.length > 0;
      setEvents(loaded);
      setError('');
    } catch (err) {
      recordNonFatalError(err, { feature: 'events', operation: 'load_public_events', current_screen: 'Home' });
      if (!silent || !hasEventsRef.current) {
        setError(friendlyError(err, 'Could not load events.'));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [currentUser?.isAnonymous, currentUser?.uid, loadEvents]);

  useEffect(() => {
    if (!currentUser?.uid || currentUser.isAnonymous) return undefined;
    return listenActiveEvents(
      loaded => {
        hasEventsRef.current = loaded.length > 0;
        setEvents(loaded);
        setError('');
      },
      eventError => setError(friendlyError(eventError, 'Could not update events automatically.'))
    );
  }, [currentUser?.isAnonymous, currentUser?.uid]);

  useEffect(() => {
    setSelectedEvent(current => {
      if (!current?.id) return current;
      return events.find(item => item.id === current.id) || current;
    });
    setStreamEvent(current => {
      if (!current?.id) return current;
      return events.find(item => item.id === current.id) || current;
    });
  }, [events]);

  useEffect(() => {
    const refreshSilently = () => {
      loadEvents({ silent: true });
    };

    const interval = setInterval(refreshSilently, AUTO_EVENT_REFRESH_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refreshSilently();
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [loadEvents]);

  useEffect(() => {
    let active = true;

    async function loadMyEvents() {
      if (!currentUser?.uid || currentUser.isAnonymous) {
        setMyEvents([]);
        setMyEventsLoading(false);
        return;
      }

      setMyEventsLoading(true);
      setMyEventsError('');

      try {
        const loaded = await getUserEventSubmissions(currentUser.uid);
        if (active) setMyEvents(loaded);
      } catch (err) {
        if (active) setMyEventsError(friendlyError(err, 'Could not load your events.'));
      } finally {
        if (active) setMyEventsLoading(false);
      }
    }

    loadMyEvents();

    return () => {
      active = false;
    };
  }, [currentUser?.isAnonymous, currentUser?.uid, createSuccess]);

  useEffect(() => {
    let active = true;
    if (!REGISTRATION_ENABLED) return undefined;
    const api = firebaseRegistration({ enabled: true });
    const publish = setter => rows => { if (active) setter(rows); };
    const publicLoad = registrationEventFeed(api, 'public', selectedCity, publish(setRegistrationEvents));
    const mineLoad = currentUser?.uid && !currentUser.isAnonymous ? registrationEventFeed(api, 'mine', undefined, publish(setHostRegistrationEvents)) : Promise.resolve([]);
    const attendingLoad = currentUser?.uid && !currentUser.isAnonymous ? registrationEventFeed(api, 'attending', undefined, publish(setAttendingRegistrationEvents)) : Promise.resolve([]);
    Promise.all([publicLoad, mineLoad, attendingLoad]).then(([publicRows, ownRows, attendingRows]) => {
      if (active) setRegistrationError('');
      // Device reminders are independent of drawing the event list.
      const rows = [...new Map([...publicRows, ...ownRows, ...attendingRows].map(event => [event.id, event])).values()];
      Promise.allSettled(rows.map(event => getEventReminder(event.id, event)));
    }).catch(err => {
      if (!isCallableTokenTaskError(err)) recordNonFatalError(err, { feature: 'registration', operation: 'load_registration_events', current_screen: 'Home' });
      if (active) setRegistrationError(friendlyError(err, 'Could not load registration events.'));
    });
    const timer = setInterval(() => { if (active) setRegistrationRefresh(value => value + 1); }, AUTO_EVENT_REFRESH_MS);
    return () => { active = false; clearInterval(timer); };
  }, [currentUser?.uid, currentUser?.isAnonymous, profile?.role, selectedCity, registrationRefresh, cityCatalogueVersion]);

  useEffect(() => {
    setSelectedEvent(current => {
      if (!current?.registrationOnly) return current;
      return [...registrationEvents, ...hostRegistrationEvents, ...attendingRegistrationEvents].find(event => event.id === current.id) || null;
    });
  }, [registrationEvents, hostRegistrationEvents, attendingRegistrationEvents]);

  useEffect(() => {
    setRegistrationEvents([]); setHostRegistrationEvents([]); setAttendingRegistrationEvents([]);
    setRegistrationError('');
    setSelectedEvent(current => current?.registrationOnly ? null : current);
    setRegistrationTarget(null);
  }, [currentUser?.uid, currentUser?.isAnonymous, profile?.role, selectedCity]);

  const visibleEvents = useMemo(
    () => prepareHomeEvents([...events, ...registrationEvents], selectedCity).filter(event => event.isLive || event.eventDate >= localDateString()),
    [events, registrationEvents, selectedCity, cityCatalogueVersion]
  );

  const liveEventCount = useMemo(() => events.filter(isPublicPlayableLiveEvent).length, [events]);
  const displayedEvents = useMemo(() => {
    const filtered = filterHomeEvents(registrationOnly ? visibleEvents.filter(event => event.registrationOnly) : visibleEvents, homeQuery, homeFilters);
    const liveFiltered = liveOnly ? filtered.filter(event => event.isLive) : filtered;
    if (!nearbyEventsOnly || !eventUserLocation) return liveFiltered;
    return liveFiltered.slice().sort((left, right) => {
      const leftDistance = eventDistanceKm(eventUserLocation, left);
      const rightDistance = eventDistanceKm(eventUserLocation, right);
      if (leftDistance == null && rightDistance == null) return 0;
      if (leftDistance == null) return 1;
      if (rightDistance == null) return -1;
      return leftDistance - rightDistance;
    });
  }, [eventUserLocation, homeFilters, homeQuery, liveOnly, nearbyEventsOnly, visibleEvents, registrationOnly]);

  const enableNearbyEvents = async () => {
    if (nearbyEventsOnly) {
      setNearbyEventsOnly(false);
      return;
    }
    try {
      const position = await getNearbyPosition();
      setEventUserLocation(position);
      setNearbyEventsOnly(true);
    } catch (error) {
      Alert.alert('Location unavailable', nearbyLocationMessage(error));
    }
  };

  useEffect(() => {
    if (!liveEventCount) {
      setLiveOnly(false);
      livePulse.setValue(1);
      return undefined;
    }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(livePulse, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      Animated.timing(livePulse, { toValue: 1, duration: 650, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [liveEventCount, livePulse]);

  const savedEventIds = useMemo(
    () => (Array.isArray(profile?.savedEvents) ? profile.savedEvents : []),
    [profile?.savedEvents]
  );

  const savedEvents = useMemo(
    () => [...events, ...registrationEvents].filter(event => savedEventIds.includes(event.id)).sort(compareEventsByDateTime),
    [events, registrationEvents, savedEventIds]
  );

  const selectedEventOwned = useMemo(() => (
    Boolean(selectedEvent?.id && currentUser?.uid && (
      selectedEvent.createdByUserId === currentUser.uid
      || selectedEvent.ownerUid === currentUser.uid
      || selectedEvent.createdBy === currentUser.uid
      || myEvents.some(event => event.id === selectedEvent.id)
    ))
  ), [currentUser?.uid, myEvents, selectedEvent]);
  const adminCanManageSelected = useMemo(() => {
    if (!selectedEvent?.id) return false;
    if (profile?.role === 'superAdmin') return true;
    if (profile?.role !== 'admin') return false;
    return getEventMetroArea(selectedEvent) === normalizeCity(profile?.adminCity || profile?.defaultCity || DEFAULT_CITY);
  }, [profile?.adminCity, profile?.defaultCity, profile?.role, selectedEvent]);
  const canManageSelectedEvent = selectedEventOwned || adminCanManageSelected;

  const myEventSeriesCounts = useMemo(() => myEvents.reduce((counts, event) => {
    const key = event.seriesId || event.recurringSeriesId;
    if (!key) return counts;
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {}), [myEvents]);

  useEffect(() => {
    if (!currentUser?.uid || currentUser.isAnonymous) return undefined;
    let cancelled = false;
    const uid = currentUser.uid;
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      const request = profileRequestRef.current;
      getUserProfile(uid, { serverOnly: true }).then(saved => {
        if (!cancelled && auth.currentUser?.uid === uid && profileRequestRef.current === request) {
          setProfile(saved);
          setProfileLoading(false);
        }
      }).catch(() => { /* Preserve the last confirmed profile while offline; missing-city members remain gated. */ });
    });
    return () => { cancelled = true; subscription.remove(); };
  }, [currentUser?.uid, currentUser?.isAnonymous]);

  const handleCityChange = useCallback(city => {
    const normalizedCity = normalizeCity(city);
    setSelectedCity(normalizedCity);
    AsyncStorage.setItem(CITY_STORAGE_KEY, normalizedCity).catch(() => {});
  }, []);

  const requestSignIn = useCallback((message = '') => {
    setNotificationsDrawerOpen(false);
    setAccountMenuOpen(false);
    setSelectedEvent(null);
    setProfileError(message);
    setProfileMessage('');
    setGuestAccessGranted(false);
  }, []);

  const handleToggleSaved = useCallback(async event => {
    const eventId = event?.id;
    if (!eventId) return;
    if (!currentUser?.uid || currentUser.isAnonymous) {
      requestSignIn('Sign in or create an account to save favourites.');
      return;
    }

    setSavingEventId(eventId);
    setProfileError('');

    try {
      const shouldSave = !savedEventIds.includes(eventId);
      const nextProfile = await toggleSavedEvent(
        currentUser.uid,
        eventId,
        shouldSave
      );
      setProfile(nextProfile);
      if (shouldSave) scheduleFavouriteReminder(event).catch(() => {});
      else cancelFavouriteReminder(eventId).catch(() => {});
    } catch (err) {
      setProfileError(friendlyError(err, 'Could not update Favourites.'));
    } finally {
      setSavingEventId('');
    }
  }, [currentUser?.isAnonymous, currentUser?.uid, requestSignIn, savedEventIds]);

  const handleSendPhoneCode = useCallback(async phoneNumber => {
    setAuthBusy(true);
    setProfileError('');
    setProfileMessage('');
    try {
      if (!await checkRequiredVersion()) return null;
      return await sendPhoneVerification(phoneNumber);
    } catch (err) {
      recordAuthenticationFailure(err, 'send_phone_code');
      setProfileError(friendlyError(err, 'Could not send the verification code.'));
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, [checkRequiredVersion]);

  const handleVerifyPhoneCode = useCallback(async (confirmation, code, whatsappChoice) => {
    setAuthBusy(true);
    setProfileError('');
    setProfileMessage('');
    try {
      if (!await checkRequiredVersion()) return null;
      loginConsentRef.current = {
        privacyAccepted: true, privacyPolicyVersion: LEGAL_DOCUMENT_VERSION,
        termsAccepted: true, termsVersion: LEGAL_DOCUMENT_VERSION,
        legalAcceptedAtClient: new Date().toISOString(),
      };
      const user = await confirmPhoneVerification(confirmation, code);
      try {
        await persistLoginWhatsAppChoice(whatsappChoice,{getPreference:getWhatsAppPreference,setPreference:(allowed,options)=>setWhatsAppPreference(allowed,{...options,expectedUid:user.uid}),isCurrent:()=>auth.currentUser?.uid===user.uid});
      } catch {
        if(auth.currentUser?.uid===user.uid)Alert.alert('WhatsApp preference not saved','You are signed in. Your WhatsApp choice could not be saved. Please review it in Profile.');
      }
      setGuestAccessGranted(false);
      setAppModule(preferredModule);
      setProfileMessage('Mobile number verified.');
      return user;
    } catch (err) {
      loginConsentRef.current = null;
      recordAuthenticationFailure(err, 'verify_phone_code');
      setProfileError(friendlyError(err, 'Could not verify the code.'));
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, [preferredModule, checkRequiredVersion]);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setProfileError('');
    try {
      await unregisterDevicePushNotifications(auth.currentUser?.uid);
      await clearAccountDeviceAlerts();
      await signOut(auth);
      setGuestAccessGranted(false);
    } catch (err) {
      setProfileError(friendlyError(err, 'Could not sign out.'));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleCompleteMemberProfile = useCallback(async details => {
    const uid = auth.currentUser?.uid;
    setProfileBusy(true);
    setProfileError('');
    try {
      const saved = await completeMemberProfile(details);
      if (auth.currentUser?.uid !== uid) return;
      profileRequestRef.current += 1;
      setProfile(saved);
      if (saved.defaultCity) { setSelectedCity(saved.defaultCity); void AsyncStorage.setItem(CITY_STORAGE_KEY, saved.defaultCity).catch(() => {}); }
      setProfileLoading(false);
      setAppModule(preferredModule);
    } catch (err) {
      if (auth.currentUser?.uid === uid) setProfileError(friendlyError(err, 'Could not save your profile. Please retry.'));
    } finally {
      setProfileBusy(false);
    }
  }, [preferredModule]);

  const handleContinueAsGuest = useCallback(async () => {
    setAuthBusy(true);
    setProfileError('');
    try {
      await ensureFirebaseSession();
      setActiveTab('home');
      setDirectoryTab('home');
      setGuestAccessGranted(true);
      setAppModule(preferredModule);
    } catch (err) {
      recordAuthenticationFailure(err, 'guest_sign_in');
      setProfileError(friendlyError(err, 'Guest browsing could not start. Check your connection and try again.'));
    } finally {
      setAuthBusy(false);
    }
  }, [preferredModule]);

  const handleSaveProfile = useCallback(async changes => {
    if (!currentUser?.uid || currentUser.isAnonymous) return false;
    setProfileBusy(true);
    setProfileError('');
    setProfileMessage('');
    try {
      if (changes.fullName && changes.fullName !== currentUser.displayName) {
        await setNativeDisplayName(currentUser, changes.fullName);
      }
      const nextProfile = await updateUserPreferences(currentUser.uid, changes);
      setProfile(nextProfile);
      setProfileMessage(nextProfile?.roleDemoted
        ? 'Default city updated. Admin access was removed because admin access is city-specific.'
        : 'Profile settings saved.');
      if (changes.defaultCity) handleCityChange(changes.defaultCity);
      if (changes.defaultModule) handlePreferredModuleChange(changes.defaultModule);
      return true;
    } catch (err) {
      setProfileError(friendlyError(err, 'Could not save profile settings.'));
      return false;
    } finally {
      setProfileBusy(false);
    }
  }, [currentUser, handleCityChange, handlePreferredModuleChange]);

  const handleDeleteAccount = useCallback(async archiveEventsNow => {
    if (!currentUser || currentUser.isAnonymous) return false;
    setAuthBusy(true);
    setProfileError('');
    setProfileMessage('');
    try {
      await clearAccountDeviceAlerts();
      await deleteMyAccountAndEvents(currentUser, archiveEventsNow);
      setActiveTab('home');
      return true;
    } catch (err) {
      setProfileError(friendlyError(
        err,
        err?.code === 'auth/requires-recent-login'
          ? 'For security, sign out and sign back in before deleting your account.'
          : 'Could not delete your account.'
      ));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [currentUser]);

  const handleCreateEvent = useCallback(async payload => {
    setCreateBusy(true);
    setCreateError('');
    setCreateSuccess('');

    try {
      const {
        _localImageUri,
        _localImageMimeType,
        invitedNumbers,
        automatedInvitees,
        personalInvitees,
        shareInvitationAfterSave,
        ...eventPayload
      } = payload;
      if (PRIVATE_EVENTS_ENABLED && (eventPayload.visibility === 'invitation-only' || editingEvent?.invitationOnly)) {
        if (editingEvent?.invitationOnly && eventPayload.visibility === 'public') throw Error('Use Make public from the invitation card to confirm this permanent change.');
        if (!privateCreateKey.current) privateCreateKey.current = `private-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const result=await privateEvents.save({draft:eventPayload,...(editingEvent?.id?{eventId:editingEvent.id,expectedRevision:editingEvent.revision}:{createKey:privateCreateKey.current,numbers:invitedNumbers})});
        privateCreateKey.current=null;setEditingEvent(null);setPrivateTarget({eventId:result.eventId,scope:'manage',ownerUid:currentUser.uid,personalInvitees:personalInvitees||[],nonce:Date.now()});setCreateSuccess('Invitation-only event saved.');setActiveTab('private_events');
        if(automatedInvitees?.length){
          try{const invitation=await privateEvents.inviteMembers(result.eventId,automatedInvitees);setPrivateTarget(previous=>previous?.eventId===result.eventId?{...previous,notice:invitationResultMessage(invitation)}:previous);}
          catch{setPrivateTarget(previous=>previous?.eventId===result.eventId?{...previous,notice:'Event saved. The selected invitations could not be completed. Check the guest list and try again here; your event has already been saved.'}:previous);}
        }
        if(shareInvitationAfterSave){
          try{const link=await privateEvents.invitationLink(result.eventId);await Share.share({title:'Event invitation',message:`You’re invited by ${eventPayload.hostName} to ${eventPayload.eventTypeDisplay||eventPayload.eventType} on ${eventPayload.eventDate} at ${eventPayload.startTime}.\nJoin the guest list and choose WhatsApp reminders:\n${link.url}`});}
          catch{Alert.alert('Event saved','Open Manage invitation and choose Share invitation yourself to generate your message.');}
        }
        return;
      }
      let poster = {};
      if (_localImageUri) {
        poster = await uploadEventPoster(
          _localImageUri,
          currentUser?.uid,
          editingEvent?.seriesId || editingEvent?.recurringSeriesId || editingEvent?.id,
          _localImageMimeType
        );
      }
      const submissionPayload = {
        ...eventPayload,
        ...poster,
        createdByUserEmail: profile?.email || currentUser?.email || '',
        createdByUserPhone: profile?.phone || currentUser?.phoneNumber || '',
        createdByName: profile?.fullName || currentUser?.displayName || currentUser?.email || '',
        submittedByName: profile?.fullName || currentUser?.displayName || currentUser?.email || '',
        submittedByRole: profile?.role || 'user',
      };

      if (editingEvent?.__editSeries) {
        const result = await updateEventSeries(editingEvent, submissionPayload);
        setCreateSuccess(`${result.totalEvents} events in the series updated successfully.`);
      } else if (editingEvent?.id) {
        await updateEventSubmission(editingEvent.id, submissionPayload);
        setCreateSuccess('Event updated.');
      } else {
        const submissionId = await createEventSubmission(submissionPayload);
        setCreateSuccess(`Event added. Reference: ${submissionId}`);
      }

      await loadEvents({ refresh: true });
      setEditingEvent(null);
      setActiveTab('my_events');
    } catch (err) {
      setCreateError(friendlyError(err, 'Could not save event.'));
    } finally {
      setCreateBusy(false);
    }
  }, [currentUser?.displayName, currentUser?.email, currentUser?.phoneNumber, currentUser?.uid, editingEvent, loadEvents, profile?.email, profile?.fullName, profile?.phone, profile?.role]);

  const handleCreateRecurringEvents = useCallback(async (payload, schedule) => {
    setCreateBusy(true);
    setCreateError('');
    setCreateSuccess('');
    try {
      const { _localImageUri, _localImageMimeType, ...eventPayload } = payload;
      let poster = {};
      if (_localImageUri) {
        poster = await uploadEventPoster(
          _localImageUri,
          currentUser?.uid,
          null,
          _localImageMimeType
        );
      }
      const submissionPayload = {
        ...eventPayload,
        ...poster,
        createdByUserEmail: profile?.email || currentUser?.email || '',
        createdByUserPhone: profile?.phone || currentUser?.phoneNumber || '',
        createdByName: profile?.fullName || currentUser?.displayName || currentUser?.email || '',
        submittedByName: profile?.fullName || currentUser?.displayName || currentUser?.email || '',
        submittedByRole: profile?.role || 'user',
      };
      if (editingEvent?.__editSeries) {
        const result = await updateEventSeries(editingEvent, submissionPayload, schedule);
        setCreateSuccess(`${result.totalEvents} future events and their recurrence schedule were updated successfully.`);
      } else {
        const result = await createRecurringEventSeries({
          payload: submissionPayload,
          occurrences: schedule.occurrences,
          recurrence: schedule.recurrence,
          profile,
        });
        setCreateSuccess(`${result.totalEvents} recurring event${result.totalEvents === 1 ? '' : 's'} added successfully.`);
      }
      await loadEvents({ refresh: true });
      setEditingEvent(null);
      setCreateMode('');
      setActiveTab('my_events');
    } catch (err) {
      setCreateError(friendlyError(err, 'Could not save recurring events.'));
    } finally {
      setCreateBusy(false);
    }
  }, [currentUser?.displayName, currentUser?.email, currentUser?.phoneNumber, currentUser?.uid, editingEvent, loadEvents, profile]);

  const handleDeleteMyEvent = useCallback(async event => {
    if (!event?.id) return;
    Alert.alert(
      'Delete event',
      event.registrationOnly ? 'This hides the event and closes registration. Participant history is retained. Continue?' : 'This will permanently remove the submission from your My Events list. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleteBusyId(event.id);
            setMyEventsError('');
            try {
              if (event.registrationOnly) {
                await firebaseRegistration({ enabled: REGISTRATION_ENABLED }).deleteEvent(event.id, event.revision);
                setRegistrationRefresh(value => value + 1);
              } else await deleteEventSubmission(event.id);
              setMyEvents(prev => prev.filter(item => item.id !== event.id));
              setEvents(prev => prev.filter(item => item.id !== event.id));
            } catch (err) {
              setMyEventsError(friendlyError(err, 'Could not delete event.'));
              if (event.registrationOnly) Alert.alert('Could not delete event', friendlyError(err, 'Reload the event and try again.'));
            } finally {
              setDeleteBusyId('');
            }
          },
        },
      ]
    );
  }, []);

  const handleEditMyEvent = useCallback(event => {
    if (event.registrationOnly) {
      setSelectedEvent(null);
      setRegistrationTarget({ eventId: event.id, action: 'editor', nonce: Date.now() });
      setActiveTab('registration');
      return;
    }
    setEditingEvent(event);
    setCreateMode('single');
    setCreateError('');
    setCreateSuccess('');
    setActiveTab('create');
  }, []);

  const handleEditSeries = useCallback(async event => {
    try {
      const draft = await prepareFutureSeriesEdit(event);
      setEditingEvent(draft);
      setCreateMode('recurring');
      setCreateError('');
      setCreateSuccess('');
      setActiveTab('create');
    } catch (err) {
      Alert.alert('Edit future events', friendlyError(err, 'Could not load the remaining series events.'));
    }
  }, []);



  const handleCopyMyEvent = useCallback(event => {
    if (event.registrationOnly) {
      setRegistrationTarget({ eventId: event.id, action: 'copy', nonce: Date.now() });
      setActiveTab('registration');
      return;
    }
    const draft = {
      hostName: event.hostName || '',
      hostPhone: event.hostPhone || '',
      hostContactOptional: event.hostContactOptional || '',
      isOnBehalfOf: Boolean(event.isOnBehalfOf),
      organiserType: event.organiserType || 'private',
      organiserName: event.organiserName || '',
      organisationType: event.organisationType || 'private',
      eventDate: '',
      startTime: '',
      endTime: '',
      timeMode: 'manual',
      prayerName: '',
      prayerLabel: '',
      prayerOffsetMinutes: 0,
      prayerTimeZone: '',
      hijriDate: '',
      enteredAsHijri: false,
      hijriDay: null,
      hijriMonth: null,
      hijriYear: null,
      eventType: event.eventType || 'Majlis',
      customEventType: event.customEventType || '',
      eventTypeDisplay: event.eventTypeDisplay || event.eventType || '',
      eventSubject: event.eventSubject || '',
      notes: event.notes || '',
      audienceType: event.audienceType || 'Family Event',
      address: event.address || {
        fullAddress: '', street: '', suburb: '', state: 'NSW', postcode: '', latitude: null, longitude: null,
      },
      speakerName: event.speakerName || '',
      reciters: event.reciters || [],
      metroArea: event.metroArea || selectedCity,
      _copyDraft: true,
    };
    setEditingEvent(draft);
    setCreateMode('single');
    setCreateError('');
    setCreateSuccess('');
    setActiveTab('create');
  }, [selectedCity]);

  const handleCancelEdit = useCallback(() => {
    setEditingEvent(null);
    setCreateError('');
    setCreateSuccess('');
    setCreateMode('');
    setActiveTab('my_events');
  }, []);

  const handleDeleteSeries = useCallback(async event => {
    const seriesId = event?.seriesId || event?.recurringSeriesId;
    if (!seriesId) return;
    let futureEvents;
    try {
      futureEvents = await getFutureSeriesEvents(event);
      if (!futureEvents.length) throw new Error('No future events remain in this series.');
    } catch (err) {
      Alert.alert('Delete future events', friendlyError(err, 'Could not load the remaining series events.'));
      return;
    }
    Alert.alert(
      'Delete future events',
      'Archive ' + futureEvents.length + ' future events in this series? Past, already-started and live events will remain unchanged.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Future Events', style: 'destructive',
          onPress: async () => {
            setDeleteSeriesBusyId(seriesId);
            setMyEventsError('');
            try {
              const result = await deleteEventSeries(event, futureEvents.map(item => item.id));
              const archivedIds = new Set(result.archivedIds);
              setMyEvents(current => current.filter(item => !archivedIds.has(item.id)));
              setEvents(current => current.filter(item => !archivedIds.has(item.id)));
              setCreateSuccess(result.archived + ' future events archived. Past and live events were not changed.');
            } catch (err) {
              Alert.alert('Could not delete future events', friendlyError(err, 'Refresh the event list and try again.'));
            } finally {
              setDeleteSeriesBusyId('');
            }
          },
        },
      ]
    );
  }, []);



  const handleToggleVisibility = useCallback(async event => {
    if (!event?.id) return;
    const hidden = !event.hidden;
    setVisibilityBusyId(event.id);
    setMyEventsError('');
    try {
      if (event.registrationOnly) {
        const result = await firebaseRegistration({enabled:REGISTRATION_ENABLED}).setVisibility(event.id,event.revision,hidden);
        setHostRegistrationEvents(rows => rows.map(row => row.id === event.id ? {...row,hidden,revision:result.revision} : row));
        setRegistrationRefresh(value => value + 1);
        return;
      }
      await setEventVisibility(event.id, hidden);
      setMyEvents(current => current.map(item => (
        item.id === event.id ? { ...item, hidden } : item
      )));
      await loadEvents({ refresh: true });
    } catch (err) {
      setMyEventsError(friendlyError(err, 'Could not change event visibility.'));
    } finally {
      setVisibilityBusyId('');
    }
  }, [loadEvents]);

  const requestTabChange = useCallback(nextTab => {
    setAccountMenuOpen(false);
    if (isGuest && ['profile', 'notifications'].includes(nextTab)) {
      requestSignIn();
      return;
    }
    if (editingEvent && nextTab !== 'create') {
      Alert.alert(
        'Discard changes?',
        'You have an event open for editing. Leave without saving changes?',
        [
          { text: 'Stay', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              setEditingEvent(null);
              setCreateError('');
              setCreateSuccess('');
              setActiveTab(nextTab);
            },
          },
        ]
      );
      return;
    }

    if (nextTab !== 'create') {
      setEditingEvent(null);
      setCreateError('');
      setCreateSuccess('');
      setCreateMode('');
    } else if (!editingEvent) {
      setCreateMode('');
    }
    setActiveTab(nextTab);
  }, [editingEvent, isGuest, requestSignIn]);

  const requestModuleChange = useCallback(nextModule => {
    if (!nextModule || nextModule === appModule) return;

    const switchModule = () => {
      setAccountMenuOpen(false);
      setSelectedEvent(null);
      setSelectedBusinessId('');
      setActiveTab('home');
      setDirectoryTab('home');
      setDirectoryFilter(null);
      setBusinessListingOpen(false);
      setAppModule(nextModule);
    };

    if (nextModule === 'directory' && editingEvent) {
      Alert.alert(
        'Discard changes?',
        'You have an event open for editing. Leave without saving changes?',
        [
          { text: 'Stay', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              setEditingEvent(null);
              setCreateError('');
              setCreateSuccess('');
              setCreateMode('');
              switchModule();
            },
          },
        ]
      );
      return;
    }

    if (nextModule === 'events' && appModule === 'directory' && businessListingOpen) {
      Alert.alert(
        'Leave business listing?',
        'Your unsaved business listing changes will be discarded.',
        [
          { text: 'Stay', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: switchModule },
        ]
      );
      return;
    }

    switchModule();
  }, [appModule, businessListingOpen, editingEvent]);

  const handleHeaderNavigate = useCallback(nextTab => {
    const resolvedTab = nextTab === 'host-inbox' ? 'inbox' : nextTab;
    if (resolvedTab === 'inbox') setHostInboxThreadId('');
    if (isGuest && ['notifications', 'business-notifications'].includes(resolvedTab)) {
      requestSignIn();
      return;
    }
    if (resolvedTab === 'login') {
      requestSignIn();
      return;
    }
    if (resolvedTab === 'share-app') {
      Share.share(buildAppShareContent()).catch(() => {});
      return;
    }
    if (resolvedTab === 'business-favourites') {
      setSelectedBusinessId('');
      setAppModule('directory');
      setDirectoryFilter({ favouritesOnly: true, label: 'Favourite Businesses', nonce: Date.now() });
      setDirectoryTab('home');
      return;
    }
    const businessRoutes = {
      'business-home': 'home',
      'business-admin': 'admin',
      'business-inbox': 'inbox',
      'business-feedback': 'feedback',
      'business-report': 'report',
      'business-contact': 'contact',
      'business-notifications': 'notifications',
    };
    if (businessRoutes[resolvedTab]) {
      setSelectedBusinessId('');
      setAppModule('directory');
      setDirectoryTab(businessRoutes[resolvedTab]);
      return;
    }
    const navigate = () => {
      setAppModule('events');
      setSelectedBusinessId('');
      requestTabChange(resolvedTab);
    };
    if (appModule === 'directory' && businessListingOpen) {
      Alert.alert(
        'Leave business listing?',
        'Your unsaved business listing changes will be discarded.',
        [
          { text: 'Stay', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: navigate },
        ]
      );
      return;
    }
    navigate();
  }, [appModule, businessListingOpen, isGuest, requestSignIn, requestTabChange]);

  const openHostInbox = useCallback(threadId => {
    handleHeaderNavigate('inbox');
    setHostInboxThreadId(String(threadId || ''));
  }, [handleHeaderNavigate]);

  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    let active = true;
    const open = async value => {
      const invitation=parseInvitationLink(value);
      if(invitation){await AsyncStorage.setItem('@community-connect/pending-invitation',invitation);if(active){setPendingInvitation(invitation);if(currentUser.isAnonymous)requestSignIn();}return;}
      const target=parseEventShareLink(value); if(!target)return;
      if(!target.registrationOnly&&currentUser.isAnonymous){await AsyncStorage.setItem('@community-connect/pending-event',target.id);requestSignIn();return;}
      try {
        if(target.registrationOnly) {
          if(!REGISTRATION_ENABLED)throw Error('Please update the app to open this registration event.');
          if(!active)return;
          setRegistrationTarget(null);setSelectedEvent(target);
        } else {
          const rows=await getPublicEvents();
          let event=rows.find(row=>row.id===target.id);
          if(!event && !currentUser.isAnonymous)event=(await getUserEventSubmissions(currentUser.uid)).find(row=>row.id===target.id);
          if(!event && PRIVATE_EVENTS_ENABLED && !currentUser.isAnonymous){await privateEvents.get(target.id);if(active){setPrivateTarget({eventId:target.id,nonce:Date.now()});setAppModule('events');setActiveTab('private_events');}return;}
          if(!active)return;
          if(!event || (event.hidden && event.createdByUserId!==currentUser.uid))throw Error('This event is currently unavailable.');
          setSelectedEvent(event);
        }
        setAppModule('events');setActiveTab('home');
      } catch(error) {if(active)Alert.alert('Event unavailable',error.message || 'This event could not be opened.');}
    };
    Linking.getInitialURL().then(value=>{if(active && value)open(value);}).catch(()=>{});
    const listener=Linking.addEventListener('url',event=>open(event.url));
    return()=>{active=false;listener.remove();};
  },[currentUser?.uid,currentUser?.isAnonymous]);

  useEffect(()=>{
    if(!PRIVATE_EVENTS_ENABLED||!currentUser?.uid||currentUser.isAnonymous||memberEntryState(currentUser,profile,profileLoading)!=='ready')return;
    let active=true;
    const enter=async()=>{
      const invite=pendingInvitation||await AsyncStorage.getItem('@community-connect/pending-invitation');
      let eventId=await AsyncStorage.getItem('@community-connect/pending-event');
      if(invite){
        const preview=await privateEvents.preview(invite),guest=await privateEvents.guest(invite);
        if(!guest.joined){const preference=await getWhatsAppPreference();
          if(!preference.allowed){if(active)Alert.alert('Join this event?',`Joining ${preview.eventType} from ${preview.hostName} adds you as Going. WhatsApp reminders remain optional in Profile.`,[{text:'Cancel',style:'cancel'},{text:'Join guest list',onPress:async()=>{try{await privateEvents.join(invite);await privateEvents.get(preview.eventId);await AsyncStorage.multiRemove(['@community-connect/pending-invitation','@community-connect/pending-event']);setPrivateTarget({eventId:preview.eventId,nonce:Date.now()});setAppModule('events');setActiveTab('private_events');setPendingInvitation(null);}catch(e){Alert.alert('Could not join',e.message);}}}]);return;}
          await privateEvents.join(invite,{whatsappAllowed:true});
        }
        eventId=preview.eventId;
      }
      if(!eventId){const latest=await privateEvents.latestJoined(),event=latest.event;
        if(event){const seen=await AsyncStorage.getItem(`@community-connect/last-invitation:${currentUser.uid}`);if(seen!==`${event.eventId}:${event.joinedAt}`){eventId=event.eventId;await AsyncStorage.setItem(`@community-connect/last-invitation:${currentUser.uid}`,`${event.eventId}:${event.joinedAt}`);}}
      }
      if(!eventId||!active)return;
      await privateEvents.get(eventId);
      if(active){setPrivateTarget({eventId,nonce:Date.now()});setAppModule('events');setActiveTab('private_events');setPendingInvitation(null);}
      await AsyncStorage.multiRemove(['@community-connect/pending-invitation','@community-connect/pending-event']);
    };
    enter().catch(()=>{/* The invite stays saved for retry after profile completion. */});
    return()=>{active=false;};
  },[currentUser?.uid,currentUser?.isAnonymous,profileLoading,profile?.fullName,profile?.email,profile?.defaultCity,pendingInvitation]);

  const pushNavigationRef = useRef(handleHeaderNavigate);
  pushNavigationRef.current = handleHeaderNavigate;
  useEffect(() => {
    if (!currentUser?.uid || currentUser.isAnonymous) return undefined;
    return listenForBusinessPushOpens(currentUser.uid, (screen, eventId, action, threadId) => {
      if (screen === 'registration' && REGISTRATION_ENABLED) {
        setRegistrationTarget(null); setSelectedEvent({ id: eventId, registrationOnly: true });
        setAppModule('events'); setActiveTab('home');
      } else if (screen === 'inbox') {
        openHostInbox(threadId);
      } else pushNavigationRef.current(screen);
    }, error => {
      recordNonFatalError(error, { feature: 'notifications', operation: 'open_business_push' });
    }, { registrationEnabled: REGISTRATION_ENABLED });
  }, [currentUser?.uid, currentUser?.isAnonymous, openHostInbox]);

  const openBellNotification = row => {
    if (row.recipientUid !== currentUser?.uid) return;
    if (row.module === 'registration' && REGISTRATION_ENABLED) { setRegistrationTarget(null); setSelectedEvent({ id: row.eventId, registrationOnly: true }); setAppModule('events'); setActiveTab('home'); }
    else if (row.module === 'events' && row.threadId) openHostInbox(row.threadId);
    else handleHeaderNavigate(row.module === 'events' ? row.type === 'event.favourite_reminder' ? 'favourites' : 'home' : row.threadId ? 'business-inbox' : 'business-notifications');
  };

  const openEventsProfile = useCallback(() => {
    setAppModule('events');
    setSelectedBusinessId('');
    requestTabChange('profile');
  }, [requestTabChange]);

  const openNiazArrangement = useCallback(event => {
    if (!canArrangeEventNiaz(event, currentUser, profile, isGuest)) return;
    const eventCity = getEventMetroArea(event);
    handleCityChange(eventCity);
    setSelectedEvent(null);
    setSelectedBusinessId('');
    setDirectoryFilter({
      categoryId: 'food',
      subcategoryId: 'niaz-preparation-and-supply',
      label: 'Niaz Preparation and supply',
      nonce: Date.now(),
    });
    setDirectoryTab('home');
    setAppModule('directory');
  }, [currentUser, handleCityChange, isGuest, profile]);

  const renderHeader = () => (
    <View style={[styles.contentHeader, compactEventsLayout && styles.contentHeaderCompact]}>
      <View style={[styles.titleRow, compactEventsLayout && styles.titleRowCompact]}>
        <View style={styles.titleCopy}>
          <Text maxFontSizeMultiplier={1.08} style={styles.sectionEyebrow}>DISCOVER WHAT'S ON</Text>
          <Text maxFontSizeMultiplier={1.08} style={[styles.sectionTitle, compactEventsLayout && styles.sectionTitleCompact]}>Upcoming events</Text>
        </View>
        <View style={styles.cityControl}><CitySelector compact selectedCity={selectedCity} onChange={handleCityChange} allowCurrentLocation /></View>
        {liveEventCount ? (
          <Pressable accessibilityLabel="Open all live streamed videos" onPress={() => requestTabChange('streams')}>
            <Animated.View style={[styles.liveFilter, { opacity: livePulse }]}>
              <View style={styles.liveDot} />
              <Text maxFontSizeMultiplier={1.05} style={styles.liveFilterText}>LIVE {liveEventCount}</Text>
            </Animated.View>
          </Pressable>
        ) : null}
      </View>
      <HomeFilters
          events={visibleEvents}
          query={homeQuery}
          onQueryChange={setHomeQuery}
          filters={homeFilters}
          onFilterChange={(field, value) => setHomeFilters(current => ({ ...current, [field]: value }))}
          showFilters={showHomeFilters}
          onToggleFilters={() => setShowHomeFilters(current => !current)}
          nearby={nearbyEventsOnly}
          onClear={() => { setHomeFilters({ ...EMPTY_HOME_FILTERS }); setNearbyEventsOnly(false); }}
        />
      <View style={styles.sectionHeadingRow}><Text style={styles.homeSectionTitle}>Quick access</Text></View>
      <View style={quickAccess.panel}>
      <HorizontalStrip equalItems minimumItemWidth={quickAccess.tile.width * Math.max(1, fontScale)} accessibilityLabel="Quick access" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickGrid}>
        {[
          ...(REGISTRATION_ENABLED ? [['clipboard-text-outline', registrationOnly ? 'All events' : 'Registration\nonly', colors.tealSoft, colors.tealDark, () => setRegistrationOnly(value => !value)]] : []),
          [homeViewMode === 'map' ? 'format-list-bulleted' : 'map-outline', homeViewMode === 'map' ? 'List' : 'Map', colors.blueSoft, colors.blue, () => setHomeViewMode(current => current === 'map' ? 'list' : 'map')],
          ['broadcast', 'Live', colors.roseSoft, colors.rose, () => requestTabChange('streams')],
          ['moon-waning-crescent', 'Hijri', colors.purpleSoft, colors.purple, () => requestTabChange('hijri-calendar')],
          ['calendar-month-outline', 'Calendar', colors.tealSoft, colors.tealDark, () => requestTabChange('calendar')],
          ...(PRIVATE_EVENTS_ENABLED ? [['email-lock-outline','Invitations',colors.tealSoft,colors.tealDark,()=>{if(isGuest){requestSignIn('Sign in with your invited mobile number.');return;}setPrivateTarget(null);setActiveTab('private_events');}]] : []),
        ].map(([icon, label, backgroundColor, color, onPress]) => (
          <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: icon === 'clipboard-text-outline' && registrationOnly }} onPress={onPress} style={({ pressed }) => [styles.quickAction, { width: quickAccess.tile.width * Math.max(1, fontScale) }, pressed && styles.eventShortcutPressed]}>
            <View style={[styles.quickOrb, { backgroundColor }]}><MaterialCommunityIcons color={color} name={icon} size={20} /></View>
            <Text style={styles.quickLabel}>{label}</Text>
          </Pressable>
        ))}
      </HorizontalStrip>
      </View>
      <View style={styles.sectionHeadingRow}>
        <Text style={styles.homeSectionTitle}>Browse events</Text>
        <Text style={styles.resultCount}>{displayedEvents.length} in {cityLabel(selectedCity).replace(', Australia', '')}</Text>
      </View>
      <EventPresetStrip
        filters={homeFilters}
        nearby={nearbyEventsOnly}
        onNearbyChange={enableNearbyEvents}
        onPresetChange={(field, value) => {
          setHomeFilters(current => ({ ...current, period: field === 'period' ? value : '', eventType: field === 'eventType' ? value : '' }));
          setNearbyEventsOnly(false);
        }}
      />
      <Text maxFontSizeMultiplier={1.08} style={[styles.notice, compactEventsLayout && styles.noticeCompact]}>Hijri dates depend on moon sighting. Please verify user-submitted details with the host.</Text>
      {isGuest ? (
        <View style={styles.guestNotice}>
          <Text style={styles.guestNoticeText}>Sign in for full event details and app benefits, including directions, adding events, Favourites and reminders.</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {registrationError ? <Text accessibilityRole="alert" style={styles.error}>{registrationError}</Text> : null}
    </View>
  );

  const renderEmpty = () => {
    if (loading) {
      return (
        <View style={styles.loadingCard}>
          <ActivityIndicator color={colors.teal} size="large" />
          <Text style={styles.loadingText}>Loading community events...</Text>
        </View>
      );
    }

    return (
        <EmptyState
        title="No events found"
        text={homeQuery || Object.values(homeFilters).some(Boolean)
          ? 'No upcoming events match your search or filters.'
          : 'Try another city or check back shortly for new events.'}
      />
    );
  };

  if (!authResolved) {
    return <BrandedStartupScreen />;
  }

  const entryState = memberEntryState(currentUser, profile, profileLoading || authBusy);
  if (!['guest', 'ready'].includes(entryState)) {
    return <SafeAreaView style={styles.safeArea}>
      <ExpoStatusBar style="dark" />
      <CompleteProfileScreen key={`${currentUser?.uid}:${entryState}`} user={currentUser} profile={profile} state={entryState}
        busy={profileBusy || authBusy} error={profileError} onSave={handleCompleteMemberProfile}
        onRetry={() => setProfileRetry(value => value + 1)} onSignOut={handleSignOut} />
    </SafeAreaView>;
  }

  if (isGuest && !guestAccessGranted) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ExpoStatusBar style="dark" />
        <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
        {profileError ? <View style={{ paddingHorizontal: spacing.lg }}><AuthDiagnosticReportButton /></View> : null}
        <ModuleEntryScreen
          logoSource={logo}
          preferredModule={preferredModule}
          busy={authBusy}
          error={profileError}
          onPreferredModuleChange={handlePreferredModuleChange}
          onSendPhoneCode={handleSendPhoneCode}
          onVerifyPhoneCode={handleVerifyPhoneCode}
          onContinueGuest={handleContinueAsGuest}
          onClearError={() => setProfileError('')}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView ref={menuLayout.rootRef} onLayout={menuLayout.measure} edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
      <ExpoStatusBar style="dark" />
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <AppHeader
        activeModule={appModule}
        logoSource={logo}
        onModuleChange={requestModuleChange}
        notificationUnreadCount={notificationUnreadCount}
        onOpenNotifications={() => {
          if (isGuest) {
            requestSignIn();
            return;
          }
          setAccountMenuOpen(false);
          setNotificationsDrawerOpen(true);
        }}
      />

      <StoreUpdateNotice visible={appModule === 'directory' ? directoryTab === 'home' && !selectedBusinessId && !businessListingOpen : activeTab === 'home' && !selectedEvent} />
      {!isGuest && !selectedEvent && (appModule==='directory'?directoryTab==='home':activeTab==='home') && <WhatsAppPreference key={currentUser?.uid} user={currentUser}/>}
      {appModule === 'directory' ? (
        <BusinessDirectoryModule
          activeTab={directoryTab}
          onTabChange={nextTab => {
            if (isGuest && nextTab === 'notifications') {
              requestSignIn();
              return;
            }
            setAccountMenuOpen(false);
            setDirectoryTab(nextTab);
          }}
          selectedBusinessId={selectedBusinessId}
          onSelectBusiness={setSelectedBusinessId}
          selectedCity={selectedCity}
          onCityChange={handleCityChange}
          isGuest={isGuest}
          currentUser={currentUser}
          profile={profile}
          onOpenAccount={isGuest ? () => requestSignIn() : openEventsProfile}
          onOpenMenu={() => setAccountMenuOpen(true)}
          onNavigationLayout={menuLayout.onNavigationLayout}
          onEditingStateChange={setBusinessListingOpen}
          initialFilter={directoryFilter}
          onInitialFilterConsumed={() => setDirectoryFilter(null)}
        />
      ) : PRIVATE_EVENTS_ENABLED && activeTab === 'private_events' ? (
        <PrivateEventsScreen key={`${currentUser?.uid}-${privateTarget?.nonce || 'list'}`} notice={privateTarget?.notice||''} initialPersonalMembers={privateTarget?.ownerUid===currentUser?.uid?privateTarget?.personalInvitees||[]:[]} initialEventId={privateTarget?.eventId} initialScope={privateTarget?.scope || 'invited'} profile={profile} onOpenRegistration={event=>{setRegistrationTarget({eventId:event.id,action:'entry',nonce:Date.now()});setActiveTab('registration');}} onBack={()=>{setPrivateTarget(null);setActiveTab('home');}} onEdit={event=>{setEditingEvent(event);setCreateMode('single');setCreateError('');setCreateSuccess('');setActiveTab('create');}} onPublished={()=>loadEvents({refresh:true})}/>
      ) : REGISTRATION_ENABLED && activeTab === 'registration' ? (
        <RegistrationScreen key={`${currentUser?.uid || 'guest'}-${selectedCity}-${registrationTarget?.nonce || ''}`} enabled initialEventId={registrationTarget?.eventId} initialAction={registrationTarget?.action || 'entry'} user={currentUser} profile={profile} city={selectedCity} onMyEvents={() => { setRegistrationTarget(null); setRegistrationRefresh(value => value + 1); setActiveTab('my_events'); }} onBack={() => { setRegistrationTarget(null); setRegistrationRefresh(value => value + 1); setActiveTab('home'); }} onRequireSignIn={requestSignIn} />
      ) : activeTab === 'home' && homeViewMode === 'map' ? (
        <ScrollView contentContainerStyle={styles.mapScrollContent} nestedScrollEnabled>
          <View style={styles.mapHeader}>{renderHeader()}</View>
          <EventMapView events={displayedEvents} onSelectEvent={setSelectedEvent} />
        </ScrollView>
      ) : activeTab === 'home' ? (
        <FlatList
          data={loading ? [] : displayedEvents}
          keyExtractor={(item, index) => item.id || `${item.eventDate || 'event'}-${index}`}
          {...(Platform.OS === 'android' ? { initialNumToRender: 4, maxToRenderPerBatch: 4, windowSize: 5 } : {})}
          renderItem={({ item }) => (
            <EventCard
              event={item}
              isSaved={savedEventIds.includes(item.id)}
              saving={savingEventId === item.id}
              onPress={setSelectedEvent}
              onToggleSaved={isGuest ? undefined : () => handleToggleSaved(item)}
            />
          )}
          // Keep the header element type stable while search state changes.
          // Passing the freshly-created renderHeader function makes FlatList
          // remount the header (and its TextInput) after every keystroke.
          ListHeaderComponent={renderHeader()}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={[styles.listContent, compactEventsLayout && styles.listContentCompact]}
        />
      ) : activeTab === 'my_events' ? (
        <MyEventsScreen
          userUid={currentUser?.uid}
          onOpenPrivateEvents={PRIVATE_EVENTS_ENABLED?()=>{setPrivateTarget({scope:'mine',nonce:Date.now()});setActiveTab('private_events');}:undefined}
          events={[...new Map([...myEvents, ...hostRegistrationEvents, ...attendingRegistrationEvents].map(event => [event.id, event])).values()].sort(compareEventsByDateTime)}
          loading={myEventsLoading}
          error={myEventsError || registrationError}
          onPressEvent={setSelectedEvent}
          deletingId={deleteBusyId}
          onDelete={handleDeleteMyEvent}
          onEdit={handleEditMyEvent}
          onCopy={profile?.role === 'admin' || profile?.role === 'superAdmin' ? handleCopyMyEvent : undefined}
          onAddEvent={() => {
            setCreateMode('');
            setActiveTab('create');
          }}
          onToggleVisibility={handleToggleVisibility}
          visibilityBusyId={visibilityBusyId}
          seriesCounts={myEventSeriesCounts}
          onEditSeries={handleEditSeries}
          onOpenRegistration={(event, action) => { setRegistrationTarget({ eventId: event.id, action, nonce: Date.now() }); setActiveTab('registration'); }}
          onDeleteSeries={handleDeleteSeries}
          deletingSeriesId={deleteSeriesBusyId}
        />
      ) : activeTab === 'calendar' ? (
        <CalendarScreen
          events={visibleEvents}
          user={currentUser}
          isGuest={isGuest}
          savedIds={savedEventIds}
          savingEventId={savingEventId}
          onBack={() => setActiveTab('home')}
          onOpenEvent={setSelectedEvent}
          onToggleSaved={handleToggleSaved}
        />
      ) : activeTab === 'hijri-calendar' ? (
        <HijriCalendarScreen
          onBack={() => setActiveTab('home')}
          onPlayAzaan={() => setAzaanManualPlayRequest(value => value + 1)}
          profile={profile}
          selectedCity={selectedCity}
        />
      ) : activeTab === 'admin' ? (
        <AdminDashboardScreen
          user={currentUser}
          profile={profile}
          events={events}
          onNavigate={setActiveTab}
          onEditEvent={handleEditMyEvent}
          onOpenPrivateEvents={PRIVATE_EVENTS_ENABLED?()=>{setPrivateTarget({scope:'management',nonce:Date.now()});setActiveTab('private_events');}:undefined}
          onCopyEvent={handleCopyMyEvent}
          onEditSeries={handleEditSeries}
          onOpenRegistration={(event, action) => { setRegistrationTarget({ eventId: event.id, action, nonce: Date.now() }); setActiveTab('registration'); }}
          onPlayAzaan={() => setAzaanManualPlayRequest(value => value + 1)}
        />
      ) : activeTab === 'streams' ? (
        <StreamedVideosScreen
          isGuest={isGuest}
          onBack={() => setActiveTab('home')}
        />
      ) : activeTab === 'inbox' ? (
        <InboxScreen
          key={`${currentUser?.uid || 'guest'}-${hostInboxThreadId}`}
          user={currentUser}
          profile={profile}
          initialThreadId={hostInboxThreadId}
          onBack={() => { setHostInboxThreadId(''); setActiveTab('home'); }}
        />
      ) : activeTab === 'notifications' ? (
        <BusinessNotificationsScreen onOpenNotification={openBellNotification}
          user={currentUser}
          profile={profile}
          onBack={() => { setActiveTab('home'); setAccountMenuOpen(true); }}
        />
      ) : activeTab === 'feedback' ? (
        <FeedbackScreen
          key={currentUser?.uid || 'guest'}
          user={currentUser}
          profile={profile}
          selectedCity={selectedCity}
          onBack={() => setActiveTab('home')}
        />
      ) : activeTab === 'create' && !editingEvent && !createMode ? (
        <AddEventChoice
          registrationPreviewEnabled={__DEV__}
          registrationEnabled={REGISTRATION_ENABLED}
          canCreateRecurring={profile?.role === 'admin' || profile?.role === 'superAdmin'}
          onChoose={setCreateMode}
        />
      ) : REGISTRATION_ENABLED && activeTab === 'create' && createMode === 'registration' ? (
        <RegistrationScreen key={`${currentUser?.uid || 'guest'}-${selectedCity}`} enabled initialCreate user={currentUser} profile={profile} city={selectedCity} onMyEvents={() => { setCreateMode(''); setRegistrationRefresh(value => value + 1); setActiveTab('my_events'); }} onBack={() => { setCreateMode(''); setRegistrationRefresh(value => value + 1); }} onRequireSignIn={requestSignIn} />
      ) : __DEV__ && activeTab === 'create' && createMode === 'registration-preview' ? (
        <RegistrationPrototypeScreen onBack={() => setCreateMode('')} />
      ) : activeTab === 'create' && createMode === 'recurring' && (!editingEvent || editingEvent.__editSeries) ? (
        <RecurringEventForm
          key={editingEvent?.seriesId || editingEvent?.recurringSeriesId || 'new-recurring-series'}
          defaultCity={selectedCity}
          defaultHostName={profile?.fullName || currentUser?.displayName || ''}
          defaultHostPhone={profile?.phone || currentUser?.phoneNumber || ''}
          existingEvents={events}
          initialEvent={editingEvent?.__editSeries ? editingEvent : null}
          editing={Boolean(editingEvent?.__editSeries)}
          submitting={createBusy}
          error={createError}
          success={createSuccess}
          onSubmit={handleCreateRecurringEvents}
          onBackToChoice={editingEvent?.__editSeries ? handleCancelEdit : () => setCreateMode('')}
          onRequireSignIn={() => requestSignIn('Sign in to add recurring events.')}
        />
      ) : activeTab === 'create' ? (
        <CreateEventForm
          defaultCity={selectedCity}
          defaultHostName={profile?.fullName || currentUser?.displayName || ''}
          defaultHostPhone={profile?.phone || currentUser?.phoneNumber || ''}
          existingEvents={events}
          initialEvent={editingEvent}
          invitationModeEnabled={PRIVATE_EVENTS_ENABLED && !editingEvent?.__editSeries}
          title={editingEvent?.__editSeries ? 'Edit Entire Series' : editingEvent?.id ? 'Edit Event' : 'Add Event'}
          subtitle={editingEvent?.__editSeries ? 'Shared details will be updated across the series. Each event keeps its own date.' : editingEvent?.id ? 'Update your community event' : 'Add a new community event'}
          submitLabel={editingEvent?.__editSeries ? 'Update Entire Series' : editingEvent?.id ? 'Update Event' : 'Add Event'}
          submitting={createBusy}
          error={createError}
          success={createSuccess}
          canSubmit={!isGuest}
          hideDate={Boolean(editingEvent?.__editSeries)}
          onSubmit={handleCreateEvent}
          onCancel={editingEvent ? handleCancelEdit : () => setCreateMode('')}
          onRequireSignIn={() => requestSignIn('Sign in to add or edit events.')}
        />
      ) : activeTab === 'favourites' ? (
        <FavouritesScreen
          events={savedEvents}
          loading={profileLoading || loading}
          savingEventId={savingEventId}
          onPressEvent={setSelectedEvent}
          onToggleSaved={handleToggleSaved}
          onBrowseEvents={() => setActiveTab('home')}
        />
      ) : activeTab === 'bulk_share' ? (
        <BulkShareScreen
          events={events}
          profile={profile}
          user={currentUser}
          onBack={() => setActiveTab('profile')}
        />
      ) : (
        <ProfileScreen
          user={currentUser}
          profile={profile}
          loading={profileLoading}
          error={profileError}
          message={profileMessage}
          savedCount={savedEvents.length}
          authBusy={authBusy}
          profileBusy={profileBusy}
          onSendPhoneCode={handleSendPhoneCode}
          onVerifyPhoneCode={handleVerifyPhoneCode}
          onSaveProfile={handleSaveProfile}
          onSignOut={handleSignOut}
          onDeleteAccount={handleDeleteAccount}
          onOpenBulkShare={profile?.role === 'admin' || profile?.role === 'superAdmin' ? () => setActiveTab('bulk_share') : undefined}
          appVersion={appVersion}
          appBuild={appBuild}
          preferredModule={preferredModule}
          onPreferredModuleChange={handlePreferredModuleChange}
        />
      )}
      <RegistrationEventDetails
        key={`${currentUser?.uid || 'guest'}-${selectedEvent?.id || ''}`}
        event={appModule === 'events' && selectedEvent?.registrationOnly ? selectedEvent : null}
        user={currentUser}
        profile={profile}
        isGuest={isGuest}
        onClose={() => setSelectedEvent(null)}
        onChanged={() => setRegistrationRefresh(value => value + 1)}
        onRequireSignIn={requestSignIn}
        onEdit={handleEditMyEvent}
        onDelete={event => { setSelectedEvent(null); handleDeleteMyEvent(event); }}
        onManageStream={event => { setSelectedEvent(null); setStreamEvent(event); }}
        onOperation={(event, action) => { setSelectedEvent(null); setRegistrationTarget({ eventId: event.id, action, nonce: Date.now() }); setActiveTab('registration'); }}
      />
      <EventDetailsModal
        event={selectedEvent}
        visible={appModule === 'events' && Boolean(selectedEvent) && !selectedEvent.registrationOnly}
        onClose={() => setSelectedEvent(null)}
        isGuest={isGuest}
        user={currentUser}
        profile={profile}
        onNiazArrangement={openNiazArrangement}
        canArrangeNiaz={canArrangeEventNiaz(selectedEvent, currentUser, profile, isGuest)}
        onEdit={canManageSelectedEvent ? event => {
          setSelectedEvent(null);
          handleEditMyEvent(event);
        } : undefined}
        onDelete={canManageSelectedEvent ? event => {
          setSelectedEvent(null);
          handleDeleteMyEvent(event);
        } : undefined}
        onCopy={adminCanManageSelected ? event => {
          setSelectedEvent(null);
          handleCopyMyEvent(event);
        } : undefined}
        onEditSeries={canManageSelectedEvent && (selectedEvent?.seriesId || selectedEvent?.recurringSeriesId) ? event => {
          setSelectedEvent(null);
          handleEditSeries(event);
        } : undefined}
        onDeleteSeries={adminCanManageSelected && (selectedEvent?.seriesId || selectedEvent?.recurringSeriesId) ? event => {
          setSelectedEvent(null);
          handleDeleteSeries(event);
        } : undefined}
        canManageStream={!isGuest && canManageSelectedEvent}
        onManageStream={event => {
          setSelectedEvent(null);
          setStreamEvent(event);
        }}
        />
        {streamEvent ? <NativeLiveStreamModal
          key={streamEvent.id}
          event={streamEvent}
          visible={Boolean(streamEvent)}
          onClose={() => setStreamEvent(null)}
          onStreamChanged={updatedEvent => {
            // A delayed callback must not reopen a dismissed streaming surface.
            setStreamEvent(current => current?.id === updatedEvent.id ? updatedEvent : current);
            if (updatedEvent.registrationOnly) setRegistrationRefresh(value => value + 1);
            else {
              setEvents(current => current.map(item => item.id === updatedEvent.id ? { ...item, ...updatedEvent } : item));
              setMyEvents(current => current.map(item => item.id === updatedEvent.id ? { ...item, ...updatedEvent } : item));
            }
          }}
        /> : null}
        <AzaanPlaybackController
          manualPlayRequest={azaanManualPlayRequest}
          onOpenHijriCalendar={() => {
            setAppModule('events');
            setActiveTab('hijri-calendar');
          }}
        />
        <AccountMenuSheet
          bottomInset={menuLayout.bottomInset}
          visible={accountMenuOpen}
          activeModule={appModule}
          isGuest={isGuest}
          user={currentUser}
          profile={profile}
          authBusy={authBusy}
          onClose={() => setAccountMenuOpen(false)}
          onNavigate={handleHeaderNavigate}
          onSignOut={handleSignOut}
        />
        <NotificationsDrawer onOpenNotification={openBellNotification} visible={!isGuest && notificationsDrawerOpen} onClose={() => setNotificationsDrawerOpen(false)} user={currentUser} profile={profile} />
        {appModule === 'events' ? (
          <BottomNavigation
            onNavigationLayout={menuLayout.onNavigationLayout}
            activeTab={activeTab === 'bulk_share' || activeTab === 'admin' ? 'profile' : activeTab === 'calendar' || activeTab === 'hijri-calendar' || activeTab === 'streams' || activeTab === 'feedback' || activeTab === 'inbox' ? 'home' : activeTab}
            isGuest={isGuest}
            onChange={requestTabChange}
            onOpenMenu={() => setAccountMenuOpen(true)}
            user={currentUser}
            profile={profile}
          />
        ) : null}
    </SafeAreaView>
  );
}

export default function App() {
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);

  return (
    <AppErrorBoundary>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <RequiredStoreUpdateGate><MainApp /></RequiredStoreUpdateGate>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 120,
  },
  listContentCompact: { paddingHorizontal: spacing.sm },
  mapScrollContent: { paddingBottom: 120 },
  mapHeader: { paddingHorizontal: spacing.lg },
  contentHeader: { paddingTop: 18, paddingBottom: spacing.md },
  contentHeaderCompact: { paddingTop: spacing.sm },
  homeControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  homeControlsCompact: { gap: 6 },
  controlSection: { marginTop: spacing.md },
  controlSectionCompact: { marginTop: spacing.sm, padding: 6 },
  eventShortcuts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  eventShortcutsCompact: { gap: 6, marginTop: 6 },
  eventShortcut: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: 12, backgroundColor: colors.surface },
  eventShortcutCompact: { minHeight: 39, gap: 5, paddingHorizontal: 5 },
  streamShortcut: { borderColor: colors.dangerBorder },
  hijriShortcut: { borderColor: colors.primaryBorder },
  eventShortcutIcon: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  streamShortcutIcon: { backgroundColor: colors.danger },
  hijriShortcutIcon: { backgroundColor: colors.purple },
  streamShortcutIconText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  hijriShortcutIconText: { color: colors.gold, fontSize: 17, fontWeight: '700' },
  eventShortcutText: { color: colors.navy, fontSize: 11.5, fontWeight: '700' },
  eventShortcutTextCompact: { fontSize: 10.5 },
  eventShortcutPressed: { opacity: 0.76 },
  viewToggle: {
    flex: 1,
    flexDirection: 'row',
    padding: 3,
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 11,
    backgroundColor: colors.neutralSoft,
  },
  viewToggleButton: {
    flex: 1,
    minHeight: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  viewToggleButtonActive: { backgroundColor: colors.surface, ...shadow },
  viewToggleText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  viewToggleTextActive: { color: colors.tealDark },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 0,
  },
  titleRowCompact: { alignItems: 'flex-start', gap: 7, marginTop: spacing.sm },
  titleCopy: { flex: 1, minWidth: 0 },
  sectionEyebrow: { color: colors.tealDark, fontSize: 10, fontWeight: '700', letterSpacing: 1.25 },
  sectionTitle: {
    color: colors.navy,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.45,
    fontWeight: '700',
  },
  sectionTitleCompact: { fontSize: 21, lineHeight: 26 },
  cityControl: { maxWidth: 146, minWidth: 112 },
  liveFilter: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 19, backgroundColor: colors.danger },
  liveFilterActive: { backgroundColor: colors.danger },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.surface },
  liveFilterText: { color: colors.surface, fontSize: 11, fontWeight: '700' },
  sectionSubtitle: { color: colors.muted, fontSize: 13, fontWeight: '500', marginTop: 2 },
  sectionSubtitleCompact: { fontSize: 12, lineHeight: 16 },
  notice: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    fontStyle: 'italic',
    letterSpacing: 0,
    marginTop: spacing.sm,
  },
  noticeCompact: { fontSize: 11.5, lineHeight: 16, marginTop: spacing.sm },
  guestNotice: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.tealSoft,
  },
  guestNoticeText: {
    color: colors.tealDark,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  homeSectionTitle: { color: colors.navy, fontSize: 16, lineHeight: 21, fontWeight: '700', letterSpacing: -0.2 },
  resultCount: { flexShrink: 1, color: colors.muted, fontSize: 10.5, fontWeight: '600', textAlign: 'right' },
  quickGrid: { flexDirection: 'row', gap: 7 },
  quickAction: quickAccess.tile,
  quickOrb: quickAccess.icon,
  quickLabel: quickAccess.label,
  browseChips: { gap: 7, paddingRight: spacing.lg },
  browseChip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 17, backgroundColor: withAlpha(colors.glassBorder, 0.7) },
  browseChipActive: { borderColor: colors.blue, backgroundColor: colors.blue },
  browseChipText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  browseChipTextActive: { color: colors.surface, fontWeight: '700' },
  calendarLink: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  calendarLinkText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  calendarLinkArrow: { color: colors.tealDark, fontSize: 24, fontWeight: '700' },
  floatingCtaWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 72,
  },
  floatingCta: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: withAlpha(colors.glass, 0.9),
    ...shadow,
  },
  floatingCtaPressed: { opacity: 0.82 },
  floatingCtaText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  floatingCtaArrow: {
    color: colors.tealDark,
    fontSize: 24,
    fontWeight: '700',
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: '600',
    marginTop: spacing.md,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    marginTop: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow,
  },
  loadingText: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '700',
    marginTop: spacing.md,
  },
  emptyTitle: {
    color: colors.navy,
    fontSize: 20,
    fontWeight: '700',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '700',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});
