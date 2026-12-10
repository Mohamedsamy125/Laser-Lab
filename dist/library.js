// One document owns the camera from the library through all games.
// Preserve old links and the GitHub Pages project prefix.
const target=new URL('./play.html',location.href);
target.search=location.search;target.hash=location.hash;
if(!target.searchParams.has('game'))target.searchParams.set('launcher','1');
location.replace(target.href);
