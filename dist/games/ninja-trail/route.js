export const BARRIER_TYPES = ['wood', 'crates', 'stone', 'logs'];
export const NINJA_SIZE = 144;
export const CHASE_START_GAP = 260, CATCH_DISTANCE = 38, CHASE_GRACE = 1.2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const dimensions = { wood: [90,106], crates: [108,95], stone: [120,83], logs: [126,73] };

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296);
}

// Build the reachable route first, then place obstacles on its safe landings.
export function generateRoute(level, random = Math.random) {
  const number = Math.max(1, Math.floor(level));
  const platforms = [], barriers = [];
  const types = BARRIER_TYPES.slice();
  for (let i=types.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));[types[i],types[j]]=[types[j],types[i]];
  }
  const count = Math.min(11, 6 + Math.floor((number - 1) / 2));
  let start = 0, height = 0;
  const rises = [-65, -40, 0, 40, 65, 85];
  for (let index = 0; index < count; index++) {
    if (index) height = clamp(height + rises[Math.floor(random() * rises.length)], 0, 255);
    if (index === 1) height = 40 + Math.floor(random() * 3) * 20;
    const pair = index > 0 && (index%2===1 || random() < Math.min(.55,.25+number*.03));
    const width = 350 + random() * 95 + (pair ? 220 : 0);
    const platform = { index, start: index===0?-300:start, end: start + width, height,
      terrain: height > 150 ? 'high' : height > 60 ? 'medium' : index ? 'low' : 'flat' };
    platforms.push(platform);
    for (let gate = 0; gate < (pair ? 2 : 1); gate++) {
      const type = types[barriers.length % types.length];
      const size = .9 + random() * .14;
      const [w,h] = dimensions[type];
      const x = gate ? platform.end - 108 : start + 184 + random() * 32;
      barriers.push({ id: barriers.length, platform: index, type, x, y: height,
        width: w * size, height: h * size, destroyed: false });
    }
    start = platform.end + 32 + random() * 26;
  }
  return { number, platforms, barriers, end: platforms.at(-1).end - 35 };
}

export function currentBarrier(route) { return route.barriers.find(barrier => !barrier.destroyed) || null; }
export function stopPosition(barrier) { return barrier.x - barrier.width / 2 - 36; }

// Both actors use the same landing and jump rules. The pursuer does not
// stop at the player's target: contact happens before it can reach that gate.
function advanceActor(actor, dt, speed, stop, route) {
  actor.animationTime += dt;
  const platform=route.platforms[actor.platform],next=route.platforms[actor.platform+1];
  if(actor.jump) {
    const jump=actor.jump;jump.t=Math.min(1,jump.t+dt/jump.duration);
    const {fromX,toX,fromY,toY,t}=jump;
    actor.x=fromX+(toX-fromX)*t;
    actor.y=fromY+(toY-fromY)*t+Math.sin(Math.PI*t)*(85+Math.max(0,toY-fromY)*.25);
    actor.motion='jumping';
    if(t===1){actor.platform++;actor.jump=null;actor.motion='running';actor.animationTime=0;}
  } else if(actor.x>=stop-.01) {
    actor.x=stop;actor.y=platform.height;actor.motion='waiting';
  } else {
    const takeoff=next?platform.end-24:route.end;
    actor.x=Math.min(actor.x+speed*dt,stop,takeoff);
    actor.y=platform.height;actor.motion='running';
    if(next && actor.x>=takeoff && stop>takeoff) {
      const toX=next.start+36;
      actor.jump={fromX:actor.x,toX,fromY:platform.height,toY:next.height,t:0,duration:Math.max(.52,(toX-actor.x)/speed)};
      actor.motion='jumping';actor.animationTime=0;
    }
  }
}

