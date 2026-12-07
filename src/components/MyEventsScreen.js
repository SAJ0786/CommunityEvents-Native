import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import EventCard from './EventCard';
import { registrationUnavailable } from '../registration/registrationStatus';
import { colors, radius, shadow, spacing, typography } from '../theme';
import MemberPageHeader from './MemberPageHeader';
import SegmentedControl from './SegmentedControl';

function EmptyState({ title, text }) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export default function MyEventsScreen({
  events = [],
  userUid,
  loading = false,
  error = '',
  onPressEvent,
  onDelete,
  onEdit,
  onCopy,
  onAddEvent,
  onToggleVisibility,
  deletingId = '',
  visibilityBusyId = '',
  seriesCounts = {},
  onEditSeries,
  onDeleteSeries,
  deletingSeriesId = '',
  onOpenRegistration,
  onOpenPrivateEvents,
}) {
  const [selection,setSelection] = useState(null);
  const [typeSelection, setTypeSelection] = useState(null);
  const registrationOnly = Boolean(typeSelection && typeSelection.uid === userUid && typeSelection.registrationOnly);
  const allOrganising = events.filter(event => !event.registrationOnly || event.ownerUid === userUid);
  const organising = allOrganising.filter(event => !registrationOnly || event.registrationOnly);
  const registrations = events.filter(event => event.registrationOnly && event.isRegistered && !registrationUnavailable(event));
  const history = events.filter(event => event.registrationOnly && event.isRegistered && registrationUnavailable(event));
  const [historySelection, setHistorySelection] = useState(null);
  const historyOpen = historySelection === userUid;
  const selected = selection && selection.uid === userUid ? selection.view : allOrganising.length || !(registrations.length || history.length) ? 'organising' : 'attending';
  const visibleEvents = selected === 'organising' ? organising : registrations;
  const renderEvent = ({ item: event }) => {
    const canDeleteSeries = Boolean(onDeleteSeries && userUid && (
      event.createdByUserId === userUid || event.ownerUid === userUid || event.createdBy === userUid
    ));
    return (
    <View style={styles.itemWrap}>
      {event.isRecurring || event.seriesId || event.recurringSeriesId ? (
        <View style={styles.seriesBanner}>
          <Text style={styles.seriesBannerText}>
            Recurring Series
            {(seriesCounts[event.seriesId || event.recurringSeriesId] || event.recurrenceTotal) ? ` - ${seriesCounts[event.seriesId || event.recurringSeriesId] || event.recurrenceTotal} events` : ''}
          </Text>
        </View>
      ) : null}
      {(!event.registrationOnly || (selected === 'organising' && event.ownerUid === userUid && !registrationUnavailable(event))) && <View style={styles.visibilityRow}>
        <Text style={[styles.visibilityText, event.hidden ? styles.hiddenText : styles.visibleText]}>
          {event.registrationOnly ? event.hidden ? 'Hidden · organiser access only' : 'Visible to participants' : event.hidden ? 'Hidden from home screen' : 'Visible on home screen'}
        </Text>
        <Pressable
          disabled={visibilityBusyId === event.id}
          onPress={() => onToggleVisibility?.(event)}
          style={({ pressed }) => [
            styles.visibilityButton,
            event.hidden && styles.makeVisibleButton,
            pressed && styles.pressed,
            visibilityBusyId === event.id && styles.disabled,
          ]}
        >
          {visibilityBusyId === event.id ? (
            <ActivityIndicator color={colors.tealDark} size="small" />
          ) : (
            <Text style={styles.visibilityButtonText}>{event.hidden ? 'Make Visible' : 'Hide Event'}</Text>
          )}
        </Pressable>
      </View>}
      <View style={event.hidden ? styles.hiddenCard : undefined}>
        <EventCard event={event} registrationActionLabel={event.registrationOnly && event.isRegistered ? registrationUnavailable(event) ? 'Registration history' : 'View my registration' : undefined} onPress={onPressEvent} />
      </View>
      {!event.registrationOnly && <View style={styles.metaRow}>
        <View style={styles.actionRow}>
          <Pressable disabled={event.registrationOnly && event.status === 'cancelled'} onPress={() => onEdit?.(event)} style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
          {event.seriesId || event.recurringSeriesId ? (
            <Pressable disabled={!onEditSeries} onPress={() => onEditSeries?.(event)} style={({ pressed }) => [styles.seriesButton, !onEditSeries && styles.disabled, pressed && onEditSeries && styles.pressed]}>
              <Text style={styles.seriesText}>Edit Entire Series</Text>
            </Pressable>
          ) : null}
          <Pressable disabled={!onCopy} onPress={() => onCopy?.(event)} style={({ pressed }) => [styles.copyButton, !onCopy && styles.disabled, pressed && onCopy && styles.pressed]}>
            <Text style={styles.copyText}>Copy</Text>
          </Pressable>
          {event.seriesId || event.recurringSeriesId ? (
            <Pressable
              onPress={() => onDeleteSeries?.(event)}
              disabled={!canDeleteSeries || deletingSeriesId === (event.seriesId || event.recurringSeriesId)}
              style={({ pressed }) => [styles.deleteSeriesButton, pressed && canDeleteSeries && styles.pressed, (!canDeleteSeries || deletingSeriesId === (event.seriesId || event.recurringSeriesId)) && styles.disabled]}
            >
              {deletingSeriesId === (event.seriesId || event.recurringSeriesId) ? (
                <ActivityIndicator color={colors.danger} size="small" />
              ) : (
                <Text style={styles.deleteSeriesText}>Delete Entire Series</Text>
              )}
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => onDelete?.(event)}
            disabled={deletingId === event.id}
            style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed, deletingId === event.id && styles.disabled]}
          >
            {deletingId === event.id ? (
              <ActivityIndicator color={colors.danger} size="small" />
            ) : (
              <Text style={styles.deleteText}>Delete</Text>
            )}
          </Pressable>
        </View>
      </View>}
    </View>
    );
  };

  return (
    <FlatList
      data={loading ? [] : visibleEvents}
      keyExtractor={event => event.id}
      renderItem={renderEvent}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={(
        <View style={styles.headerContent}>
          <MemberPageHeader title="My Events" subtitle="Events you created and your registrations. Manage your events or open a booking to review it." icon="calendar-check-outline" tone="teal" />
          {onOpenPrivateEvents && <Pressable accessibilityRole='button' onPress={onOpenPrivateEvents} style={styles.visibilityButton}><Text style={styles.visibilityButtonText}>Invitation-only events I host</Text></Pressable>}
          <View style={styles.typeFilter}><SegmentedControl label="My Events event type" value={registrationOnly ? 'registration' : 'all'} onChange={value => setTypeSelection({uid:userUid,registrationOnly:value === 'registration'})} options={[
            {value:'all',label:'All events',icon:'calendar-month-outline'},
            {value:'registration',label:'Registration only',icon:'clipboard-text-outline'},
          ]}/></View>
          <View style={styles.listTabs} accessibilityRole="tablist">{[['organising',`Events I organise (${organising.length})`],['attending',`My registrations (${registrations.length})`]].map(([view,label]) => <Pressable key={view} accessibilityRole="tab" accessibilityState={{selected:selected === view}} onPress={() => setSelection({uid:userUid,view})} style={[styles.listTab,selected === view && styles.listTabSelected]}><Text style={[styles.listTabText,selected === view && styles.listTabTextSelected]}>{label}</Text></Pressable>)}</View>
          <Text style={styles.visibilityText}>{selected === 'organising' ? 'Events you submitted. Manage your events and attendee responses.' : 'Events you booked places for. Open a card to manage your registration.'}</Text>
          {loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={colors.teal} size="large" />
              <Text style={styles.loadingText}>Loading your events...</Text>
            </View>
          ) : null}
          {!loading && visibleEvents.length === 0 ? <EmptyState title={selected === 'organising' ? registrationOnly ? 'No registration-only events' : 'No submitted events' : 'No registrations yet'} text={selected === 'organising' ? registrationOnly ? 'Registration-only events you create appear here. Choose All events to see your other events.' : 'Events you create appear here.' : 'Your event bookings appear here.'} /> : null}
          {!loading && allOrganising.length === 0 && selected === 'organising' ? (
            <Pressable onPress={onAddEvent} style={({ pressed }) => [styles.addEventButton, pressed && styles.pressed]}>
              <Text style={styles.addEventText}>+ Add Your First Event</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      ListFooterComponent={<View>
        {selected === 'attending' && history.length > 0 && <View style={styles.historySection}>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:historyOpen}} onPress={() => setHistorySelection(historyOpen ? null : userUid)} style={styles.historyToggle}><Text style={styles.historyTitle}>Registration history ({history.length}) {historyOpen ? '▴' : '▾'}</Text><Text style={styles.historyHelp}>Deleted and cancelled events · no places reserved</Text></Pressable>
          {historyOpen && history.map(event => <View key={event.id} style={styles.historyItem}>{renderEvent({item:event})}</View>)}
        </View>}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>}
      initialNumToRender={4}
      maxToRenderPerBatch={4}
      updateCellsBatchingPeriod={40}
      windowSize={5}
      removeClippedSubviews
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  typeFilter: { marginVertical: spacing.md },
  listTabs: { flexDirection:'row', gap:spacing.sm, padding:spacing.xs, borderRadius:radius.lg, borderWidth:1, borderColor:colors.border, backgroundColor:colors.surface },
  listTab: { flex:1, minWidth:0, minHeight:48, padding:spacing.sm, borderRadius:radius.md, justifyContent:'center' },
  listTabSelected: { backgroundColor:colors.blueSoft },
  listTabText: { ...typography.body, color:colors.muted, textAlign:'center' },
  listTabTextSelected: { color:colors.blueDark, fontWeight:'700' },
  content: {
    flexGrow: 1,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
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
  emptyCard: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow,
  },
  emptyTitle: {
    color: colors.navy,
    fontSize: 17,
    fontWeight: '700',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '700',
    marginTop: spacing.sm,
  },
  historySection: { marginTop: spacing.lg, gap: spacing.sm },
  historyToggle: { minHeight: 52, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  historyTitle: { color: colors.navy, ...typography.body, fontWeight: '700' },
  historyHelp: { color: colors.muted, ...typography.label, marginTop: 4 },
  historyItem: { marginTop: spacing.sm },
  headerContent: { marginBottom: spacing.md },
  separator: { height: spacing.md },
  itemWrap: {
    gap: spacing.sm,
  },
  seriesBanner: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  seriesBannerText: {
    color: colors.tealDark,
    fontSize: typography.label.fontSize,
    fontWeight: '700',
  },
  visibilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  visibilityText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  hiddenText: { color: colors.tealDark },
  visibleText: { color: colors.success },
  visibilityButton: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.neutralSoft,
  },
  makeVisibleButton: { backgroundColor: colors.tealSoft },
  visibilityButtonText: { color: colors.tealDark, fontSize: 12, fontWeight: '700' },
  hiddenCard: { opacity: 0.62 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  deleteButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  editButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.tealSoft,
  },
  copyButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.neutralSoft,
  },
  seriesButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
  },
  deleteSeriesButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  editText: {
    color: colors.tealDark,
    fontSize: typography.body.fontSize,
    fontWeight: '700',
  },
  copyText: {
    color: colors.text,
    fontSize: typography.body.fontSize,
    fontWeight: '700',
  },
  seriesText: {
    color: colors.success,
    fontSize: typography.body.fontSize,
    fontWeight: '700',
  },
  deleteText: {
    color: colors.danger,
    fontSize: typography.body.fontSize,
    fontWeight: '700',
  },
  deleteSeriesText: {
    color: colors.danger,
    fontSize: typography.body.fontSize,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.6,
  },
  addEventButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.teal,
  },
  addEventText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
  error: {
    color: colors.danger,
    fontSize: typography.cardTitle.fontSize,
    fontWeight: '600',
    marginTop: spacing.md,
  },
});
