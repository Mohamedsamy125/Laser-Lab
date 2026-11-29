import { NinjaRun, NINJA_SIZE, seededRandom, viewFor, toScreen, toWorld } from './route.js';
import { loadArt, frameAt, containsArt } from './art.js';
import { drawIndustrialBackground, drawIndustrialPlatforms } from './industrial-scene.js';

export function createGame({ mount, restart, finish=()=>{}, playSound = () => {} }) {
  const root = document.createElement('div');
  root.className = 'ninja-trail';
  root.innerHTML = '<canvas class="ninja-trail__canvas" aria-label="ناجٍ يهرب من مطارد مقنع عبر الحواجز والمنصات"></canvas><section class="ninja-trail__result" hidden data-no-shot aria-live="polite"><h2>المطارد لحقك</h2><p>اكسر الحواجز بسرعة وافتح طريق الهروب.</p><button type="button">حاول تاني ↗</button><a href="./">قائمة الألعاب</a></section>';
  mount.append(root);
  const canvas = root.querySelector('canvas');
  const context = canvas.getContext('2d', {alpha:false});
  const resultPanel=root.querySelector('.ninja-trail__result');
  resultPanel.querySelector('button').onclick=()=>restart();
  const style = document.createElement('link'); style.rel='stylesheet';
  const styleReady = new Promise((resolve,reject) => {style.onload=resolve;style.onerror=()=>reject(new Error('تعذّر تحميل مظهر طريق النينجا.'));});
  style.href = new URL('./game.css',import.meta.url).href; document.head.append(style);
  const model = new NinjaRun();
  let art, width=1280, height=720, quality='high', disposed=false, flashes=[];
  const view = () => viewFor(width,height,model);

  function resize() {
    if(disposed)return;
    const r=root.getBoundingClientRect();if(!r.width||!r.height)return;
    width=r.width;height=r.height;
    const ratio=Math.min(devicePixelRatio||1,quality==='performance'?1:quality==='balanced'?1.25:1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    context.setTransform(ratio,0,0,ratio,0,0);draw();
  }
  const observer=new ResizeObserver(resize);observer.observe(root);

  function drawBarriers(v) {
    const target=model.target;
    for(const barrier of model.route.barriers) {
      if(barrier.destroyed)continue;
      const p=toScreen(barrier.x,barrier.y,v),w=barrier.width*v.scale,h=barrier.height*v.scale;
      if(p.x+w/2<0||p.x-w/2>width)continue;
      context.drawImage(art[barrier.type].image,p.x-w/2,p.y-h,w,h);
      if(barrier===target) {
        const margin=6, corner=Math.min(12,w*.18);
        context.strokeStyle='#657b89';context.lineWidth=1.4;
        context.beginPath();
        for(const [x,y,dx,dy] of [[p.x-w/2-margin,p.y-h-margin,1,1],[p.x+w/2+margin,p.y-h-margin,-1,1],[p.x-w/2-margin,p.y+margin,1,-1],[p.x+w/2+margin,p.y+margin,-1,-1]]) {
          context.moveTo(x+dx*corner,y);context.lineTo(x,y);context.lineTo(x,y+dy*corner);
        }
        context.stroke();
      }
    }
  }
  function drawActor(player,role,v) {
    const name=player.motion==='jumping'?'jump':player.motion==='waiting'?'idle':'run';
    const character=art.characters[role],sequence=character.animations[name];
    const frame=name==='jump'?Math.min(sequence.frames-1,Math.floor((player.jump?.t||0)*sequence.frames)):frameAt(sequence.durations,player.animationTime);
    const {frame_width:fw,frame_height:fh,baseline_y:baseline}=character;
    const p=toScreen(player.x,player.y,v),size=NINJA_SIZE*v.scale;
    context.save();context.translate(p.x,p.y);context.scale(-1,1);
    context.drawImage(art[sequence.key].image,(frame%sequence.columns)*fw,Math.floor(frame/sequence.columns)*fh,fw,fh,
      -size/2,-size*baseline/fw,size,size*fh/fw);
    context.restore();
  }
  function drawEffects(v) {
    for(const effect of model.effects) {
      const image=art[effect.type].image,random=seededRandom(effect.seed);
      const p=toScreen(effect.x,effect.y,v),w=effect.width*v.scale,h=effect.height*v.scale,t=effect.age;
      context.globalAlpha=Math.max(0,1-t/.85);
      for(let i=0;i<12;i++) {
        const vx=(random()-.5)*220,vy=-(80+random()*150),spin=(random()-.5)*6;
        const x=p.x-w/2+(i%4+.5)*w/4+vx*t*v.scale;
        const y=p.y-h+(Math.floor(i/4)+.5)*h/3+(vy*t+250*t*t)*v.scale;
        context.save();context.translate(x,y);context.rotate(spin*t);
        context.drawImage(image,i%4*image.width/4,Math.floor(i/4)*image.height/3,image.width/4,image.height/3,-w/8,-h/6,w/4,h/3);
        context.restore();
      }
    }
    context.globalAlpha=1;
  }
  function draw() {
    if(!art){context.fillStyle='#14283b';context.fillRect(0,0,width,height);return;}
    const v=view();drawIndustrialBackground(context,v,art,model);drawIndustrialPlatforms(context,v,art,model);drawBarriers(v);drawEffects(v);drawActor(model.pursuer,'pursuer',v);drawActor(model.player,'survivor',v);
    for(const flash of flashes) {
      const age=(model.elapsed-flash.at)/.35;
      if(age>=1)continue;
      const p=toScreen(flash.x,flash.y,v);
      context.globalAlpha=1-age;
      context.strokeStyle=flash.hit?'#667f8f':'#526c80';context.lineWidth=1.4;
      context.beginPath();context.arc(p.x,p.y,4+age*10,0,Math.PI*2);context.stroke();
      context.fillStyle='#263b4b';context.fillRect(p.x-1.5,p.y-1.5,3,3);
    }
    context.globalAlpha=1;
    const fade=model.breakRemaining>0 ? 1-model.breakRemaining/1.1 : model.state==='playing' ? model.introRemaining/.6 : 0;
    if(fade>0) {
      context.fillStyle='#14283b';context.globalAlpha=fade;
      context.fillRect(0,0,width,height);context.globalAlpha=1;
    }
  }
  return {
    async load() { [art]=await Promise.all([loadArt(),styleReady]);resize(); },
    start() { model.start();resultPanel.hidden=true;flashes=[];playSound('start');draw(); },
    frame(dt) { const event=model.step(dt);flashes=flashes.filter(flash=>model.elapsed-flash.at<.35);if(event==='level-clear')playSound('clear');if(event==='level-start')playSound('start');draw();if(event==='caught'){playSound('lost');resultPanel.hidden=false;finish();} },
    shoot({x,y}) {
      if(!art||x<0||x>1||y<0||y>1)return;
      const point=toWorld(x,y,view());
      const result=model.shoot(point.x,point.y,(type,u,v)=>containsArt(art,type,u,v));
      if(result==='ignored')return;
      flashes.push({...point,at:model.elapsed,hit:result==='hit'});
      flashes=flashes.slice(-24);
      if(result==='hit')playSound('hit');else playSound('miss');
      draw();
    },
    setQuality(value) {quality=value;resize();},
    dispose() {disposed=true;observer.disconnect();style.remove();root.remove();},
  };
}