export class NinjaRun {
  constructor({ random = Math.random } = {}) {
    this.random=random;this.state='ready';this.level=1;this.elapsed=0;
    this.cleared=0;this.effects=[];this.beginLevel(1);
  }
  beginLevel(number) {
    this.level=number;this.route=generateRoute(number,this.random);
    this.player={x:46,y:0,platform:0,motion:'running',animationTime:0,jump:null};
    this.pursuer={x:46-CHASE_START_GAP,y:0,platform:0,motion:'waiting',animationTime:0,jump:null};
    this.chaseGrace=CHASE_GRACE;
    this.cameraX=this.player.x;this.cameraY=0;
    this.breakRemaining=0;this.introRemaining=.6;this.effects=[];
  }
  start() {this.state='playing';this.elapsed=0;this.cleared=0;this.beginLevel(1);}
  get jump(){return this.player.jump;}
  get target(){return currentBarrier(this.route);}
  get speed(){return 164+Math.min(this.level-1,12)*5;}
  get pursuerSpeed(){return this.speed*(.84+Math.min(.06,(this.level-1)*.004));}
  get gap(){return this.player.x-this.pursuer.x;}
  step(dt) {
    if(this.state!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    // Small simulation steps prevent a long frame from skipping contact.
    let event;
    for(let remaining=dt;remaining>1e-8 && this.state==='playing';) {
      const slice=Math.min(remaining,1/60);remaining-=slice;
      const nextEvent=this.advance(slice);if(nextEvent)event=nextEvent;
      if(nextEvent==='caught'||nextEvent==='level-clear'||nextEvent==='level-start')break;
    }
    return event;
  }
  advance(dt) {
    this.elapsed+=dt;
    this.introRemaining=Math.max(0,this.introRemaining-dt);
    this.effects=this.effects.filter(effect=>(effect.age+=dt)<.85);
    if(this.breakRemaining>0) {
      this.breakRemaining=Math.max(0,this.breakRemaining-dt);
      if(this.breakRemaining<1e-8){this.beginLevel(this.level+1);return 'level-start';}
      return;
    }
    const target=this.target,stop=target?stopPosition(target):this.route.end;
    advanceActor(this.player,dt,this.speed,stop,this.route);
    const grace=this.chaseGrace;this.chaseGrace=Math.max(0,grace-dt);
    if(grace<dt)advanceActor(this.pursuer,dt-grace,this.pursuerSpeed,this.player.x,this.route);
    else {this.pursuer.motion='waiting';this.pursuer.animationTime+=dt;}
    const follow=1-Math.exp(-7*dt);
    this.cameraX+=(this.player.x-this.cameraX)*follow;
    const ground=this.jump?this.jump.fromY+(this.jump.toY-this.jump.fromY)*this.jump.t:this.route.platforms[this.player.platform].height;
    this.cameraY+=(ground-this.cameraY)*follow;
    if(this.gap<=CATCH_DISTANCE && Math.abs(this.player.y-this.pursuer.y)<70) {
      this.state='lost';return 'caught';
    }
    if(!target && this.player.x>=this.route.end-.01 && !this.jump) {
      this.player.motion='waiting';this.breakRemaining=1.1;this.cleared++;return 'level-clear';
    }
  }
  shoot(x,y,contains=()=>true) {
    if(this.state!=='playing'||this.breakRemaining||!Number.isFinite(x)||!Number.isFinite(y))return 'ignored';
    const target=this.target;if(!target)return 'miss';
    const u=(target.x+target.width/2-x)/target.width,v=(target.y+target.height-y)/target.height;
    if(u<0||u>=1||v<0||v>=1||!contains(target.type,u,v))return 'miss';
    target.destroyed=true;this.effects.push({...target,age:0,seed:Math.floor(this.random()*10000)});
    if(this.player.motion==='waiting'){this.player.motion='running';this.player.animationTime=0;}
    return 'hit';
  }
}

export function viewFor(width,height,model) {
  const scale = Math.min(height / 520, width / 800);
  return { width,height,scale, anchor: width * .60, baseline: height * .76,
    cameraX: model.cameraX, cameraY: model.cameraY };
}
export function toScreen(x,y,view) {
  return { x: view.anchor - (x-view.cameraX) * view.scale,
    y: view.baseline - (y-view.cameraY) * view.scale };
}
export function toWorld(u,v,view) {
  return { x: view.cameraX + (view.anchor-u*view.width) / view.scale,
    y: view.cameraY + (view.baseline-v*view.height) / view.scale };
}
