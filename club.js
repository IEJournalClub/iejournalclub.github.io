(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value) node.textContent = value;
    return node;
  };
  const icon = key => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), use = document.createElementNS(ns,'use');
    svg.setAttribute('aria-hidden','true');
    use.setAttribute('href','#i-' + key);
    svg.append(use);
    return svg;
  };
  function action(label, target, symbol, cls = 'link') {
    const fn = typeof target === 'function';
    const node = el(fn ? 'button' : 'a', cls);
    if (symbol) node.append(icon(symbol));
    node.append(label);
    if (fn) { node.type = 'button'; node.addEventListener('click', target); }
    else { node.href = target; node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    return node;
  }
  function web(value) {
    if (!value) return '';
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {}
    return '';
  }
  function imageURL(src) {
    if (!src) return '';
    if (window.IE_EMBEDDED && Object.hasOwn(window.IE_EMBEDDED,src)) return window.IE_EMBEDDED[src];
    return /^(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpeg|jpg|avif)$/i.test(src) ? src : web(src);
  }
  function picture(src, alt = '') {
    const img = new Image();
    img.alt = alt;
    img.src = src;
    return img;
  }
  const viewer = $('detail'), content = $('dialog-body');
  function openViewer(title, kind, ...items) {
    $('dialog-title').textContent = title;
    viewer.className = kind;
    content.replaceChildren(...items);
    if (!viewer.open) viewer.showModal();
    viewer.scrollTop = 0;
    viewer.querySelector('button').focus({preventScroll:true});
  }
  viewer.querySelector('.close').onclick = () => viewer.close();
  viewer.addEventListener('close', () => content.replaceChildren());
  viewer.onclick = e => {
    if (e.target !== viewer) return;
    const r = viewer.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) viewer.close();
  };
  const next = el('div'), menu = $('menu'), nav = $('nav');
  menu.hidden = false;
  function setMenu(open) {menu.setAttribute('aria-expanded',String(open))}
  menu.onclick = () => setMenu(menu.getAttribute('aria-expanded') !== 'true');
  document.addEventListener('click',e=>{if (!menu.contains(e.target)) setMenu(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && menu.getAttribute('aria-expanded')==='true'){setMenu(false);menu.focus()}});
  const parseVideo = value => window.ClubVideo?.parse(value) || null;
  const sessions = (Array.isArray(window.IE_SESSIONS)?window.IE_SESSIONS:[])
    .filter(s=>s && /^[a-z0-9-]+$/.test(s.id) && (s.speaker || s.title))
    .map(s => ({...s,film:parseVideo(s.video),photo:imageURL(s.photo),poster:imageURL(s.poster)}));
  const upcoming = sessions.filter(s=>s.status==='upcoming');
  const past = sessions.filter(s=>s.status==='past');
  const types = {'Guest talk':'mic','Workshop':'code','Paper discussion':'book'};
  const meta = (ico,text,cls='meta')=>{const p=el('p',cls);p.append(icon(ico),el('span','',text));return p};
  const getTitle = s => s.title || (s.speaker ? s.type+' with '+s.speaker : s.type);
  function dateInfo(s, time=true){
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) return '';
    const d = new Date(s.date+'T12:00:00Z');
    if (Number.isNaN(d.getTime())) return '';
    const date=d.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Tehran'});
    return time && s.start ? date+' · '+s.start+(s.end?'–'+s.end:'')+' (Tehran)' : date;
  }
  function poster(s) {
    const panel=el('div','poster-view'), controls=el('div','details-links');
    const dl=action('Download poster',s.poster,'poster','btn');
    dl.download=s.id+'-poster.'+((s.poster.split('?')[0].match(/\.(png|jpe?g|webp|avif)$/i)||[])[1]||'png');
    controls.append(dl);
    if(s.status==='upcoming' && web(s.registration)) controls.append(action('Pre-register',web(s.registration),'check','btn outline'));
    panel.append(picture(s.poster,'Session poster · '+getTitle(s)),controls);
    openViewer('Session poster','poster',panel);
  }
  function resLinks(s, mode='talk') {
    const controls=el('div','details-links');
    if (mode!=='detail' && mode!=='film') {
      const label=mode==='talk' && !s.title && !s.abstract && s.speaker ? 'Speaker profile' : 'Session details';
      controls.append(action(label,()=>details(s),'person'));
    }
    if (s.poster && mode!=='film') controls.append(action('View poster',()=>poster(s),'poster'));
    if (mode!=='talk' && mode!=='past') {
      if(web(s.profile)) controls.append(action('Research profile',web(s.profile),'link'));
      for(const [field,name,ico] of [['paper','Paper','book'],['slides','Slides','poster'],['code','Code','code']])
        if(web(s[field])) controls.append(action(name,web(s[field]),ico));
      if (mode==='film') controls.append(action(s.film.kind==='youtube'?'Watch on YouTube':'Open video',s.film.watch,'play'));
    }
    return controls;
  }
  function details(s) {
    const body=el('div','dialog-copy'), intro=el('div','bio'), text=el('div');
    if (s.photo) intro.append(picture(s.photo,s.speaker));
    if (s.speaker) text.append(el('h3','',s.speaker));
    if (s.affiliation) text.append(el('strong','',s.affiliation));
    intro.append(text);
    if (s.speaker) body.append(intro);
    if (s.bio||s.role) body.append(el('p','',s.bio||s.role));
    if (s.abstract) body.append(el('p','',s.abstract));
    if (dateInfo(s)) body.append(meta('calendar',dateInfo(s)));
    if (s.venue) body.append(meta('pin',s.venue));
    body.append(resLinks(s,'detail'));
    if(s.status==='past' && s.film) body.append(action('Play recording',()=>play(s),'play','btn'));
    if(s.status==='upcoming' && web(s.registration)) body.append(action('Pre-register',web(s.registration),'check','btn'));
    openViewer(s.title || (s.speaker ? 'Speaker profile' : s.type),'detail',body);
  }
  function play(s){
    const yt = s.film.kind==='youtube';
    const player=el(yt?'iframe':'video');
    player.title=getTitle(s);
    if(yt){
      player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen=true;
      player.referrerPolicy='strict-origin-when-cross-origin';
    }else{
      player.controls=true; player.autoplay=true; player.playsInline=true;player.preload='metadata';
    }
    player.src=s.film.src;
    const box=el('div','dialog-copy');
    box.append(el('strong','',[s.speaker,s.affiliation,dateInfo(s,false)].filter(Boolean).join(' · ')));
    if(s.abstract)box.append(el('p','',s.abstract));
    if (yt && location.protocol==='file:')box.append(el('p','','If playback is unavailable in this local preview, use “Watch on YouTube”.'));
    box.append(resLinks(s,'film'));
    openViewer(getTitle(s),'film',player,box);
  }
  function renderTalk(s){
    const article=el('article','talk'), photo=el('div','portrait'), info=el('div','speaker'), attend=el('div','attend');
    article.id='session-'+s.id;
    function initials(){photo.replaceChildren(el('span','avatar',(s.speaker||'IE Club').split(' ').slice(0,2).map(n=>n[0]).join('')),el('i'))}
    if(s.photo){const img=picture(s.photo,s.speaker);img.onerror=initials;photo.append(img,el('i'))}else initials();
    const title=s.title||s.speaker;
    info.append(meta(types[s.type]||'mic',s.type,'type'),el('h3', title.length>25?'long':'',title));
    if(s.title && s.speaker)info.append(el('p','',s.speaker));
    if(s.role)info.append(el('p','',s.role));
    if(s.affiliation){const a=el('p');a.append(el('strong','',s.affiliation));info.append(a)}
    info.append(resLinks(s));
    const when=dateInfo(s);
    attend.append(meta('calendar',when||'Date to be announced','meta when'));
    if(s.venue)attend.append(meta('pin',s.venue,'meta when'));
    if(web(s.registration)){
      attend.append(el('p','',when?'Register to receive the session details and a calendar invitation by email.':'Pre-register to receive the schedule and a calendar invitation by email.'));
      attend.append(action('Pre-register',web(s.registration),'check','btn'));
    } else attend.append(action('Get updates','https://t.me/IE_Jornal_Club','telegram','btn'));
    article.append(photo,info,attend);next.append(article);
  }
  if(upcoming.length){
    const schedule = el('section','wrap block'), heading=el('div','heading');
    const title=el('h2','', 'Sessions');
    schedule.id='sessions';
    title.id='session-title';
    schedule.setAttribute('aria-labelledby',title.id);
    next.id='next';
    heading.append(title,el('i'));
    schedule.append(heading,next);
    $('about').before(schedule);
    const link=el('a','','Sessions');
    link.href='#sessions';
    nav.firstElementChild.after(link);
    upcoming.forEach(renderTalk);
  }
  const anchors = [...nav.children], sections = anchors.map(a => $(a.hash.slice(1)));
  function markSection() {
    const windowBottom = Math.round(window.scrollY + window.innerHeight);
    let at = 0;
    sections.forEach((s,i)=>{ if(s.getBoundingClientRect().top<=Math.min(190,window.innerHeight/3))at=i; });
    if(windowBottom >= document.documentElement.scrollHeight-3) at = anchors.length-1;
    anchors.forEach((a,i)=>{
      if(i===at){if(!a.hasAttribute('aria-current'))a.setAttribute('aria-current','location')}
      else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll',markSection,{passive:true});
  window.addEventListener('resize',markSection);
  function card(s) {
    const item=el('article','card');
    item.id='session-'+s.id;
    const visual=action('',()=>s.film?play(s):details(s),null,'card-media');
    visual.setAttribute('aria-label',(s.film?'Play recording · ':'Details · ')+getTitle(s));
    if(s.film?.poster){
      const cover=picture(s.film.poster);
      cover.loading='lazy';cover.onerror=()=>cover.remove();visual.append(cover);
    }
    visual.append(icon(s.film?'play':'book'));
    const copy=el('div','card-text');
    copy.append(el('p','type',[s.type,dateInfo(s,false)].filter(Boolean).join(' · ')),el('h3','',getTitle(s)));
    copy.append(el('p','',[s.title && s.speaker,s.affiliation].filter(Boolean).join(' · ')));
    if(s.film)copy.append(action('Watch recording',()=>play(s),'play'));
    copy.append(resLinks(s,'past'));
    item.append(visual,copy);
    return item;
  }
  if(past.length){
    $('first-film').hidden=true;$('library').hidden=false;
    if(!past.every(s=>s.film))$('archive-title').textContent='Session archive';
    const tags=document.querySelector('.types'), query=$('query');
    const categories=['All', ...new Set(past.map(s=>s.type))];
    if(past.some(s=>s.film)&&past.some(s=>!s.film))categories.push('With video');
    let filter='All';
    function refresh(){
      const term=query.value.trim().toLowerCase();
      const matches=past.filter(s=>(filter==='All'||s.type===filter||(filter==='With video' && s.film))
        &&[s.title,s.speaker,s.type,s.affiliation,s.abstract,dateInfo(s,false)].join(' ').toLowerCase().includes(term));
      $('results').replaceChildren(...matches.map(card));
      $('no-results').hidden=!!matches.length;
      for(const button of tags.children)button.setAttribute('aria-pressed',String(button.textContent===filter));
    }
    for(const category of categories)tags.append(action(category,()=>{filter=category;refresh()},null,''));
    $('filters').hidden=past.length<2;tags.hidden=categories.length<=2;
    $('clear').onclick=()=>{query.value='';filter='All';refresh();query.focus()};
    query.oninput=refresh;refresh();
  }
  if(location.hash.startsWith('#session-'))$(location.hash.slice(1))?.scrollIntoView();
  markSection();
})();
