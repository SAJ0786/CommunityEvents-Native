const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const { code } = babel.transformSync(fs.readFileSync(path.join(root, file), 'utf8'), {
    configFile: false, babelrc: false, plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  const exports = {};
  vm.runInNewContext(code, { exports, URL, require: name => {
    if (!(name in mocks)) throw Error('Unexpected import: ' + name);
    return mocks[name];
  } });
  return exports;
}
const links = load('src/utils/eventLinks.js');
const feeds = load('src/utils/calendarUrls.js');
const origin = 'https://communityconnect.siza.com.au';
const secret = 'A'.repeat(43);
function fixture(cached, response) {
  const auth = { currentUser: { uid: 'member', isAnonymous: false } };
  const saved = [], requests = [];
  const api = load('src/services/calendar.js', {
    '../utils/calendarUrls': feeds,
    '@react-native-async-storage/async-storage': { getItem: async () => cached, setItem: async (...args) => saved.push(args) },
    '@react-native-firebase/functions': { httpsCallable: (_functions, name) => async () => { requests.push(name); return { data: { url: response } }; } },
    '../firebase/firebase': { auth, functions: {} }, 'react-native': {}, 'expo-calendar': {}, 'expo-clipboard': {},
    './events': {}, '../registration/eventSchedule': {},
  });
  return { api, auth, saved, requests };
}
test('new shares use the app subdomain while exact historical event links still open', () => {
  for (const registrationOnly of [false, true]) {
    const link = links.eventShareLink({ id: 'event-123', registrationOnly });
    assert.equal(link, origin + '/?' + (registrationOnly ? 'registration=' : 'event=') + 'event-123');
    for (const host of ['communityconnect.siza.com.au', 'communityconnect.siza.info', 'communityevents.siza.info']) {
      const result = links.parseEventShareLink(link.replace('communityconnect.siza.com.au', host));
      assert.equal(result.id, 'event-123'); assert.equal(result.registrationOnly, registrationOnly);
    }
  }
  for (const host of ['siza.com.au', 'communityconnect.siza.com.au.attacker.test', 'attacker.test']) {
    assert.equal(links.parseEventShareLink('https://' + host + '/?event=event-123'), null);
  }
});
test('cached calendar subscriptions move hosts without issuing another token', async () => {
  for (const host of ['communityconnect.siza.com.au', 'communityconnect.siza.info', 'communityevents.siza.info']) {
    const f = fixture(`https://${host}/cal?s=${secret}`);
    assert.equal(await f.api.getCalendarFeed('member'), `${origin}/cal?s=${secret}`);
    assert.equal(f.requests.length, 0);
  }
});
test('mixed backend versions return canonical calendar links and preserve the exact secret', async () => {
  const f = fixture(null, `https://communityevents.siza.info/cal?s=${secret}`);
  assert.equal(await f.api.getCalendarFeed('member'), `${origin}/cal?s=${secret}`);
  assert.equal(f.requests.length, 1);
  assert.equal(f.saved[0][1], `${origin}/cal?s=${secret}`);
});
test('calendar migration rejects external hosts and ambiguous URLs without leaking a secret', async () => {
  for (const invalid of [
    `https://attacker.test/cal?s=${secret}`, `http://communityconnect.siza.com.au/cal?s=${secret}`,
    `${origin}:444/cal?s=${secret}`, `${origin}/cal?s=${secret}&s=${secret}`,
    `${origin}/cal?s=${secret}#fragment`, `https://name@communityconnect.siza.com.au/cal?s=${secret}`,
    `${origin}/cal?t=member`, `${origin}/cal?s=short`,
  ]) {
    const f = fixture(null, invalid);
    await assert.rejects(f.api.getCalendarFeed('member'), /could not be created/);
    assert.equal(f.saved.length, 0);
  }
});
test('calendar cache cannot bypass the authenticated account guard', async () => {
  const f = fixture(`${origin}/cal?s=${secret}`);
  await assert.rejects(f.api.getCalendarFeed('other-member'), /Sign in/);
  f.auth.currentUser.isAnonymous = true;
  await assert.rejects(f.api.getCalendarFeed('member'), /Sign in/);
  assert.equal(f.requests.length, 0);
});
