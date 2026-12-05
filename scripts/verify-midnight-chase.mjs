import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { StreetChase, MAX_DAMAGE, CARS, waveSettings, viewFor, carRect, wheelFrame } from '../dist/games/midnight-chase/model.js';
import { ART_FILES, gradePixels, maskContains } from '../dist/games/midnight-chase/art.js';
import { ArcadeGame, findGame } from '../dist/games/catalog.js';
import { LaserSpotDetector } from '../dist/laser/index.js';

assert.equal(findGame('midnight-chase').title,'مطاردة الشوارع');
for(const [key,file] of Object.entries(ART_FILES)) {
  const source=await readFile(new URL('../dist/games/midnight-chase/assets/'+file,import.meta.url));assert(source.length>0);
  if(file.startsWith('animations/')) {
    assert.deepEqual([source.readUInt32BE(16),source.readUInt32BE(20)],[4096,2048]);
    const timing=JSON.parse(await readFile(new URL('../dist/games/midnight-chase/assets/'+file.replace('.png','.json'),import.meta.url)));
    assert.equal(timing.frames.length,16);
    for(const [i,frame] of timing.frames.entries()) {
      assert.deepEqual(frame.rect,{x:i%4*1024,y:Math.floor(i/4)*512,w:1024,h:512});assert.equal(frame.durationMs,50);
    }
  }
}
assert.equal(wheelFrame(.051),1);assert.equal(wheelFrame(.801),0);
const run=new StreetChase({random:()=>.5});run.start();assert.equal(run.enemies.length,0);
run.step(.7);assert.equal(run.enemies.length,1,'opening spawn is staggered');
const first=run.enemies[0];assert(first.x<run.hero.x);assert.equal(first.motion,'approaching');
first.x=300;const rect=carRect(first,run.height),x=first.x,y=rect.y+rect.height*.6;
assert.equal(run.shoot(x,y,()=>false),'miss','transparent padding cannot damage');
assert.equal(first.hp,1);assert.equal(run.shoot(x,y),'hit');assert.equal(run.kills,1);
assert.equal(run.shoot(x,y),'miss','a destroyed target cannot score twice');
run.spawned=2;const suv=run.spawn();suv.x=300;const suvRect=carRect(suv,run.height);
assert.equal(suv.hp,2);assert.equal(run.shoot(300,suvRect.y+suvRect.height*.5),'hit');assert.equal(suv.hp,1);
assert.equal(run.shoot(300,suvRect.y+suvRect.height*.5),'hit');assert(!run.enemies.includes(suv));

// Shooting before arrival prevents the first attack. Both enemy types fire
// in the arrival frame, then wait a full cooldown before firing again.
for(const type of Object.keys(CARS)) {
  const attack=new StreetChase({random:()=>.5});attack.start();attack.spawnIn=999;
  attack.spawned=type==='enemy_suv'?2:0;const enemy=attack.spawn();enemy.x=enemy.stop-.01;
  const r=carRect(enemy,attack.height);attack.shoot(enemy.x,r.y+r.height*.5);if(enemy.hp>0)attack.shoot(enemy.x,r.y+r.height*.5);
  attack.step(.1);assert.equal(attack.damage,0,'destroying a car before arrival prevents its first shot');

  const repeat=new StreetChase({random:()=>.5});repeat.start();repeat.spawnIn=999;repeat.spawned=type==='enemy_suv'?2:0;
  const persistent=repeat.spawn();persistent.x=persistent.stop-.01;repeat.remaining=0;
  repeat.step(.01);assert.equal(repeat.damage,1);assert(repeat.enemies.includes(persistent));assert.equal(persistent.shotsFired,1);
  assert.equal(persistent.motion,'aiming');assert.equal(persistent.aimRemaining,persistent.aim,'arrival immediately fires then starts the cooldown');
  const stoppedX=persistent.x;repeat.step(persistent.aim-.05);assert.equal(repeat.damage,1,'firing has a real cooldown');
  repeat.step(.1);assert.equal(repeat.damage,2);assert.equal(persistent.shotsFired,2);
  assert.equal(persistent.x,stoppedX);assert.equal(repeat.enemies.length,1);assert.equal(repeat.phase,'active','a living attacker blocks wave completion');
  assert(repeat.effects.every(effect=>effect.kind==='fire'),'firing does not create a departing car');
  const target=carRect(persistent,repeat.height);repeat.shoot(persistent.x,target.y+target.height*.5);
  if(persistent.hp>0)repeat.shoot(persistent.x,target.y+target.height*.5);
  repeat.step(.1);assert.equal(repeat.damage,2,'destroying a firing car stops its future shots');assert.equal(repeat.enemies.length,0);
}
const lives=new StreetChase({random:()=>.5});lives.start();lives.spawnIn=999;
assert.equal(MAX_DAMAGE,10);
const attacker=lives.spawn();attacker.x=attacker.stop;attacker.motion='aiming';
for(let hit=1;hit<MAX_DAMAGE;hit++) {
  attacker.aimRemaining=.005;lives.step(.01);assert.equal(lives.damage,hit);assert(lives.enemies.includes(attacker));
  assert.equal(attacker.shotsFired,hit);assert.equal(lives.state,'playing','nine hits must remain survivable');
}
const attackerRect=carRect(attacker,lives.height);lives.shoot(attacker.x,attackerRect.y+attackerRect.height*.5);lives.remaining=0;
assert.equal(lives.step(.01),'wave-clear');assert.equal(lives.step(1.6),'wave-start');assert.equal(lives.damage,9,'wave transitions preserve health');
lives.spawnIn=999;const last=lives.spawn();last.motion='aiming';last.aimRemaining=.005;
assert.equal(lives.step(.01),'lost');assert.equal(lives.damage,10,'the tenth hit ends the game');
assert.equal(lives.state,'lost');const frozen=JSON.stringify(lives);lives.step(4);assert.equal(JSON.stringify(lives),frozen);
assert.equal(lives.shoot(20,20),'ignored');lives.start();assert.equal(lives.damage,0);assert.equal(lives.kills,0);assert.equal(lives.wave,1);

