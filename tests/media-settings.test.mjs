import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
async function moduleOf(file) {
  const source = await readFile(new URL('../lib/' + file, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}
const { SpeechGate, watchVoice } = await moduleOf('voice-activity.ts');
const { applyNoiseSuppression, replaceOutgoingStream } = await moduleOf('media-devices.ts');
const { AudioMixer } = await moduleOf('audio-mixer.ts');
const { WebcamEffects } = await moduleOf('webcam-effects.ts');

test('speaking indicator ignores noise, activates on speech and holds between syllables', () => {
  const gate = new SpeechGate();
  assert.equal(gate.update(.002, 0), false);
  assert.equal(gate.update(.03, 100), false);
  assert.equal(gate.update(.04, 181), true);
  assert.equal(gate.update(.002, 200), true);
  assert.equal(gate.update(.03, 300), true);
  assert.equal(gate.update(.001, 400), true);
  assert.equal(gate.update(.001, 701), false);
  assert.equal(gate.update(.1, 800), false);
  assert.equal(gate.update(.1, 900), true);
  assert.equal(gate.update(.1, 950, false), false);
});

test('voice monitor reads a microphone without connecting it to speakers or stopping it', () => {
  const previous = globalThis.MediaStream;
  globalThis.MediaStream = class { constructor(tracks) { this.tracks = tracks; } };
  const track = { kind:'audio', enabled:true, readyState:'live' };
  const analyser = {fftSize:0,disconnect(){this.disconnected=true},getFloatTimeDomainData() {}};
  const source = {connect(node){this.connectedTo=node},disconnect(){this.disconnected=true}};
  const context = {state:'running',destination:{},createAnalyser:()=>analyser,createMediaStreamSource:()=>source};
  let active = true;
  try {
    const stop=watchVoice(context,{getAudioTracks:()=>[track]},value=>active=value);
    assert.equal(source.connectedTo,analyser);assert.notEqual(source.connectedTo,context.destination);
    stop();assert.equal(active,false);assert.equal(source.disconnected,true);assert.equal(track.enabled,true);
  } finally {globalThis.MediaStream=previous;}
});

test('microphone replacement preserves screen audio and never unmutes the microphone', async () => {
  const old={kind:'audio',enabled:false},next={kind:'audio',enabled:false},screen={kind:'audio',enabled:true};
  const micSender={track:old,async replaceTrack(track){this.track=track}};
  const screenSender={track:screen,async replaceTrack(track){this.track=track}};
  const pc={getSenders:()=>[micSender,screenSender]};
  await replaceOutgoingStream([pc],{getTracks:()=>[old]},{getTracks:()=>[next]},'audio');
  assert.equal(micSender.track,next);assert.equal(micSender.track.enabled,false);assert.equal(screenSender.track,screen);
});

test('a failed device switch restores peers that already switched', async () => {
  const old={kind:'audio'},next={kind:'audio'};
  const sender={track:old,async replaceTrack(track){this.track=track}};
  const failing={track:old,async replaceTrack(){throw Error('device failed')}};
  await assert.rejects(()=>replaceOutgoingStream([{getSenders:()=>[sender]},{getSenders:()=>[failing]}],{getTracks:()=>[old]},{getTracks:()=>[next]},'audio'));
  assert.equal(sender.track,old);assert.equal(failing.track,old);
});

test('output device switching targets the shared playback context and preserves local mute', async () => {
  const context={async setSinkId(id){this.sinkId=id},async resume(){},async close(){}};
  const mixer=new AudioMixer(context);mixer.setMuted(true);
  assert.equal(mixer.supportsOutputSelection,true);
  await mixer.setOutputDevice('headphones');assert.equal(context.sinkId,'headphones');
  await mixer.setOutputDevice('');assert.equal(context.sinkId,'');
  const unsupported=new AudioMixer({});assert.equal(unsupported.supportsOutputSelection,false);
  await assert.rejects(()=>unsupported.setOutputDevice('headphones'));
  await unsupported.setOutputDevice('');
});

test('background effects composite mask, foreground and background; only canvas tracks are stopped', async () => {
  const previousWindow=globalThis.window,previousDocument=globalThis.document;
  const calls=[],outputTrack={stop(){this.stopped=true}},rawTrack={stop(){this.stopped=true}};
  const image={tag:'raw'},mask={tag:'mask'},context={save(){},restore(){},clearRect(){},fillRect(){calls.push(['fill',this.fillStyle])},drawImage(img){calls.push(['draw',img.tag||'image',this.globalCompositeOperation,this.filter])}};
  class Segmenter {setOptions(){} async initialize(){} onResults(callback){this.callback=callback} async send(){this.callback({image,segmentationMask:mask})} async close(){this.closed=true}}
  globalThis.window={SelfieSegmentation:Segmenter};
  globalThis.document={createElement(tag){if(tag==='video')return {videoWidth:960,videoHeight:540,async play(){},pause(){}};return {width:0,height:0,getContext:()=>context,captureStream:()=>({getTracks:()=>[outputTrack]})}}};
  try {
    const effect=await WebcamEffects.create({getTracks:()=>[rawTrack]},'solid',undefined,()=>{});
    assert.deepEqual(calls.slice(0,3),[['fill','#18232f'],['draw','mask',undefined,undefined],['draw','raw','source-in',undefined]]);
    assert.ok(calls.some(call=>call[0]==='fill'&&call[1]==='#253548'));
    effect.close();await Promise.resolve();assert.equal(outputTrack.stopped,true);assert.equal(rawTrack.stopped,undefined);
  } finally {globalThis.window=previousWindow;globalThis.document=previousDocument;}
});

test('noise suppression toggles capture processing without unmuting', async () => {
  let constraints = { deviceId: { exact: 'mic-2' }, noiseSuppression: true };
  const track = { enabled: false, getConstraints: () => constraints, getSettings: () => ({noiseSuppression: typeof constraints.noiseSuppression === 'object' ? constraints.noiseSuppression.exact : constraints.noiseSuppression}), applyConstraints: async value => { constraints = value; } };
  await applyNoiseSuppression(track, false);
  assert.equal(track.getSettings().noiseSuppression, false);
  assert.equal(track.enabled, false);
  assert.deepEqual(constraints.deviceId, {exact:'mic-2'});
  await applyNoiseSuppression(track, true);
  assert.equal(track.getSettings().noiseSuppression, true);
});
test('noise suppression restores constraints if the browser ignores the toggle', async () => {
  const original = {noiseSuppression:true}; let constraints = original;
  const track = {getConstraints:()=>constraints,getSettings:()=>({noiseSuppression:true}),applyConstraints:async value=>{constraints=value;}};
  await assert.rejects(applyNoiseSuppression(track,false));
  assert.deepEqual(constraints,original);
});

const { acceptDescription } = await moduleOf('peer-signaling.ts');
test('simultaneous offers: impolite peer ignores glare, polite peer accepts and flushes ICE', async () => {
  const applied = [], ice = [];
  const p = {making:true,answering:false,ignore:false,pending:[{candidate:'stale'},{candidate:'valid'}],pc:{signalingState:'have-local-offer',setRemoteDescription:async d=>{applied.push(d.type)},addIceCandidate:async c=>{if(c.candidate==='stale')throw Error('old offer');ice.push(c.candidate)}}};
  assert.equal(await acceptDescription(p,{type:'offer',sdp:'offer'},false),false);
  assert.deepEqual(applied,[]);
  assert.equal(await acceptDescription(p,{type:'offer',sdp:'offer'},true),true);
  assert.deepEqual(applied,['offer']); assert.deepEqual(ice,['valid']); assert.deepEqual(p.pending,[]); assert.equal(p.ignore,false);
});
test('answer-in-progress allows a subsequent offer and resets flag after errors', async () => {
  const p={making:false,answering:true,ignore:false,pending:[],pc:{signalingState:'have-local-offer',setRemoteDescription:async()=>{},addIceCandidate:async()=>{}}};
  assert.equal(await acceptDescription(p,{type:'offer'},false),true);
  p.pc.setRemoteDescription=async()=>{throw Error('invalid SDP')};
  await assert.rejects(acceptDescription(p,{type:'answer'},true));
  assert.equal(p.answering,false);
});

const { MicrophoneGain } = await moduleOf('microphone-gain.ts');
const { toggleElementFullscreen } = await moduleOf('fullscreen.ts');
test('microphone gain changes outgoing audio only, preserves mute and releases both streams', () => {
  const rawTrack={enabled:true,stop(){this.stopped=true}}, sentTrack={enabled:true,stop(){this.stopped=true}};
  const raw={getAudioTracks:()=>[rawTrack],getTracks:()=>[rawTrack]}, sent={getAudioTracks:()=>[sentTrack],getTracks:()=>[sentTrack]};
  const links=[]; const source={connect:n=>links.push(n),disconnect(){this.disconnected=true}};
  const gain={gain:{value:1,setTargetAtTime(v){this.value=v}},connect:n=>links.push(n),disconnect(){this.disconnected=true}};
  const destination={stream:sent}, context={currentTime:0,destination:{speaker:true},createMediaStreamSource:()=>source,createGain:()=>gain,createMediaStreamDestination:()=>destination};
  const mic=new MicrophoneGain(context,raw,150);
  assert.equal(mic.stream,sent);assert.equal(gain.gain.value,1.5);assert.deepEqual(links,[gain,destination]);assert.ok(!links.includes(context.destination));
  mic.setEnabled(false);mic.setVolume(200);assert.equal(rawTrack.enabled,false);assert.equal(sentTrack.enabled,false);assert.equal(gain.gain.value,2);
  mic.setVolume(-1);assert.equal(gain.gain.value,0);mic.setEnabled(true);assert.equal(sentTrack.enabled,true);
  mic.close();assert.equal(rawTrack.stopped,true);assert.equal(sentTrack.stopped,true);assert.equal(source.disconnected,true);assert.equal(gain.disconnected,true);
});
test('headphone master volume multiplies per-user levels without overwriting them or mute', () => {
  const old=globalThis.MediaStream;globalThis.MediaStream=class{constructor(tracks){this.tracks=tracks}getAudioTracks(){return this.tracks}};
  try {
    const gains=[]; const context={currentTime:0,destination:{},createMediaStreamSource:()=>({connect(){},disconnect(){}}),createGain:()=>{const node={gain:{value:1,setTargetAtTime(v){this.value=v}},connect(){},disconnect(){}};gains.push(node);return node;}};
    const mixer=new AudioMixer(context),stream={getAudioTracks:()=>[{}]};
    mixer.attach('voice',stream,50);mixer.attach('screen',stream,150);
    mixer.setMasterVolume(200);assert.deepEqual(gains.map(g=>g.gain.value),[1,3]);
    mixer.setMuted(true);mixer.setMasterVolume(50);assert.deepEqual(gains.map(g=>g.gain.value),[0,0]);
    mixer.setMuted(false);assert.deepEqual(gains.map(g=>g.gain.value),[.25,.75]);
    mixer.attach('new',stream,100);assert.equal(gains[2].gain.value,.5);
    mixer.setMasterVolume(0);assert.ok(gains.every(g=>g.gain.value===0));
  } finally {globalThis.MediaStream=old;}
});
test('fullscreen button enters, exits on second click and can enter again after Escape', async () => {
  let entered=0,exited=0;const owner={fullscreenElement:null,exitFullscreen:async()=>{exited++;owner.fullscreenElement=null}};
  const element={requestFullscreen:async()=>{entered++;owner.fullscreenElement=element}};
  await toggleElementFullscreen(element,owner);assert.equal(entered,1);
  await toggleElementFullscreen(element,owner);assert.equal(exited,1);assert.equal(owner.fullscreenElement,null);
  await toggleElementFullscreen(element,owner);owner.fullscreenElement=null;
  await toggleElementFullscreen(element,owner);assert.equal(entered,3);
});
