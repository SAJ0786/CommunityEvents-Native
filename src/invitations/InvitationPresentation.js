import React from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {colors,radius,shadow,spacing,typography} from '../theme';
import {formatEventDate,formatEventTime} from '../utils/formatters';
const logo=require('../../assets/logo.png');

export function InvitationBadge({icon='lock-outline',children,tone='blue'}){
 const tint=tone==='amber'?colors.amberSoft:tone==='green'?colors.successSoft:tone==='danger'?colors.dangerSoft:colors.blueSoft;
 const ink=tone==='amber'?colors.warningText:tone==='green'?colors.success:tone==='danger'?colors.danger:colors.blueDark;
 return <View style={[styles.badge,{backgroundColor:tint}]}><MaterialCommunityIcons name={icon} size={12} color={ink}/><Text style={[styles.badgeText,{color:ink}]}>{children}</Text></View>;
}
export function InvitationEventCard({event,onPress,actionLabel='View invitation',disabled=false}){
 const title=event.title||event.eventTypeDisplay||event.customEventType||event.eventType||'Private event';
 const date=event.eventDate||event.date;
 const parsed=date?new Date(`${date}T12:00:00`):null,valid=parsed&&!Number.isNaN(parsed.getTime());
 const Body=onPress?Pressable:View;
 return <Body accessibilityRole={onPress?'button':undefined} accessibilityLabel={onPress?`${actionLabel}: ${title}${event.hostName?` from ${event.hostName}`:''}`:undefined} disabled={disabled} onPress={onPress} style={onPress?({pressed})=>[styles.eventCard,pressed&&styles.pressed,disabled&&styles.disabled]:styles.eventCard}>
  <View style={styles.cardTop}>
   <View style={styles.art}><Image source={logo} style={styles.logo} resizeMode="contain"/><View style={styles.dateChip}>{valid?<><Text style={styles.month}>{parsed.toLocaleDateString('en-AU',{month:'short'}).toUpperCase()}</Text><Text style={styles.day}>{parsed.getDate()}</Text></>:<MaterialCommunityIcons name="calendar-outline" size={23} color={colors.blue}/>}</View></View>
   <View style={styles.cardCopy}><Text style={styles.eventTitle}>{title}</Text>
    {event.hostName?<View style={styles.meta}><MaterialCommunityIcons name="account-outline" size={14} color={colors.muted}/><Text style={styles.metaText}>{event.hostName}</Text></View>:null}
    <View style={styles.meta}><MaterialCommunityIcons name="calendar-outline" size={14} color={colors.blue}/><Text style={styles.metaText}>{formatEventDate(date)||'Date to be confirmed'}</Text></View>
    {event.startTime?<View style={styles.meta}><MaterialCommunityIcons name="clock-outline" size={14} color={colors.blue}/><Text style={styles.metaText}>{formatEventTime(event.startTime,event.endTime)}</Text></View>:null}
   </View>
  </View>
  <View style={styles.badges}><InvitationBadge>Invitation only</InvitationBadge>{event.hidden?<InvitationBadge icon="eye-off-outline" tone="amber">Hidden</InvitationBadge>:event.canManage?<InvitationBadge icon="account-star-outline">Hosting</InvitationBadge>:null}</View>
  {onPress?<View style={styles.cardFooter}><Text style={styles.openLabel}>{actionLabel}</Text><View style={styles.arrow}><MaterialCommunityIcons name="arrow-right" size={18} color={colors.blue}/></View></View>:null}
 </Body>;
}
export function InvitationTabs({value,options,onChange,disabled=false}){
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={styles.tabContent} accessibilityRole="tablist" accessibilityLabel="Invitation views">
  {options.map(item=>{const selected=value===item.value;return <Pressable key={item.value} accessibilityRole="tab" accessibilityLabel={item.accessibilityLabel||item.label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>onChange(item.value)} style={({pressed})=>[styles.tab,selected&&styles.tabSelected,pressed&&styles.pressed]}>
   <MaterialCommunityIcons name={item.icon} size={22} color={selected?colors.blue:colors.muted}/><Text style={[styles.tabLabel,selected&&styles.selectedLabel]}>{item.label}</Text>
  </Pressable>;})}
 </ScrollView>;
}
export function InvitationAction({children,onPress,disabled=false,icon='chevron-right',variant='soft',accessibilityLabel}){
 const primary=variant==='primary',danger=variant==='danger';
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.action,primary&&styles.primary,danger&&styles.danger,pressed&&styles.pressed,disabled&&styles.disabled]}>
  <MaterialCommunityIcons name={icon} size={19} color={primary?colors.onPrimary:danger?colors.danger:colors.blue}/><Text style={[styles.actionLabel,primary&&styles.primaryLabel,danger&&styles.dangerLabel]}>{children}</Text>
 </Pressable>;
}
export function InvitationEmptyState({scope='invited'}){
 const host=scope==='mine',admin=scope==='management';
 return <View style={styles.empty}>
  <View style={styles.emptyArt}><MaterialCommunityIcons name={host?'email-edit-outline':admin?'shield-check-outline':'email-open-outline'} size={38} color={colors.blue}/><View style={styles.spark}><MaterialCommunityIcons name="star-four-points" size={16} color={colors.teal}/></View></View>
  <Text style={styles.emptyTitle}>{host?'Your next gathering starts here':admin?'All caught up':'An invitation will feel right at home'}</Text>
  <Text style={styles.emptyText}>{host?'Create an invitation-only event from Add Event, then share its link with your guests.':admin?'Private events available for your management appear here.':'Invitations from other hosts appear here. Join through the host’s invitation link to view the event and respond.'}</Text>
 </View>;
}
export const attendanceOptions=[{value:'going',label:'Going',icon:'thumb-up-outline',ink:colors.success,tint:colors.successSoft},{value:'unsure',label:'Not sure',icon:'help-circle-outline',ink:colors.warningText,tint:colors.amberSoft},{value:'notGoing',label:'Not going',icon:'thumb-down-outline',ink:colors.danger,tint:colors.dangerSoft}];
export function AttendanceChoices({value,onChange,disabled}){
 return <View style={styles.attendance} accessibilityRole="radiogroup" accessibilityLabel="Your attendance response">{attendanceOptions.map(option=><Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{checked:value===option.value,disabled}} disabled={disabled} onPress={()=>onChange(option.value)} style={({pressed})=>[styles.attendanceOption,value===option.value&&{backgroundColor:option.tint,borderColor:option.ink},pressed&&styles.pressed]}>
  <MaterialCommunityIcons name={option.icon} size={23} color={option.ink}/><Text style={[styles.attendanceLabel,value===option.value&&{color:option.ink}]}>{option.label}</Text>{value===option.value?<MaterialCommunityIcons name="check-circle" size={13} color={option.ink}/>:null}
 </Pressable>)}</View>;
}
const styles=StyleSheet.create({
 eventCard:{padding:spacing.md,borderRadius:radius.lg,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,gap:spacing.md,...shadow},
 cardTop:{flexDirection:'row',gap:spacing.md,alignItems:'center'},art:{width:76,height:88,borderRadius:18,backgroundColor:colors.tealSoft,alignItems:'center',justifyContent:'flex-start',paddingTop:8,position:'relative'},logo:{width:57,height:57},
 dateChip:{position:'absolute',bottom:-2,right:-2,minWidth:37,paddingHorizontal:6,paddingVertical:3,borderWidth:1,borderColor:colors.primaryBorder,borderRadius:10,backgroundColor:colors.surface,alignItems:'center'},month:{fontSize:8,lineHeight:11,fontWeight:'700',color:colors.blue},day:{fontSize:17,lineHeight:20,fontWeight:'700',color:colors.navy},
 cardCopy:{flex:1,minWidth:0,gap:4},eventTitle:{...typography.cardTitle,color:colors.navy,marginBottom:3},meta:{flexDirection:'row',alignItems:'center',gap:4},metaText:{...typography.label,color:colors.muted,flexShrink:1},badges:{flexDirection:'row',gap:6,flexWrap:'wrap'},badge:{flexDirection:'row',gap:4,alignItems:'center',borderRadius:9,paddingVertical:4,paddingHorizontal:8},badgeText:{...typography.label,fontSize:10},
 cardFooter:{borderTopWidth:1,borderTopColor:colors.border,paddingTop:9,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},openLabel:{...typography.body,color:colors.blueDark,fontWeight:'700'},arrow:{width:28,height:28,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:colors.blueSoft},
 tabs:{flexGrow:0,backgroundColor:colors.blueSoft,borderRadius:radius.lg,borderWidth:1,borderColor:colors.primaryBorder},tabContent:{padding:5,gap:4,flexGrow:1},tab:{flex:1,minWidth:80,minHeight:68,paddingHorizontal:8,paddingVertical:10,borderRadius:17,gap:5,alignItems:'center',justifyContent:'center'},tabSelected:{backgroundColor:colors.surface,...shadow},tabLabel:{...typography.label,color:colors.muted,textAlign:'center'},selectedLabel:{color:colors.blueDark,fontWeight:'700'},
 action:{minHeight:46,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:spacing.md,paddingVertical:10,borderRadius:radius.md,backgroundColor:colors.blueSoft},primary:{backgroundColor:colors.blue},danger:{backgroundColor:colors.dangerSoft},actionLabel:{...typography.body,fontWeight:'700',color:colors.blueDark,flexShrink:1,textAlign:'center'},primaryLabel:{color:colors.onPrimary},dangerLabel:{color:colors.danger},
 empty:{padding:spacing.xl,alignItems:'center',gap:spacing.md,borderWidth:1,borderColor:colors.border,borderRadius:radius.lg,backgroundColor:colors.surface},emptyArt:{width:84,height:84,borderRadius:28,alignItems:'center',justifyContent:'center',backgroundColor:colors.blueSoft,position:'relative'},spark:{position:'absolute',right:-5,top:0,width:29,height:29,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:colors.tealSoft},emptyTitle:{...typography.sectionTitle,color:colors.navy,textAlign:'center'},emptyText:{...typography.body,color:colors.muted,textAlign:'center'},
 attendance:{flexDirection:'row',gap:6},attendanceOption:{flex:1,minWidth:0,minHeight:82,padding:8,gap:5,borderWidth:1,borderColor:colors.border,borderRadius:radius.md,alignItems:'center',justifyContent:'center',backgroundColor:colors.surface},attendanceLabel:{...typography.label,color:colors.muted,textAlign:'center'},pressed:{opacity:.75},disabled:{opacity:.5},
});
