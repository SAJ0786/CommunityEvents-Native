import React from 'react';
import {StyleSheet,Switch,Text,View} from 'react-native';
import {colors,radius,spacing,typography} from '../theme';
import {WHATSAPP_NOTICE} from './preferenceClient';

export default function WhatsAppLoginConsent({value,onChange,disabled=false}){
 return <View style={styles.row}>
  <Switch testID="auth-whatsapp-consent" accessibilityLabel="WhatsApp invitations and reminders, optional" accessibilityRole="switch" value={value} disabled={disabled} onValueChange={onChange} trackColor={{false:colors.border,true:colors.teal}}/>
  <View style={styles.copy}><Text style={styles.text}>{WHATSAPP_NOTICE}</Text><Text style={styles.hint}>Optional · manage in Profile. Existing choices are kept unless changed.</Text></View>
 </View>;
}
const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'flex-start',gap:spacing.md,padding:spacing.md,marginBottom:spacing.md,borderRadius:radius.md,backgroundColor:colors.tealSoft},copy:{flex:1,minWidth:0,gap:4},text:{...typography.body,color:colors.text},hint:{...typography.label,color:colors.muted}});
