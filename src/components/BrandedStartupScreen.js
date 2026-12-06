import React from 'react';
import { ActivityIndicator, Image, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

const logo = require('../../assets/logo.png');

export default function BrandedStartupScreen() {
  return <SafeAreaView style={styles.screen}>
    <StatusBar barStyle="dark-content" backgroundColor="#f8faf9" />
    <View style={styles.brand}>
      <Image source={logo} resizeMode="contain" style={styles.logo} accessible={false} />
      <Text accessibilityRole="header" style={styles.name}>Community Connect</Text>
      <Text style={styles.country}>AUSTRALIA</Text>
      <View accessibilityRole="progressbar" accessibilityLabel="Getting Community Connect ready" style={styles.progress}>
        <ActivityIndicator color={colors.teal} size="small" />
        <Text style={styles.message}>Getting things ready…</Text>
      </View>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8faf9', justifyContent: 'center', alignItems: 'center', padding: 24 },
  brand: { alignItems: 'center', width: '100%', maxWidth: 420 },
  logo: { width: 144, height: 144, marginBottom: 20 },
  name: { fontSize: 26, fontWeight: '700', color: colors.navy, textAlign: 'center' },
  country: { marginTop: 7, fontSize: 12, letterSpacing: 3, fontWeight: '600', color: colors.muted },
  progress: { marginTop: 40, alignItems: 'center', gap: 12 },
  message: { fontSize: 14, color: colors.muted, textAlign: 'center' },
});
