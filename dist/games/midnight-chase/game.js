import { StreetChase, viewFor, carRect, wheelFrame, paintOrder, MAX_DAMAGE } from './model.js';
import { loadArt, maskContains } from './art.js';

export function createGame({mount,restart,finish=()=>{},playSound=()=>{}}) {
  const root=document.createElement('div');root.className='midnight-chase';
  root.innerHTML='<canvas aria-label="مطاردة عربيات إلى اليمين؛ دمّر المطاردين لإيقاف نيرانهم المتكررة"></canvas><section class="midnight-chase__result" hidden data-no-shot aria-live="polite"><span>عربيتك اتدمرت</span><h2>انتهت المطاردة</h2><p></p><button type="button">حاول تاني ↗</button><a href="./">قائمة الألعاب</a></section>';
  mount.append(root);
  const canvas=root.querySelector('canvas'),context=canvas.getContext('2d',{alpha:false}),result=root.querySelector('section');
  result.querySelector('button').onclick=()=>restart();
  const style=document.createElement('link');style.rel='stylesheet';style.href=new URL('./game.css',import.meta.url).href;
  const styleReady=new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=()=>reject(new Error('تعذّر تحميل مظهر المطاردة.'));});
  document.head.append(style);
  const model=new StreetChase();
  let art,width=1100,height=650,scale=1,quality='high',disposed=false,flashes=[],recoil=0;
  function resize() {
    if(disposed)return;
    const rect=root.getBoundingClientRect();if(!rect.width||!rect.height)return;
    width=rect.width;height=rect.height;
    const view=viewFor(width,height);scale=view.scale;model.resize(view.width,view.height);
    const ratio=Math.min(devicePixelRatio||1,quality==='performance'?1:quality==='balanced'?1.25:1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);context.setTransform(ratio,0,0,ratio,0,0);draw();
  }
  const observer=new ResizeObserver(resize);observer.observe(root);
  function tiled(item,y,h,travel) {
    const bounds=item.bounds,w=h*bounds.width/bounds.height,start=-((travel%w+w)%w);
    for(let x=start;x<model.width;x+=w)context.drawImage(item.image,bounds.x,bounds.y,bounds.width,bounds.height,x,y,w+.5,h);
  }
  function buildings(far=false) {
    const cell=far?260:345,travel=model.distance*(far?.19:.48),first=Math.floor(travel/cell)-1;
    context.globalAlpha=far?.24:.88;
    for(let index=first;index<first+Math.ceil(model.width/cell)+3;index++) {
      const seed=(Math.imul(index+13071,16807)>>>0),item=art['building'+seed%6],b=item.bounds;
      const h=(far?210:290)+(seed%95),w=h*b.width/b.height;
      const x=index*cell-travel+(seed%39),base=model.height*.59-(far?7:1);
      context.drawImage(item.image,b.x,b.y,b.width,b.height,x,base-h,w,h+1);
    }
    context.globalAlpha=1;
  }
  function background() {
    context.drawImage(art.sky.image,0,0,model.width,model.height);
    buildings(true);buildings();
    const roadY=model.height*.59;
    tiled(art.road,roadY,model.height-roadY,model.distance);
    tiled(art.sidewalk,roadY-17,28,model.distance*.72);
    const shade=context.createLinearGradient(0,roadY,0,model.height);
    shade.addColorStop(0,'#0813210a');shade.addColorStop(1,'#050d1959');context.fillStyle=shade;context.fillRect(0,roadY,model.width,model.height-roadY);
  }
  function drawCar(car,{alpha=1,offsetX=0,offsetY=0,tilt=0,frozen=false}={}) {
    const type=car.hero?'hero_sedan':car.type,rect=carRect(car,model.height);
    const frame=wheelFrame(frozen?car.age:model.elapsed+(car.id||0)*.13);
    context.save();context.globalAlpha=alpha;context.translate(car.x+offsetX,rect.y+rect.height+offsetY);context.rotate(tilt);
    context.fillStyle='#030a1166';context.beginPath();context.ellipse(0,-4,car.size*.46,9,0,0,Math.PI*2);context.fill();
    context.drawImage(art[type].image,frame%4*512,Math.floor(frame/4)*256,512,256,-car.size/2,-rect.height,car.size,rect.height);
    if(car.flash>0||car.fireFlash>0||car.hero&&recoil>0) {
      context.strokeStyle='#7792a57a';context.lineWidth=1.5;context.beginPath();context.ellipse(0,-rect.height*.32,car.size*.44,rect.height*.26,0,Math.PI*.1,Math.PI*.9);context.stroke();
    }
    if(car.type==='enemy_suv'&&car.hp===1) {
      context.strokeStyle='#7a95a5';context.lineWidth=2;context.beginPath();context.moveTo(-10,-rect.height*.56);context.lineTo(7,-rect.height*.4);context.lineTo(-2,-rect.height*.29);context.stroke();
    }
    context.restore();
    if(car.motion==='aiming'&&alpha===1) {
      const w=car.size*.54,x=car.x-w/2,y=rect.y+rect.height+10;
      context.fillStyle='#172a3b';context.fillRect(x,y,w,4);
      context.fillStyle=car.aimRemaining<.65?'#819aab':'#5b7c94';context.fillRect(x,y,w*car.aimRemaining/car.aim,4);
    }
  }
  function effects() {
    for(const effect of model.effects) {
      const t=effect.age/effect.duration,rect=carRect(effect,model.height);
      if(effect.kind==='wreck') {
        drawCar(effect,{alpha:1-t,offsetX:-effect.age*150,offsetY:effect.age*12,tilt:-t*.035,frozen:true});
        context.fillStyle='#283441';
        for(let i=0;i<4;i++) {
          context.globalAlpha=(1-t)*.5;context.beginPath();context.arc(effect.x-effect.age*(130+i*10),rect.y+rect.height*.5-effect.age*(20+i*9),6+effect.age*(12+i*5),0,Math.PI*2);context.fill();
        }
      } else if(effect.kind==='fire') {
        if(effect.age<.2) {
          const hero=carRect(model.hero,model.height);context.strokeStyle='#8b9eae';context.globalAlpha=1-effect.age/.2;context.lineWidth=1.5;
          context.beginPath();context.moveTo(effect.x+effect.size*.18,rect.y+rect.height*.46);context.lineTo(model.hero.x-model.hero.size*.3,hero.y+hero.height*.5);context.stroke();
        }
      }
      context.globalAlpha=1;
    }
  }
  function draw() {
    context.fillStyle='#0d1926';context.fillRect(0,0,width,height);if(!art)return;
    context.save();context.scale(scale,scale);background();effects();
    for(const enemy of paintOrder(model.enemies))drawCar(enemy);
    drawCar(model.hero);
    const hero=carRect(model.hero,model.height);
    const healthWidth=96,healthY=hero.y+hero.height+16;
    context.fillStyle='#273b4a';context.fillRect(model.hero.x-healthWidth/2,healthY,healthWidth,5);
    context.fillStyle='#718ea3';context.fillRect(model.hero.x-healthWidth/2,healthY,healthWidth*(MAX_DAMAGE-model.damage)/MAX_DAMAGE,5);
    for(const flash of flashes) {
      const t=(model.elapsed-flash.at)/.22,x=flash.x*model.width,y=flash.y*model.height;
      context.globalAlpha=1-t;context.strokeStyle=flash.hit?'#829bad':'#4d6d85';context.lineWidth=1.2;
      context.beginPath();context.moveTo(hero.x+hero.width*.28,hero.y+hero.height*.48);context.lineTo(x,y);context.stroke();
      context.beginPath();context.arc(x,y,4+t*9,0,Math.PI*2);context.stroke();
    }
    context.globalAlpha=1;
    if(model.damageFlash>0) {
      context.globalAlpha=model.damageFlash*.55;context.strokeStyle='#698499';context.lineWidth=7;context.strokeRect(4,4,model.width-8,model.height-8);context.globalAlpha=1;
    }
    context.restore();
  }
  return {
    async load(){[art]=await Promise.all([loadArt(),styleReady]);resize();},
    start(){model.start();flashes=[];recoil=0;result.hidden=true;playSound('start');draw();},
    frame(dt){
      const previousDamage=model.damage,event=model.step(dt);recoil=Math.max(0,recoil-dt);flashes=flashes.filter(flash=>model.elapsed-flash.at<.22);
      for(let shot=previousDamage;shot<model.damage;shot++)playSound('shot');
      if(event==='wave-clear')playSound('clear');if(event==='wave-start')playSound('start');draw();
      if(event==='lost') {
        result.querySelector('p').textContent=`وصلت للموجة ${model.wave} · عطّلت ${model.kills} عربية. دمّر المطاردين عشان توقف ضربهم المتكرر.`;
        result.hidden=false;playSound('lost');finish();
      }
    },
    shoot({x,y}) {
      if(!art)return;
      const outcome=model.shoot(x*model.width,y*model.height,(enemy,u,v)=>maskContains(art[enemy.type].masks[wheelFrame(model.elapsed+enemy.id*.13)],u,v));
      if(outcome==='ignored')return;
      recoil=.12;flashes.push({x,y,at:model.elapsed,hit:outcome==='hit'});flashes=flashes.slice(-24);playSound(outcome);draw();
    },
    setQuality(value){quality=value;resize();},
    dispose(){disposed=true;observer.disconnect();style.remove();root.remove();},
  };
}
