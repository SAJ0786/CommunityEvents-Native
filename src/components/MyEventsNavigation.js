import React from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import SegmentedControl from './SegmentedControl';
import {colors,radius,spacing,typography} from '../theme';

export default function MyEventsNavigation({selected,registrationOnly,organisingCount,registrationCount,onSelect,onFilter,onOpenInvitations,loading=false}){
 return <View style={styles.hub}>
  <View style={styles.views} accessibilityRole="tablist" accessibilityLabel="Your events and registrations">
   {[
    {value:'organising',label:'Events I organise',icon:'calendar-edit',count:organisingCount},
    {value:'attending',label:'My registrations',icon:'ticket-confirmation-outline',count:registrationCount},
   ].map(item=>{const active=selected===item.value;return <Pressable key={item.value} accessibilityRole="tab" accessibilityLabel={`${item.label} (${item.count})`} accessibilityState={{selected:active}} onPress={()=>onSelect(item.value)} style={({pressed})=>[styles.view,active&&styles.viewActive,pressed&&styles.pressed]}>
     <View style={styles.viewTop}><View style={[styles.icon,active&&styles.iconActive]}><MaterialCommunityIcons name={item.icon} size={22} color={active?colors.blue:colors.tealDark}/></View><Text style={[styles.count,active&&styles.activeText]}>{loading?'—':item.count}</Text></View>
     <View style={styles.viewLabel}><Text style={[styles.label,active&&styles.activeText]}>{item.label}</Text><MaterialCommunityIcons name={active?'check-circle':'chevron-right'} size={17} color={active?colors.blue:colors.muted}/></View>
   </Pressable>;})}
  </View>
  <View style={styles.filter}><Text style={styles.eyebrow}>EVENT TYPE</Text><SegmentedControl label="My Events event type" value={registrationOnly?'registration':'all'} onChange={onFilter} options={[
   {value:'all',label:'All events',icon:'calendar-month-outline'},
   {value:'registration',label:'Registration only',icon:'clipboard-text-outline'},
  ]}/></View>
  {onOpenInvitations&&<Pressable accessibilityRole="button" accessibilityLabel="Invitation-only events I host" onPress={onOpenInvitations} style={({pressed})=>[styles.invitations,pressed&&styles.pressed]}>
   <View style={styles.inviteIcon}><MaterialCommunityIcons name="email-lock-outline" size={26} color={colors.blue}/></View>
   <View style={styles.inviteCopy}><Text style={styles.inviteTitle}>Private invitations</Text><Text style={styles.inviteHint}>Events I host · Guest lists & responses</Text></View>
   <MaterialCommunityIcons name="arrow-top-right" size={22} color={colors.blue}/>
  </Pressable>}
 </View>;
}
const styles=StyleSheet.create({
 hub:{gap:spacing.md,marginTop:spacing.sm,marginBottom:spacing.lg},views:{flexDirection:'row',gap:spacing.sm},
 view:{flex:1,minWidth:0,minHeight:110,padding:spacing.md,gap:spacing.md,borderRadius:radius.lg,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface},
 viewActive:{backgroundColor:colors.blueSoft,borderColor:colors.primaryBorder},viewTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 icon:{width:38,height:38,borderRadius:13,backgroundColor:colors.tealSoft,alignItems:'center',justifyContent:'center'},iconActive:{backgroundColor:colors.surface},
 count:{fontSize:20,lineHeight:25,fontWeight:'700',color:colors.navy},viewLabel:{flexDirection:'row',alignItems:'center',gap:4},
 label:{...typography.body,fontWeight:'700',flex:1,color:colors.text},activeText:{color:colors.blueDark},
 filter:{gap:spacing.sm},eyebrow:{...typography.eyebrow,color:colors.muted,paddingLeft:4},
 invitations:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.md,borderWidth:1,borderColor:colors.primaryBorder,borderRadius:radius.lg,backgroundColor:colors.surface},
 inviteIcon:{width:48,height:48,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:colors.indigoSoft},
 inviteCopy:{flex:1,minWidth:0,gap:4},inviteTitle:{...typography.cardTitle,fontWeight:'700',color:colors.navy},inviteHint:{...typography.label,color:colors.muted},pressed:{opacity:.75},
});
