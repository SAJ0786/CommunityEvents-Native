import { APPLE_APP_STORE_URL, GOOGLE_PLAY_URL } from './storeLinks';

export const STORE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;
const APP_IDS = { ios: 'info.siza.communityevents', android: 'info.siza.communityevents.app' };
export function supportsStoreUpdateGate(platform, applicationId) {
  return Boolean(APP_IDS[platform] && applicationId === APP_IDS[platform]);
}
function parts(value) {
  if (typeof value !== 'string' || !/^\d{1,6}(?:\.\d{1,6}){0,2}$/.test(value)) return null;
  return value.split('.').map(Number).concat([0, 0]).slice(0, 3);
}
export function isNewerStoreVersion(installed, published) {
  const left = parts(installed); const right = parts(published);
  if (!left || !right) return false;
  for (let i = 0; i < 3; i++) {
    if (right[i] !== left[i]) return right[i] > left[i];
  }
  return false;
}
function validBuild(value) {
  return /^\d{1,12}$/.test(String(value || '')) && Number.isSafeInteger(Number(value));
}
function validStoreRelease({ release, platform, applicationId, now }) {
  if (!supportsStoreUpdateGate(platform, applicationId) || !release || release.enabled !== true || release.storeVerified !== true) return false;
  if (release.applicationId !== applicationId || !parts(release.version)) return false;
  const published = typeof release.publishedAt === 'string' ? Date.parse(release.publishedAt) : NaN;
  const expires = typeof release.expiresAt === 'string' ? Date.parse(release.expiresAt) : NaN;
  return Number.isFinite(published) && Number.isFinite(expires) && published <= now && expires > now && expires > published;
}
export function storeUpdateNotice({ release, platform, applicationId, installedVersion, installedBuild, now = Date.now(), snoozedUntil = 0 }) {
  if (!validStoreRelease({ release, platform, applicationId, now })) return null;
  const sameVersion = parts(installedVersion) && parts(release.version) && parts(installedVersion).join('.') === parts(release.version).join('.');
  const newerBuild = sameVersion && validBuild(installedBuild) && validBuild(release.build) && Number(release.build) > Number(installedBuild);
  if (release.applicationId !== applicationId || (!isNewerStoreVersion(installedVersion, release.version) && !newerBuild)) return null;
  // Bound corrupt/local future timestamps so the notice cannot stay hidden forever.
  if (Number.isFinite(snoozedUntil) && snoozedUntil > now && snoozedUntil <= now + UPDATE_SNOOZE_MS) return null;
  return { version: release.version, build: release.build || '', url: platform === 'ios' ? APPLE_APP_STORE_URL : GOOGLE_PLAY_URL };
}

export function requiredStoreUpdate(options) {
  const { release, platform, applicationId, installedVersion, installedBuild, now = Date.now() } = options;
  if (!supportsStoreUpdateGate(platform, applicationId) || release?.mandatory !== true) return null;
  if (!validStoreRelease({ release, platform, applicationId, now }) || !parts(installedVersion)
      || !validBuild(installedBuild) || !validBuild(release.build)) {
    throw new Error('The required app version could not be verified. Please try again.');
  }
  // Mandatory releases ignore the optional Home notice's Later preference.
  return storeUpdateNotice({ ...options, now, snoozedUntil: 0 });
}
