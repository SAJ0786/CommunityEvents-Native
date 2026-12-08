const safeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export function eventShareLink(event) {
  if (!safeId(event?.id)) return '';
  return 'https://communityconnect.siza.com.au/?' + (event.registrationOnly ? 'registration=' : 'event=') + encodeURIComponent(event.id);
}
export function parseEventShareLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !['communityconnect.siza.com.au','communityconnect.siza.info','communityevents.siza.info'].includes(url.hostname) || !['/','/app'].includes(url.pathname)) return null;
    const registration = url.searchParams.get('registration'), normal = url.searchParams.get('event');
    if (registration && normal) return null;
    const id = registration || normal;
    return safeId(id) ? {id,registrationOnly:Boolean(registration)} : null;
  } catch { return null; }
}
export function parseInvitationLink(value){
  try{const url=new URL(value);if(url.protocol!=='https:'||url.hostname!=='communityconnect.siza.com.au'||!['/invite','/app'].includes(url.pathname))return null;
    const token=url.searchParams.get('invite');return typeof token==='string'&&/^[A-Za-z0-9_-]{1,128}\.[a-f0-9]{64}$/.test(token)?token:null;
  }catch{return null;}
}
