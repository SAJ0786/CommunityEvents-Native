import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ATTENDANCE_ENABLED } from '../attendance/attendanceService';
import { ATTENDANCE_CHOICES, attendanceClosed } from '../attendance/attendanceModel';
import useEventAttendance from '../attendance/useEventAttendance';
import { colors, radius, shadow, spacing, typography } from '../theme';

const icons = { going: 'thumb-up-outline', unsure: 'help-circle-outline', notGoing: 'thumb-down-outline' };
const tones = { going: colors.tealDark, unsure: colors.amber, notGoing: colors.rose };
export default function EventAttendance({ event, expanded = false, profile }) {
  const attendance = useEventAttendance(event, expanded, profile);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 16, y: 80 });
  const [problem, setProblem] = useState('');
  const { width, height } = useWindowDimensions();
  if (!ATTENDANCE_ENABLED) return null;
  const selected = ATTENDANCE_CHOICES.find(choice => choice.value === attendance.response);
  const unavailable = attendanceClosed(event) || attendance.detail?.result?.canRespond === false;
  const totals = expanded ? attendance.detail?.result?.totals : null;
  const error = problem || attendance.error || attendance.detail?.error;
  const label = totals ? 'Your response' : selected?.label || 'Respond';
  const choose = async value => {
    setProblem('');
    try {
      await attendance.respond(value);
      if (!(value === 'going' && event.registrationOnly && !event.isRegistered)) setOpen(false);
    } catch (failure) { setProblem(failure.message || 'Could not save your response.'); }
  };
  const show = click => {
    click?.stopPropagation?.();
    const display = (x = 16, y = 60, _w = 44, h = 44) => {
      setAnchor({ x: Math.max(12, Math.min(x, width - 252)), y: Math.max(16, Math.min(y + h + 4, height - 350)) });
      setOpen(true);
    };
    if (trigger.current?.measureInWindow) trigger.current.measureInWindow(display); else display();
  };
  return <View style={!expanded ? styles.docked : totals ? styles.summary : styles.action}>
    {totals ? ATTENDANCE_CHOICES.map(choice => <View key={choice.value} style={styles.stat}
      accessible accessibilityLabel={`${choice.label}: ${totals[choice.value]} responses`}>
      <MaterialCommunityIcons name={icons[choice.value]} color={tones[choice.value]} size={22} />
      <Text style={styles.count}>{totals[choice.value]}</Text>
    </View>) : null}
    <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={`Your attendance response: ${selected?.label || 'not selected'}`}
      accessibilityHint="Choose Going, Not sure, Not going or Clear response"
      accessibilityState={{ expanded: open, disabled: unavailable || attendance.busy, busy: attendance.busy }}
      disabled={unavailable || attendance.busy} onPress={show}
      style={[styles.trigger, expanded && styles.expandedTrigger, totals && styles.own, unavailable && styles.disabled]}>
      {attendance.busy ? <ActivityIndicator color={colors.blue} size="small" />
        : <MaterialCommunityIcons name={error ? 'alert-circle-outline' : icons[selected?.value] || 'thumb-up-outline'} color={tones[selected?.value] || colors.blue} size={expanded ? 24 : 19} />}
      <Text maxFontSizeMultiplier={1.1} numberOfLines={2} style={[styles.label, { color: tones[selected?.value] || colors.blue }]}>{label}</Text>
    </Pressable>
    <Modal transparent visible={open} animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
      <View style={styles.overlay} accessibilityViewIsModal>
        <Pressable style={StyleSheet.absoluteFillObject} accessibilityLabel="Close attendance choices" onPress={click => { click.stopPropagation?.(); setOpen(false); }} />
        <View style={[styles.menu, { left: anchor.x, top: anchor.y }]}>
          <ScrollView style={{ maxHeight: Math.max(100, height - anchor.y - 32) }} keyboardShouldPersistTaps="handled">
          <Text style={styles.menuTitle}>Your response</Text>
          {ATTENDANCE_CHOICES.map(choice => <Pressable key={choice.value} accessibilityRole="radio" accessibilityLabel={choice.label}
            accessibilityState={{ checked: attendance.response === choice.value }}
            disabled={unavailable || attendance.busy || attendance.loading || Boolean(attendance.error)} onPress={click => { click.stopPropagation?.(); void choose(choice.value); }} style={styles.option}>
            <MaterialCommunityIcons name={icons[choice.value]} color={tones[choice.value]} size={23} />
            <Text style={styles.optionText}>{choice.label}</Text>
            {attendance.response === choice.value ? <MaterialCommunityIcons name="check" size={20} color={colors.tealDark} /> : null}
          </Pressable>)}
          <Pressable accessibilityRole="button" accessibilityLabel="Clear response" disabled={unavailable || attendance.busy || attendance.loading}
            onPress={click => { click.stopPropagation?.(); void choose(null); }} style={styles.option}><MaterialCommunityIcons name="close-circle-outline" color={colors.muted} size={23} /><Text style={styles.optionText}>Clear response</Text></Pressable>
          {attendance.loading ? <Text style={styles.notice}>Loading your response…</Text> : null}
          {attendance.response === 'going' && event.registrationOnly && !event.isRegistered ? <Text style={styles.notice}>Complete event registration to reserve your places.</Text> : null}
          {error ? <View><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={click => { click.stopPropagation?.(); setProblem(''); void attendance.reload(); }} style={styles.option}><Text style={styles.link}>Reload response</Text></Pressable></View> : null}
          {totals ? <Pressable accessibilityRole="button" onPress={click => { click.stopPropagation?.(); void attendance.refresh(); }} style={styles.option}><Text style={styles.link}>Refresh totals</Text></Pressable> : null}
          <Pressable accessibilityRole="button" onPress={click => { click.stopPropagation?.(); setOpen(false); }} style={styles.dismiss}><Text style={styles.link}>Close</Text></Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  docked: { position: 'absolute', right: -4, top: 28, width: 44, zIndex: 3 },
  action: { width: '20%', minWidth: 64, alignItems: 'center', paddingTop: 8 },
  summary: { width: '100%', flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  stat: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 2 },
  count: { ...typography.label, color: colors.text, fontWeight: '700' },
  trigger: { width: 44, minHeight: 40, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: 'transparent' },
  expandedTrigger: { width: 64, minHeight: 44, gap: 3 },
  own: { borderLeftWidth: 1, borderLeftColor: colors.border, marginLeft: spacing.sm, width: 80 },
  label: { fontSize: 9, lineHeight: 11, textAlign: 'center', fontWeight: '600' },
  disabled: { opacity: 0.45 }, overlay: { flex: 1 },
  menu: { position: 'absolute', width: 240, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow },
  menuTitle: { ...typography.label, color: colors.muted, padding: spacing.sm },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.sm },
  optionText: { ...typography.body, color: colors.text, flex: 1 },
  notice: { ...typography.label, color: colors.muted, padding: spacing.sm },
  error: { ...typography.label, color: colors.danger, padding: spacing.sm },
  link: { ...typography.label, color: colors.blue },
  dismiss: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: spacing.sm },
});
