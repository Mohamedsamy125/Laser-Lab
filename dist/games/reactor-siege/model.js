export const MAX_ENERGY = 12, HIT_ENERGY = 1.5, REACTOR_RADIUS = 91, MAX_BREACHES = 3, START_GRACE = 3;
export const ENEMIES = {
  arachnid: { size: 126, speed: 62, hp: 1, attackTime: .48 },
  mutant: { size: 150, speed: 43, hp: 2, attackTime: .72 },
};
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export function waveSettings(wave) {
  return { count: Math.min(32,5+(wave-1)*2), concurrent: Math.min(10,3+Math.floor(wave/3)),
    interval: Math.max(.36,1.05-(wave-1)*.045), speed: 1+Math.min(1.2,(wave-1)*.055) };
}
export function arenaFor(width,height) {
  const scale=Math.min(width,height)/720;
  return {width:width/scale,height:height/scale,scale};
}
export function spriteUV(enemy,x,y) {
  const dx=x-enemy.x,dy=y-enemy.y,c=Math.cos(enemy.angle),s=Math.sin(enemy.angle);
  return {u:(dx*c+dy*s)/enemy.size+.5,v:(-dx*s+dy*c)/enemy.size+.5};
}
export function animationFrame(enemy) {
  return (enemy.motion==='attacking'?16:8)+Math.floor(enemy.animationTime/(enemy.motion==='attacking'?.09:.085))%8;
}
export class ReactorSiege {
  constructor({random=Math.random}={}) {
    this.random=random;this.width=1280;this.height=720;this.state='ready';
    this.enemies=[];this.effects=[];this.elapsed=0;this.energy=MAX_ENERGY;this.wave=1;this.kills=0;
    this.breaches=0;this.lossReason=null;
  }
  resize(width,height) {
    if(!(width>0 && height>0))return;
    for(const item of [...this.enemies,...this.effects]) {item.x*=width/this.width;item.y*=height/this.height;}
    this.width=width;this.height=height;
  }
  get center(){return {x:this.width/2,y:this.height/2};}
  start() {
    this.state='playing';this.energy=MAX_ENERGY;this.elapsed=0;this.kills=0;this.enemies=[];this.effects=[];
    this.damageFlash=0;this.breaches=0;this.lossReason=null;this.nextId=1;this.beginWave(1);this.startGrace=START_GRACE;
  }
  beginWave(wave) {
    this.wave=wave;this.settings=waveSettings(wave);this.phase='active';this.remaining=this.settings.count;
    this.spawnIn=.2;this.spawned=0;this.edgeOffset=Math.floor(this.random()*4);this.intermission=0;
  }
  spawn() {
    const type=this.spawned%3===2?'mutant':'arachnid',spec=ENEMIES[type];
    const edge=(this.spawned+this.edgeOffset)%4,t=.12+this.random()*.76,pad=spec.size*.23;
    const x=edge===1?this.width+pad:edge===3?-pad:this.width*t;
    const y=edge===0?-pad:edge===2?this.height+pad:this.height*t;
    const enemy={id:this.nextId++,type,x,y,size:spec.size,hp:spec.hp,speed:spec.speed*this.settings.speed,
      motion:'running',animationTime:this.random()*.3,age:0,flash:0,phase:this.random()*Math.PI*2,angle:0};
    enemy.angle=Math.atan2(this.center.y-y,this.center.x-x)-Math.PI/2;
    this.enemies.push(enemy);this.spawned++;this.remaining--;return enemy;
  }
  step(dt) {
    if(this.state!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    let event;
    for(let left=dt;left>1e-8 && this.state==='playing';) {
      const slice=Math.min(left,1/60);left-=slice;
      const next=this.advance(slice);if(next)event=next;
      if(next==='lost'||next==='wave-clear'||next==='wave-start')break;
    }
    return event;
  }
  advance(dt) {
    this.elapsed+=dt;this.damageFlash=Math.max(0,this.damageFlash-dt);
    this.effects=this.effects.filter(effect=>(effect.age+=dt)<effect.duration);
    // Let the first frame and the laser settle before enemies or timer move.
    if(this.startGrace>1e-8){this.startGrace=Math.max(0,this.startGrace-dt);return;}
    if(this.phase==='intermission') {
      this.intermission-=dt;
      if(this.intermission<=1e-8){this.beginWave(this.wave+1);return 'wave-start';}
      return;
    }
    this.energy=Math.max(0,this.energy-dt);
    if(this.energy<=1e-8)return this.lose();
    this.spawnIn-=dt;
    if(this.remaining>0 && this.spawnIn<=0 && this.enemies.length<this.settings.concurrent) {
      this.spawn();this.spawnIn=this.settings.interval;
    }
    const center=this.center;
    for(const enemy of this.enemies) {
      enemy.age+=dt;enemy.animationTime+=dt;enemy.flash=Math.max(0,enemy.flash-dt);
      const dx=center.x-enemy.x,dy=center.y-enemy.y,distance=Math.hypot(dx,dy);
      const spec=ENEMIES[enemy.type],contact=REACTOR_RADIUS+enemy.size*.2;
      if(enemy.motion==='attacking') {
        if(enemy.animationTime>=spec.attackTime) {
          enemy.removed=true;this.breaches++;this.damageFlash=.45;
          this.effects.push({...enemy,age:0,duration:.4,impact:true});
          if(this.breaches>=MAX_BREACHES){this.enemies=this.enemies.filter(item=>!item.removed);return this.lose('breaches');}
        }
      } else if(distance<=contact) {enemy.motion='attacking';enemy.animationTime=0;}
      else {
        const tangent=enemy.type==='arachnid'?Math.sin(enemy.age*3.2+enemy.phase)*.28:0;
        const vx=(dx-dy*tangent)/distance,vy=(dy+dx*tangent)/distance;
        const move=Math.min(enemy.speed*dt,distance-contact);
        enemy.x+=vx*move;enemy.y+=vy*move;enemy.angle=Math.atan2(vy,vx)-Math.PI/2;
      }
    }
    this.enemies=this.enemies.filter(enemy=>!enemy.removed);
    if(!this.remaining && !this.enemies.length) {
      this.phase='intermission';this.intermission=1.4;this.energy=Math.min(MAX_ENERGY,this.energy+1.2);
      return 'wave-clear';
    }
  }
  lose(reason='energy'){if(reason==='energy')this.energy=0;this.lossReason=reason;this.state='lost';return 'lost';}
  shoot(x,y,contains=()=>true) {
    if(this.state!=='playing'||this.phase!=='active'||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>this.width||y>this.height)return 'ignored';
    // Match reverse paint order: a shot hits at most one visible silhouette.
    for(let i=this.enemies.length-1;i>=0;i--) {
      const enemy=this.enemies[i],{u,v}=spriteUV(enemy,x,y);
      if(u<0||u>=1||v<0||v>=1||!contains(enemy,u,v))continue;
      enemy.hp--;enemy.flash=.16;this.energy=clamp(this.energy+HIT_ENERGY,0,MAX_ENERGY);
      if(enemy.hp<=0) {this.kills++;this.effects.push({...enemy,age:0,duration:.48});this.enemies.splice(i,1);}
      return 'hit';
    }
    return 'miss';
  }
}
