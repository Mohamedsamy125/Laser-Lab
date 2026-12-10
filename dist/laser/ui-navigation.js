export function screenPoint(uv,rect) {
  if(!(uv?.x>=0&&uv.x<=1&&uv.y>=0&&uv.y<=1&&rect.width>0&&rect.height>0))return null;
  return {x:rect.left+uv.x*rect.width,y:rect.top+uv.y*rect.height};
}
// Camera coordinates are normalized to the same inner blue frame as the games.
// Use DOM hit testing so scroll position, scaling and responsive layouts agree.
export function activateLaserUI(uv,rect,root,document) {
  const point=screenPoint(uv,rect);if(!point)return false;
  const target=document.elementFromPoint(point.x,point.y)?.closest('button, a, [data-laser-action]');
  if(!target||!root.contains(target)||target.disabled||target.getAttribute('aria-disabled')==='true'||!target.getClientRects().length)return false;
  target.click();return true;
}
