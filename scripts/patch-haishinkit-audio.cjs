'use strict';
const fs=require('node:fs');
const MARKER='// Community Connect: Xcode 27 AudioNode ownership workaround';
function patchAudioNode(source) {
  const names=['mixerComponentDescription','outputComponentDescription'];
  if(source.includes(MARKER)){
    if(names.some(name=>source.includes(`private var ${name}`)||!source.includes(`var ${name} = AudioComponentDescription(`)))throw Error('Incomplete HaishinKit audio ownership patch.');
    return source;
  }
  let result=source.replace(/\r\n/g,'\n');
  for(const name of names){
    const pattern=new RegExp(`^    private var ${name} = (AudioComponentDescription\\(\\n[\\s\\S]*?^        componentFlagsMask: 0\\))\\n`,'m');
    const match=result.match(pattern),call=`        try super.init(description: &${name})`;
    if(!match||result.split(call).length!==2)throw Error(`HaishinKit ${name} implementation changed; review before building.`);
    // AudioNode consumes the description synchronously. Keeping it local avoids
    // borrowing self across a throwing super.init in the Swift 6.4 SIL pipeline.
    const local=`        var ${name} = ${match[1].replace(/\n/g,'\n    ')}\n${call}`;
    result=result.replace(pattern,'').replace(call,local);
  }
  return MARKER+'\n'+result;
}
if(require.main===module){
  const file=process.argv[2];if(!file||!/[\\/]HaishinKit[\\/]Sources[\\/]IO[\\/]AudioNode\.swift$/.test(file))throw Error('Expected the vendored HaishinKit AudioNode.swift.');
  const source=fs.readFileSync(file,'utf8'),next=patchAudioNode(source);
  if(source!==next)fs.writeFileSync(file,next);
}
module.exports={patchAudioNode,MARKER};
