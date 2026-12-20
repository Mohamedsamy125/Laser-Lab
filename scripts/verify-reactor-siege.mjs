import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ReactorSiege, MAX_ENERGY, HIT_ENERGY, ENEMIES, REACTOR_RADIUS, MAX_BREACHES, START_GRACE, waveSettings, arenaFor, spriteUV } from '../dist/games/reactor-siege/model.js';
import { ART_FILES, gradePixels, maskContains } from '../dist/games/reactor-siege/art.js';
import { ArcadeGame, findGame } from '../dist/games/catalog.js';
import { LaserSpotDetector } from '../dist/laser/index.js';

assert.equal(findGame('reactor-siege').title,'حصار المفاعل');
for(const [key,file] of Object.entries(ART_FILES)) {
  const png=await readFile(new URL('../dist/games/reactor-siege/assets/'+file,import.meta.url));
  if(key==='arachnid'||key==='mutant')assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2048,768]);
  assert(png.length>0);
}
const run=new ReactorSiege({random:()=>.5});run.start();run.step(START_GRACE);
assert.equal(run.energy,MAX_ENERGY);assert.equal(run.enemies.length,0);assert.equal(run.breaches,0);assert.equal(run.state,'playing','startup gives three full seconds without danger');
run.step(.5);
assert.equal(run.enemies.length,1);assert(run.energy<MAX_ENERGY);
const first=run.enemies[0];first.x=run.width/2+220;first.y=run.height/2;
const energy=run.energy;
assert.equal(run.shoot(first.x,first.y,()=>false),'miss');assert.equal(run.energy,energy,'transparent padding cannot recharge');
assert.equal(run.shoot(first.x,first.y),'hit');assert.equal(run.kills,1);assert.equal(run.enemies.length,0);
assert.equal(run.energy,Math.min(MAX_ENERGY,energy+HIT_ENERGY));assert.equal(run.shoot(first.x,first.y),'miss');
run.spawned=2;const heavy=run.spawn();heavy.x=300;heavy.y=300;
assert.equal(heavy.hp,2);assert.equal(run.shoot(300,300),'hit');assert.equal(heavy.hp,1);
assert(run.enemies.includes(heavy));assert.equal(run.shoot(300,300),'hit');assert(!run.enemies.includes(heavy));

// All four entry edges appear, incoming motion approaches the reactor, and
// an attacking enemy consumes one chance after a reaction window.
const sides=new ReactorSiege({random:()=>.5});sides.start();sides.step(START_GRACE);const edges=new Set();
for(let i=0;i<4;i++) {
  const e=sides.spawn();edges.add(e.x<0?'left':e.x>sides.width?'right':e.y<0?'top':'bottom');
  const distance=Math.hypot(e.x-sides.center.x,e.y-sides.center.y);sides.spawnIn=100;
  sides.step(.1);assert(Math.hypot(e.x-sides.center.x,e.y-sides.center.y)<distance);
}
assert.equal(edges.size,4);
const attack=new ReactorSiege();attack.start();attack.step(START_GRACE);attack.spawnIn=999;
const e=attack.spawn();e.x=attack.center.x+REACTOR_RADIUS+e.size*.2-1;e.y=attack.center.y;
attack.step(.01);assert.equal(e.motion,'attacking');const before=attack.energy;
attack.step(ENEMIES[e.type].attackTime+.02);assert(!attack.enemies.includes(e));
assert.equal(attack.breaches,1);assert.equal(attack.state,'playing');
assert(Math.abs(attack.energy-(before-ENEMIES[e.type].attackTime-.02))<1e-8,'an arrival does not also consume timer energy');
attack.step(.1);assert.equal(attack.breaches,1,'one enemy cannot cost two chances');

// The third breach loses, regardless of enemy type or remaining timer.
// Chances persist between waves and return only with a new game.
const chances=new ReactorSiege();chances.start();chances.step(START_GRACE);chances.spawnIn=999;
for(let arrival=1;arrival<=MAX_BREACHES;arrival++) {
  chances.spawned=arrival===2?2:0;const enemy=chances.spawn();
  enemy.motion='attacking';enemy.animationTime=ENEMIES[enemy.type].attackTime-.005;
  chances.energy=1;chances.step(.01);assert.equal(chances.breaches,arrival);
  if(arrival<MAX_BREACHES) {
    assert.equal(chances.state,'playing','the first two arrivals are survivable even with low energy');
    chances.beginWave(arrival+1);chances.spawnIn=999;assert.equal(chances.breaches,arrival);
  }
}
assert.equal(chances.state,'lost');assert.equal(chances.lossReason,'breaches');assert(chances.energy>0);
assert.equal(chances.shoot(100,100),'ignored');chances.start();assert.equal(chances.breaches,0);assert.equal(chances.lossReason,null);
const simultaneous=new ReactorSiege();simultaneous.start();simultaneous.step(START_GRACE);simultaneous.spawnIn=999;
for(let i=0;i<4;i++) {
  const enemy=simultaneous.spawn();enemy.motion='attacking';enemy.animationTime=ENEMIES[enemy.type].attackTime-.005;
}
assert.equal(simultaneous.step(.01),'lost');assert.equal(simultaneous.breaches,3,'simultaneous arrivals stop at the third breach');

