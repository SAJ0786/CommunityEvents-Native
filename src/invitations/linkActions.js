// Never log invitation URLs: they grant access to the public invitation preview.
export function invitationLinkUrl(result) {
 const url=result?.url;
 if(typeof url!=='string'||!/^https:\/\/communityconnect\.siza\.com\.au\/(?:app)?\?invite=(?:s|[A-Za-z0-9_-]{1,128})\.[a-f0-9]{64}$/.test(url))throw Object.assign(Error('Invalid invitation link response.'),{code:'invalid-link'});
 return url;
}
export function invitationLinkError(error) {
 const code=String(error?.code||'').replace(/^functions\//,'');
 if(code==='unauthenticated')return 'Your app session could not be verified. Sign in again, then retry the invitation link.';
 if(code==='permission-denied')return 'This invitation link requires the host account. Check which account is signed in, then retry.';
 if(code==='not-found')return 'This invitation is unavailable. Check that the event is visible, invitation-only and has not ended, then retry.';
 return 'Could not prepare the invitation link. Check your connection and tap Retry invitation link.';
}
export async function copyInvitationText(text,writeText) {
 if(typeof text!=='string'||!text||typeof writeText!=='function')return false;
 try{return await writeText(text)!==false;}catch{return false;}
}