for(const dt of [1/60,.08,20]) {
  const idle=new StreetChase({random:()=>.5});idle.start();let event,guard=0;
  while(idle.state==='playing'&&guard++<3000)event=idle.step(dt);
  assert.equal(event,'lost');assert.equal(idle.damage,10);
}
// On-time shooting remains viable across increasing waves, with one car per
// lane and bounded live/effect populations. Shared input cannot hit the hero.
const fast=new StreetChase({random:()=>.5});fast.start();let guard=0,peak=0;
while(fast.wave<40&&guard++<50000) {
  for(const enemy of [...fast.enemies])if(enemy.x>=0) {
    const r=carRect(enemy,fast.height);assert.equal(fast.shoot(enemy.x,r.y+r.height*.6),'hit');
    if(enemy.hp>0)assert.equal(fast.shoot(enemy.x,r.y+r.height*.6),'hit');
  }
  fast.step(.08);assert.equal(fast.state,'playing');assert.equal(fast.damage,0);
  assert.equal(new Set(fast.enemies.map(e=>e.lane)).size,fast.enemies.length);
  assert(fast.enemies.length<=fast.settings.concurrent);assert(fast.effects.length<10);peak=Math.max(peak,fast.enemies.length);
}
assert.equal(fast.wave,40);assert(fast.kills>500);assert(peak>0);
assert(waveSettings(1000).count<=25);assert(waveSettings(1000).concurrent<=3);assert(waveSettings(1000).reaction>=.48);
const mask=new Uint8Array(128*64);mask[32*128+64]=1;
assert(maskContains(mask,.501,.501));assert(!maskContains(mask,0,0));assert(!maskContains(mask,1,.5));

for(const [w,h] of [[1920,1080],[844,390],[390,844],[320,240],[3840,720]]) {
  const model=new StreetChase({random:()=>.5});model.start();model.step(2);
  const enemy=model.enemies[0],progress=(enemy.x+enemy.size/2)/(enemy.stop+enemy.size/2),view=viewFor(w,h);
  model.resize(view.width,view.height);
  assert(Math.abs((enemy.x+enemy.size/2)/(enemy.stop+enemy.size/2)-progress)<1e-9);
  const r=carRect(enemy,model.height),uv={x:enemy.x/model.width,y:(r.y+r.height*.5)/model.height};
  assert.equal(model.shoot(uv.x*model.width,uv.y*model.height),'hit','normalized laser input matches resized car drawing');
  assert(model.hero.x+model.hero.size/2<model.width);
  enemy.motion='aiming';enemy.x=enemy.stop;enemy.aimRemaining=.5;model.resize(1400,650);assert.equal(enemy.x,enemy.stop);assert.equal(enemy.aimRemaining,.5);
}
const shared=new ArcadeGame({createGame:()=>({start:()=>run.start(),frame:dt=>run.step(dt),shoot(){},dispose(){}})}, {}, {onPause(){},restart(){},playSound(){}});
await shared.load();shared.start();shared.render(0);shared.render(80);shared.pause(true);
const pauseState=JSON.stringify(run);shared.render(5000);assert.equal(JSON.stringify(run),pauseState);
shared.pause(false);shared.render(6000);assert.equal(JSON.stringify(run),pauseState);shared.render(6016);assert.notEqual(JSON.stringify(run),pauseState);

for(const kind of ['hero_sedan','enemy_suv','building0','sky','road','sidewalk']) {
  const pixels=new Uint8ClampedArray(160*100*4);
  for(let i=0;i<pixels.length;i+=4)pixels.set([i%256,i*7%256,i*3%256,255],i);gradePixels(pixels,kind);
  for(let i=0;i<pixels.length;i+=4)assert(pixels[i]<=pixels[i+1]&&pixels[i+1]<=pixels[i+2]&&pixels[i+2]<=146);
  for(const mode of ['red-halo','fast-red','green']) {
    const detector=new LaserSpotDetector();detector.mode=mode;detector.sensitivity=.5;
    assert.equal(detector.detect(pixels,160,100),null);
    const beam=pixels.slice(),color=mode==='green'?[40,245,70]:[245,40,75];
    for(let y=47;y<=53;y++)for(let x=77;x<=83;x++)if(Math.hypot(x-80,y-50)<=3)beam.set([...color,255],(y*160+x)*4);
    assert(detector.detect(beam,160,100));
  }
}
console.log('PASS: Midnight Chase supplied art/timing; staggered pursuit; immediate arrival fire and full repeat cooldown; persistent attackers; ten-hit health and restart; forty waves; responsive alpha hits; shared pause; laser-safe palette');
