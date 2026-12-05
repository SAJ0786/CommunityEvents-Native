const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withAndroidBuildProperties } = require('expo-build-properties/build/android');

const root = path.resolve(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const options = app.plugins.find(p => Array.isArray(p) && p[0] === 'expo-build-properties')[1];

// Exercise the installed Expo plugin, without prebuilding over the custom
// Android streaming project. Check fresh generation and existing-project updates.
for (const existing of [[], [{ type: 'property', key: 'expo.useLegacyPackaging', value: 'false' }]]) {
  test(`prebuild enables extraction with ${existing.length ? 'old' : 'fresh'} properties`, async () => {
    const config = withAndroidBuildProperties({ name: app.name, slug: app.slug }, options);
    const generated = await config.mods.android.gradleProperties({
      ...config,
      modResults: structuredClone(existing),
      modRequest: { projectRoot: root, platform: 'android', modName: 'gradleProperties' },
    });
    const properties = generated.modResults.filter(p => p.key === 'expo.useLegacyPackaging');
    assert.equal(properties.length, 1);
    assert.equal(properties[0].value, 'true');
  });
}

test('checked-in Android build consumes the same extraction setting', () => {
  const properties = fs.readFileSync(path.join(root, 'android/gradle.properties'), 'utf8');
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  const values = properties.split(/\r?\n/).filter(line => /^expo\.useLegacyPackaging=/.test(line));
  assert.deepEqual(values, ['expo.useLegacyPackaging=true']);
  assert.match(gradle, /findProperty\('expo\.useLegacyPackaging'\)/);
  assert.match(gradle, /useLegacyPackaging enableLegacyPackaging\.toBoolean\(\)/);
});
