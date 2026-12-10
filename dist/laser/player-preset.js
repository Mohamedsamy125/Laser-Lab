// The player has one predictable starting preset, independent of old debug settings.
export const PLAYER_PRESET = Object.freeze({colorMode:'red-halo',sensitivity:'30',resolution:'960',renderQuality:'high'});
export function applyPlayerPreset(document) {
  for(const [id,value] of Object.entries(PLAYER_PRESET))document.getElementById(id).value=value;
  document.getElementById('sensitivityValue').textContent='30%';
  document.getElementById('cameraSelect').value='';
  document.getElementById('mirror').checked=false;
}
