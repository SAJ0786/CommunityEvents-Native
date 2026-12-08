import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { addInviteeNumbers, matchingContacts } from './model';
import { readInviteeContacts } from './phoneContacts';
import { colors, radius, spacing } from '../theme';

export default function InviteePicker({ value = [], onChange, locked = [], disabled = false }) {
  const [mode, setMode] = useState('manual');
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [limited, setLimited] = useState(false);
  const add = phone => {
    try { onChange(addInviteeNumbers(value, [phone])); setSearch(''); setError(''); }
    catch (failure) { setError(failure.message); }
  };
  const load = async () => {
    setMode('contacts'); setSearch(''); setLoading(true); setError('');
    try {
      const result = await readInviteeContacts();
      setContacts(result.contacts); setLimited(result.limited); setContactsLoaded(true);
    } catch (failure) {
      setError(failure.code === 'contacts-permission-denied'
        ? failure.message : 'Could not load phone contacts. Please try again or enter a mobile number.');
    } finally { setLoading(false); }
  };
  const results = contactsLoaded && mode === 'contacts' ? matchingContacts(contacts, search) : [];
  return <View style={styles.group}>
    <Text style={styles.label}>Invitees · {value.length}/50 mobile numbers</Text>
    <Text style={styles.help}>Choose either option below. Only selected numbers are saved. Saving does not send a WhatsApp message.</Text>
    <View style={styles.choices}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: mode === 'contacts' }}
        disabled={disabled || loading} onPress={load}
        style={[styles.choiceButton, mode === 'contacts' ? styles.chosen : styles.alternative, (disabled || loading) && styles.disabled]}>
        <Text style={[styles.choiceText, mode === 'contacts' ? styles.chosenText : styles.alternativeText]}>
          {loading ? 'Loading contacts…' : 'Choose from contacts'}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: mode === 'manual' }}
        disabled={disabled || loading} onPress={() => { setMode('manual'); setSearch(''); setError(''); }}
        style={[styles.choiceButton, mode === 'manual' ? styles.chosen : styles.alternative, (disabled || loading) && styles.disabled]}>
        <Text style={[styles.choiceText, mode === 'manual' ? styles.chosenText : styles.alternativeText]}>Add mobile number</Text>
      </Pressable>
    </View>
    <TextInput accessibilityLabel={mode === 'contacts' ? 'Search phone contacts' : 'Australian mobile number'}
      value={search} onChangeText={setSearch} editable={!disabled}
      placeholder={mode === 'contacts' ? 'Search by name or mobile number' : 'Enter 04… or +614…'}
      keyboardType={mode === 'contacts' ? 'default' : 'phone-pad'} autoCorrect={false} style={styles.input} />
    {mode === 'contacts' && contactsLoaded && <Text style={styles.help}>
      {contacts.length ? 'Tap a contact to add them to invitees.' : 'No Australian mobile numbers were found in the contacts you allowed.'}
      {limited ? ' Only contacts you allowed are shown.' : ''}
      {contacts.length > 30 ? ' Search to find more contacts.' : ''}
    </Text>}
    {results.map(row => <Pressable accessibilityRole="button" accessibilityLabel={row.name + ', ' + row.phone}
      accessibilityState={{ selected: value.includes(row.phone) }} key={row.phone}
      disabled={disabled || value.includes(row.phone)} onPress={() => add(row.phone)} style={styles.row}>
      <Text style={styles.label}>{value.includes(row.phone) ? '✓ ' : ''}{row.name}</Text>
      <Text style={styles.help}>{row.phone}</Text>
    </Pressable>)}
    {mode === 'manual' && <Pressable accessibilityRole="button" disabled={disabled || !search.trim()}
      onPress={() => add(search)} style={[styles.addButton, (disabled || !search.trim()) && styles.disabled]}>
      <Text style={styles.chosenText}>Add to invitees</Text>
    </Pressable>}
    {value.length > 0 && <Text style={styles.label}>Selected invitees</Text>}
    {value.map(phone => {
      const name = contacts.find(row => row.phone === phone)?.name;
      return <View key={phone} style={styles.selected}>
        <View style={styles.selectedCopy}>{name ? <Text style={styles.label}>{name}</Text> : null}<Text style={styles.help}>{phone}</Text></View>
        {!locked.includes(phone) && <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + phone}
          disabled={disabled} onPress={() => onChange(value.filter(item => item !== phone))} style={styles.remove}>
          <Text style={styles.action}>Remove</Text>
        </Pressable>}
      </View>;
    })}
    {locked.length > 0 && <Text style={styles.help}>Saved invitees remain on the list. You can add more numbers up to 50.</Text>}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}
const styles = StyleSheet.create({
  group: { gap: 10 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  help: { fontSize: 13, lineHeight: 19, color: colors.muted },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choiceButton: { flex: 1, minWidth: 130, minHeight: 52, paddingHorizontal: 12, paddingVertical: 12,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.tealDark, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: colors.tealDark },
  alternative: { backgroundColor: colors.tealSoft },
  choiceText: { fontWeight: '700', fontSize: 14, textAlign: 'center' },
  chosenText: { color: colors.onPrimary, fontWeight: '700', textAlign: 'center' },
  alternativeText: { color: colors.tealDark },
  addButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.tealDark },
  disabled: { opacity: 0.5 },
  action: { color: colors.tealDark, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, color: colors.text, backgroundColor: colors.surface },
  row: { padding: 12, borderBottomWidth: 1, borderColor: colors.border },
  selected: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    minHeight: 48, padding: 10, borderRadius: radius.md, backgroundColor: colors.tealSoft },
  selectedCopy: { flex: 1 },
  remove: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  error: { color: colors.danger },
});
