import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Application from 'expo-application';
import { readRequiredStoreRelease } from '../services/storeUpdate';
import { requiredStoreUpdate, supportsStoreUpdateGate } from '../utils/storeUpdatePolicy';
import { colors, radius, spacing, typography } from '../theme';
import BrandedStartupScreen from './BrandedStartupScreen';

const VersionCheck = createContext(null);
export const useRequiredStoreVersion = () => useContext(VersionCheck);

export default function RequiredStoreUpdateGate({ children }) {
  const supported = !__DEV__ && supportsStoreUpdateGate(Platform.OS, Application.applicationId);
  const [state, setState] = useState({ status: supported ? 'checking' : 'ready' });
  const [verifiedOnce, setVerifiedOnce] = useState(!supported);
  const [storeError, setStoreError] = useState('');
  const pending = useRef(null);
  const mounted = useRef(true);

  const checkVersion = useCallback((showChecking = false) => {
    if (!supported) return Promise.resolve(true);
    if (pending.current) return pending.current;
    if (showChecking) setState({ status: 'checking' });
    setStoreError('');
    const operation = (async () => {
      try {
        const release = await readRequiredStoreRelease(Platform.OS);
        const notice = requiredStoreUpdate({ release, platform: Platform.OS,
          applicationId: Application.applicationId, installedVersion: Application.nativeApplicationVersion,
          installedBuild: Application.nativeBuildVersion });
        if (!mounted.current) return false;
        if (mounted.current) {
          setState(notice ? { status: 'required', notice } : { status: 'ready' });
          if (!notice) setVerifiedOnce(true);
        }
        return !notice;
      } catch {
        if (mounted.current) setState({ status: 'error' });
        return false;
      } finally {
        pending.current = null;
      }
    })();
    pending.current = operation;
    return operation;
  }, [supported]);

  useEffect(() => {
    mounted.current = true;
    void checkVersion(true);
    const subscription = AppState.addEventListener('change', value => {
      // Preserve the current screen while refreshing. A required update or a
      // failed result still covers it, and OTP actions await this same check.
      if (value === 'active') void checkVersion();
    });
    return () => { mounted.current = false; subscription.remove(); };
  }, [checkVersion]);

  const openStore = async () => {
    try { await Linking.openURL(state.notice.url); }
    catch { setStoreError('Please open the App Store or Google Play and search for Community Connect Australia.'); }
  };

  return <VersionCheck.Provider value={checkVersion}>
    {verifiedOnce ? children : null}
    <Modal visible={state.status !== 'ready'} animationType="fade" onRequestClose={() => {}}>
      {state.status === 'checking' ? <BrandedStartupScreen /> : <SafeAreaView style={styles.screen}>
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.title}>{state.status === 'required' ? 'Update required' : 'Unable to check app version'}</Text>
          <Text style={styles.text}>{state.status === 'required'
            ? `Please update Community Connect Australia to version ${state.notice.version} before continuing.`
            : 'Connect to the internet and try again before continuing.'}</Text>
          {state.status === 'required' ? <Pressable accessibilityRole="button" onPress={openStore} style={styles.primary}><Text style={styles.primaryText}>Update app</Text></Pressable> : null}
          {storeError ? <Text accessibilityRole="alert" style={styles.text}>{storeError}</Text> : null}
          <Pressable accessibilityRole="button" onPress={() => { void checkVersion(true); }} style={styles.retry}><Text style={styles.retryText}>Check again</Text></Pressable>
        </View>
      </SafeAreaView>}
    </Modal>
  </VersionCheck.Provider>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.background },
  panel: { gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  title: { ...typography.cardTitle, color: colors.navy, fontWeight: '700' },
  text: { ...typography.body, color: colors.text },
  primary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.blue },
  primaryText: { color: colors.onPrimary, fontWeight: '700' },
  retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: colors.blueDark, fontWeight: '600' },
});
