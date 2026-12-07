const test = require('node:test');
const assert = require('node:assert/strict');
const { patchAudioNode, MARKER } = require('./patch-haishinkit-audio.cjs');

// The exact two throwing initialisers from HaishinKit 1.9.3 are represented here.
// Local descriptions preserve the values and avoid borrowing self across super.init.
const source = ['mixer', 'output'].map((kind, index) => `final class ${kind}Node: AudioNode {
    private var ${kind}ComponentDescription = AudioComponentDescription(
        componentType: type${index},
        componentSubType: subtype${index},
        componentManufacturer: manufacturer${index},
        componentFlags: 0,
        componentFlagsMask: 0)
    init(format: AVAudioFormat) throws {
        try super.init(description: &${kind}ComponentDescription)
    }
}`).join('\n');

test('Xcode 27 workaround keeps both audio descriptions local with unchanged flags and throwing initialisers', () => {
  const result = patchAudioNode(source);
  for (const [index, kind] of ['mixer', 'output'].entries()) {
    assert.ok(!result.includes(`private var ${kind}ComponentDescription`));
    const expected = `        var ${kind}ComponentDescription = AudioComponentDescription(
            componentType: type${index},
            componentSubType: subtype${index},
            componentManufacturer: manufacturer${index},
            componentFlags: 0,
            componentFlagsMask: 0)
        try super.init(description: &${kind}ComponentDescription)`;
    assert.ok(result.includes(expected));
  }
  assert.equal(patchAudioNode(result), result);
  assert.equal(result.split(MARKER).length, 2);
});

test('changed upstream implementation and partial patches fail the build for review', () => {
  assert.throws(() => patchAudioNode(source.replace('componentFlagsMask: 0', 'componentFlagsMask: 1')), /implementation changed/);
  assert.throws(() => patchAudioNode(MARKER + source), /Incomplete/);
});
