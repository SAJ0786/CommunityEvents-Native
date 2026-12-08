import React, { useEffect } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BusinessNotificationsScreen from '../business/BusinessNotificationsScreen';
import useMenuDrawerMotion from './useMenuDrawerMotion';
import DrawerDragZone from './DrawerDragZone';
import { colors, withAlpha } from '../theme';

export default function NotificationsDrawer({ visible, onClose, user, profile, onOpenNotification }) {
  const { translateY, requestClose, panHandlers, onSheetLayout } = useMenuDrawerMotion({ visible, onClose });
  useEffect(() => {
    if (!visible) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestClose();
      return true;
    });
    return () => subscription.remove();
  }, [requestClose, visible]);

  if (!visible) return null;

  return (
      <SafeAreaView accessibilityViewIsModal={true} pointerEvents="box-none" style={styles.layer}>
        <Pressable accessibilityLabel="Close notifications" style={StyleSheet.absoluteFill} onPress={requestClose} />
        <Animated.View onLayout={onSheetLayout} style={[styles.sheet, { transform: [{ translateY }] }]}>
          <BusinessNotificationsScreen key={user?.uid || 'guest'} user={user} profile={profile} onBack={requestClose} onOpenNotification={row => { requestClose(); onOpenNotification?.(row); }}
            renderHeader={header => (
              <DrawerDragZone panHandlers={panHandlers} style={styles.dragZone}>
                <View style={styles.handle} />
                {header}
              </DrawerDragZone>
            )}
          />
        </Animated.View>
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, flex: 1, justifyContent: 'flex-end', backgroundColor: withAlpha(colors.navy, 0.46), zIndex: 1000, elevation: 1000 },
  sheet: { height: '85%', backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  dragZone: { minHeight: 78, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 8, justifyContent: 'center' },
  handle: { alignSelf: 'center', width: 54, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 8 },
});
