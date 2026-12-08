import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { privateEvents, PRIVATE_REGISTRATION_EVENTS_ENABLED } from './client';
import { firebaseRegistration } from '../registration/firebaseRegistration';
import InviteePicker from './InviteePicker';
import { invitationDeliveryStatus } from './deliveryStatus';
import { colors, radius, spacing } from '../theme';

const responses=[['going','👍','Going'],['unsure','🤔','Not sure'],['notGoing','👎','Not going']];
function Action({children,onPress,disabled}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.action}><Text style={styles.actionText}>{children}</Text></Pressable>;}
export default function PrivateEventsScreen({ initialEventId=null, initialScope='invited', profile, onBack, onEdit, onPublished, onOpenRegistration }) {
  const [scope,setScope]=useState(initialScope),[rows,setRows]=useState([]),[cursor,setCursor]=useState(null),[eventId,setEventId]=useState(initialEventId),[detail,setDetail]=useState(null),[numbers,setNumbers]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const generation=useRef(0),mounted=useRef(true);
  const [delivery,setDelivery]=useState(null),[deliveryError,setDeliveryError]=useState('');
  const [guestsOpen,setGuestsOpen]=useState(false);
  const shareInvitation=async(copy=false)=>{
    setError('');try{const result=await privateEvents.invitationLink(eventId);
      if(copy){await Clipboard.setStringAsync(result.url);Alert.alert('Invitation link copied');}
      else await Share.share({title:'Event invitation',message:`You’re invited by ${detail.event.hostName} to ${detail.event.eventTypeDisplay||detail.event.eventType} on ${detail.event.eventDate} at ${detail.event.startTime}.\nJoin the guest list and choose WhatsApp reminders:\n${result.url}`});
    }catch(failure){setError(failure.message||'Could not share the invitation.');}
  };
  const load=useCallback(async (more=false)=>{
    const current=++generation.current;setError('');setBusy(true);
    try{
      if(eventId){const result=await privateEvents.get(eventId);if(!mounted.current || current!==generation.current)return;setDetail(result);setNumbers(result.numbers || []);}
      else {const page=scope==='registration'?await firebaseRegistration({enabled:true}).invitations(more?cursor:null):await privateEvents.list(scope,more?cursor:null);if(!mounted.current || current!==generation.current)return;setRows(previous=>more?[...previous,...page.events]:page.events);setCursor(page.nextCursor);}
    }catch(failure){if(mounted.current && current===generation.current){setDetail(null);setError(failure.message || 'Could not load invitations.');}}
    finally{if(mounted.current && current===generation.current)setBusy(false);}
  },[eventId,scope,cursor]);
  const loadRef=useRef(load);loadRef.current=load;
  useEffect(()=>{
    if(!eventId||!detail?.rights.canManage){setDelivery(null);setDeliveryError('');return undefined;}
    let active=true,pending=false;
    const refresh=async()=>{
      if(pending||AppState.currentState!=='active')return;pending=true;
      try{const result=await privateEvents.status(eventId);if(active&&AppState.currentState==='active'){setDelivery(result);setDeliveryError('');}}
      catch{if(active&&AppState.currentState==='active')setDeliveryError('Delivery status is temporarily unavailable.');}
      finally{pending=false;}
    };
    void refresh();const timer=setInterval(()=>{void refresh();},30000);
    return()=>{active=false;clearInterval(timer);};
  },[eventId,detail?.rights.canManage]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;};},[]);
  useEffect(()=>{setDetail(null);setRows([]);setCursor(null);void loadRef.current();},[eventId,scope]);
  useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state==='background'){generation.current++;setDetail(null);setRows([]);}if(state==='active'){setDetail(null);void loadRef.current();}});return()=>sub.remove();},[]);
  const act=async operation=>{setBusy(true);setError('');try{await operation();await loadRef.current();}catch(failure){if(mounted.current)setError(failure.message || 'The event could not be updated.');}finally{if(mounted.current)setBusy(false);}};
  const confirm=(action,row=detail?.event)=>{
    Alert.alert(action==='publish'?'Make this event public?':'Delete this event?',action==='publish'?'Anyone can discover the event. It cannot become invitation only again.':'This removes access to the event and its saved invitation list.',[
      {text:'Cancel',style:'cancel'},{text:action==='publish'?'Make public':'Delete',style:'destructive',onPress:()=>act(async()=>{
        await privateEvents.change(row.id,row.revision,action,action==='publish'?'MAKE PUBLIC':'DELETE EVENT');
        if(action==='publish')onPublished?.();setEventId(null);setDetail(null);
      })}]);
  };
  const event=detail?.event;
  return <ScrollView contentContainerStyle={styles.content}>
    <Action onPress={()=>eventId?setEventId(null):onBack?.()} disabled={busy}>‹ {eventId?'Invitations':'Back'}</Action>
    <Text style={styles.heading}>{event?'Invitation-only event':'My invitations'}</Text>
    {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
    {busy?<ActivityIndicator color={colors.teal}/>:null}
    {!eventId && <>
      <View style={styles.row}>{[['invited','Invited'],...(PRIVATE_REGISTRATION_EVENTS_ENABLED?[['registration','Registration invitations']]:[]),['mine','Hosting'],...(['admin','superAdmin'].includes(profile?.role)?[['management','Admin management']]:[])].map(([value,label])=><Action key={value} onPress={()=>setScope(value)} disabled={busy}>{scope===value?'✓ ':''}{label}</Action>)}</View>
      {rows.map(row=><View style={styles.card} key={row.id}>
        <Text style={styles.title}>{row.title || row.eventTypeDisplay || row.eventType} {row.hostName?`· ${row.hostName}`:''}</Text><Text style={styles.text}>{row.eventDate || row.date} {row.startTime || ''}</Text>
        <Text style={styles.muted}>{row.hidden?'Hidden · organiser access only':'Invitation only'}</Text>
        {row.moderationOnly?<Action onPress={()=>confirm('delete',row)} disabled={busy}>Delete hidden event</Action>:<Action onPress={()=>scope==='registration'?onOpenRegistration?.(row):setEventId(row.id)} disabled={busy}>Open event</Action>}
      </View>)}
      {!busy && !rows.length && !error && <Text style={styles.muted}>No invitations here yet. Join through the host’s invitation link to see an event here.</Text>}
      {cursor && <Action disabled={busy} onPress={()=>load(true)}>Load more</Action>}
    </>}
    {event && <View style={styles.card}>
      <Text style={styles.title}>{event.eventTypeDisplay || event.eventType} · {event.hostName}</Text>
      <Text style={styles.text}>{event.eventSubject}</Text><Text style={styles.text}>{event.eventDate} · {event.startTime}{event.endTime?`–${event.endTime}`:''}</Text>
      <Text style={styles.text}>{event.address?.fullAddress}</Text>{event.hostPhone?<Text style={styles.text}>{event.hostPhone}</Text>:null}<Text style={styles.text}>{event.notes}</Text>
      {event.hidden && <Text style={styles.muted}>Hidden · only you can open this event.</Text>}
      {detail.totals && <View style={styles.row}>{responses.map(([key,icon,label])=><Text key={key} style={styles.text}>{icon} {detail.totals[key] || 0} {label}</Text>)}</View>}
      {detail.rights.canRespond && <><Text style={styles.title}>Your response</Text><View style={styles.row}>{responses.map(([key,icon,label])=><Action key={key} disabled={busy} onPress={()=>act(()=>privateEvents.respond(event.id,key))}>{icon} {label}{detail.response===key?' ✓':''}</Action>)}</View></>}
      {detail.rights.canManage && <>
        <Action disabled={busy} onPress={()=>onEdit?.({...event,invitedNumbers:detail.numbers})}>Edit event</Action>
        <Text style={styles.title}>Invite guests</Text>
        <Text style={styles.muted}>Share your invitation link. Guests verify their mobile number and join as Going, with optional WhatsApp reminders. They can change their response in the app.</Text>
        <Action disabled={busy||event.hidden} onPress={()=>shareInvitation()}>Share invitation</Action>
        <Action disabled={busy||event.hidden} onPress={()=>shareInvitation(true)}>Copy invitation link</Action>
        <Action onPress={()=>setGuestsOpen(true)}>View guests · {delivery?.total??detail.numbers?.length??0}/50</Action>
        <Text style={styles.muted}>WhatsApp sending is awaiting final configuration. Reminder preferences are saved; no automated message is sent yet.</Text>
        {deliveryError?<Text accessibilityRole="alert" style={styles.error}>{deliveryError}</Text>:null}
        {!delivery&&!deliveryError?<Text style={styles.muted}>Loading delivery status…</Text>:null}
        <Action disabled={busy} onPress={()=>act(()=>privateEvents.change(event.id,event.revision,event.hidden?'restore':'hide'))}>{event.hidden?'Restore event':'Hide event'}</Action>
        <Action disabled={busy || event.hidden} onPress={()=>confirm('publish')}>Make public</Action><Action disabled={busy} onPress={()=>confirm('delete')}>Delete event</Action>
      </>}
    </View>}
    {error && <Action disabled={busy} onPress={()=>load()}>Try again</Action>}
    <Modal visible={guestsOpen&&Boolean(detail?.rights.canManage)} transparent animationType="slide" onRequestClose={()=>setGuestsOpen(false)}>
      <View style={styles.trayLayer}><Pressable accessibilityLabel="Close guest list" onPress={()=>setGuestsOpen(false)} style={StyleSheet.absoluteFill}/>
        <View accessibilityViewIsModal style={styles.tray}><View style={styles.row}><Text style={styles.heading}>Guests · {delivery?.total??0}/50</Text><Action onPress={()=>setGuestsOpen(false)}>Done</Action></View>
          <Text style={styles.muted}>Attendance and WhatsApp delivery are separate. Read receipts may not be reported.</Text>
          <ScrollView contentContainerStyle={{gap:16,paddingBottom:32}}>
          {delivery?.invitations.map(row=>{const status=invitationDeliveryStatus(row);return <View key={row.phone} style={styles.card}>
            <Text style={styles.title}>{row.displayName||row.phone}</Text>{row.displayName?<Text style={styles.text}>{row.phone}</Text>:null}
            <Text style={styles.text}>{row.response==='going'?'👍 Going':row.response==='notGoing'?'👎 Not going':row.response==='unsure'?'🤔 Not sure':'No response'}</Text>
            <Text style={styles.muted}>WhatsApp reminders: {row.response==='notGoing'?'Skipped · Not going':row.reminderAllowed?'Opted in':'Off'}</Text>
            <Text style={styles.muted}>{status.label} · Delivered: {status.deliveredLabel} · Read: {status.readLabel}</Text>
          </View>;})}
          {!delivery?.total?<Text style={styles.muted}>Guests will appear here after joining your invitation.</Text>:null}
          {deliveryError?<Text style={styles.error}>{deliveryError}</Text>:null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </ScrollView>;
}
const styles=StyleSheet.create({trayLayer:{flex:1,justifyContent:'flex-end',backgroundColor:'#142c4477'},tray:{height:'82%',padding:spacing.lg,paddingBottom:35,gap:12,backgroundColor:colors.surface,borderTopLeftRadius:28,borderTopRightRadius:28},content:{padding:spacing.lg,paddingBottom:120,gap:16},heading:{fontSize:25,fontWeight:'700',color:colors.navy},title:{fontSize:17,fontWeight:'700',color:colors.text},text:{fontSize:15,color:colors.text,lineHeight:22},muted:{fontSize:13,color:colors.muted,lineHeight:20},row:{flexDirection:'row',flexWrap:'wrap',gap:12},card:{padding:spacing.lg,gap:12,backgroundColor:colors.surface,borderRadius:radius.lg,borderWidth:1,borderColor:colors.border},action:{minHeight:44,justifyContent:'center'},actionText:{fontSize:14,color:colors.tealDark,fontWeight:'600'},error:{color:colors.danger}});
