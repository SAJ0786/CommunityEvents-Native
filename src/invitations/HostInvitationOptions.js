import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,FlatList,Modal,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {privateEvents} from './client';
import {readInviteeContacts} from './phoneContacts';
import {filterInviteeContacts,normaliseInviteePhone} from './model';
import {colors,radius,spacing,typography} from '../theme';

export function invitationSelection(value,row){
  if(value.some(item=>item.phone===row.phone))return value.filter(item=>item.phone!==row.phone);
  if(value.length>=50)throw Error('Select up to 50 members. Existing event guests also count towards the event limit.');
  return [...value,row];
}
export function invitationResultMessage(result){
  const lines=[result.selected?`${result.selected} selected member${result.selected===1?'':'s'} saved to the guest list.`:'No eligible members were added.'];
  if(!result.sendingEnabled&&result.selected)lines.push('Automated WhatsApp sending is awaiting final setup. No messages have been sent. You can share the invitation yourself now or return here to send after activation.');
  if(result.queued)lines.push(`${result.queued} invitation${result.queued===1?'':'s'} queued. Delivery and read status will appear in View guests.`);
  if(result.alreadyAttempted)lines.push(`${result.alreadyAttempted} already queued or attempted; no duplicate was sent.`);
  if(result.skipped||result.consentRequired)lines.push('Some selections are no longer eligible. Share the invitation yourself for those guests.');
  return lines.join('\n\n');
}
export default function HostInvitationOptions({value=[],onChange,onShare,shareAfterSave=false,onShareAfterSaveChange,disabled=false}){
  const [open,setOpen]=useState(false),[mode,setMode]=useState('previous'),[rows,setRows]=useState([]),[contacts,setContacts]=useState([]),[checked,setChecked]=useState([]);
  const [matches,setMatches]=useState([]);
  const [search,setSearch]=useState(''),[cursor,setCursor]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[sending,setSending]=useState(null);
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current++;},[]);
  const close=()=>{generation.current++;setOpen(false);setBusy(false);setChecked([]);setContacts([]);setSearch('');};
  const run=async work=>{const id=++generation.current;setBusy(true);setError('');try{const result=await work();if(id!==generation.current)return;return result;}catch(e){if(id===generation.current)setError(e.message||'Could not check members. Try again.');}finally{if(id===generation.current)setBusy(false);}};
  const previous=async(more=false)=>{
    setMode('previous');setSearch('');
    const result=await run(()=>privateEvents.findInvitees({source:'previous',cursor:more?cursor:null}));
    if(result){setSending(result.sendingEnabled);setRows(old=>more?[...new Map([...old,...result.members].map(row=>[row.phone,row])).values()]:result.members);setCursor(result.nextCursor);}
  };
  const chooseContacts=async()=>{
    setMode('contacts');setSearch('');setChecked([]);
    const result=await run(readInviteeContacts);if(result)setContacts(result.contacts);
  };
  const checkContacts=async()=>{
    const result=await run(()=>privateEvents.findInvitees({source:'contacts',numbers:checked}));
    if(result){setSending(result.sendingEnabled);setMatches(old=>[...new Map([...old,...result.members].map(row=>[row.phone,row])).values()]);setMode('matches');setSearch('');setContacts([]);setChecked([]);}
  };
  const toggle=row=>{try{onChange(invitationSelection(value,row));setError('');}catch(e){setError(e.message);}};
  const available=[...new Map([...rows,...matches].map(row=>[row.phone,row])).values()];
  const visible=filterInviteeContacts(mode==='contacts'?contacts:mode==='selected'?value:available,search);
  let exactPhone=null;try{exactPhone=normaliseInviteePhone(search);}catch{/* Incomplete searches only filter the local list. */}
  const checkNumber=async()=>{
    if(!exactPhone)return;
    const result=await run(()=>privateEvents.findInvitees({source:'contacts',numbers:[exactPhone]}));
    if(result){setSending(result.sendingEnabled);setMode('matches');setMatches(old=>[...new Map([...old,...result.members].map(row=>[row.phone,row])).values()]);
      if(!result.members.length)setError('No eligible opted-in member is available for that number. You can share the invitation yourself.');}
  };
  return <View style={styles.group}>
    <Text style={styles.title}>Choose how to invite</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Choose opted-in app members" disabled={disabled} onPress={()=>{setOpen(true);void previous();}} style={[styles.option,disabled&&styles.disabled]}>
      <View style={styles.icon}><MaterialCommunityIcons name="whatsapp" color={colors.tealDark} size={27}/></View>
      <View style={styles.copy}><Text style={styles.title}>Invite app members</Text><Text style={styles.help}>Select opted-in contacts or previous guests for automated WhatsApp invitations.</Text><Text style={styles.link}>{value.length?`${value.length} members selected`:'Choose members'}</Text></View><MaterialCommunityIcons name="chevron-right" color={colors.tealDark} size={23}/>
    </Pressable>
    <Pressable accessibilityRole={onShare?'button':'checkbox'} accessibilityLabel="Generate personal invitation message" accessibilityState={onShare?undefined:{checked:shareAfterSave}} disabled={disabled}
      onPress={()=>onShare?onShare():onShareAfterSaveChange?.(!shareAfterSave)} style={[styles.option,styles.share,disabled&&styles.disabled]}>
      <View style={[styles.icon,styles.blueIcon]}><MaterialCommunityIcons name="share-variant-outline" color={colors.blue} size={27}/></View>
      <View style={styles.copy}><Text style={styles.title}>Share invitation yourself</Text><Text style={styles.help}>For other guests, share the generated message through your own WhatsApp, SMS or email.</Text><Text style={styles.link}>{onShare?'Generate & share message':shareAfterSave?'Message will open after saving':'Generate message after saving'}</Text></View>
      <MaterialCommunityIcons name={onShare?'chevron-right':shareAfterSave?'checkbox-marked':'checkbox-blank-outline'} color={colors.blue} size={24}/>
    </Pressable>
    {value.length>0?<Pressable accessibilityRole="button" onPress={()=>{setMode('selected');setOpen(true);setSearch('');setError('');}}><Text style={styles.link}>View selected members ({value.length})</Text></Pressable>:null}
    <Text style={styles.help}>WhatsApp permission is checked again before sending. Personal sharing does not provide delivery or read receipts in this app.</Text>
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.layer}><Pressable accessibilityLabel="Close member picker" onPress={close} style={StyleSheet.absoluteFill}/>
        <View accessibilityViewIsModal style={styles.tray}>
          <View style={styles.heading}><View style={styles.copy}><Text style={styles.headingText}>Invite app members</Text><Text style={styles.help}>{value.length}/50 selected</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close member picker" onPress={close} style={styles.close}><MaterialCommunityIcons name="close" size={25} color={colors.navy}/></Pressable></View>
          <Text style={styles.help}>Only matching contacts and your previous guests with current WhatsApp permission are available. New contacts stay on your phone unless you select them to check.</Text>
          <View style={styles.tabs}><Pressable accessibilityRole="button" disabled={busy} onPress={()=>previous()} style={styles.tab}><Text style={styles.link}>Previous guests</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={chooseContacts} style={styles.tab}><Text style={styles.link}>Check contacts</Text></Pressable></View>
          {sending===false?<Text style={styles.notice}>Choose members now. Automated sending is awaiting final setup.</Text>:null}
          {mode==='contacts'?<Text style={styles.help}>Select up to 50 contacts, then check who is available for an automated invitation. Contact names are not uploaded.</Text>:null}
          <TextInput accessibilityLabel="Search invitation contacts" value={search} onChangeText={setSearch} placeholder="Search name or enter a full mobile number" autoCorrect={false} style={styles.input}/>
          {exactPhone&&!available.some(row=>row.phone===exactPhone)?<Pressable accessibilityRole="button" accessibilityLabel="Check this mobile number" disabled={busy} onPress={checkNumber} style={styles.tab}><Text style={styles.link}>Check this mobile number</Text></Pressable>:null}
          <Text style={styles.help}>Search filters the available list. To find someone new, check selected contacts or enter their full mobile number and tap Check this mobile number.</Text>
          {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
          {busy?<ActivityIndicator color={colors.tealDark}/>:null}
          <Text style={styles.title}>{mode==='contacts'?`Phone contacts (${visible.length})`:mode==='selected'?`Selected members (${visible.length})`:`Available members (${visible.length})`}</Text>
          <FlatList style={{flex:1,minHeight:0}} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" data={visible} keyExtractor={row=>row.phone} extraData={{value,checked,mode}} renderItem={({item:row})=>{const selected=mode==='contacts'?checked.includes(row.phone):value.some(item=>item.phone===row.phone);return <Pressable key={row.phone} accessibilityRole="checkbox" accessibilityLabel={`${row.name}, ${row.phone}`} accessibilityState={{checked:selected}} disabled={busy}
              onPress={()=>{if(mode==='contacts'){if(!selected&&checked.length>=50){setError('Choose up to 50 contacts to check.');return;}setChecked(old=>selected?old.filter(phone=>phone!==row.phone):[...old,row.phone]);}else toggle(row);}}
              style={[styles.member,selected&&styles.selected]}><MaterialCommunityIcons name={selected?'checkbox-marked':'checkbox-blank-outline'} color={colors.tealDark} size={24}/><View style={styles.copy}><Text style={styles.title}>{row.name}</Text><Text style={styles.help}>{row.phone}</Text></View></Pressable>;}}
            ListEmptyComponent={!busy?<Text style={styles.help}>{mode==='contacts'?'No matching phone contacts.':mode==='selected'?'No members selected yet.':'No matching opted-in members found. Check selected contacts or use Share invitation yourself.'}</Text>:null}
            ListFooterComponent={(mode==='previous'||mode==='matches')&&cursor?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>previous(true)} style={styles.tab}><Text style={styles.link}>Load more previous guests</Text></Pressable>:null}
          />
          {mode==='contacts'?<Pressable accessibilityRole="button" disabled={busy||!checked.length} onPress={checkContacts} style={[styles.done,(busy||!checked.length)&&styles.disabled]}><Text style={styles.doneText}>Check selected contacts ({checked.length})</Text></Pressable>:<Pressable accessibilityRole="button" onPress={close} style={styles.done}><Text style={styles.doneText}>Done · {value.length} selected</Text></Pressable>}
        </View>
      </View>
    </Modal>
  </View>;
}
const styles=StyleSheet.create({group:{gap:12},title:{...typography.cardTitle,color:colors.navy},help:{...typography.label,color:colors.muted},link:{...typography.label,color:colors.tealDark,fontWeight:'700'},copy:{flex:1,minWidth:0,gap:6},option:{flexDirection:'row',alignItems:'center',gap:12,padding:spacing.md,borderRadius:radius.lg,backgroundColor:colors.tealSoft,borderWidth:1,borderColor:colors.border},share:{backgroundColor:colors.surface},icon:{width:44,height:44,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:colors.surface},blueIcon:{backgroundColor:colors.blueSoft},disabled:{opacity:.5},layer:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,.4)'},tray:{height:'88%',padding:spacing.lg,paddingBottom:35,gap:12,borderTopLeftRadius:radius.xl,borderTopRightRadius:radius.xl,backgroundColor:colors.background},heading:{flexDirection:'row',alignItems:'center',gap:12},headingText:{...typography.pageTitle,color:colors.navy},close:{width:44,height:44,alignItems:'center',justifyContent:'center'},tabs:{flexDirection:'row',gap:8},tab:{padding:12,minHeight:44,borderRadius:radius.md,backgroundColor:colors.tealSoft},notice:{...typography.label,color:colors.warningText,backgroundColor:colors.amberSoft,padding:10,borderRadius:radius.md},input:{minHeight:48,padding:12,borderRadius:radius.md,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,color:colors.text},error:{...typography.label,color:colors.danger},list:{gap:8,paddingBottom:12},member:{flexDirection:'row',alignItems:'center',gap:12,padding:12,minHeight:64,borderRadius:radius.md,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border},selected:{backgroundColor:colors.tealSoft},done:{padding:14,minHeight:50,borderRadius:radius.md,backgroundColor:colors.tealDark,alignItems:'center'},doneText:{fontWeight:'700',color:colors.onPrimary}});
