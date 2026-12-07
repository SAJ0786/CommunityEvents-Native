import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Contacts from 'expo-contacts';
import { addInviteeNumbers, matchingContacts, normaliseInviteePhone } from './model';
import { colors, radius, spacing } from '../theme';

export default function InviteePicker({ value = [], onChange, locked = [], disabled = false }) {
  const [search,setSearch]=useState(''),[contacts,setContacts]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const add = phone => {try {onChange(addInviteeNumbers(value,[phone]));setSearch('');setError('');}catch(failure){setError(failure.message);}};
  const load = async()=>{
    setLoading(true);setError('');
    try {
      const permission=await Contacts.requestPermissionsAsync();
      if(!permission.granted)throw Error('Contact access was not granted. You can enter mobile numbers manually.');
      // Only names and phone numbers are requested. Nothing is uploaded here.
      const rows=new Map();let offset=0,more=true;
      while(more){const page=await Contacts.getContactsAsync({fields:[Contacts.Fields.PhoneNumbers],pageSize:250,pageOffset:offset});
        for(const contact of page.data)for(const item of contact.phoneNumbers || []){try{const phone=normaliseInviteePhone(item.number);if(!rows.has(phone))rows.set(phone,{name:contact.name || 'Contact',phone});}catch{/* Non-mobile contacts are not invitees. */}}
        more=page.hasNextPage;offset+=page.data.length;if(!page.data.length)break;
      }
      setContacts([...rows.values()]);
    }catch(failure){setError(failure.message || 'Could not read contacts. Enter a mobile number instead.');}finally{setLoading(false);}
  };
  const results=search.trim()?matchingContacts(contacts,search):[];
  return <View style={styles.group}>
    <Text style={styles.label}>Invitees · {value.length}/50 mobile numbers</Text>
    <Text style={styles.help}>Select contacts or enter a mobile number. Only selected numbers are saved. Saving does not send a WhatsApp message.</Text>
    <Pressable accessibilityRole="button" disabled={disabled || loading} onPress={load} style={styles.button}><Text style={styles.action}>{loading?'Loading contacts…':'Choose from phone contacts'}</Text></Pressable>
    <TextInput accessibilityLabel="Search contacts or enter mobile number" value={search} onChangeText={setSearch} editable={!disabled} placeholder="Name or Australian mobile number" autoCorrect={false} style={styles.input}/>
    {results.filter(row=>!value.includes(row.phone)).map(row=><Pressable accessibilityRole="button" key={row.phone} disabled={disabled} onPress={()=>add(row.phone)} style={styles.row}><Text style={styles.label}>{row.name}</Text><Text style={styles.help}>{row.phone}</Text></Pressable>)}
    <Pressable accessibilityRole="button" disabled={disabled || !search.trim()} onPress={()=>add(search)} style={styles.button}><Text style={styles.action}>Add this mobile number</Text></Pressable>
    {value.map(phone=><View key={phone} style={styles.selected}><Text style={styles.label}>{phone}</Text>{!locked.includes(phone) && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${phone}`} disabled={disabled} onPress={()=>onChange(value.filter(item=>item!==phone))}><Text style={styles.action}>Remove</Text></Pressable>}</View>)}
    {locked.length>0 && <Text style={styles.help}>Saved invitees remain on the list. You can add more numbers up to 50.</Text>}
    {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
  </View>;
}
const styles=StyleSheet.create({group:{gap:10},label:{fontSize:14,fontWeight:'600',color:colors.text},help:{fontSize:13,lineHeight:19,color:colors.muted},button:{minHeight:44,justifyContent:'center'},action:{color:colors.tealDark,fontWeight:'600'},input:{borderWidth:1,borderColor:colors.border,borderRadius:radius.md,padding:spacing.md,color:colors.text,backgroundColor:colors.surface},row:{padding:12,borderBottomWidth:1,borderColor:colors.border},selected:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,minHeight:40},error:{color:colors.danger}});
