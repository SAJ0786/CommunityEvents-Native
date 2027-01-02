import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { privateEvents } from './client';
import { firebaseRegistration } from '../registration/firebaseRegistration';
import InvitationWorkspaceView from './InvitationWorkspaceView';
import {invitationResultMessage} from './HostInvitationOptions';
import {invitationShareMessage} from './shareMessage';
import {useInvitationLink} from './useInvitationLink';
import {copyInvitationText} from './linkActions';
import {recordNonFatalError} from '../services/diagnostics';

function recordLinkFailure(error){recordNonFatalError({name:'InvitationLinkError',message:'Invitation link preparation failed.',code:/^(?:functions\/)?[a-z-]{1,64}$/.test(error?.code||'')?error.code:'unknown'},{feature:'invitations',operation:'prepare_invitation_link'});}

export default function PrivateEventsScreen({ initialEventId=null, initialScope='invited', notice='', initialPersonalMembers=[], profile, onBack, onEdit, onPublished, onOpenRegistration }) {
  const [scope,setScope]=useState(initialScope==='manage'&&!initialEventId?'mine':initialScope),[rows,setRows]=useState([]),[cursor,setCursor]=useState(null),[eventId,setEventId]=useState(initialEventId),[detail,setDetail]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const generation=useRef(0),mounted=useRef(true);
  const [delivery,setDelivery]=useState(null),[deliveryError,setDeliveryError]=useState('');
  const [guestsOpen,setGuestsOpen]=useState(false);
  const [selectedMembers,setSelectedMembers]=useState([]);
  const [inviteResult,setInviteResult]=useState('');
  const [personalMembers,setPersonalMembers]=useState(initialPersonalMembers),[contactCheckPending,setContactCheckPending]=useState(false);
  const link=useInvitationLink(eventId,Boolean(detail?.rights.canManage&&!detail?.event?.hidden),privateEvents.invitationLink,recordLinkFailure);
  const [linkNotice,setLinkNotice]=useState('');
  const previousEvent=useRef(eventId);
  useEffect(()=>{if(previousEvent.current!==eventId){setPersonalMembers([]);previousEvent.current=eventId;}setContactCheckPending(false);},[eventId]);
  const chooseScope=next=>{generation.current++;setError('');setScope(next);if(!(next==='manage'&&detail?.rights.canManage))setEventId(null);};
  const inviteMembers=()=>act(async()=>{const result=await privateEvents.inviteMembers(eventId,selectedMembers.map(row=>row.phone));setInviteResult(invitationResultMessage(result));setSelectedMembers([]);
    try{setDelivery(await privateEvents.status(eventId));}catch{setDeliveryError('Refresh the guest list to see the latest status.');}});
  const shareInvitation=async(copy=false)=>{
    setError('');setLinkNotice('');
    if(!link.url){const message=link.error||'The invitation link is being prepared. Please wait, or tap Retry invitation link.';setLinkNotice(message);Alert.alert('Invitation link',message);return;}
    if(copy){
      const copied=await copyInvitationText(link.url,Clipboard.setStringAsync);
      const message=copied?'Invitation link copied.':'Automatic copying is unavailable. Touch and hold the invitation link below to select and copy it.';
      setLinkNotice(message);Alert.alert(copied?'Copied':'Copy invitation link',message);
      if(!copied)recordNonFatalError({name:'ClipboardUnavailable',message:'Invitation clipboard write was unavailable.'},{feature:'invitations',operation:'copy_invitation_link'});
    }else try{await Share.share({title:'Event invitation',message:invitationShareMessage(detail.event,link.url)});}
    catch{setLinkNotice('Could not open sharing. Copy the invitation link below instead.');}
  };
  const load=useCallback(async (more=false)=>{
    const current=++generation.current;setError('');setBusy(true);
    try{
      if(eventId){const result=await privateEvents.get(eventId);if(!mounted.current || current!==generation.current)return;setDetail(result);}
      else if(scope!=='manage'){const page=scope==='registration'?await firebaseRegistration({enabled:true}).invitations(more?cursor:null):await privateEvents.list(scope,more?cursor:null);if(!mounted.current || current!==generation.current)return;setRows(previous=>{const incoming=scope==='invited'?page.events.filter(row=>!row.canManage):page.events;return more?[...previous,...incoming]:incoming;});setCursor(page.nextCursor);}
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
  useEffect(()=>{setDetail(null);setRows([]);setCursor(null);setSelectedMembers([]);setInviteResult('');setLinkNotice('');if(scope!=='manage'||eventId)void loadRef.current();},[eventId,scope]);
  useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state==='background'){generation.current++;setDetail(null);setRows([]);}if(state==='active'){setDetail(null);void loadRef.current();}});return()=>sub.remove();},[]);
  const act=async operation=>{setBusy(true);setError('');try{await operation();await loadRef.current();}catch(failure){if(mounted.current)setError(failure.message || 'The event could not be updated.');}finally{if(mounted.current)setBusy(false);}};
  const confirm=(action,row=detail?.event)=>{
    Alert.alert(action==='publish'?'Make this event public?':'Delete this event?',action==='publish'?'Anyone can discover the event. It cannot become invitation only again.':'This removes access to the event and its saved invitation list.',[
      {text:'Cancel',style:'cancel'},{text:action==='publish'?'Make public':'Delete',style:'destructive',onPress:()=>act(async()=>{
        await privateEvents.change(row.id,row.revision,action,action==='publish'?'MAKE PUBLIC':'DELETE EVENT');
        if(action==='publish')onPublished?.();setEventId(null);setDetail(null);if(scope==='manage')setScope('mine');
      })}]);
  };
  return <InvitationWorkspaceView scope={scope} rows={rows} cursor={cursor} eventId={eventId} detail={detail} busy={busy} error={error}
    delivery={delivery} deliveryError={deliveryError} guestsOpen={guestsOpen}
    invitationLink={link.url} linkLoading={link.loading} linkError={link.error} linkNotice={linkNotice} onRetryLink={link.retry}
    personalMembers={personalMembers} onPersonalMembers={setPersonalMembers} onContactPending={setContactCheckPending} contactCheckPending={contactCheckPending} selectedMembers={selectedMembers} onSelectedMembers={setSelectedMembers} onInviteMembers={inviteMembers} inviteResult={inviteResult||notice}
    onBack={()=>scope==='manage'?(setScope('mine'),setEventId(null)):eventId?setEventId(null):onBack?.()} onScope={chooseScope}
    onOpen={row=>{if(scope==='registration')onOpenRegistration?.(row);else{setEventId(row.id);if(row.canManage&&scope!=='management')setScope('manage');}}} onDeleteRow={row=>confirm('delete',row)}
    onMore={()=>load(true)} onRetry={()=>load()} onEdit={()=>onEdit?.({...detail.event,invitedNumbers:detail.numbers})}
    onRespond={response=>act(()=>privateEvents.respond(eventId,response))} onShare={()=>shareInvitation()} onCopy={()=>shareInvitation(true)}
    onGuests={()=>setGuestsOpen(true)} onCloseGuests={()=>setGuestsOpen(false)}
    onVisibility={()=>act(()=>privateEvents.change(eventId,detail.event.revision,detail.event.hidden?'restore':'hide'))}
    onPublish={()=>confirm('publish')} onDelete={()=>confirm('delete')}/>;
}
