import React,{useState} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MemberPageHeader from '../components/MemberPageHeader';
import {InvitationAction as Action,InvitationBadge,InvitationEmptyState,InvitationEventCard,InvitationTabs,AttendanceChoices,attendanceOptions} from './InvitationPresentation';
import {invitationDeliveryStatus} from './deliveryStatus';
import HostInvitationOptions from './HostInvitationOptions';
import {colors,radius,shadow,spacing,typography,withAlpha} from '../theme';

function SectionTitle({icon,children}){return <View style={styles.sectionTitle}><View style={styles.sectionIcon}><MaterialCommunityIcons name={icon} size={19} color={colors.blue}/></View><Text style={styles.sectionText}>{children}</Text></View>;}
function DetailLine({icon,label,children}){return <View style={styles.detailRow}><MaterialCommunityIcons name={icon} size={20} color={colors.blue}/><View style={styles.detailCopy}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.text}>{children}</Text></View></View>;}
function AttendanceSummary({totals}){return <View style={styles.metrics}>{attendanceOptions.map(option=><View key={option.value} style={[styles.metric,{backgroundColor:option.tint}]}><MaterialCommunityIcons name={option.icon} size={19} color={option.ink}/><Text style={[styles.metricCount,{color:option.ink}]}>{totals[option.value]||0}</Text><Text style={styles.metricLabel}>{option.label}</Text></View>)}</View>;}

