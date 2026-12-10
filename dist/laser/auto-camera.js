// Reconnect transient device/video failures without repeatedly showing a
// permission prompt. Frame/color scanning remains owned by LaserCamera.tick().
export class AutoCamera {
  constructor({attempt,state,visible=()=>!document.hidden,now=()=>performance.now()}) {
    this.attempt=attempt;this.state=state;this.visible=visible;this.now=now;
    this.running=false;this.busy=false;this.nextAttempt=0;this.failures=0;this.permission='unknown';this.permissionRetry=false;
  }
  start(){if(this.running)return;this.running=true;this.timer=setInterval(()=>this.tick(),1000);this.timer.unref?.();this.tick();}
  stop(){this.running=false;clearInterval(this.timer);}
  permissionChanged(value){this.permission=value;if(value==='granted'){this.permissionRetry=true;this.nextAttempt=0;this.tick();}}
  interact(){if(this.permission!=='denied'){this.permissionRetry=true;this.nextAttempt=0;this.tick();}}
  wake(){this.nextAttempt=0;this.tick();}
  async tick(){
    if(!this.running||this.busy||!this.visible()||this.now()<this.nextAttempt)return;
    const state=this.state();
    if(state.opening||state.ready&&state.analysisReady&&!state.error)return;
    if(state.errorCode==='InsecureContext'||this.permission==='denied')return;
    if(['NotAllowedError','SecurityError'].includes(state.errorCode)&&!this.permissionRetry)return;
    this.permissionRetry=false;this.busy=true;
    try{await this.attempt();}catch{/* The startup screen reports device errors. */}
    finally{
      this.busy=false;
      const latest=this.state(),healthy=latest.ready&&latest.analysisReady&&!latest.error;
      this.failures=healthy?0:this.failures+1;
      this.nextAttempt=this.now()+Math.min(8000,1000*2**Math.min(3,this.failures));
    }
  }
}
export async function enterPlayerFullscreen(document) {
  document.body.classList.add('fullscreen-layout');
  if(document.fullscreenElement||document.webkitFullscreenElement)return true;
  const root=document.documentElement,request=root.requestFullscreen||root.webkitRequestFullscreen;
  if(!request)return false;
  try{await request.call(root);return true;}catch{return false;}
}
