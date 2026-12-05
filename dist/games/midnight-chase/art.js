export const BUILDINGS = ['building_01_garage_balcony.png','building_02_narrow_balcony.png','building_03_broad_windows.png',
  'building_04_ac_facade.png','building_05_small_shop.png','building_06_corner_house.png'];
export const ART_FILES={hero_sedan:'animations/hero_sedan_wheels.png',enemy_sedan:'animations/enemy_sedan_wheels.png',
  enemy_suv:'animations/enemy_suv_wheels.png',sky:'environments/sky.png',sidewalk:'environments/sidewalk.png',road:'environments/road.png',
  ...Object.fromEntries(BUILDINGS.map((file,i)=>['building'+i,'environments/'+file]))};
export function gradePixels(data,kind) {
  const car=kind.includes('sedan')||kind==='enemy_suv',limit=car?146:kind==='road'?66:kind==='sidewalk'?82:kind==='sky'?43:91;
  for(let i=0;i<data.length;i+=4) {
    if(!data[i+3])continue;
    const light=(54*data[i]+183*data[i+1]+19*data[i+2])/256;
    const b=Math.min(limit,Math.round(light*(car?1.05:.9)));
    data[i]=Math.round(b*.76);data[i+1]=Math.round(b*.89);data[i+2]=b;
  }
  return data;
}
export async function loadArt() {
  const art={};
  await Promise.all(Object.entries(ART_FILES).map(async([key,path])=>{
    const image=await new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('تعذّر تحميل أصل المطاردة: '+path));
      image.src=new URL('./assets/'+path,import.meta.url).href;
    });
    const isCar=path.startsWith('animations/'),canvas=document.createElement('canvas');
    canvas.width=image.width/(isCar?2:1);canvas.height=image.height/(isCar?2:1);
    const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0,canvas.width,canvas.height);
    const pixels=context.getImageData(0,0,canvas.width,canvas.height);
    let left=canvas.width,top=canvas.height,right=0,bottom=0;
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(pixels.data[(y*canvas.width+x)*4+3]>=48) {
      left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);
    }
    gradePixels(pixels.data,key);context.putImageData(pixels,0,0);
    const masks=[];
    if(isCar)for(let frame=0;frame<16;frame++) {
      const small=document.createElement('canvas');small.width=128;small.height=64;
      const ctx=small.getContext('2d');ctx.drawImage(canvas,frame%4*512,Math.floor(frame/4)*256,512,256,0,0,128,64);
      const rgba=ctx.getImageData(0,0,128,64).data;
      masks.push(Uint8Array.from({length:8192},(_,i)=>rgba[i*4+3]>=48?1:0));
    }
    art[key]={image:canvas,masks,bounds:{x:left,y:top,width:right-left,height:bottom-top}};
  }));
  return art;
}
export function maskContains(mask,u,v) {
  return u>=0&&u<1&&v>=0&&v<1&&!!mask[Math.floor(v*64)*128+Math.floor(u*128)];
}
