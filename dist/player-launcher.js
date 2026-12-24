export class PlayerLauncher {
  constructor(mount,games,{select,touch,home,pause,fullscreen,laserSettings}) {
    this.root=document.createElement('section');this.root.id='playerLauncher';this.root.className='easy-launcher';
    this.root.innerHTML='<section class="easy-setup"><button type="button" class="easy-maximize">تكبير العرض ⛶</button><div class="easy-scan" id="easyScan"><i></i><span class="easy-scan-corners"></span><span class="easy-phone" aria-hidden="true">▯</span></div><div class="easy-setup-copy"><span class="easy-brand" dir="ltr">LASER LAB</span><h1>وجّه كاميرا الموبايل نحو الشاشة</h1><p>خلّي الإطار الأزرق كله ظاهر في الكاميرا.<br>هنلتقطه تلقائيًا، وبعدها تختار لعبتك بالليزر.</p><p class="easy-status" role="status" aria-live="polite">جاهزين نبدأ</p><button type="button" class="easy-touch">التجربة باللمس</button></div></section><section class="easy-library" hidden><header><div><span class="easy-brand" dir="ltr">LASER LAB</span><h1>اختار لعبتك</h1></div><p>صوّب على اللعبة واضرب للبدء</p></header><div class="easy-list" role="region" aria-label="الألعاب" tabindex="0"></div><footer><button type="button" data-scroll="up">↑ الألعاب السابقة</button><span role="status" class="easy-notice"></span><button type="button" data-scroll="down">ألعاب أخرى ↓</button></footer></section><section class="easy-loading" hidden><span class="easy-loader" aria-hidden="true"></span><h2>بنجهّز لعبتك…</h2><p role="status"></p><button type="button">قائمة الألعاب</button></section>';
    mount.append(this.root);
    this.setup=this.root.querySelector('.easy-setup');this.library=this.root.querySelector('.easy-library');this.loading=this.root.querySelector('.easy-loading');
    this.status=this.root.querySelector('.easy-status');this.maximizeButton=this.root.querySelector('.easy-maximize');
    this.maximizeButton.onclick=fullscreen;this.root.querySelector('.easy-touch').onclick=touch;this.loading.querySelector('button').onclick=home;
    for (const container of [this.setup.querySelector('.easy-setup-copy'),this.library.querySelector('header')]) {
      const button=document.createElement('button');
      button.type='button';button.className='easy-laser-settings';button.textContent='إعدادات الليزر';
      button.setAttribute('aria-controls','laserSettings');button.onclick=laserSettings;container.append(button);
    }
    this.list=this.root.querySelector('.easy-list');
    for(const game of games) {
      const card=document.createElement('button');card.type='button';card.className='easy-game';card.dataset.game=game.slug;card.setAttribute('aria-label','ابدأ لعب '+game.title);
      const image=document.createElement('img');image.src=game.cover;image.alt='';image.decoding='async';
      const title=document.createElement('strong');title.textContent=game.title;
      const genre=document.createElement('span');genre.textContent=game.genre||'تصويب';
      card.append(image,title,genre);card.onclick=()=>select(game.slug);this.list.append(card);
    }
    this.up=this.root.querySelector('[data-scroll="up"]');this.down=this.root.querySelector('[data-scroll="down"]');
    this.up.onclick=()=>this.scroll(-1);this.down.onclick=()=>this.scroll(1);
    this.list.onscroll=()=>this.updateScroll();
    this.observer=new ResizeObserver(()=>this.updateScroll());this.observer.observe(this.list);
    this.tools=document.createElement('nav');this.tools.className='easy-game-tools';this.tools.hidden=true;this.tools.setAttribute('aria-label','اللعب');
    for(const [label,action] of [['الألعاب',home],['إيقاف مؤقت',pause],['ملء الشاشة',fullscreen],['إعدادات الليزر',laserSettings]]) {
      const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=action;this.tools.append(button);
    }
    mount.append(this.tools);this.pauseButton=this.tools.children[1];
    this.tools.lastElementChild.setAttribute('aria-controls','laserSettings');
    const scan=this.root.querySelector('#easyScan');
    const preview=document.getElementById('cameraDisplay'),overlay=document.getElementById('cameraOverlay');
    if(preview)scan.prepend(preview);if(overlay)scan.append(overlay);
    // Show the detected inner border, rather than a fixed central safe box.
    scan.querySelector('.easy-scan-corners')?.remove();
  }
  scroll(direction){this.list.scrollBy({top:direction*Math.max(160,this.list.clientHeight*.8),behavior:'smooth'});}
  updateScroll(){this.up.disabled=this.list.scrollTop<=2;this.down.disabled=this.list.scrollTop+this.list.clientHeight>=this.list.scrollHeight-2;}
  show(view,message='') {
    this.root.hidden=view==='game';this.tools.hidden=view!=='game';
    this.setup.hidden=view!=='setup';this.library.hidden=view!=='library';this.loading.hidden=view!=='loading';
    if(view==='library')this.updateScroll();if(view==='loading')this.loading.querySelector('p').textContent=message;
    document.body.classList.toggle('launcher-open',view!=='game');
  }
  searching(message,busy=true){this.status.textContent=message;this.root.classList.toggle('is-searching',busy);}
  fullscreen(active){this.maximizeButton.hidden=active;}
  notice(message){this.root.querySelector('.easy-notice').textContent=message;}
  paused(value){this.pauseButton.textContent=value?'استكمال اللعب':'إيقاف مؤقت';}
}
