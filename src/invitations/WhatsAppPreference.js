import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Switch,Text,View} from 'react-native';
import {getWhatsAppPreference,setWhatsAppPreference,WHATSAPP_NOTICE} from './preferenceClient';
import {colors,radius,spacing} from '../theme';
export default function WhatsAppPreference({user,mode='prompt'}){
 const [value,setValue]=useState(null),[choice,setChoice]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=()=>{let active=true;getWhatsAppPreference().then(result=>{if(active){setValue(result);setChoice(result.allowed);setError('');}}).catch(()=>{if(active)setError('Could not load WhatsApp preferences.');});return()=>{active=false;};};
 useEffect(()=>{setValue(null);setChoice(false);setError('');if(!user?.uid||user.isAnonymous)return;return load();},[user?.uid,user?.isAnonymous]);
 const save=async allowed=>{if(busy)return;setBusy(true);setError('');try{const result=await setWhatsAppPreference(allowed);setValue(result);setChoice(result.allowed);}catch{setError('Could not save your choice. Please retry.');}finally{setBusy(false);}};
 if(!user?.uid||user.isAnonymous||mode==='prompt'&&value?.answered)return null;
 if(mode==='prompt'&&!value)return error?<View style={styles.card}><Text style={styles.error}>{error}</Text><Pressable onPress={load}><Text style={styles.link}>Retry</Text></Pressable></View>:null;
 return <View style={styles.card}>
  <Text style={styles.title}>{mode==='prompt'?'WhatsApp invitations & reminders':'WhatsApp consent'}</Text>
  <View style={styles.row}><Switch accessibilityLabel="WhatsApp invitations and reminders" disabled={busy||!value} value={choice} onValueChange={allowed=>mode==='prompt'?setChoice(allowed):save(allowed)} trackColor={{false:colors.border,true:colors.teal}}/><Text style={styles.text}>{WHATSAPP_NOTICE}</Text></View>
  <Text style={styles.muted}>Optional. Your choice does not affect event access or RSVP. You can change it in Profile.</Text>
  {mode==='prompt'&&<View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy} onPress={()=>save(choice)} style={styles.button}><Text style={styles.buttonText}>Save choice</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={()=>save(false)} style={styles.skip}><Text style={styles.link}>No thanks</Text></Pressable></View>}
  {busy||!value?<ActivityIndicator color={colors.teal}/>:null}
  {error?<><Text accessibilityRole="alert" style={styles.error}>{error}</Text>{!value&&<Pressable onPress={load}><Text style={styles.link}>Retry</Text></Pressable>}</>:null}
 </View>;
}
const styles=StyleSheet.create({card:{margin:spacing.md,padding:spacing.md,gap:10,borderWidth:1,borderColor:colors.border,borderRadius:radius.lg,backgroundColor:colors.surface},title:{fontSize:17,fontWeight:'700',color:colors.navy},row:{flexDirection:'row',alignItems:'flex-start',gap:10},text:{flex:1,fontSize:14,lineHeight:21,color:colors.text},muted:{fontSize:12,lineHeight:18,color:colors.muted},actions:{flexDirection:'row',gap:16,alignItems:'center'},button:{backgroundColor:colors.teal,borderRadius:10,padding:12,minHeight:44},buttonText:{color:colors.surface,fontWeight:'700'},skip:{minHeight:44,justifyContent:'center'},link:{color:colors.tealDark,fontWeight:'600'},error:{color:colors.danger,fontSize:13}});
