export const MAX_DAMAGE = 10;
export const CARS = {
  enemy_sedan: {size:232,hp:1,approach:4.6,aim:2.5,gap:100},
  enemy_suv: {size:246,hp:2,approach:5.2,aim:3,gap:38},
};
export function waveSettings(wave) {
  return {count:Math.min(25,5+(wave-1)*2),concurrent:Math.min(3,2+Math.floor((wave-1)/3)),
    interval:Math.max(.7,1.8-(wave-1)*.07),speed:1+Math.min(.9,(wave-1)*.045),
    reaction:Math.max(.48,1-(wave-1)*.025)};
}
export function viewFor(width,height) {
  const scale=Math.min(width/1100,height/650);
  return {width:width/scale,height:height/scale,scale};
}
export function carRect(car,height) {
  const h=car.size/2;
  return {x:car.x-car.size/2,y:height*(car.hero?.82:.70+car.lane*.12)-h,width:car.size,height:h};
}
export function wheelFrame(seconds){return Math.floor(seconds/.05)%16;}
export function paintOrder(enemies){return [...enemies].sort((a,b)=>a.lane-b.lane||a.id-b.id);}
export class StreetChase {
  constructor({random=Math.random}={}) {
    this.random=random;this.width=1100;this.height=650;this.state='ready';
    this.hero={hero:true,x:this.width*.78,size:250};this.elapsed=0;this.distance=0;
    this.enemies=[];this.effects=[];this.damage=0;this.kills=0;this.wave=1;
  }
  resize(width,height) {
    if(!(width>0&&height>0))return;
    const oldWidth=this.width;this.width=width;this.height=height;this.hero.x=width*.78;
    for(const enemy of this.enemies) {
      const start=-enemy.size/2,progress=(enemy.x-start)/(enemy.stop-start);
      enemy.stop=this.stopFor(enemy);enemy.x=start+progress*(enemy.stop-start);
      enemy.speed=(enemy.stop-start)/(CARS[enemy.type].approach/this.settings.speed);
    }
    for(const effect of this.effects)effect.x*=width/oldWidth;
  }
  start() {
    this.state='playing';this.elapsed=0;this.distance=0;this.damage=0;this.kills=0;
    this.effects=[];this.enemies=[];this.damageFlash=0;this.nextId=1;this.beginWave(1);
  }
  beginWave(wave) {
    this.wave=wave;this.settings=waveSettings(wave);this.phase='active';this.remaining=this.settings.count;
    this.spawned=0;this.spawnIn=.65;this.rest=0;
  }
  stopFor(enemy){return this.hero.x-this.hero.size/2-enemy.size/2-CARS[enemy.type].gap-enemy.lane*18;}
  spawn() {
    const free=[0,1,2].filter(lane=>!this.enemies.some(enemy=>enemy.lane===lane));
    if(!free.length)return null;
    const lane=free[Math.floor(this.random()*free.length)];
    const type=this.spawned%3===2?'enemy_suv':'enemy_sedan',spec=CARS[type];
    const enemy={id:this.nextId++,type,lane,size:spec.size,x:-spec.size/2,hp:spec.hp,
      motion:'approaching',age:0,flash:0,fireFlash:0,shotsFired:0,aim:spec.aim*this.settings.reaction};
    enemy.aimRemaining=enemy.aim;enemy.stop=this.stopFor(enemy);
    enemy.speed=(enemy.stop-enemy.x)/(spec.approach/this.settings.speed);
    this.enemies.push(enemy);this.spawned++;this.remaining--;return enemy;
  }
  step(dt) {
    if(this.state!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    let event;
    for(let left=dt;left>1e-8&&this.state==='playing';) {
      const slice=Math.min(left,1/60);left-=slice;
      const next=this.advance(slice);if(next)event=next;
      if(next==='lost'||next==='wave-clear'||next==='wave-start')break;
    }
    return event;
  }
  advance(dt) {
    this.elapsed+=dt;this.distance+=dt*(300+Math.min(160,(this.wave-1)*9));
    this.damageFlash=Math.max(0,this.damageFlash-dt);
    this.effects=this.effects.filter(effect=>(effect.age+=dt)<effect.duration);
    if(this.phase==='intermission') {
      this.rest=Math.max(0,this.rest-dt);
      if(this.rest<1e-8){this.beginWave(this.wave+1);return 'wave-start';}return;
    }
    this.spawnIn-=dt;
    if(this.remaining>0&&this.spawnIn<=0&&this.enemies.length<this.settings.concurrent) {
      if(this.spawn())this.spawnIn=this.settings.interval;
    }
    for(const enemy of this.enemies) {
      enemy.age+=dt;enemy.flash=Math.max(0,enemy.flash-dt);enemy.fireFlash=Math.max(0,enemy.fireFlash-dt);
      if(enemy.motion==='approaching') {
        enemy.x=Math.min(enemy.stop,enemy.x+enemy.speed*dt);
        if(enemy.x>=enemy.stop){enemy.motion='aiming';enemy.aimRemaining=0;}
      } else {
        enemy.aimRemaining=Math.max(0,enemy.aimRemaining-dt);
      }
      if(enemy.motion==='aiming'&&enemy.aimRemaining<1e-8) {
          enemy.shotsFired++;enemy.fireFlash=.15;enemy.aimRemaining=enemy.aim;
          this.damage++;this.damageFlash=.45;
          this.effects.push({...enemy,kind:'fire',age:0,duration:.25});
          if(this.damage>=MAX_DAMAGE){this.state='lost';return 'lost';}
      }
    }
    if(!this.remaining&&!this.enemies.length){this.phase='intermission';this.rest=1.5;return 'wave-clear';}
  }
  shoot(x,y,contains=()=>true) {
    if(this.state!=='playing'||this.phase!=='active'||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>this.width||y>this.height)return 'ignored';
    for(const enemy of paintOrder(this.enemies).reverse()) {
      const rect=carRect(enemy,this.height),u=(x-rect.x)/rect.width,v=(y-rect.y)/rect.height;
      if(u<0||u>=1||v<0||v>=1||!contains(enemy,u,v))continue;
      enemy.hp--;enemy.flash=.14;
      if(enemy.hp<=0) {
        this.kills++;this.enemies=this.enemies.filter(e=>e!==enemy);
        this.effects.push({...enemy,kind:'wreck',age:0,duration:1.05});
      }
      return 'hit';
    }
    return 'miss';
  }
}
