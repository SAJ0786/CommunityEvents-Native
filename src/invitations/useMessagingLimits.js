import {useCallback,useEffect,useRef,useState} from 'react';
import {DEFAULT_MESSAGING_LIMITS,parseMessagingLimits,messagingLimitError} from './messagingLimitsModel';
export function useMessagingLimits(api,enabled,identity){
 const [data,setData]=useState(null),[messages,setMessages]=useState(DEFAULT_MESSAGING_LIMITS.messages),[spend,setSpend]=useState(DEFAULT_MESSAGING_LIMITS.spend);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const epoch=useRef(0),pending=useRef(false);
 const apply=result=>{setData(result);setMessages(String(result.dailyMessageLimit));setSpend((result.dailySpendLimitMinor/100).toFixed(2));};
 const load=useCallback(async()=>{
  if(!enabled)return;const current=++epoch.current;pending.current=true;setBusy(true);setError('');setNotice('');
  try{const result=await api.get();if(current===epoch.current)apply(result);}
  catch(failure){if(current===epoch.current){setData(null);setError(messagingLimitError(failure));}}
  finally{if(current===epoch.current){pending.current=false;setBusy(false);}}
 },[api,enabled,identity]);
 useEffect(()=>{setData(null);setMessages(DEFAULT_MESSAGING_LIMITS.messages);setSpend(DEFAULT_MESSAGING_LIMITS.spend);if(enabled)void load();return()=>{epoch.current++;pending.current=false;};},[load,enabled,identity]);
 const save=async()=>{
  if(!enabled||!data||pending.current)return;
  let limits;try{limits=parseMessagingLimits(messages,spend);}catch(failure){setError(failure.message);setNotice('');return;}
  const current=++epoch.current;pending.current=true;setBusy(true);setError('');setNotice('');
  try{const result=await api.save({...limits,expectedRevision:data.revision});if(current===epoch.current){apply(result);setNotice('Daily WhatsApp limits saved. Today’s usage has been kept.');}}
  catch(failure){if(current===epoch.current)setError(messagingLimitError(failure));}
  finally{if(current===epoch.current){pending.current=false;setBusy(false);}}
 };
 return {data,messages,spend,setMessages,setSpend,busy,error,notice,load,save};
}