for(const dt of [1/60,.08,10]) {
  const idle=new ReactorSiege();idle.start();idle.spawnIn=999;let event;
  for(let frame=0;frame<1000 && idle.state==='playing';frame++)event=idle.step(dt);
  assert.equal(event,'lost');assert.equal(idle.state,'lost');assert.equal(idle.lossReason,'energy');assert.equal(idle.energy,0);assert(idle.elapsed>=START_GRACE+MAX_ENERGY-.02,'the full timer follows the startup grace');
  const frozen=JSON.stringify(idle);idle.step(2);assert.equal(JSON.stringify(idle),frozen);
  assert.equal(idle.shoot(20,20),'ignored');idle.start();assert.equal(idle.energy,MAX_ENERGY);assert.equal(idle.wave,1);
}

// A prompt shooter can progress indefinitely; target count/concurrency and
// pacing scale without an unbounded on-screen population or effect list.
const fast=new ReactorSiege({random:()=>.5});fast.start();let peak=0,guard=0;
while(fast.wave<30 && guard++<40000) {
  if(fast.phase==='active')for(const enemy of [...fast.enemies]) {
    if(enemy.x>=0 && enemy.x<=fast.width && enemy.y>=0 && enemy.y<=fast.height) {
      assert.equal(fast.shoot(enemy.x,enemy.y),'hit');
      if(enemy.hp>0)assert.equal(fast.shoot(enemy.x,enemy.y),'hit');
    }
  }
  const frozenEnergy=fast.energy,rest=fast.phase==='intermission';fast.step(.08);
  if(rest)assert.equal(fast.energy,frozenEnergy,'rest does not drain energy');
  peak=Math.max(peak,fast.enemies.length);assert(fast.enemies.length<=fast.settings.concurrent);
  assert(fast.effects.length<30);assert.equal(fast.state,'playing');
}
assert.equal(fast.wave,30);assert(fast.kills>100);assert(peak>0);
assert(waveSettings(1000).count<=32);assert(waveSettings(1000).concurrent<=10);assert(waveSettings(1000).interval>=.36);

// Rotation maps laser input into exactly the same sprite space as painting.
const mask=new Uint8Array(4096);mask[32*64+40]=1;
for(const angle of [0,Math.PI/2,-Math.PI/2,1.3,Math.PI]) {
  const target={x:300,y:400,size:128,angle},lx=(40.5/64-.5)*128,ly=(32.5/64-.5)*128;
  const x=target.x+Math.cos(angle)*lx-Math.sin(angle)*ly,y=target.y+Math.sin(angle)*lx+Math.cos(angle)*ly;
  const {u,v}=spriteUV(target,x,y);assert(maskContains(mask,u,v));assert(!maskContains(mask,0,0));
}
for(const [w,h] of [[1920,1080],[844,390],[390,844],[320,240]]) {
  const arena=arenaFor(w,h);assert.equal(Math.min(arena.width,arena.height),720);
  const game=new ReactorSiege();game.start();const target=game.spawn();target.x=350;target.y=400;
  const u=target.x/game.width,v=target.y/game.height;game.resize(arena.width,arena.height);
  assert(Math.abs(target.x/game.width-u)<1e-9);assert(Math.abs(target.y/game.height-v)<1e-9);
  assert.equal(game.shoot(target.x,target.y),'hit','resizing preserves shooting coordinates');
}
const shared=new ArcadeGame({createGame:()=>({start:()=>run.start(),frame:dt=>run.step(dt),shoot(){},dispose(){}})}, {}, {onPause(){},restart(){},playSound(){}});
await shared.load();shared.start();shared.render(100);shared.render(180);shared.pause(true);
const paused=JSON.stringify(run);shared.render(5000);assert.equal(JSON.stringify(run),paused);
shared.pause(false);shared.render(6000);assert.equal(JSON.stringify(run),paused);shared.render(6016);assert.notEqual(JSON.stringify(run),paused);

// Opaque art pixels keep brightness headroom and cannot resemble a red/green
// point. A real colored beam remains detectable on the graded scene.
for(const kind of ['floor','reactor','mutant']) {
  const pixels=new Uint8ClampedArray(160*100*4);
  for(let i=0;i<pixels.length;i+=4)pixels.set([i%256,(i*7)%256,(i*3)%256,255],i);
  gradePixels(pixels,kind);
  for(let i=0;i<pixels.length;i+=4)assert(pixels[i]<=pixels[i+1]&&pixels[i+1]<=pixels[i+2]&&pixels[i+2]<=151);
  for(const mode of ['red-halo','fast-red','green']) {
    const detector=new LaserSpotDetector();detector.mode=mode;detector.sensitivity=.5;
    assert.equal(detector.detect(pixels,160,100),null);
    const beam=pixels.slice(),color=mode==='green'?[40,245,70]:[245,40,75];
    for(let y=47;y<=53;y++)for(let x=77;x<=83;x++)if(Math.hypot(x-80,y-50)<=3)beam.set([...color,255],(y*160+x)*4);
    assert(detector.detect(beam,160,100));
  }
}
console.log('PASS: Reactor Siege supplied assets; four entry edges; timer/recharge, two-hit heavy; exactly three breach chances, wave persistence and restart; 30 waves; rotated alpha hits; responsive input; shared pause; laser-safe grading');
