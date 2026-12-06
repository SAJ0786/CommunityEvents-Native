const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

function load(file, mocks, globals = {}) {
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    configFile: false, babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  vm.runInNewContext(code, { exports, __DEV__: false, ...globals, require: name => {
    assert.ok(name in mocks, `Unexpected import ${name}`);
    return mocks[name];
  } });
  return exports;
}

function fixture() {
  const hooks = [];
  const cleanup = [];
  const effects = [];
  const listeners = new Set();
  let index = 0;
  let fail = false;
  let required = false;
  let reads = 0;
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    createContext: () => ({ Provider: 'VersionProvider' }), useContext: () => null,
    useState: initial => {
      const i = index++;
      if (!(i in hooks)) hooks[i] = initial;
      return [hooks[i], value => { hooks[i] = typeof value === 'function' ? value(hooks[i]) : value; }];
    },
    useRef: initial => { const i = index++; return hooks[i] || (hooks[i] = { current: initial }); },
    useCallback: (fn, dependencies) => {
      const i = index++;
      if (!hooks[i] || dependencies.some((v, n) => v !== hooks[i].deps[n])) hooks[i] = { value: fn, deps: dependencies };
      return hooks[i].value;
    },
    useEffect: (fn, deps) => {
      const i = index++;
      if (!hooks[i] || deps.some((v, n) => v !== hooks[i].deps[n])) { hooks[i] = { deps }; effects.push(fn); }
    },
  };
  const urls = load('src/utils/storeLinks.js', {});
  const policy = load('src/utils/storeUpdatePolicy.js', { './storeLinks': urls });
  const component = load('src/components/RequiredStoreUpdateGate.js', {
    react,
    'react-native': { Platform: { OS: 'ios' }, Modal: 'Modal', Text: 'Text', View: 'View', Pressable: 'Pressable', ActivityIndicator: 'Spinner',
      Linking: { openURL: async () => {} }, StyleSheet: { create: x => x },
      AppState: { addEventListener: (_, fn) => { listeners.add(fn); return { remove: () => listeners.delete(fn) }; } } },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'expo-application': { applicationId: 'info.siza.communityevents', nativeApplicationVersion: '2.1.1', nativeBuildVersion: '16' },
    '../services/storeUpdate': { readRequiredStoreRelease: async () => {
      reads++;
      if (fail) throw Error('offline');
      return { enabled: true, storeVerified: true, mandatory: required,
        applicationId: 'info.siza.communityevents', version: '2.2.0', build: '17',
        publishedAt: '2026-01-01', expiresAt: '2099-01-01' };
    } },
    '../utils/storeUpdatePolicy': policy,
    '../theme': { colors: {}, radius: {}, spacing: {}, typography: {} },
    './BrandedStartupScreen': 'BrandedStartupScreen',
  }).default;
  return {
    render() {
      index = 0;
      const tree = component({ children: 'ExistingLoginForm' });
      while (effects.length) { const dispose = effects.shift()(); if (dispose) cleanup.push(dispose); }
      return tree;
    },
    setRequired: value => { required = value; }, setOffline: value => { fail = value; },
    foreground: () => { for (const fn of listeners) fn('active'); },
    dispose: () => { for (const fn of cleanup) fn(); },
    reads: () => reads,
  };
}
const settle = () => new Promise(setImmediate);
function flatten(node) {
  if (Array.isArray(node)) return node.flatMap(flatten);
  return node && typeof node === 'object' ? [node, ...flatten(node.props?.children)] : [];
}

test('startup is covered while checking and obsolete versions get an undismissable Update screen', async () => {
  const f = fixture(); f.setRequired(true);
  let tree = f.render();
  assert.equal(tree.props.children[0], null);
  assert.equal(flatten(tree).find(n => n.type === 'Modal').props.visible, true);
  assert.ok(flatten(tree).some(n => n.type === 'BrandedStartupScreen'));
  await settle(); tree = f.render();
  const labels = flatten(tree).filter(n => n.type === 'Text').flatMap(n => n.props.children);
  assert.ok(labels.includes('Update required'));
  assert.ok(labels.includes('Update app'));
  assert.ok(!labels.includes('Later'));
  flatten(tree).find(n => n.type === 'Modal').props.onRequestClose();
  assert.equal(flatten(f.render()).find(n => n.type === 'Modal').props.visible, true);
  f.dispose();
});

