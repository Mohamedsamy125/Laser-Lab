import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { NinjaRun, generateRoute, seededRandom, stopPosition, viewFor, toScreen, toWorld, CATCH_DISTANCE, CHASE_START_GAP, CHASE_GRACE } from '../dist/games/ninja-trail/route.js';
import { ART_FILES, frameAt, containsArt } from '../dist/games/ninja-trail/art.js';
import { ArcadeGame } from '../dist/games/catalog.js';
import { gradeIndustrialPixels } from '../dist/games/ninja-trail/palette.js';
import { LaserSpotDetector } from '../dist/laser/index.js';

// The blue scene must not be mistaken for the supported red/green laser.
// Test bright olive/white source pixels too, not only a dark flat backdrop.
for(const kind of ['fog','industrial','actor']) {
  const range=new Uint8ClampedArray(256*4);
  for(let i=0;i<256;i++)range.set([i,i,Math.max(0,i-30),i%2?255:128],i*4);
  const original=range.slice();gradeIndustrialPixels(range,kind);
  for(let i=0;i<256;i++) {
    const [r,g,b,a]=range.slice(i*4,i*4+4);
    assert(r<=g && g<=b,'no olive, warm or green-dominant pixels after grading');
    assert(b<=(kind==='fog'?96:kind==='industrial'?88:128),'leave brightness headroom for the physical laser');
    assert.equal(a,original[i*4+3],'transparent silhouettes keep their alpha');
  }
}
const sceneWidth=160,sceneHeight=100,scene=new Uint8ClampedArray(sceneWidth*sceneHeight*4);
for(let y=0;y<sceneHeight;y++)for(let x=0;x<sceneWidth;x++)scene.set([30+(x*7+y*3)%200,45+(x*3+y*5)%180,15,255],(y*sceneWidth+x)*4);
gradeIndustrialPixels(scene,'fog');
for(const mode of ['red-halo','fast-red','green']) {
  const detector=new LaserSpotDetector();detector.mode=mode;detector.sensitivity=.5;
  assert.equal(detector.detect(scene,sceneWidth,sceneHeight),null,'blue haze cannot fire a false '+mode+' shot');
  const beam=scene.slice(),color=mode==='green'?[40,245,70]:[245,40,75];
  for(let y=47;y<=53;y++)for(let x=77;x<=83;x++)if(Math.hypot(x-80,y-50)<=3)beam.set([...color,255],(y*sceneWidth+x)*4);
  const spot=detector.detect(beam,sceneWidth,sceneHeight);
  assert(spot && Math.hypot(spot.x*sceneWidth-80.5,spot.y*sceneHeight-50.5)<=3.1,'the real colored beam remains detectable over blue haze');
}

const assets=new URL('../dist/games/ninja-trail/assets/',import.meta.url);
for(const file of Object.values(ART_FILES))assert((await stat(new URL(file,assets))).size>0);
const characters=JSON.parse(await readFile(new URL('animations/characters.json',assets),'utf8'));
for(const role of ['survivor','pursuer']) {
 const character=characters[role];assert.equal(character.baseline_y,267);
 assert.deepEqual([character.frame_width,character.frame_height],[256,288]);
 for(const [name,count] of [['idle',60],['run',16],['jump',16]]) {
  const animation=character.animations[name];assert.equal(animation.frames,count);assert.equal(animation.durations.length,count);
  const source=await readFile(new URL(ART_FILES[animation.key],assets));
  assert.equal(source.readUInt32BE(16),animation.columns*character.frame_width*2);
  assert.equal(source.readUInt32BE(20),Math.ceil(count/animation.columns)*character.frame_height*2);
 }
 assert.equal(frameAt(character.animations.run.durations,.051),1);
 assert.equal(frameAt(character.animations.run.durations,.801),0);
}
const mask=new Uint8Array(6400);mask[40*80+40]=1;
assert(containsArt({wood:{mask}},'wood',.5,.5));assert(!containsArt({wood:{mask}},'wood',.01,.01));

for(let seed=0;seed<160;seed++) {
  const route=generateRoute(seed%20+1,seededRandom(seed));
  assert.equal(new Set(route.barriers.map(b=>b.type)).size,4,'all supplied barrier types appear in every level');
  if(route.number===1)assert(route.barriers.length>=9 && route.barriers.length<=11,'the opening has more barriers');
  assert(route.platforms.some(p=>p.height>0),'every route has a climb');
  for(let i=0;i<route.platforms.length;i++) {
    const p=route.platforms[i],previous=route.platforms[i-1];
    if(previous) {
      assert(p.start-previous.end>=32 && p.start-previous.end<=58);
      assert(Math.abs(p.height-previous.height)<=85,'all climbs fit the authored jump');
    }
    const barriers=route.barriers.filter(b=>b.platform===i);
    assert(barriers.length>=1 && barriers.length<=2);
    for(const barrier of barriers) {
      assert(stopPosition(barrier)>p.start+36,'land before stopping at the obstacle');
      assert(barrier.x+barrier.width/2<p.end-20,'obstacles stay on solid ground');
      assert.equal(barrier.y,p.height);
    }
  }
  for(let i=1;i<route.barriers.length;i++)assert(route.barriers[i].x>route.barriers[i-1].x);
}
assert.deepEqual(generateRoute(3,seededRandom(9)),generateRoute(3,seededRandom(9)));
assert.notDeepEqual(generateRoute(3,seededRandom(9)),generateRoute(3,seededRandom(10)));

