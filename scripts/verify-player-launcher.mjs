import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {LaserCamera} from '../dist/laser/index.js';
import {applyPlayerPreset,PLAYER_PRESET} from '../dist/laser/player-preset.js';
import {screenPoint,activateLaserUI} from '../dist/laser/ui-navigation.js';
import {AutoCamera,enterPlayerFullscreen} from '../dist/laser/auto-camera.js';

const elements=new Map();
function element(id='') {
  return {id,dataset:{},value:'',hidden:false,checked:false,width:640,height:360,textContent:'',
    classList:{add(){},remove(){},toggle(){}},getContext:()=>({clearRect(){}}),replaceChildren(){},add(){},setAttribute(){}};
}
let mode='library',scrolls=0,choices=0,gameShots=0,restarts=0,currentTarget=null;
const doc={hidden:false,getElementById(id){if(!elements.has(id))elements.set(id,element(id));return elements.get(id);},createElement:()=>element(),elementFromPoint(x,y){
  currentTarget=targets.find(t=>!t.hidden&&x>=t.rect.left&&x<=t.rect.right&&y>=t.rect.top&&y<=t.rect.bottom);
  return currentTarget?{closest:()=>currentTarget}:null;
}};
const target=(rect,click)=>({rect,click,hidden:false,disabled:false,getAttribute(){return null;},getClientRects(){return this.hidden?[]:[this.rect];}});
const card=target({left:70,top:110,right:360,bottom:240},()=>{choices++;mode='game';card.hidden=true;arrow.hidden=true;});
const arrow=target({left:600,top:300,right:790,bottom:350},()=>{scrolls++;});
const retry=target({left:300,top:110,right:500,bottom:230},()=>{restarts++;mode='game';});retry.hidden=true;
const targets=[card,arrow,retry],root={contains:t=>targets.includes(t)};
globalThis.document=doc;globalThis.window={addEventListener(){}};globalThis.Option=class{};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{enumerateDevices:async()=>[]}}});
for(const [id,value] of Object.entries({sensitivity:'90',resolution:'480',colorMode:'green',renderQuality:'performance',cameraSelect:'old-webcam'}))doc.getElementById(id).value=value;
doc.getElementById('mirror').checked=true;applyPlayerPreset(doc);
for(const [id,value] of Object.entries(PLAYER_PRESET))assert.equal(doc.getElementById(id).value,value);
assert.equal(doc.getElementById('cameraSelect').value,'');assert.equal(doc.getElementById('mirror').checked,false);

const rect={left:18,top:18,width:808,height:352};
assert.deepEqual(screenPoint({x:.5,y:.5},rect),{x:422,y:194});
assert.equal(screenPoint({x:NaN,y:0},rect),null);assert.equal(screenPoint({x:1.1,y:.5},rect),null);
assert.equal(activateLaserUI({x:.85,y:.85},rect,root,doc),true);assert.equal(scrolls,1);
arrow.disabled=true;assert.equal(activateLaserUI({x:.85,y:.85},rect,root,doc),false);arrow.disabled=false;
assert.equal(activateLaserUI({x:.2,y:.4},rect,{contains:()=>false},doc),false,'buttons outside the inner player are never activated');

const camera=new LaserCamera({shot:uv=>{if(activateLaserUI(uv,rect,root,doc))return;if(mode==='game')gameShots++;}});
camera.demo=true;camera.frameDetector={profile:null};
const corners=[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}];
await camera.beginAuto();
for(let i=0;i<3;i++){const now=performance.now();camera.acceptFrame(corners,now);camera.updateTrackingStatus(now);}
assert(camera.matrix);assert.equal(camera.calibrating,false);assert.equal(camera.trackingState,'tracking');
function picture(uv,extra={}) {
  camera.receiveSpot({epoch:camera.epoch,generation:camera.generation,capturedAt:performance.now(),matrix:camera.matrix,
    spot:uv?{x:.1+.8*uv.x,y:.1+.8*uv.y}:null,ms:1,mode:'red-halo',...extra});
}
picture(null);picture({x:.85,y:.85});picture({x:.85,y:.85});assert.equal(scrolls,2,'a held beam scrolls once per appearance');
picture(null);picture({x:.2,y:.4});assert.equal(choices,1);assert.equal(mode,'game');assert.equal(gameShots,0);
picture({x:.2,y:.4});picture({x:.5,y:.5});assert.equal(gameShots,0,'a library selection cannot leak into the newly started game');
picture(null);picture({x:.5,y:.5});picture({x:.5,y:.5});assert.equal(gameShots,1);
picture(null);camera.lastFrameFound=performance.now()-60000;picture({x:.5,y:.5});assert.equal(gameShots,2,'retained coordinates keep the menu and game usable without the border');
camera.lastFrameFound=performance.now();picture({x:.5,y:.5});assert.equal(gameShots,2);
picture(null);picture({x:.5,y:.5},{capturedAt:performance.now()-500});assert.equal(gameShots,2,'a stale camera result never clicks UI or shoots');
retry.hidden=false;mode='result';picture(null);picture({x:.5,y:.4});picture({x:.5,y:.4});assert.equal(restarts,1,'laser can restart a completed game once');
retry.hidden=true;
for(const uv of [{x:.001,y:.001},{x:.999,y:.001},{x:.999,y:.999},{x:.001,y:.999}]){
  const before=gameShots;picture(null);picture(uv);
  assert.equal(gameShots,before+1,'every inner corner remains shootable with no extra safe inset');
}
const beforeSettingsChange=gameShots, savedMapping=camera.matrix;
camera.resetSpotInput();
picture(null,{capturedAt:camera.ignoreSpotsBefore-1});
picture({x:.5,y:.5});
assert.equal(gameShots,beforeSettingsChange,'an old empty frame cannot rearm the laser when leaving settings');
assert.equal(camera.matrix,savedMapping,'changing detector settings preserves calibration');
picture(null);picture({x:.5,y:.5});
assert.equal(gameShots,beforeSettingsChange+1,'a fresh appearance after leaving settings triggers normally');
camera.stop();clearInterval(camera.watchTimer);