test('foreground checks preserve an OTP form and cover it again when the platform policy changes', async () => {
  const f = fixture(); f.render(); await settle();
  let tree = f.render();
  assert.equal(tree.props.children[0], 'ExistingLoginForm');
  assert.equal(flatten(tree).find(n => n.type === 'Modal').props.visible, false);
  f.setRequired(true); f.foreground();
  tree = f.render();
  assert.equal(tree.props.children[0], 'ExistingLoginForm');
  assert.equal(flatten(tree).find(n => n.type === 'Modal').props.visible, false, 'refresh must not flash a blocking screen');
  await settle(); tree = f.render();
  assert.ok(JSON.stringify(tree).includes('Update required'));
  assert.equal(tree.props.children[0], 'ExistingLoginForm');
  assert.equal(f.reads(), 2);
  f.dispose();
});

test('offline checks block verification and Retry uses the server again', async () => {
  const f = fixture(); f.setOffline(true); f.render(); await settle();
  let tree = f.render();
  assert.ok(JSON.stringify(tree).includes('Unable to check app version'));
  assert.equal(await tree.props.value(), false);
  f.setOffline(false);
  assert.equal(await tree.props.value(), true);
  tree = f.render();
  assert.equal(flatten(tree).find(n => n.type === 'Modal').props.visible, false);
  f.dispose();
});

test('foreground failure still blocks access without unmounting the form', async () => {
  const f = fixture(); f.render(); await settle();
  f.setOffline(true); f.foreground();
  assert.equal(flatten(f.render()).find(n => n.type === 'Modal').props.visible, false);
  await settle();
  const tree = f.render();
  assert.equal(tree.props.children[0], 'ExistingLoginForm');
  assert.equal(flatten(tree).find(n => n.type === 'Modal').props.visible, true);
  assert.equal(await tree.props.value(), false);
  f.dispose();
});

test('startup uses Community Connect branding and accessible progress', () => {
  const component = load('src/components/BrandedStartupScreen.js', {
    react: { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) },
    'react-native': { ActivityIndicator: 'Spinner', Image: 'Image', StatusBar: 'StatusBar', Text: 'Text', View: 'View', StyleSheet: { create: x => x } },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../theme': { colors: {} }, '../../assets/logo.png': 'CommunityConnectLogo',
  }).default;
  const tree = component();
  assert.equal(flatten(tree).find(n => n.type === 'Image').props.source, 'CommunityConnectLogo');
  assert.ok(JSON.stringify(tree).includes('Community Connect'));
  assert.ok(flatten(tree).some(n => n.props.accessibilityRole === 'progressbar'));
});

test('both actual phone verification handlers return before Firebase when a version check fails', async () => {
  const source = fs.readFileSync('App.js', 'utf8');
  const ast = parser.parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const handlers = new Map();
  traverse(ast, { VariableDeclarator(path) {
    if (['handleSendPhoneCode', 'handleVerifyPhoneCode'].includes(path.node.id.name)) {
      const callback = path.node.init.arguments[0];
      handlers.set(path.node.id.name, source.slice(callback.start, callback.end));
    }
  } });
  assert.equal(handlers.size, 2);
  for (const [name, callback] of handlers) {
    let firebaseCalls = 0;
    const context = { checkRequiredVersion: async () => false,
      setAuthBusy: () => {}, setProfileError: () => {}, setProfileMessage: () => {},
      sendPhoneVerification: () => { firebaseCalls++; }, confirmPhoneVerification: () => { firebaseCalls++; } };
    const handler = vm.runInNewContext('(' + callback + ')', context);
    assert.equal(await handler('test', 'test'), null, name);
    assert.equal(firebaseCalls, 0, name);
  }
});
