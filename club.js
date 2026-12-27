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
  const feed='https://script.google.com/macros/s/AKfycbzkytKJeDvkJaAPqBjFIL_YNe3ZTWjflpPLMDGBZOkq1vxt5dQXrujMaRXTOBQL9mcN/exec';
  async function request(query='') {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(), 15000);
    try {
      const response=await fetch(feed+query,{method:'GET',credentials:'omit',redirect:'follow',cache:'no-store',signal:controller.signal});
      if(!response.ok) throw Error('Unavailable');
      return await response.json();
    } finally {clearTimeout(timeout)}
  }
  function inlineImage(src) {
    return typeof src==='string' && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(src) ? src : '';
  }
  function imageURL(src) {
    if (typeof src!=='string' || !src) return '';
    if (window.IE_EMBEDDED && Object.hasOwn(window.IE_EMBEDDED,src)) return inlineImage(window.IE_EMBEDDED[src]);
    return /^(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpeg|jpg|avif)$/i.test(src) ? src : inlineImage(src) || web(src);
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
  let sessions=[], boundaryTimer, nextBoundary=Infinity;
  // Only speaker-facing fields belong here. The pinned reader emits one scalar
  // profile: a legacy HTTPS URL or a JSON object encoded by Studio.
  const guestSites={
    scholar:['Google Scholar',/^https:\/\/scholar\.google\.com\/citations\/?\?(?:[^#\s]*&)?user=[\w-]{5,64}(?:[&#]|$)/i],
    researchgate:['ResearchGate',/^https:\/\/(?:www\.)?researchgate\.net\/profile\/[\w%-]+\/?(?:[?#]|$)/i],
    github:['GitHub',/^https:\/\/(?:www\.)?github\.com\/[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/?(?:[?#]|$)/i],
    linkedin:['LinkedIn',/^https:\/\/(?:(?:www|[a-z]{2})\.)?linkedin\.com\/in\/[\w%-]+\/?(?:[?#]|$)/i],
    x:['X',/^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/(?!home\b|i\b|search\b|intent\b|explore\b|settings\b)[a-z0-9_]{1,15}\/?(?:[?#]|$)/i],
    orcid:['ORCID',/^https:\/\/(?:www\.)?orcid\.org\/\d{4}-\d{4}-\d{4}-\d{3}[\dX]\/?(?:[?#]|$)/i],
    profile:['Website',/^https:\/\//i]
  };
  function profileFields(value) {
    if(!value.startsWith('{'))return {profile:value};
    try { return JSON.parse(value); } catch { return {}; }
  }
  function profileLinks(source) {
    const links={};
    for(const [key,[,rule]] of Object.entries(guestSites)){
      const raw=source[key];
      if(typeof raw!=='string'||raw.length>1500||!/^https:\/\/[^\s<>"\\]+$/i.test(raw))continue;
      const href=web(raw);
      if(!href||!rule.test(href))continue;
      let decoded;
      try{decoded=decodeURIComponent(href)}catch{continue}
      if(/\b(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com|script\.google\.com)\b|docs\.google\.com\/[^\s]*\/edit\b/i.test(decoded))continue;
      // Preserve the correct logo for an older session with just a social URL.
      const platform=key==='profile'?Object.keys(guestSites).find(k=>guestSites[k][1].test(href)):key;
      if(!links[platform])links[platform]=href;
    }
    return links;
  }
  // The v1 reader transports this aggregate in the profile string, but it
  // belongs to this session alone. Never merge it into a speaker's links.
  const ratingLabels=[
    'Overall satisfaction', 'Topic relevance', 'Clarity of presentation',
    'Opportunity for discussion', 'Learning and research value'
  ];
  const validScore=n=>Number.isFinite(n) && n>=1 && n<=10 && Number.isInteger(n*10);
  function sessionRating(value) {
    const {score,count,criteria}=value||{};
    if(!validScore(score) || !Number.isSafeInteger(count) || count<3)return null;
    // Older entries reported Q1 alone. Never relabel that as a five-question mean.
    if(criteria===undefined)return {score,count};
    if(!Array.isArray(criteria) || criteria.length!==ratingLabels.length || !criteria.every(validScore))return null;
    // Studio computes the overall score before rounding individual means.
    return {score,count,criteria};
  }
  function appendRating(parent,s,expanded=false) {
    if(!s.rating || s.status!=='past' || !Number.isFinite(s.ends) || s.ends>Date.now())return;
    const score=s.rating.score.toFixed(1), responses=s.rating.count+' responses';
    const {criteria}=s.rating, title=criteria?'Session rating':'Session satisfaction';
    const link=criteria && !expanded;
    const rating=el(link?'button':'div','session-rating'), label=el('span','rating-label'), value=el('span','rating-score');
    let summary=title+': '+score+' out of 10 based on '+responses;
    if(link){
      rating.type='button';
      rating.setAttribute('aria-haspopup','dialog');
      rating.addEventListener('click',()=>details(s,true));
      summary+='. View breakdown for '+getTitle(s);
    }else rating.setAttribute('role','img');
    rating.setAttribute('aria-label',summary);
    label.append(el('strong','',title),el('small','',responses));
    value.append(el('span','rating-star','★'),score,el('small','',' / 10'));
    rating.append(label,value);
    if(link)rating.append(el('span','rating-more','View breakdown →'));
    if(!criteria || !expanded){parent.append(rating);return}
    const panel=el('div','rating-panel'), list=el('ul','rating-breakdown');
    panel.setAttribute('role','group');
    panel.setAttribute('aria-label','Session feedback');
    panel.tabIndex=-1;
    list.setAttribute('aria-label','Average score for each question');
    criteria.forEach((mean,i)=>{
      const row=el('li'), track=el('span','rating-track'), fill=el('span');
      track.setAttribute('aria-hidden','true');
      fill.style.width=(mean*10)+'%';
      track.append(fill);
      const result=el('strong','',mean.toFixed(1));
      result.append(el('small','',' / 10'));
      row.append(el('span','',ratingLabels[i]),result,track);
      list.append(row);
    });
    panel.append(rating,list,el('small','rating-note','Each question contributes 20% to the session rating.'));
    parent.append(panel);
    return panel;
  }
  function socialRow(person) {
    const row=el('div','guest-links');
    for(const [key,[label]] of Object.entries(guestSites)){
      const url=person.social[key];
      if(!url)continue;
      const a=action('',url,key==='profile'?'website':key,'guest-social');
      a.title=label;
      a.setAttribute('aria-label',person.speaker+' · '+label);
      row.append(a);
    }
    return row;
  }
  const guestKey=s=>s.normalize('NFKC').trim().toLowerCase().replace(/^(?:(?:prof(?:essor)?|dr)\.?\s+)+/,'').replace(/\s+/g,' ');
  function samePerson(a,s) {
    const keys=Object.keys(s.social).filter(key=>key!=='profile' && a.social[key]);
    const id=(key,link)=>{
      const url=new URL(link);
      if(key==='scholar')return url.searchParams.get('user');
      return url.pathname.toLowerCase().replace(/\/$/,'');
    };
    if(keys.some(key=>id(key,s.social[key])===id(key,a.social[key])))return true;
    if(keys.length || guestKey(a.speaker)!==guestKey(s.speaker))return false;
    return !a.affiliation||!s.affiliation||guestKey(a.affiliation)===guestKey(s.affiliation);
  }
  function guestDetails(person) {
    if(person.talks.length===1)return details(person.talks[0]);
    const body=el('div','dialog-copy guest-talks');
    for(const talk of person.talks) {
      const row=action(getTitle(talk),()=>details(talk),null,'guest-talk');
      row.append(el('small','',dateInfo(talk,false)));
      body.append(row);
    }
    openViewer(person.speaker,'detail',body);
  }
  function guestCard(person){
    const card=el('article','guest-card');
    const button=action('',()=>guestDetails(person),null,'guest-name');
    button.setAttribute('aria-label',person.speaker+' · View '+(person.talks.length===1?'session':'sessions'));
    const photo=el('span','guest-photo');
    function initials(){
      const words=person.speaker.replace(/^(?:(?:prof(?:essor)?|dr)\.?\s+)+/i,'').trim().split(/\s+/);
      const short=(words.length>1?[words[0],words.at(-1)]:words).map(w=>Array.from(w)[0]).join('').toUpperCase();
      photo.replaceChildren(el('span','guest-initials',short));
    }
    photo.setAttribute('aria-hidden','true');
    if(person.photo){
      const img=picture(person.photo);
      img.loading='lazy';img.decoding='async';img.onerror=initials;
      photo.append(img);
    }else initials();
    const name=el('span','guest-label',person.speaker);
    name.dir='auto';button.append(photo,name);card.append(button);
    if(Object.keys(person.social).length)card.append(socialRow(person));
    return card;
  }
  function renderGuests() {
    const people=[];
    const talks=sessions.filter(s=>s.speaker).sort((a,b)=>(b.begins||0)-(a.begins||0));
    for(const s of talks) {
      const existing=people.find(person=>samePerson(person,s));
      if(!existing){
        people.push({speaker:s.speaker,affiliation:s.affiliation,photo:s.photo,social:{...s.social},talks:[s]});
      }else{
        existing.talks.push(s);
        if(!existing.photo)existing.photo=s.photo;
        if(!existing.affiliation)existing.affiliation=s.affiliation;
        existing.social={...s.social,...existing.social};
      }
    }
    $('guest-grid').replaceChildren(...people.map(guestCard));
    $('guest-empty').hidden=!!people.length;
    $('guest-message').textContent=notice.hidden?'Guest profiles will appear here as we announce new sessions.':'Guest profiles are temporarily unavailable. Please try again later.';
  }
  // Published sessions use the civil time in Tehran, UTC+03:30 year-round.
  function normalize(rows,remote) {
    const ids=new Set(), items=[];
    for(const row of rows) {
      if(!row || row.published===false || row.status==='draft' || typeof row.id!=='string' || !(remote?/^s-[a-z0-9-]{8,46}$/:/^[a-z0-9-]+$/).test(row.id) || ids.has(row.id)) continue;
      const s={id:row.id};
      for(const field of 'type title speaker role affiliation bio abstract venue date start end registration profile paper slides code video'.split(' ')) {
        s[field]=typeof row[field]==='string'?row[field].trim():'';
      }
      if(!s.title && !s.speaker) continue;
      ids.add(s.id);
      s.type=s.type||'Guest talk';
      const fields=profileFields(s.profile);
      s.social=profileLinks(fields);
      s.rating=sessionRating(fields.sessionRating);
      s.profile=s.social.profile||'';
      s.film=parseVideo(s.video);
      s.photo=remote?inlineImage(row.photo):imageURL(row.photo);
      s.poster=remote?row.poster===true:imageURL(row.poster);
      s.v=Number.isSafeInteger(row.v)?row.v:0;
      const validDay=/^\d{4}-\d{2}-\d{2}$/.test(s.date) && !isNaN(Date.parse(s.date)) && new Date(s.date).toISOString().slice(0,10)===s.date;
      const stamp=t=>validDay && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t) ? Date.parse(s.date+'T'+t+':00+03:30') : NaN;
      s.begins=stamp(s.start);
      s.ends=stamp(s.end);
      if(!validDay) s.date='';
      if(!Number.isFinite(s.begins)) s.begins=stamp('00:00');
      if(!Number.isFinite(s.ends) || s.ends<=s.begins) s.ends=stamp('00:00')+86400000;
      s.manual=remote?'':row.status;
      s.registration=web(s.registration);
      if(remote && !s.registration.startsWith('https://docs.google.com/forms/')) s.registration='';
      items.push(s);
    }
    return items;
  }
  const register=s=>s.status==='upcoming' && !(Date.now()>=s.begins) && s.registration;
  function signup(s,outline=false) {
    const link=action('Pre-register',s.registration,'check',outline?'btn outline':'btn');
    link.classList.add('signup');
    link.dataset.session=s.id;
    link.addEventListener('click',e=>{ if(!register(s)){e.preventDefault();link.remove()} });
    return link;
  }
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
  async function poster(s) {
    const panel=el('div','poster-view'), status=el('p','poster-status','Loading poster…');
    status.setAttribute('role','status');
    panel.append(status);
    openViewer('Session poster','poster',panel);
    try {
      let src=s.poster;
      if(src===true) {
        const asset=await request('?asset='+encodeURIComponent(s.id)+'&v='+s.v);
        src=inlineImage(asset.poster);
      }
      if(!src) throw Error('Poster unavailable');
      const img=picture(src,'Session poster · '+getTitle(s));
      await img.decode();
      if(!viewer.open || !panel.isConnected) return;
      s.poster=src;
      const controls=el('div','details-links');
      const dl=action('Download poster',src,'poster','btn');
      const ext=src.match(/^data:image\/(jpeg|png|webp);/i)?.[1] || src.split('?')[0].match(/\.(png|jpe?g|webp|avif)$/i)?.[1] || 'jpg';
      dl.download=s.id+'-poster.'+(ext==='jpeg'?'jpg':ext);
      dl.removeAttribute('target');
      controls.append(dl);
      if(register(s)) controls.append(signup(s,true));
      panel.replaceChildren(img,controls);
    } catch {
      if(!viewer.open || !panel.isConnected) return;
      status.textContent='Couldn’t load the poster.';
      status.append(action('Retry',()=>poster(s)));
    }
  }
  function resLinks(s, mode='talk') {
    const controls=el('div','details-links');
    if (mode!=='detail' && mode!=='film') {
      const label=mode==='talk' && !s.title && !s.abstract && s.speaker ? 'Speaker profile' : 'Session details';
      controls.append(action(label,()=>details(s),'person'));
    }
    if (s.poster && mode!=='film') controls.append(action('View poster',()=>poster(s),'poster'));
    if (mode!=='talk' && mode!=='past') {
      if(mode==='film' && Object.keys(s.social).length)controls.append(socialRow(s));
      for(const [field,name,ico] of [['paper','Paper','book'],['slides','Slides','poster'],['code','Code','code']])
        if(web(s[field])) controls.append(action(name,web(s[field]),ico));
      if (mode==='film') controls.append(action(s.film.kind==='youtube'?'Watch on YouTube':'Open video',s.film.watch,'play'));
    }
    return controls;
  }
  function details(s,focusRating=false) {
    const body=el('div','dialog-copy'), intro=el('div','bio'), text=el('div');
    if (s.photo) intro.append(picture(s.photo,s.speaker));
    if (s.speaker) text.append(el('h3','',s.speaker));
    if (s.affiliation) text.append(el('strong','',s.affiliation));
    intro.append(text);
    if (s.speaker) body.append(intro);
    if(Object.keys(s.social).length)body.append(socialRow(s));
    if (s.bio||s.role) body.append(el('p','',s.bio||s.role));
    if (s.abstract) body.append(el('p','',s.abstract));
    if (dateInfo(s)) body.append(meta('calendar',dateInfo(s)));
    if (s.venue) body.append(meta('pin',s.venue));
    const panel=appendRating(body,s,true);
    body.append(resLinks(s,'detail'));
    if(s.status==='past' && s.film) body.append(action('Play recording',()=>play(s),'play','btn'));
    if(register(s)) body.append(signup(s));
    openViewer(s.title || (s.speaker ? 'Speaker profile' : s.type),'detail',body);
    if(focusRating && panel){
      // Jump past long abstracts without scrolling the page behind the dialog.
      panel.focus({preventScroll:true});
      viewer.scrollTop=Math.max(0,panel.offsetTop-viewer.querySelector('.dialog-top').offsetHeight-16);
    }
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
    appendRating(box,s,true);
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
    if(register(s)){
      attend.append(el('p','','Use the club’s form to register for this session.'));
      attend.append(signup(s));
    } else if(s.status==='live') attend.append(el('p','','In progress · Registration closed'));
    else attend.append(action('Get updates','https://t.me/IE_Jornal_Club','telegram','btn'));
    article.append(photo,info,attend);next.append(article);
  }
  const schedule=el('section','wrap block'), link=el('a','','Sessions');
  const heading=el('div','heading'), title=el('h2','', 'Sessions');
  schedule.id='sessions';
  title.id='session-title';
  schedule.setAttribute('aria-labelledby',title.id);
  next.id='next';
  heading.append(title,el('i'));
  schedule.append(heading,next);
  link.href='#sessions';
  let anchors=[...nav.children];
  function markSection() {
    const windowBottom = Math.round(window.scrollY + window.innerHeight);
    let at = 0;
    anchors.forEach((a,i)=>{ if($(a.hash.slice(1)).getBoundingClientRect().top<=Math.min(190,window.innerHeight/3))at=i; });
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
    appendRating(copy,s);
    if(s.film)copy.append(action('Watch recording',()=>play(s),'play'));
    copy.append(resLinks(s,'past'));
    item.append(visual,copy);
    return item;
  }
  const tags=document.querySelector('.types'), query=$('query');
  let filter='All';
  function archive(past) {
    $('first-film').hidden=!!past.length;
    $('library').hidden=!past.length;
    $('archive-title').textContent=past.every(s=>s.film)?'Session recordings':'Session archive';
    tags.replaceChildren();
    $('results').replaceChildren();
    if(!past.length) return;
    const categories=['All', ...new Set(past.map(s=>s.type))];
    if(past.some(s=>s.film)&&past.some(s=>!s.film))categories.push('With video');
    if(!categories.includes(filter)) filter='All';
    if(past.length<2) query.value='';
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
  function render() {
    clearTimeout(boundaryTimer);
    const now=Date.now();
    nextBoundary=Infinity;
    for(const s of sessions) {
      s.status=s.manual || (s.ends<=now?'past':s.begins<=now?'live':'upcoming');
      for(const time of [s.begins,s.ends]) if(time>now && time<nextBoundary) nextBoundary=time;
    }
    if(isFinite(nextBoundary)) boundaryTimer=setTimeout(render, Math.min(2147483647,nextBoundary-now+50));
    // Remove expired links in a details or poster dialog that is already open.
    for(const a of content.querySelectorAll('.signup')) {
      if(!sessions.some(s=>s.id===a.dataset.session && register(s))) a.remove();
    }
    const upcoming=sessions.filter(s=>s.status!=='past').sort((a,b)=>(a.begins||Infinity)-(b.begins||Infinity));
    const past=sessions.filter(s=>s.status==='past').sort((a,b)=>(b.begins||0)-(a.begins||0));
    next.replaceChildren();
    if(upcoming.length) {
      if(!schedule.isConnected) {
        $('about').before(schedule);
        nav.firstElementChild.after(link);
      }
      upcoming.forEach(renderTalk);
    } else {
      link.remove(); schedule.remove();
    }
    anchors=[...nav.children];
    archive(past);
    renderGuests();
    markSection();
  }
  function followHash() {
    const match=location.hash.match(/^#(session|poster)-([a-z0-9-]+)$/);
    if(!match) {
      if(location.hash==='#sessions') $('sessions')?.scrollIntoView();
      return;
    }
    const s=sessions.find(item=>item.id===match[2]);
    if(!s) return;
    if(s.status==='past' && !$('session-'+s.id)) $('clear').click();
    $('session-'+s.id)?.scrollIntoView();
    if(match[1]==='poster' && s.poster) poster(s);
  }
  const notice=$('sync-status'), retry=$('retry-sync');
  let loaded=false, lastFetch=0, revision;
  async function sync(background=false) {
    if(retry.disabled) return;
    retry.disabled=true;
    lastFetch=Date.now();
    try {
      const data=await request();
      if(data?.schema!==1 || !Array.isArray(data.sessions)) throw Error('Invalid feed');
      if(loaded && notice.hidden && revision && data.updated===revision)return;
      const items=normalize(data.sessions,true);
      if(data.sessions.length && !items.length) throw Error('Invalid sessions');
      sessions=items;
      revision=data.updated;
      notice.hidden=true;
    } catch {
      notice.hidden=false;
      if(loaded) return;
      sessions=normalize(Array.isArray(window.IE_SESSIONS)?window.IE_SESSIONS:[],false);
    } finally {retry.disabled=false}
    loaded=true;
    render();
    if(background===true)return;
    if(['#guests','#founder','#recordings','#about','#contact'].includes(location.hash))$(location.hash.slice(1))?.scrollIntoView();
    else followHash();
  }
  retry.onclick=()=>sync();
  function refreshIfDue(){
    if(!document.hidden && !viewer.open && Date.now()-lastFetch>=300000 &&
       !document.activeElement?.closest?.('#filters, #guest-grid, #recordings, #sessions')) sync(true);
  }
  window.setInterval?.(refreshIfDue,60000);
  document.addEventListener('visibilitychange',refreshIfDue);
  window.addEventListener('hashchange',followHash);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()>=nextBoundary) render()});
  markSection();
  sync();
})();
