// The player has one predictable starting preset, independent of old debug settings.
export const PLAYER_PRESET = Object.freeze({colorMode:'red-halo',sensitivity:'30',resolution:'960',renderQuality:'high'});
export const LASER_SETTING_IDS = ['colorMode','sensitivity','resolution'];
export const PLAYER_LASER_KEY = 'laser-lab-player-detection-v1';

export function applyLaserSettings(document, values = {}) {
  for(const id of LASER_SETTING_IDS) {
    const control=document.getElementById(id), value=values?.[id];
    const allowed=id==='sensitivity'
      ?typeof value==='string' && /^(?:100|[0-9]{1,2})$/.test(value)
      :Array.from(control.options).some(option=>option.value===value);
    control.value=allowed?value:PLAYER_PRESET[id];
  }
  document.getElementById('sensitivityValue').textContent=document.getElementById('sensitivity').value+'%';
}
export function applyPlayerPreset(document) {
  for(const [id,value] of Object.entries(PLAYER_PRESET))document.getElementById(id).value=value;
  document.getElementById('sensitivityValue').textContent='30%';
  document.getElementById('cameraSelect').value='';
  document.getElementById('mirror').checked=false;
}
