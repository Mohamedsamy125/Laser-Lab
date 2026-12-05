import { ReactorSiege, arenaFor, animationFrame, MAX_ENERGY, MAX_BREACHES } from './model.js';
import { loadArt, maskContains } from './art.js';

export function createGame({mount,restart,finish=()=>{},playSound=()=>{}}) {
  const root=document.createElement('div');root.className='reactor-siege';
  root.innerHTML='<canvas aria-label="المفاعل في المنتصف وأعداء يهاجمونه من جميع الاتجاهات"></canvas><section class="reactor-siege__result" data-no-shot hidden aria-live="polite"><span>انتهت طاقة المفاعل</span><h2>سقط الدفاع</h2><p></p><button type="button">حاول تاني ↗</button><a href="./">قائمة الألعاب</a></section>';
  mount.append(root);
  const canvas=root.querySelector('canvas'),context=canvas.getContext('2d',{alpha:false});
  const result=root.querySelector('section');result.querySelector('button').onclick=()=>restart();
  const style=document.createElement('link');style.rel='stylesheet';style.href=new URL('./game.css',import.meta.url).href;
  const styleReady=new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=()=>reject(new Error('تعذّر تحميل مظهر حصار المفاعل.'));});
  document.head.append(style);
  const model=new ReactorSiege();
  let art,width=1280,height=720,scale=1,quality='high',disposed=false,flashes=[];
  function resize() {
    if(disposed)return;
    const rect=root.getBoundingClientRect();if(!rect.width||!rect.height)return;
    width=rect.width;height=rect.height;
    const arena=arenaFor(width,height);scale=arena.scale;model.resize(arena.width,arena.height);
    const ratio=Math.min(devicePixelRatio||1,quality==='performance'?1:quality==='balanced'?1.25:1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);context.setTransform(ratio,0,0,ratio,0,0);draw();
  }
  const observer=new ResizeObserver(resize);observer.observe(root);
  function drawFloor() {
    const image=art.floor.image,cover=Math.max(width/image.width,height/image.height);
    context.drawImage(image,(width-image.width*cover)/2,(height-image.height*cover)/2,image.width*cover,image.height*cover);
    const shade=context.createRadialGradient(width/2,height/2,50*scale,width/2,height/2,Math.max(width,height)*.65);
    shade.addColorStop(0,'#08121b00');shade.addColorStop(1,'#050b16a8');context.fillStyle=shade;context.fillRect(0,0,width,height);
    context.save();context.translate(width/2,height/2);context.scale(scale,scale);
    context.strokeStyle='#455d6d30';context.lineWidth=5;
    for(let i=0;i<4;i++) {
      context.save();context.rotate(i*Math.PI/2);context.beginPath();context.moveTo(0,134);context.lineTo(0,model.height+model.width);context.stroke();context.restore();
    }
    context.restore();
  }
  function drawReactor() {
    const x=width/2,y=height/2,r=120*scale,time=model.elapsed;
    context.save();context.translate(x,y);
    const pulse=.5+.5*Math.sin(time*(model.energy<2.5?7:1.8));
    context.fillStyle=`rgba(49,83,110,${.1+pulse*.06})`;context.beginPath();context.arc(0,0,110*scale,0,Math.PI*2);context.fill();
    context.drawImage(art.reactor.image,-111*scale,-111*scale,222*scale,222*scale);
    context.lineWidth=2*scale;context.strokeStyle='#446077';context.beginPath();context.arc(0,0,r+8*scale,0,Math.PI*2);context.stroke();
    const segments=48,active=Math.ceil(segments*model.energy/MAX_ENERGY);
    context.lineCap='round';context.lineWidth=5*scale;
    for(let i=0;i<segments;i++) {
      context.strokeStyle=i<active?(model.energy<2.5?`rgba(116,144,164,${.58+pulse*.4})`:'#688a9f'):'#223748';
      const angle=-Math.PI/2+i*Math.PI*2/segments;
      context.beginPath();context.arc(0,0,r,angle,angle+Math.PI*2/segments*.59);context.stroke();
    }
    // Three small shields show the remaining chances without a numeric HUD.
    for(let i=0;i<MAX_BREACHES;i++) {
      const sx=(i-(MAX_BREACHES-1)/2)*21*scale,sy=148*scale;
      const intact=i<MAX_BREACHES-model.breaches;
      context.fillStyle=intact?'#7692a6':'#203443';context.strokeStyle=intact?'#89a0af':'#3d5669';context.lineWidth=1.3*scale;
      context.beginPath();context.moveTo(sx-5*scale,sy-6*scale);context.lineTo(sx+5*scale,sy-6*scale);
      context.lineTo(sx+5*scale,sy+2*scale);context.lineTo(sx,sy+7*scale);context.lineTo(sx-5*scale,sy+2*scale);context.closePath();context.fill();context.stroke();
    }
    if(model.damageFlash>0) {
      context.strokeStyle=`rgba(116,143,164,${model.damageFlash})`;context.lineWidth=6*scale;
      context.beginPath();context.arc(0,0,r-10*scale,0,Math.PI*2);context.stroke();
    }
    context.restore();
  }
  function drawEnemy(enemy,fade=1,shrink=1) {
    const frame=animationFrame(enemy),size=enemy.size*scale*shrink;
    context.save();context.translate(enemy.x*scale,enemy.y*scale);context.rotate(enemy.angle);context.globalAlpha=fade;
    context.fillStyle='#040b1480';context.beginPath();context.ellipse(0,4*scale,size*.27,size*.32,0,0,Math.PI*2);context.fill();
    context.drawImage(art[enemy.type].image,frame%8*256,Math.floor(frame/8)*256,256,256,-size/2,-size/2,size,size);
    if(enemy.hp===1 && enemy.type==='mutant') {
      context.strokeStyle='#7893a4';context.lineWidth=2*scale;context.beginPath();context.arc(0,0,size*.36,-Math.PI*.7,-Math.PI*.3);context.stroke();
    }
    if(enemy.flash>0) {
      context.globalAlpha=enemy.flash/.16;context.strokeStyle='#829daf';context.lineWidth=2*scale;
      context.beginPath();context.arc(0,0,size*.33,0,Math.PI*2);context.stroke();
    }
    context.restore();
  }
  function draw() {
    context.fillStyle='#0d1d2b';context.fillRect(0,0,width,height);if(!art)return;
    drawFloor();drawReactor();
    for(const effect of model.effects) {
      const t=effect.age/effect.duration;drawEnemy(effect,1-t,1-t*.15);
      context.save();context.translate(effect.x*scale,effect.y*scale);context.globalAlpha=(1-t)*.7;context.fillStyle='#607f93';
      for(let i=0;i<7;i++) {
        const a=i*Math.PI*2/7+effect.id,travel=(8+effect.age*65)*scale;
        context.fillRect(Math.cos(a)*travel,Math.sin(a)*travel,2*scale,2*scale);
      }
      context.restore();
    }
    for(const enemy of model.enemies)drawEnemy(enemy);
    for(const flash of flashes) {
      const t=(model.elapsed-flash.at)/.28;
      context.globalAlpha=1-t;context.strokeStyle=flash.hit?'#7895a9':'#425f74';context.lineWidth=1.5*scale;
      context.beginPath();context.arc(flash.x*width,flash.y*height,(5+10*t)*scale,0,Math.PI*2);context.stroke();
    }
    context.globalAlpha=1;
  }
  return {
    async load(){[art]=await Promise.all([loadArt(),styleReady]);resize();},
    start(){model.start();flashes=[];result.hidden=true;playSound('start');draw();},
    frame(dt){
      const event=model.step(dt);flashes=flashes.filter(flash=>model.elapsed-flash.at<.28);
      if(event==='wave-clear')playSound('clear');if(event==='wave-start')playSound('start');draw();
      if(event==='lost') {
        result.querySelector('span').textContent=model.lossReason==='breaches'?'وصل ٣ وحوش للمفاعل':'انتهت طاقة المفاعل';
        result.querySelector('p').textContent=`وصلت للموجة ${model.wave} · قضيت على ${model.kills} من الأعداء. اضرب أسرع عشان تحافظ على الطاقة.`;
        result.hidden=false;playSound('lost');finish();
      }
    },
    shoot({x,y}) {
      if(!art)return;
      const outcome=model.shoot(x*model.width,y*model.height,(enemy,u,v)=>maskContains(art[enemy.type].masks[animationFrame(enemy)],u,v));
      if(outcome==='ignored')return;
      flashes.push({x,y,at:model.elapsed,hit:outcome==='hit'});flashes=flashes.slice(-24);playSound(outcome);draw();
    },
    setQuality(value){quality=value;resize();},
    dispose(){disposed=true;observer.disconnect();style.remove();root.remove();},
  };
}
