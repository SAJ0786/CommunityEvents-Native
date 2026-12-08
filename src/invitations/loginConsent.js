// Called only after successful phone verification. Never interpret a login,
// terms acceptance or an untouched switch as a new affirmative opt-in.
export async function persistLoginWhatsAppChoice(choice,{getPreference,setPreference,isCurrent}){
 if(!choice)return null; // Older sign-in entry points retain the Home prompt.
 if(typeof choice.allowed!=='boolean'||typeof choice.changed!=='boolean'||typeof choice.noticeVersion!=='string')throw Error('Review the WhatsApp choice before saving.');
 if(!isCurrent())throw Error('Your sign-in session changed.');
 const existing=await getPreference();
 if(!isCurrent())throw Error('Your sign-in session changed.');
 if(existing.noticeVersion!==choice.noticeVersion)throw Error('Review the latest WhatsApp choice.');
 if(existing.answered&&!choice.changed)return existing;
 // An untouched first-time choice is off; record that decision so Home does
 // not immediately ask the same question again after successful sign-in.
 return setPreference(choice.allowed,{onlyIfUnanswered:!choice.changed});
}