const bootstrap=await readFile(new URL('../dist/library.js',import.meta.url),'utf8');
for(const query of ['', '?game=midnight-chase','?game=robot-outbreak&advanced=1']) {
  let redirected;vm.runInNewContext(bootstrap,{URL,location:{href:'https://example.test/Laser-Lab/'+query,search:query,hash:'#play',replace:url=>redirected=url}});
  const url=new URL(redirected);assert.equal(url.pathname,'/Laser-Lab/play.html');assert.equal(url.hash,'#play');
  if(!query)assert.equal(url.searchParams.get('launcher'),'1');else assert.equal(url.searchParams.get('game'),new URLSearchParams(query).get('game'));
}
const index=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
assert(!index.includes('debug.html')&&!index.includes('lab.html'),'the public landing page exposes no diagnostics/settings links');

// Exercise the actual host's recovery/selection functions with controlled
// async game loads, without requesting a real device in the Node test suite.
const host=await readFile(new URL('../dist/play.js',import.meta.url),'utf8');
const paused=[],views=[],ui=new Map();let starts=0;
const state={simpleTouch:false,simpleReady:true,simpleScreen:'game',simplePendingStart:false,simpleTrackingPause:false,
  launcher:{show:view=>views.push(view),searching(){},paused(){},notice(){}},tracker:{preview:false},currentGame:{title:'test'},
  game:{state:'playing',paused:false,pause(value){this.paused=value;paused.push(value);}},
  start(){starts++;state.simplePendingStart=false;},URL,location:{href:'https://example.test/Laser-Lab/play.html?launcher=1'},
  history:{replaceState(){}},document:{title:'',body:{classList:{add(){},toggle(){}}}},
  $(id){if(!ui.has(id))ui.set(id,{});return ui.get(id);},selectionVersion:0,console:{error(){}}};
const context=vm.createContext(state);
vm.runInContext(host.slice(host.indexOf('function refreshSimpleView()'),host.indexOf('async function startSimpleCamera()')),context);
const ready={active:true,calibrated:true,calibrating:false,tracking:'tracking',error:''};
state.onSimpleStatus({...ready,tracking:'held'});assert.deepEqual(paused,[]);assert.equal(views.at(-1),'game','a missed border never hides or pauses the game');
state.onSimpleStatus({...ready,tracking:'manual'});assert.deepEqual(paused,[]);
state.onSimpleStatus({...ready,tracking:'lost'});assert.deepEqual(paused,[true]);assert.equal(views.at(-1),'setup');
state.onSimpleStatus({...ready,tracking:'lost'});assert.deepEqual(paused,[true],'continued loss pauses only once');
state.onSimpleStatus(ready);assert.deepEqual(paused,[true,false]);assert.equal(views.at(-1),'game');
state.game.paused=true;state.onSimpleStatus({...ready,tracking:'lost'});state.onSimpleStatus(ready);
assert.deepEqual(paused,[true,false],'tracking recovery never overrides a manual pause');
state.simplePendingStart=true;state.onSimpleStatus(ready);state.onSimpleStatus(ready);assert.equal(starts,1,'a loaded direct link starts only once after calibration');
state.simpleTouch=true;state.onSimpleStatus({...ready,tracking:'lost'});assert.equal(views.at(-1),'game','touch fallback does not get stuck behind camera recovery');

