export const ART_FILES={reactor:'environments/reactor.png',floor:'textures/floor.png',
  arachnid:'animations/arachnid.png',mutant:'animations/mutant.png'};
export function gradePixels(pixels,kind) {
  const limit=kind==='floor'?68:kind==='reactor'?117:151;
  for(let i=0;i<pixels.length;i+=4) {
    if(!pixels[i+3])continue;
    const luminance=(54*pixels[i]+183*pixels[i+1]+19*pixels[i+2])/256;
    const blue=Math.min(limit,Math.round(luminance*(kind==='floor'?.78:1.22)));
    pixels[i]=Math.round(blue*.73);pixels[i+1]=Math.round(blue*.89);pixels[i+2]=blue;
  }
  return pixels;
}
export async function loadArt() {
  const art={};
  await Promise.all(Object.entries(ART_FILES).map(async([key,file])=>{
    const source=await new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error('تعذّر تحميل أصل المفاعل: '+file));
      image.src=new URL('./assets/'+file,import.meta.url).href;
    });
    const sheet=document.createElement('canvas');sheet.width=source.width;sheet.height=source.height;
    const context=sheet.getContext('2d',{willReadFrequently:true});context.drawImage(source,0,0);
    const pixels=context.getImageData(0,0,sheet.width,sheet.height);gradePixels(pixels.data,key);
    context.putImageData(pixels,0,0);
    const masks=[];
    if(key==='arachnid'||key==='mutant') {
      for(let frame=0;frame<24;frame++) {
        const small=document.createElement('canvas');small.width=small.height=64;
        const ctx=small.getContext('2d');ctx.drawImage(sheet,frame%8*256,Math.floor(frame/8)*256,256,256,0,0,64,64);
        const rgba=ctx.getImageData(0,0,64,64).data;
        masks.push(Uint8Array.from({length:4096},(_,i)=>rgba[i*4+3]>=48?1:0));
      }
    }
    art[key]={image:sheet,masks};
  }));
  return art;
}
export function maskContains(mask,u,v) {
  return u>=0&&u<1&&v>=0&&v<1&&!!mask[Math.floor(v*64)*64+Math.floor(u*64)];
}