const run=new NinjaRun({random:seededRandom(24)});run.start();
for(let i=0;i<90;i++)run.step(1/60);
const target=run.target;assert.equal(run.player.motion,'waiting');assert.equal(run.player.x,stopPosition(target));
const waiting=run.player.x,previousGap=run.gap;for(let i=0;i<30;i++)run.step(1/60);
assert(run.gap<previousGap,'waiting allows the pursuer to close the gap');
assert.equal(run.player.x,waiting,'the ninja never walks through an intact barrier');
assert.equal(run.shoot(target.x,target.y+target.height/2,()=>false),'miss','transparent padding cannot destroy a gate');
const future=run.route.barriers[1];assert.equal(run.shoot(future.x,future.y+future.height/2),'miss','only the next gate can be opened');
assert.equal(run.shoot(target.x,target.y+target.height/2),'hit');
assert.equal(run.player.motion,'running','a successful shot immediately releases the stopped ninja');
assert.equal(run.shoot(target.x,target.y+target.height/2),'miss','a destroyed gate cannot be counted again');
run.step(1/60);assert(run.player.x>waiting);
let sawJump=false,sawPursuerJump=false,steps=0;
while(run.level<30 && steps++<180000) {
  if(run.player.motion==='jumping')sawJump=true;
  if(run.pursuer.motion==='jumping')sawPursuerJump=true;
  assert.equal(run.state,'playing','responsive shooting must keep the chase winnable');
  if(run.player.motion==='waiting' && run.target) {
    const b=run.target;assert.equal(run.shoot(b.x,b.y+b.height/2),'hit');
  }
  run.step(.08);
}
assert(sawJump);assert(sawPursuerJump);assert.equal(run.level,30,'random stages remain traversable across thirty levels');assert.equal(run.cleared,29);
for(const [w,h] of [[1920,1080],[844,390],[390,844],[320,240]]) {
  const view=viewFor(w,h,run),b=run.target;
  for(const [x,y] of [[run.player.x,run.player.y],[b.x,b.y+b.height/2]]) {
    const p=toScreen(x,y,view),world=toWorld(p.x/w,p.y/h,view);
    assert(Math.abs(world.x-x)<1e-8 && Math.abs(world.y-y)<1e-8,'screen and laser hit coordinates survive resize');
  }
  const ahead=toScreen(run.player.x+100,run.player.y,view),player=toScreen(run.player.x,run.player.y,view);
  assert(ahead.x<player.x,'progression is from right to left');
}
run.start();assert.equal(run.level,1);assert.equal(run.cleared,0);assert.equal(run.elapsed,0);
const shared=new ArcadeGame({createGame:()=>({start:()=>run.start(),frame:dt=>run.step(dt),shoot(){},dispose(){}})}, {}, {onPause(){},restart(){},playSound(){}});
await shared.load();shared.start();shared.render(100);shared.render(180);
const frozen=JSON.stringify({player:run.player,pursuer:run.pursuer,grace:run.chaseGrace,time:run.elapsed,camera:run.cameraX});
shared.pause(true);shared.render(5000);assert.equal(JSON.stringify({player:run.player,pursuer:run.pursuer,grace:run.chaseGrace,time:run.elapsed,camera:run.cameraX}),frozen);
shared.pause(false);shared.render(6000);assert.equal(JSON.stringify({player:run.player,pursuer:run.pursuer,grace:run.chaseGrace,time:run.elapsed,camera:run.cameraX}),frozen);
shared.render(6016);assert(run.elapsed>.08);
console.log('PASS: supplied ninja art and timing; 160 reachable random layouts; stop/shoot/run/jump; transparent hits and ordered gates; 30 stages; right-to-left input mapping; shared pause and restart');

// Ignoring barriers loses; a long frame cannot skip the catch. Losing input
// and animation freeze, while restart restores the initial chase distance.
for(const dt of [1/60,.08,8]) {
 const chase=new NinjaRun({random:seededRandom(42)});chase.start();
 assert.equal(chase.gap,CHASE_START_GAP);chase.step(CHASE_GRACE*.5);
 assert.equal(chase.pursuer.x,46-CHASE_START_GAP,'initial reaction grace holds the pursuer');
 let result,frames=0;while(chase.state==='playing' && frames++<1000)result=chase.step(dt);
 assert.equal(result,'caught');assert.equal(chase.state,'lost');assert(chase.gap<=CATCH_DISTANCE);
 const before=JSON.stringify(chase.player);chase.step(4);assert.equal(JSON.stringify(chase.player),before);
 assert.equal(chase.shoot(chase.target.x,chase.target.y+10),'ignored');
 chase.start();assert.equal(chase.state,'playing');assert.equal(chase.gap,CHASE_START_GAP);
}
console.log('PASS: two 60/16/16-frame actors; denser opening; fair initial grace; pursuer closes at obstacles, follows jumps, catches and freezes input; fast shooting survives 30 stages; shared pause and restart');