vm.runInContext(host.slice(host.indexOf('function openSimpleLibrary()'),host.indexOf('async function simpleGame(')),context);
vm.runInContext(host.slice(host.indexOf('async function selectSimpleGame('),host.indexOf('function initializeSimple()')),context);
const entries=new Map([['one',{slug:'one',title:'One',engine:'arcade'}],['two',{slug:'two',title:'Two',engine:'arcade'}]]);
const pending=new Map();state.findGame=slug=>entries.get(slug);state.simpleGame=entry=>new Promise(resolve=>pending.set(entry.slug,resolve));
state.gameMount={children:[],hidden:false};state.simpleTouch=true;state.simpleReady=false;
const firstSelection=state.selectSimpleGame('one'),secondSelection=state.selectSimpleGame('two');
const secondGame={state:'ready',pause(){}},secondHost={hidden:true};state.gameMount.children.push(secondHost);
pending.get('two')({adapter:secondGame,host:secondHost});await secondSelection;assert.equal(state.game,secondGame);assert.equal(starts,2);
pending.get('one')({adapter:{state:'ready'},host:{hidden:true}});await firstSelection;
assert.equal(state.game,secondGame);assert.equal(starts,2,'a late load cannot replace or start over a newer selection');
const abandoned=state.selectSimpleGame('one');state.openSimpleLibrary();
pending.get('one')({adapter:{state:'ready'},host:{hidden:true}});await abandoned;
assert.equal(state.simpleScreen,'library');assert.equal(starts,2,'returning to the library cancels an in-flight selection');
// Device discovery retries transient failures with backoff, but a healthy
// stream keeps scanning without restarts or repeated permission prompts.
let clock=0,attempts=0,healthy=false;
const device={ready:false,analysisReady:false,opening:false,error:'missing',errorCode:'NotFoundError'};
const automatic=new AutoCamera({now:()=>clock,visible:()=>true,state:()=>device,attempt:async()=>{
  attempts++;if(healthy)Object.assign(device,{ready:true,analysisReady:true,error:'',errorCode:''});
}});
automatic.start();await new Promise(setImmediate);assert.equal(attempts,1,'the first camera request starts without a button');
clock=1999;await automatic.tick();assert.equal(attempts,1);
clock=2000;await automatic.tick();assert.equal(attempts,2);assert(automatic.nextAttempt>clock);
clock=10000;device.errorCode='NotAllowedError';await automatic.tick();assert.equal(attempts,2,'a rejected permission is not prompted repeatedly');
automatic.permissionChanged('denied');automatic.interact();await automatic.tick();assert.equal(attempts,2);
healthy=true;automatic.permissionChanged('granted');await new Promise(setImmediate);assert.equal(attempts,3);assert(device.ready);
clock+=100000;await automatic.tick();assert.equal(attempts,3,'indefinite frame search does not reopen a healthy stream');
Object.assign(device,{ready:false,error:'stalled',errorCode:'CameraVideoTimeout'});automatic.wake();await new Promise(setImmediate);
assert.equal(attempts,4,'a stopped video reconnects without user action');
automatic.stop();Object.assign(device,{ready:false,error:'missing'});clock+=10000;await automatic.tick();assert.equal(attempts,4,'touch mode/page exit can stop automatic acquisition');
let concurrent=0,release;
const slow=new AutoCamera({now:()=>0,visible:()=>true,state:()=>({}),attempt:()=>{concurrent++;return new Promise(resolve=>release=resolve);}});
slow.start();slow.wake();slow.interact();await slow.tick();assert.equal(concurrent,1,'only one camera request can be in flight');slow.stop();release();await new Promise(setImmediate);
let hidden=true,hiddenAttempts=0;
const background=new AutoCamera({visible:()=>!hidden,state:()=>({errorCode:'InsecureContext'}),attempt:async()=>hiddenAttempts++});
background.start();await background.tick();assert.equal(hiddenAttempts,0);hidden=false;await background.tick();assert.equal(hiddenAttempts,0,'insecure contexts do not spin on impossible requests');background.stop();
let requests=0,filled=false;
const fullscreenDoc={body:{classList:{add(name){filled=name==='fullscreen-layout';}}},documentElement:{async requestFullscreen(){requests++;throw new Error('gesture required');}}};
assert.equal(await enterPlayerFullscreen(fullscreenDoc),false);assert(filled);assert.equal(requests,1);
fullscreenDoc.documentElement.requestFullscreen=async()=>{requests++;fullscreenDoc.fullscreenElement=fullscreenDoc.documentElement;};
assert.equal(await enterPlayerFullscreen(fullscreenDoc),true);assert.equal(await enterPlayerFullscreen(fullscreenDoc),true);assert.equal(requests,2,'fullscreen acquisition is idempotent');
const component=await readFile(new URL('../dist/player-launcher.js',import.meta.url),'utf8');
assert(!component.includes('تشغيل الكاميرا')&&!component.includes('cameraButton'),'the player never needs a camera-start button');
console.log('PASS: preset and laser UI; paused/recovered sessions and async game selection; automatic acquisition/reconnect/backoff, permission recovery and no duplicate requests; fullscreen attempt/fallback; no camera button');