export default function InvitationWorkspaceView({scope,rows,cursor,eventId,detail,busy,error,delivery,deliveryError,guestsOpen,onBack,onScope,onOpen,onDeleteRow,onMore,onRetry,onEdit,onRespond,onShare,onCopy,onGuests,onCloseGuests,onVisibility,onPublish,onDelete,selectedMembers=[],onSelectedMembers,onInviteMembers,inviteResult='',personalMembers=[],onPersonalMembers,onContactPending,contactCheckPending=false,invitationLink='',linkLoading=false,linkError='',linkNotice='',onRetryLink}){
 const [moreOpen,setMoreOpen]=useState(false);
 const event=detail?.event;
 const options=[{value:'invited',label:'Invited',icon:'email-open-outline'},
  {value:'mine',label:'Hosting',icon:'account-star-outline'}];
 const managing=scope==='manage';
 const hosted=scope==='mine',managed=scope==='management';
 const subtitle=event?(detail.rights.canManage?'A private gathering, with every guest in one place.':'Your invitation, event details and attendance response.'):
  hosted?'Create a gathering, share an invitation and bring your guests together.':managed?'Review invitation-only events within your management area.':'Private gatherings and invitations shared with you.';
 const totals=detail?.totals?(delivery?.invitations?delivery.invitations.reduce((counts,row)=>{if(row.response in counts)counts[row.response]++;return counts;},{going:0,unsure:0,notGoing:0}):detail.totals):null;
 const guestCount=delivery?.total??detail?.numbers?.length??0;
 return <>
 <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
  <MemberPageHeader title={managed?'Private event review':managing?'Manage invitations':event?(detail.rights.canManage?'Your private event':'Your invitation'):'My invitations'} subtitle={managed?'Review invitation-only events within your management area.':managing?'Review guests and manage invitations for this event.':subtitle} icon={managed?'shield-account-outline':'email-open-outline'} tone="blue" onBack={onBack} backAccessibilityLabel={managing?'Back to hosted events':managed?(eventId?'Back to private event review':'Back to Admin'):eventId?'Back to invitations':'Back'} backDisabled={busy}/>
  {!managed&&scope!=='registration'?<InvitationTabs value={managing?'mine':scope} options={options} onChange={onScope} disabled={busy}/>:null}
  {error?<View accessibilityRole="alert" style={styles.errorCard}><MaterialCommunityIcons name="alert-circle-outline" size={22} color={colors.danger}/><Text style={styles.error}>{error}</Text></View>:null}
  {!eventId&&!managing&&<>
   <View style={styles.listHeading}><Text style={styles.sectionText}>{hosted?'Events you’re hosting':managed?'Private event management':scope==='registration'?'Registration invitations':'Your private invitations'}</Text><Text style={styles.countLabel}>{busy?'Loading…':`${rows.length} ${cursor?'shown':rows.length===1?'event':'events'}`}</Text></View>
   {rows.map(row=><InvitationEventCard key={row.id} event={row} disabled={busy} actionLabel={row.moderationOnly?'Delete hidden event':managed?'Review event':row.canManage?'Manage invitation':'View invitation'} onPress={()=>row.moderationOnly?onDeleteRow(row):onOpen(row)}/>)}
   {!busy&&!rows.length&&!error?<InvitationEmptyState scope={scope}/>:null}
   {cursor?<Action disabled={busy} icon="chevron-down" onPress={onMore}>Load more invitations</Action>:null}
  </>}
  {busy?<View style={styles.loading}><ActivityIndicator color={colors.blue}/><Text style={styles.muted}>Loading invitations…</Text></View>:null}
  {event&&<>
   <InvitationEventCard event={{...event,canManage:detail.rights.canManage}}/>
   {event.hidden?<View style={styles.notice}><MaterialCommunityIcons name="eye-off-outline" color={colors.warningText} size={20}/><Text style={styles.noticeText}>This event is hidden. Only you can open it until you restore it.</Text></View>:null}
   {!managing&&(event.eventSubject||event.address?.fullAddress||event.hostPhone||event.notes)?<View style={styles.panel}>
    <SectionTitle icon="information-outline">Event details</SectionTitle>
    {event.eventSubject?<Text style={styles.text}>{event.eventSubject}</Text>:null}
    {event.address?.fullAddress?<DetailLine icon="map-marker-outline" label="LOCATION">{event.address.fullAddress}</DetailLine>:null}
    {event.hostPhone?<DetailLine icon="phone-outline" label="HOST CONTACT">{event.hostPhone}</DetailLine>:null}
    {event.notes?<DetailLine icon="text-box-outline" label="FROM THE HOST">{event.notes}</DetailLine>:null}
   </View>:null}
   {totals?<View style={styles.panel}><SectionTitle icon="account-group-outline">Guest attendance</SectionTitle><AttendanceSummary totals={totals}/></View>:null}
   {!managing&&!managed&&detail.rights.canRespond?<View style={styles.panel}><SectionTitle icon="account-check-outline">Your response</SectionTitle><Text style={styles.muted}>Let the host know your plans.</Text><AttendanceChoices value={detail.response} onChange={onRespond} disabled={busy}/></View>:null}
   {!managing&&!managed&&detail.rights.canManage?<Action variant="primary" icon="email-edit-outline" onPress={()=>onScope('manage')}>Manage invitations</Action>:null}
   {managing&&detail.rights.canManage?<>
    <View style={styles.panel}>
     <SectionTitle icon="email-plus-outline">Bring your guests together</SectionTitle>
     <HostInvitationOptions key={event.id} value={selectedMembers} onChange={onSelectedMembers} personal={personalMembers} onPersonalChange={onPersonalMembers} onPendingChange={onContactPending} onShare={onShare} disabled={busy||event.hidden}/>
     {selectedMembers.length?<Action variant="primary" icon="whatsapp" disabled={busy||event.hidden||contactCheckPending} onPress={onInviteMembers}>Send eligible invitations ({selectedMembers.length})</Action>:null}
     {inviteResult?<Text accessibilityRole="alert" style={styles.noticeText}>{inviteResult}</Text>:null}
     <View style={styles.linkPanel}>
      <Text style={styles.sectionText}>Invitation link</Text>
      {linkLoading?<View style={styles.loading}><ActivityIndicator color={colors.blue}/><Text style={styles.muted}>Preparing invitation link…</Text></View>:null}
      {linkError?<Text accessibilityRole="alert" style={styles.error}>{linkError}</Text>:null}
      {invitationLink?<Text selectable accessibilityLabel="Invitation link" style={styles.linkText}>{invitationLink}</Text>:null}
      {linkNotice?<Text accessibilityRole="alert" style={styles.muted}>{linkNotice}</Text>:null}
      <Action icon="content-copy" disabled={busy||event.hidden||linkLoading||!invitationLink} onPress={onCopy}>Copy invitation link</Action>
      {linkError?<Action icon="refresh" disabled={busy||linkLoading||event.hidden} onPress={onRetryLink}>Retry invitation link</Action>:null}
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel={`View guests, ${guestCount} of 50`} onPress={onGuests} style={({pressed})=>[styles.guestLink,pressed&&styles.pressed]}>
      <View style={styles.guestIcon}><MaterialCommunityIcons name="account-multiple-outline" color={colors.blue} size={25}/></View><View style={styles.guestCopy}><Text style={styles.sectionText}>View guests</Text><Text style={styles.small}>Attendance & reminder preferences</Text></View><Text style={styles.guestNumber}>{guestCount}/50</Text><MaterialCommunityIcons name="chevron-right" color={colors.blue} size={22}/>
     </Pressable>
     <Text style={styles.small}>Selecting members adds them as invited. Guests choose their attendance in the app; accepting the shared invitation link confirms Going.</Text>
     {deliveryError?<Text accessibilityRole="alert" style={styles.error}>{deliveryError}</Text>:null}
    </View>
    <View style={styles.panel}><SectionTitle icon="calendar-edit">Manage event</SectionTitle>
     <View style={styles.actionGrid}><View style={styles.actionCell}><Action icon="pencil-outline" disabled={busy} onPress={onEdit}>Edit event</Action></View><View style={styles.actionCell}><Action icon={event.hidden?'eye-outline':'eye-off-outline'} disabled={busy} onPress={onVisibility}>{event.hidden?'Restore event':'Hide event'}</Action></View></View>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:moreOpen}} onPress={()=>setMoreOpen(!moreOpen)} style={styles.more}><Text style={styles.muted}>More event options</Text><MaterialCommunityIcons name={moreOpen?'chevron-up':'chevron-down'} size={20} color={colors.muted}/></Pressable>
     {moreOpen?<><Action icon="earth" disabled={busy||event.hidden} onPress={onPublish}>Make public</Action><Action variant="danger" icon="delete-outline" disabled={busy} onPress={onDelete}>Delete event</Action></>:null}
    </View>
   </>:null}
  </>}
  {error?<Action icon="refresh" disabled={busy} onPress={onRetry}>Try again</Action>:null}
 </ScrollView>
 <Modal visible={guestsOpen&&Boolean(detail?.rights.canManage)} transparent animationType="slide" onRequestClose={onCloseGuests}>
  <View style={styles.trayLayer}><Pressable accessibilityLabel="Close guest list" onPress={onCloseGuests} style={StyleSheet.absoluteFill}/>
   <View accessibilityViewIsModal style={styles.tray}>
    <View style={styles.trayHandle}/><View style={styles.trayHeader}><View style={styles.guestIcon}><MaterialCommunityIcons name="account-group-outline" size={25} color={colors.blue}/></View><View style={styles.guestCopy}><Text style={styles.trayTitle}>Guest list</Text><Text style={styles.small}>{guestCount} of 50 places in your list</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close guest list" onPress={onCloseGuests} style={styles.close}><MaterialCommunityIcons name="close" color={colors.navy} size={23}/></Pressable></View>
    <Text style={styles.small}>Attendance and WhatsApp delivery are shown separately.</Text>
    <ScrollView contentContainerStyle={styles.guestList} showsVerticalScrollIndicator>
     {delivery?.invitations.map(row=>{const status=invitationDeliveryStatus(row),response=attendanceOptions.find(item=>item.value===row.response);return <View key={row.phone} style={styles.guestCard}>
      <View style={styles.guestTop}><View style={styles.avatar}><MaterialCommunityIcons name="account-outline" size={25} color={colors.blue}/></View><View style={styles.guestCopy}><Text style={styles.sectionText}>{row.displayName||row.phone}</Text>{row.displayName?<Text style={styles.small}>{row.phone}</Text>:null}</View></View>
      <View style={styles.badgeRow}><InvitationBadge icon={response?.icon||'clock-outline'} tone={row.response==='going'?'green':row.response==='notGoing'?'danger':'amber'}>{response?.label||'No response'}</InvitationBadge><InvitationBadge icon="whatsapp" tone={row.reminderAllowed&&row.response!=='notGoing'?'green':'amber'}>{row.response==='notGoing'?'Reminders skipped':row.reminderAllowed?'Reminders on':'Reminders off'}</InvitationBadge></View>
      <View style={styles.deliveryLine}><MaterialCommunityIcons name="check-all" color={colors.muted} size={17}/><Text style={styles.deliveryText}>{status.label} · Delivered: {status.deliveredLabel} · Read: {status.readLabel}</Text></View>
     </View>;})}
     {!delivery&&!deliveryError?<ActivityIndicator color={colors.blue}/>:!delivery?.total?<InvitationEmptyState scope="mine"/>:null}
     {deliveryError?<Text style={styles.error}>{deliveryError}</Text>:null}
    </ScrollView>
   </View>
  </View>
 </Modal>
 </>;
}
const styles=StyleSheet.create({
 content:{padding:spacing.lg,paddingBottom:100,gap:spacing.md},panel:{padding:spacing.lg,gap:spacing.md,borderWidth:1,borderColor:colors.border,borderRadius:radius.lg,backgroundColor:colors.surface,...shadow},
 sectionTitle:{flexDirection:'row',alignItems:'center',gap:spacing.sm},sectionIcon:{width:32,height:32,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:colors.blueSoft},sectionText:{...typography.cardTitle,color:colors.navy},
 linkPanel:{gap:spacing.sm,padding:spacing.md,borderRadius:radius.md,backgroundColor:colors.blueSoft},linkText:{...typography.body,color:colors.blueDark,flexShrink:1},
 text:{...typography.body,color:colors.text},muted:{...typography.body,color:colors.muted},small:{...typography.label,color:colors.muted},deliveryText:{...typography.label,color:colors.muted,flex:1},listHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:spacing.sm},countLabel:{...typography.label,color:colors.muted},
 detailRow:{flexDirection:'row',gap:spacing.md,alignItems:'flex-start',paddingVertical:4},detailCopy:{flex:1,gap:4},detailLabel:{...typography.eyebrow,color:colors.muted},
 metrics:{flexDirection:'row',gap:6},metric:{flex:1,minWidth:0,gap:4,alignItems:'center',padding:10,borderRadius:radius.md},metricCount:{fontSize:20,lineHeight:24,fontWeight:'700'},metricLabel:{...typography.label,color:colors.muted,textAlign:'center'},
 notice:{flexDirection:'row',gap:8,padding:spacing.md,borderRadius:radius.md,backgroundColor:colors.amberSoft,alignItems:'flex-start'},noticeText:{...typography.label,color:colors.warningText,flex:1},
 guestLink:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:spacing.md,borderTopWidth:1,borderTopColor:colors.border},guestIcon:{width:44,height:44,borderRadius:15,alignItems:'center',justifyContent:'center',backgroundColor:colors.blueSoft},guestCopy:{flex:1,minWidth:0,gap:3},guestNumber:{...typography.label,color:colors.blueDark,fontWeight:'700'},actionGrid:{flexDirection:'row',gap:8},actionCell:{flex:1,minWidth:0},more:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 errorCard:{flexDirection:'row',gap:8,padding:spacing.md,borderRadius:radius.md,backgroundColor:colors.dangerSoft},error:{...typography.body,color:colors.danger,flexShrink:1},loading:{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',padding:spacing.md},pressed:{opacity:.75},
 trayLayer:{flex:1,justifyContent:'flex-end',backgroundColor:withAlpha(colors.overlay,.45)},tray:{height:'85%',padding:spacing.lg,paddingBottom:35,gap:spacing.md,backgroundColor:colors.background,borderTopLeftRadius:radius.xl,borderTopRightRadius:radius.xl},trayHandle:{alignSelf:'center',width:38,height:4,borderRadius:2,backgroundColor:colors.borderStrong},trayHeader:{flexDirection:'row',gap:spacing.md,alignItems:'center'},trayTitle:{...typography.pageTitle,color:colors.navy},close:{width:42,height:42,borderRadius:14,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'},guestList:{gap:spacing.md,paddingBottom:32},guestCard:{padding:spacing.md,gap:spacing.md,backgroundColor:colors.surface,borderRadius:radius.lg,borderWidth:1,borderColor:colors.border},guestTop:{flexDirection:'row',gap:spacing.md,alignItems:'center'},avatar:{width:38,height:38,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:colors.blueSoft},badgeRow:{flexDirection:'row',flexWrap:'wrap',gap:6},deliveryLine:{flexDirection:'row',alignItems:'center',gap:5},
});
