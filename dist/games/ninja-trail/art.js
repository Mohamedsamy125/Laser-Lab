import { gradeIndustrialPixels } from './palette.js';
const root = new URL('./assets/', import.meta.url);
export const ART_FILES = {
  fog: 'environments/industrial/background/olive_fog.png',
  survivorIdle: 'animations/survivor/idle.png', survivorRun: 'animations/survivor/run.png',
  survivorJump: 'animations/survivor/jump.png',
  pursuerIdle: 'animations/pursuer/idle.png', pursuerRun: 'animations/pursuer/run.png',
  pursuerJump: 'animations/pursuer/jump.png',
  deck: 'environments/industrial/platforms/platform_01_straight.png',
  brokenDeck: 'environments/industrial/platforms/platform_02_broken_edge.png',
  raisedDeck: 'environments/industrial/platforms/platform_03_raised_supports.png',
  tower: 'environments/industrial/buildings/building_01_tall_tower.png',
  factory: 'environments/industrial/buildings/building_02_ruined_factory.png',
  cantilever: 'environments/industrial/buildings/building_03_cantilever_ruin.png',
  chimney: 'environments/industrial/buildings/building_04_chimney_tower.png',
  pipes: 'environments/industrial/props/prop_01_pipe_cluster.png',
  tank: 'environments/industrial/props/prop_02_water_tank.png',
  cables: 'environments/industrial/props/prop_03_cable_span.png',
  rubble: 'environments/industrial/props/prop_04_fence_rubble.png',
  gear: 'environments/industrial/props/prop_05_broken_gear.png',
  treeStraight: 'environments/tree_straight.png',
  treeLeaning: 'environments/tree_leaning.png',
  treeStump: 'environments/tree_stump.png',
  wood: 'textures/barrier_wood.png', crates: 'textures/barrier_crates.png',
  stone: 'textures/barrier_stone.png', logs: 'textures/barrier_logs.png',
};
export function frameAt(durations, seconds) {
  const total = durations.reduce((sum,duration) => sum + duration,0);
  let at = (seconds * 1000) % total;
  for (let i=0;i<durations.length;i++) { at -= durations[i]; if(at<0)return i; }
  return 0;
}
export async function loadArt() {
  const art = {};
  await Promise.all(Object.entries(ART_FILES).map(async ([name,path]) => {
    const image = await new Promise((resolve,reject) => {
      const item = new Image(); item.onload=()=>resolve(item);
      item.onerror=()=>reject(new Error('تعذّر تحميل أصل النينجا: '+path));
      item.src = new URL(path,root).href;
    });
    const actorSheet=/^(survivor|pursuer)/.test(name);
    const sheet = document.createElement('canvas'); sheet.width=image.width/(actorSheet?2:1); sheet.height=image.height/(actorSheet?2:1);
    const context=sheet.getContext('2d'); context.drawImage(image,0,0,sheet.width,sheet.height);
    const pixels=context.getImageData(0,0,sheet.width,sheet.height);
    gradeIndustrialPixels(pixels.data,name==='fog'?'fog':path.startsWith('environments/')?'industrial':'actor');
    context.putImageData(pixels,0,0);
    let mask=null;
    if(['wood','crates','stone','logs'].includes(name)) {
      const small=document.createElement('canvas');small.width=small.height=80;
      const c=small.getContext('2d');c.drawImage(sheet,0,0,80,80);
      const rgba=c.getImageData(0,0,80,80).data;
      mask=Uint8Array.from({length:6400},(_,i)=>rgba[i*4+3]>=32?1:0);
    }
    art[name]={image:sheet,mask};
  }));
  const timing=await fetch(new URL('animations/characters.json',root));
  if(!timing.ok)throw new Error('تعذّر تحميل توقيت حركة النينجا.');
  art.characters=await timing.json();
  return art;
}
export function containsArt(art,type,u,v) {
  if(u<0||u>=1||v<0||v>=1)return false;
  return !!art[type].mask[Math.floor(v*80)*80+Math.floor(u*80)];
}
