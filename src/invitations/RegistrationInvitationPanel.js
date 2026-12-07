import React,{useEffect,useState} from 'react';
import {Alert,Text,View} from 'react-native';
import InviteePicker from './InviteePicker';
import {Action,styles} from '../registration/RegistrationControls';
export default function RegistrationInvitationPanel({event,api,onReload}) {
  const [saved,setSaved]=useState([]),[numbers,setNumbers]=useState([]),[revision,setRevision]=useState(event.revision),[busy,setBusy]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let active=true;setBusy(true);api.invitees(event.id).then(result=>{if(active){setSaved(result.numbers);setNumbers(result.numbers);setRevision(result.revision);}}).catch(failure=>{if(active)setError(failure.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[event.id,event.revision,api]);
  const add=async()=>{setBusy(true);try{const result=await api.addInvitees(event.id,revision,numbers.filter(phone=>!saved.includes(phone)));setSaved(result.numbers);setRevision(result.revision);onReload?.();}catch(failure){setError(failure.message);}finally{setBusy(false);}};
  const publish=()=>Alert.alert('Make this event public?','Anyone will be able to discover the event. It cannot become invitation only again.',[{text:'Cancel',style:'cancel'},{text:'Make public',onPress:async()=>{setBusy(true);try{await api.makePublic(event.id,revision);onReload?.();}catch(failure){setError(failure.message);}finally{setBusy(false);}}}]);
  return <View style={styles.panel}><Text style={styles.title}>Invitation list</Text><InviteePicker value={numbers} onChange={setNumbers} locked={saved} disabled={busy}/>
    <Text style={styles.muted}>WhatsApp sending will be enabled after Meta setup is finalised. Saving invitees sends no messages.</Text>
    {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
    <Action disabled={busy || numbers.length===saved.length} onPress={add}>Save additional invitees</Action><Action disabled={busy || event.hidden} onPress={publish}>Make public</Action>
  </View>;
}
