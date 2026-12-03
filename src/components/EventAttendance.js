import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import CompactSelect from './CompactSelect';
import { ATTENDANCE_ENABLED } from '../attendance/attendanceService';
import { ATTENDANCE_CHOICES, attendanceClosed } from '../attendance/attendanceModel';
import useEventAttendance from '../attendance/useEventAttendance';
import { colors, radius, spacing, typography } from '../theme';

export default function EventAttendance({ event, expanded = false, profile }) {
  const attendance = useEventAttendance(event, expanded, profile);
  const [problem, setProblem] = useState('');
  if (!ATTENDANCE_ENABLED) return null;
  const selected = ATTENDANCE_CHOICES.find(choice => choice.value === attendance.response);
  const choices = [...ATTENDANCE_CHOICES.map(choice => ({ value: choice.value, label: `${choice.icon} ${choice.label}` })),
    { value: 'clear', label: 'Clear response' }];
  const disabled = attendanceClosed(event) || attendance.detail?.result?.canRespond === false;
  const choose = async value => {
    setProblem('');
    try { await attendance.respond(value === 'clear' ? null : value); }
    catch (error) { setProblem(error.message || 'Could not save your response.'); }
  };
  const totals = attendance.detail?.result?.totals;
  return <View style={styles.panel}>
    <CompactSelect compact stopPropagation options={choices} value={selected?.value || ''}
      title="Your attendance response" accessibilityLabel="Your attendance response"
      placeholder={attendance.loading ? 'Loading response…' : '👍 Respond'}
      disabled={attendance.busy || attendance.loading || disabled} onChange={choose} />
    {expanded && selected ? <Text style={styles.text}>Your response · {selected.icon} {selected.label}</Text> : null}
    {totals ? <View accessibilityLabel="Attendance response totals" style={styles.totals}>
      {ATTENDANCE_CHOICES.map(choice => <Text key={choice.value} style={styles.total}>{choice.icon} {choice.label} · {totals[choice.value]}</Text>)}
      <Pressable accessibilityRole="button" onPress={attendance.refresh}><Text style={styles.refresh}>Refresh totals</Text></Pressable>
    </View> : null}
    {expanded && attendance.detail?.loading ? <Text style={styles.text}>Loading attendance…</Text> : null}
    {attendance.response === 'going' && event.registrationOnly && !event.isRegistered
      ? <Text style={styles.text}>Complete event registration to reserve your places.</Text> : null}
    {problem || attendance.error || attendance.detail?.error ? <View>
      <Text accessibilityRole="alert" style={styles.error}>{problem || attendance.error || attendance.detail?.error}</Text>
      <Pressable accessibilityRole="button" onPress={() => { setProblem(''); void attendance.reload(); }}><Text style={styles.refresh}>Reload response</Text></Pressable>
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({
  panel: { gap: spacing.xs, marginTop: spacing.sm },
  text: { ...typography.label, color: colors.muted },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  total: { ...typography.label, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.tealSoft, color: colors.tealDark },
  refresh: { ...typography.label, color: colors.blue, paddingVertical: spacing.sm },
  error: { ...typography.label, color: colors.danger },
});
