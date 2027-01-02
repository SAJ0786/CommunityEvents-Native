import React from 'react';
import {ActivityIndicator,StyleSheet,Text,TextInput,View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {colors,radius,spacing,typography} from '../theme';
import {InvitationAction} from './InvitationPresentation';
import {messagingAdmin} from './messagingAdmin';
import {useMessagingLimits} from './useMessagingLimits';

export default function WhatsAppMessagingSettings({user,profile,api=messagingAdmin}){
 const allowed=profile?.role==='superAdmin',form=useMessagingLimits(api,allowed,user?.uid);
 if(!allowed)return <Text accessibilityRole="alert" style={styles.help}>Only Super Admins can manage whole-app WhatsApp limits.</Text>;
 return <View style={styles.card}>
  <View style={styles.heading}><MaterialCommunityIcons name="whatsapp" color={colors.tealDark} size={30}/><View style={styles.copy}><Text style={styles.title}>Daily sending limits</Text><Text style={styles.help}>Shared across automatic invitations and reminders.</Text></View></View>
  {form.busy?<ActivityIndicator color={colors.tealDark}/>:null}
  {form.data?<View style={styles.usage}><Text style={styles.title}>{form.data.paused?'Sending paused':form.data.sendingEnabled?'Sending active':'Sending not active yet'}</Text><Text style={styles.help}>Today: {form.data.messagesUsed} message attempts · AUD ${(form.data.reservedSpendMinor/100).toFixed(2)} reserved</Text></View>:null}
  <Text style={styles.label}>Daily message limit</Text>
  <TextInput accessibilityLabel="Daily message limit" keyboardType="number-pad" value={form.messages} onChangeText={form.setMessages} editable={!form.busy&&Boolean(form.data)} style={styles.input}/>
  <Text style={styles.label}>Daily spending limit (AUD)</Text>
  <TextInput accessibilityLabel="Daily spending limit (AUD)" keyboardType="decimal-pad" value={form.spend} onChangeText={form.setSpend} editable={!form.busy&&Boolean(form.data)} style={styles.input}/>
  <Text style={styles.help}>Sending stops when either limit is reached. Set either value to 0 to pause automatic sending. Daily totals reset at 00:00 UTC.</Text>
  <Text style={styles.help}>Reserved spending covers attempted sends; actual Meta charges may be lower. Saving limits does not activate WhatsApp sending.</Text>
  {form.error?<Text accessibilityRole="alert" style={styles.error}>{form.error}</Text>:null}
  {form.notice?<Text accessibilityRole="alert" style={styles.success}>{form.notice}</Text>:null}
  <InvitationAction icon="content-save-outline" variant="primary" disabled={form.busy||!form.data} onPress={form.save}>Save daily limits</InvitationAction>
  <InvitationAction icon="refresh" disabled={form.busy} onPress={form.load}>Reload current limits</InvitationAction>
 </View>;
}
const styles=StyleSheet.create({card:{padding:spacing.lg,gap:spacing.md,borderRadius:radius.lg,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border},heading:{flexDirection:'row',gap:spacing.md,alignItems:'center'},copy:{flex:1},title:{...typography.cardTitle,color:colors.navy},help:{...typography.body,color:colors.muted},label:{...typography.label,color:colors.navy},input:{...typography.body,padding:spacing.md,borderWidth:1,borderColor:colors.border,borderRadius:radius.md,color:colors.text,backgroundColor:colors.background},usage:{padding:spacing.md,gap:spacing.sm,borderRadius:radius.md,backgroundColor:colors.tealSoft},error:{...typography.body,color:colors.danger},success:{...typography.body,color:colors.tealDark}});
