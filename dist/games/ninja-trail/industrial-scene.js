import { seededRandom, toScreen } from './route.js';

function visibleIndices(view, position, spacing) {
  return [Math.floor((position-(view.width-view.anchor)/view.scale)/spacing)-2,
    Math.ceil((position+view.anchor/view.scale)/spacing)+2];
}

function drawBackgroundTrees(context,view,art,model) {
  const types=['treeStraight','treeLeaning','treeStump'];
  for(let layer=0;layer<2;layer++) {
    const spacing=layer?590:390,position=model.cameraX*(layer ? .42 : .19);
    const [first,last]=visibleIndices(view,position,spacing);
    const baseline=view.height*(layer?1.10:1.02)+model.cameraY*view.scale*.10;
    context.globalAlpha=layer ? .68 : .30;
    for(let i=first;i<=last;i++) {
      // Stable per stage and world cell: scrolling never rerolls the trees.
      const random=seededRandom((i+3000)*1777+layer*619+model.level*149);
      if(random()>.66 && i%3!==0)continue;
      const image=art[types[Math.floor(random()*types.length)]].image;
      const h=(300+random()*220+layer*100)*view.scale,w=h*image.width/image.height;
      const x=view.anchor-(i*spacing+(random()-.5)*spacing*.65-position)*view.scale;
      if(x+w/2<0||x-w/2>view.width)continue;
      context.save();context.translate(x,baseline);
      if(random()>.5)context.scale(-1,1);
      context.drawImage(image,-w/2,-h,w,h);context.restore();
    }
  }
  context.globalAlpha=1;
}

export function drawIndustrialBackground(context, view, art, model) {
  const {width,height,scale}=view;
  context.fillStyle='#14283b';context.fillRect(0,0,width,height);
  const image=art.fog.image;
  const ratio=Math.max(width/image.width,height/image.height)*1.06;
  const w=image.width*ratio,h=image.height*ratio;
  const dx=Math.sin(model.elapsed*.028)*width*.01,dy=Math.sin(model.elapsed*.02)*height*.006;
  context.drawImage(image,(width-w)/2+dx,(height-h)/2+dy,w,h);

  const types=['tower','factory','cantilever','chimney'];
  for(let layer=0;layer<3;layer++) {
    const parallax=[.07,.17,.31][layer],spacing=[205,260,340][layer];
    const position=model.cameraX*parallax;
    const [first,last]=visibleIndices(view,position,spacing);
    const baseline=height*(.96+layer*.055)+model.cameraY*scale*.12;
    context.globalAlpha=[.20,.38,.70][layer];
    for(let i=first;i<=last;i++) {
      const random=seededRandom((i+2000)*981+layer*337+model.level*31);
      const key=types[Math.floor(random()*types.length)];
      const building=art[key].image;
      const aspect=building.width/building.height;
      const bw=Math.min((260+random()*250+layer*55)*scale*aspect,spacing*scale*.96);
      const size=bw/aspect;
      const x=view.anchor-(i*spacing+random()*90-position)*scale;
      context.save();context.translate(x,baseline);
      if(random()>.5)context.scale(-1,1);
      context.drawImage(building,-bw/2,-size,bw,size);
      context.restore();
      if(layer===1 && i%2===0) {
        const cables=art.cables.image,cw=spacing*scale*1.8,ch=cw*cables.height/cables.width;
        context.drawImage(cables,x-cw*.1,baseline-size*.28,cw,ch);
      }
      if(layer===2 && i%3===0) {
        const tank=art.tank.image,th=size*.35,tw=th*tank.width/tank.height;
        context.drawImage(tank,x+bw*.35,baseline-th,tw,th);
      }
    }
  }
  drawBackgroundTrees(context,view,art,model);
  // Dense low haze conceals the city and tree bases instead of floating edges.
  context.globalAlpha=1;
  const fog=context.createLinearGradient(0,height*.50,0,height);
  fog.addColorStop(0,'#1b304500');fog.addColorStop(.42,'#1b30452b');fog.addColorStop(1,'#1b3045ee');
  context.fillStyle=fog;context.fillRect(0,0,width,height);
}

export const PLATFORM_SURFACES={deck:9,brokenDeck:25,raisedDeck:135};
export function drawIndustrialPlatforms(context,view,art,model) {
  const {height,scale}=view;
  for(const platform of model.route.platforms) {
    const left=toScreen(platform.end,platform.height,view),right=toScreen(platform.start,platform.height,view);
    if(right.x<0||left.x>view.width)continue;
    const w=right.x-left.x;
    const key=platform.index===0?'deck':['deck','brokenDeck','raisedDeck'][(platform.index+Math.floor(platform.height/40))%3];
    const image=art[key].image,h=w*image.height/image.width;
    // Surface offsets refer to the metal deck, not the railing above it.
    // Terrain collision and the ninja's feet still use the authored world Y.
    const offset=PLATFORM_SURFACES[key]/image.height*h;
    if(key!=='raisedDeck') {
      context.strokeStyle='#090f16';context.lineWidth=Math.max(3,6*scale);
      for(const x of [left.x+w*.13,right.x-w*.13]) {
        context.beginPath();context.moveTo(x,left.y+7*scale);context.lineTo(x,height+40);context.stroke();
        context.lineWidth=Math.max(2,3*scale);context.beginPath();context.moveTo(x,left.y+55*scale);
        context.lineTo(x+(x<left.x+w/2?55:-55)*scale,left.y+8*scale);context.stroke();
        context.lineWidth=Math.max(3,6*scale);
      }
    }
    context.drawImage(image,left.x,left.y-offset,w,h);
    // Silhouette props sit below the playable surface so they cannot hide
    // either the approaching barrier or the player.
    const prop=art[['pipes','gear','rubble'][platform.index%3]].image;
    const pw=Math.min(w*.50,145*scale),ph=pw*prop.height/prop.width;
    context.globalAlpha=.84;
    context.drawImage(prop,left.x+w*.15,left.y+20*scale,pw,ph);
    context.globalAlpha=1;
  }
}
