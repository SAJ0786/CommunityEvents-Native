import { Contact, ContactField, requestPermissionsAsync } from 'expo-contacts';
import { normaliseInviteePhone } from './model';

// SDK 57's root entry point exposes the class API. Request only names/phones;
// this module reads locally and never persists or uploads the address book.
export async function readInviteeContacts() {
  const permission = await requestPermissionsAsync();
  if (!permission.granted) {
    const error = new Error('Contact access was not granted. You can enter mobile numbers manually.');
    error.code = 'contacts-permission-denied';
    throw error;
  }
  const rows = new Map();
  for (let offset = 0; ; offset += 250) {
    const page = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES], { limit: 250, offset });
    if (!Array.isArray(page)) throw new Error('Contact data is unavailable.');
    for (const contact of page) {
      for (const item of contact.phones || []) {
        try {
          const phone = normaliseInviteePhone(item.number);
          if (!rows.has(phone)) rows.set(phone, { name: contact.fullName?.trim() || 'Contact', phone });
        } catch { /* Non-AU mobiles are not invitation targets. */ }
      }
    }
    if (page.length < 250) break;
  }
  return { contacts: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'en-AU')),
    limited: permission.accessPrivileges === 'limited' };
}
