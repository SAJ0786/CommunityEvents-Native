import {useCallback,useEffect,useRef,useState} from 'react';
import {invitationLinkError,invitationLinkUrl} from './linkActions';

export function useInvitationLink(eventId,enabled,getLink,onFailure) {
 const [state,setState]=useState({eventId:null,url:'',loading:false,error:''});
 const generation=useRef(0);
 const retry=useCallback(async()=>{
  if(!enabled||!eventId)return;
  const current=++generation.current;
  setState({eventId,url:'',loading:true,error:''});
  try{
   const url=invitationLinkUrl(await getLink(eventId));
   if(current===generation.current)setState({eventId,url,loading:false,error:''});
  }catch(error){
   if(current===generation.current){setState({eventId,url:'',loading:false,error:invitationLinkError(error)});onFailure?.(error);}
  }
 },[eventId,enabled,getLink,onFailure]);
 useEffect(()=>{if(enabled&&eventId)void retry();return()=>{generation.current++;};},[retry,eventId,enabled]);
 const current=enabled&&state.eventId===eventId?state:{url:'',loading:Boolean(enabled&&eventId),error:''};
 return {...current,retry};
}
