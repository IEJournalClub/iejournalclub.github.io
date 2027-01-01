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
  // The public feed carries either a single URL or a serialized list from Studio.
  function paperLinks(value) {
    if(!value)return [];
    let rows=[{url:value}];
    if(value.startsWith('[')){
      try{rows=JSON.parse(value)}catch{return []}
    }
    const seen=new Set(), papers=[];
    for(const row of rows){
      const raw=row?.url;
      if(typeof raw!=='string'||raw.length>1500||!/^https:\/\/[^\s<>"\\]+$/i.test(raw))continue;
      const url=web(raw);
      if(!url||seen.has(url))continue;
      let decoded;
      try{decoded=decodeURIComponent(url)}catch{continue}
      if(/\b(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com|script\.google\.com)\b|docs\.google\.com\/[^\s]*\/edit\b/i.test(decoded))continue;
      seen.add(url);
      const title=typeof row.title==='string'?row.title.trim():'';
      const {hostname,pathname}=new URL(url);
      const id=/^(?:www\.)?arxiv\.org$/.test(hostname) && pathname.match(/^\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?\/?$/)?.[1];
      papers.push({url,title,source:id?'arXiv · '+id:hostname.replace(/^www\./,'')});
    }
    return papers;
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
  const sessionId=document.documentElement.dataset.session;
  const page=$('session-page');
  const sessionURL=(id,hash='')=>'?session='+encodeURIComponent(id)+hash;
  const legacyLink=()=>location.hash.match(/^#(session|poster)-([a-z0-9-]+)$/);
  const legacyURL=match=>sessionURL(match[2],match[1]==='poster'?'#poster':'');
  const standalone=sessionId!==undefined;
  if(standalone) {
    const legacy=legacyLink();
    if(legacy && location.protocol!=='file:')history.replaceState(null,'',legacyURL(legacy));
    document.title='Session · IE Journal Club';
    // A link to a club section should leave this event, even on a local preview.
    for(const a of document.querySelectorAll('#masthead a[href^="#"]')){
      a.href=location.pathname+a.hash;
      a.removeAttribute('aria-current');
    }
    page.before($('sync-status'));
  }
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
  // Only these three public Studio fields belong in the speaker's academic history.
  function educationRows(data) {
    const rows=[];
    for(const [key,label,symbol] of [['phd','PhD','graduation'],['msc','MSc','diploma'],['bsc','BSc','campus']]){
      const value=data?.[key];
      if(typeof value!=='string'||value.length>180||!value.trim()||/[\r\n]/.test(value))continue;
      const raw=value.trim();
      // Studio accepts free text. Only split the common "subject, institution" format.
      const parts=raw.match(/^([^,،|]+?)\s*[,،|]\s*(\S.*)$/u);
      const subject=(parts?.[1]||raw).replace(/\bEng\.$/,'Engineering');
      rows.push({label,symbol,subject,institution:parts?.[2]||''});
    }
    return rows;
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
    const rating=link?action('',sessionURL(s.id,'#rating'),null,'session-rating'):el('div','session-rating');
    const label=el('span','rating-label'), value=el('span','rating-score');
    let summary=title+': '+score+' out of 10 based on '+responses;
    if(link){
      summary+='. View breakdown for '+getTitle(s);
    }else rating.setAttribute('role','img');
    rating.setAttribute('aria-label',summary);
    label.append(el('strong','',title),el('small','',responses));
    value.append(el('span','rating-star','★'),score,el('small','',' / 10'));
    rating.append(label,value);
    if(link)rating.append(el('span','rating-more','View breakdown →'));
    if(!criteria || !expanded){parent.append(rating);return}
    const panel=el('div','rating-panel'), list=el('ul','rating-breakdown');
    panel.id='rating';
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
  function guestCard(person){
    const card=el('article','guest-card');
    const latest=person.talks[0];
    const button=action('',sessionURL(latest.id),null,'guest-name');
    button.setAttribute('aria-label',person.speaker+' · '+getTitle(latest));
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
    if(person.talks.length>1){
      for(const talk of person.talks) {
        const row=action(getTitle(talk),sessionURL(talk.id),null,'guest-talk');
        row.append(el('small','',dateInfo(talk,false)));
        card.append(row);
      }
    }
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
  const publicFields='type title speaker role affiliation bio abstract venue date start end registration profile paper slides code video'.split(' ');
  function normalize(rows,remote,accepted) {
    const ids=new Set(), items=[];
    for(const row of rows) {
      if(!row || row.published===false || row.status==='draft' || typeof row.id!=='string' || !(remote?/^s-[a-z0-9-]{8,46}$/:/^[a-z0-9-]+$/).test(row.id) || ids.has(row.id)) continue;
      const s={id:row.id};
      for(const field of publicFields) {
        s[field]=typeof row[field]==='string'?row[field].trim():'';
      }
      if(!s.title && !s.speaker) continue;
      ids.add(s.id);
      s.type=s.type||'Guest talk';
      const fields=profileFields(s.profile);
      s.education=educationRows(fields.education);
      // Language belongs to the session, even when the speaker returns.
      s.language=typeof fields.language==='string' && fields.language.length<=32 &&
        !/[\r\n]/.test(fields.language) ? fields.language.trim() : '';
      s.social=profileLinks(fields);
      s.rating=sessionRating(fields.sessionRating);
      s.profile=s.social.profile||'';
      s.papers=paperLinks(s.paper);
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
      s.manual=remote?'':row.status||'';
      s.registration=web(s.registration);
      if(remote && !s.registration.startsWith('https://docs.google.com/forms/')) s.registration='';
      items.push(s);
      accepted?.push(row);
    }
    return items;
  }
  const register=s=>s.status==='upcoming' && !(Date.now()>=s.begins) && s.registration;
  function signup(s) {
    const link=action('Free Registration',s.registration,'check','btn');
    link.classList.add('signup');
    link.dataset.session=s.id;
    link.addEventListener('click',e=>{ if(!register(s)){e.preventDefault();link.remove()} });
    return link;
  }
  const types = {'Guest talk':'mic','Workshop':'code','Paper discussion':'book'};
  const meta = (ico,text,cls='meta')=>{const p=el('p',cls);p.append(icon(ico),el('span','',text));return p};
  function venueLine(value,cls='meta'){
    const url=web(value) || (/^http:\/\/class\d+\.cafetadris\.com\/p\d+$/i.test(value)?value:'');
    if(!url)return meta('pin',value,cls);
    const p=el('p',cls);
    p.append(icon('pin'),action(value,url,null,'venue-link'));
    return p;
  }
  const getTitle = s => s.title || (s.speaker ? s.type+' with '+s.speaker : s.type);
  function dateInfo(s, time=true){
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) return '';
    const d = new Date(s.date+'T12:00:00Z');
    if (Number.isNaN(d.getTime())) return '';
    const date=d.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Tehran'});
    return time && s.start ? date+' · '+s.start+(s.end?'–'+s.end:'')+' (Tehran)' : date;
  }
  function speakerLine(s,withAffiliation=false){
    const line=el('p');
    if(s.title && s.speaker)line.append(el('strong','speaker-name',s.speaker));
    if(withAffiliation && s.affiliation){
      if(line.firstElementChild)line.append(' · ');
      line.append(s.affiliation);
    }
    return line;
  }
  function cardTitle(s,cls=''){
    const h=el('h3',cls);
    h.append(action(s.title||s.speaker,sessionURL(s.id),null,'session-link'));
    return h;
  }
  function resLinks(s) {
    const controls=el('div','details-links');
    controls.append(action('Session details',sessionURL(s.id),'person'));
    if(s.poster)controls.append(action('View poster',sessionURL(s.id,'#poster'),'poster'));
    return controls;
  }
  async function loadPoster(s,panel,full) {
    const status=el('p','poster-status','Loading poster…');
    status.setAttribute('role','status');
    panel.replaceChildren(status);
    try {
      let src=s.poster;
      const alt='Session poster · '+getTitle(s);
      let img;
      if(src && src!==true){
        img=picture(src,alt);
        try {await img.decode()} catch {
          if(!s.v || src!==assets.get(s.id)?.poster)throw Error('Poster unavailable');
          img=null;
        }
      }
      if(!img){
        const asset=await request('?asset='+encodeURIComponent(s.id)+'&v='+s.v);
        src=inlineImage(asset.poster);
        if(!src)throw Error('Poster unavailable');
        img=picture(src,alt);
        await img.decode();
      }
      if(!panel.isConnected)return;
      s.poster=src;
      const controls=el('div','details-links');
      const dl=action('Download poster',src,'download',full?'btn':'link');
      const ext=src.match(/^data:image\/(jpeg|png|webp);/i)?.[1] || src.split('?')[0].match(/\.(png|jpe?g|webp|avif)$/i)?.[1] || 'jpg';
      dl.download=s.id+'-poster.'+(ext==='jpeg'?'jpg':ext);
      dl.removeAttribute('target');
      if(full){
        controls.append(dl);
        panel.replaceChildren(img,controls);
      }else{
        const url=sessionURL(s.id,'#poster');
        const preview=action('',url,null,'poster-preview');
        preview.append(img);
        controls.append(action('View poster',url,'poster'),dl);
        panel.replaceChildren(preview,controls);
      }
    } catch {
      status.textContent='Couldn’t load the poster.';
      status.append(action('Retry',()=>loadPoster(s,panel,full)));
    }
  }
  function posterPage(s) {
    const box=el('div','wrap poster-view'), bar=el('div','poster-bar'), panel=el('div');
    const heading=el('h1','',getTitle(s));
    const details=el('a','link','Session details →');
    details.href=sessionURL(s.id);
    bar.append(heading,details);
    if(register(s))bar.append(signup(s));
    box.append(bar,panel);
    page.replaceChildren(box);
    loadPoster(s,panel,true);
  }
  function recording(s) {
    const yt=s.film.kind==='youtube';
    const section=el('section','recording'), player=el(yt?'iframe':'video');
    player.title=getTitle(s);
    if(yt){
      player.allow='encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen=true;
      player.loading='lazy';
      player.referrerPolicy='strict-origin-when-cross-origin';
      const src=new URL(s.film.src);
      src.searchParams.delete('autoplay');
      player.src=src.href;
    }else{
      player.controls=true; player.playsInline=true;player.preload='metadata';
      player.src=s.film.src;
    }
    section.append(player,action(yt?'Watch on YouTube':'Open video',s.film.watch,'play'));
    return section;
  }
  function sessionLabel(s){
    const type=meta(types[s.type]||'mic',s.type,'type');
    if(!s.language)return type;
    const group=el('div','session-label');
    const badge=el('span','session-language');
    const lang=el('strong','',s.language);
    lang.dir='auto';
    badge.append(icon('website'),'Language',lang);
    group.append(type,badge);
    return group;
  }
  function eventHeader(s){
    const cover=el('header','cover session-cover'), intro=el('div','wrap session-intro');
    const info=el('div','session-intro-text');
    info.append(sessionLabel(s),el('h1','',getTitle(s)));
    if(s.speaker) info.append(meta('person',s.speaker,'meta speaker-name'));
    if(s.role || s.affiliation){
      const line=el('p','session-affiliation',s.role);
      if(s.role && s.affiliation){
        if(s.role.length>54)line.classList.add('long-role');
        else line.append(' · ');
      }
      if(s.affiliation)line.append(el('strong','',s.affiliation));
      info.append(line);
    }
    if(Object.keys(s.social).length)info.append(socialRow(s));
    intro.append(info);
    if(s.photo){
      const img=picture(s.photo,s.speaker);
      img.onerror=()=>img.remove();
      intro.append(img);
    }
    cover.append(intro);
    return cover;
  }
  function eventSchedule(s){
    const strip=el('div','session-strip'), row=el('div','wrap session-time');
    row.append(meta('calendar',dateInfo(s,false)||'Date to be announced'));
    if(s.start)row.append(meta('clock',s.start+(s.end?'–'+s.end:'')+' (Tehran)'));
    if(s.venue)row.append(venueLine(s.venue));
    if(register(s))row.append(signup(s));
    else if(s.status==='live')row.append(el('strong','','In progress · Registration closed'));
    else if(s.status==='upcoming')row.append(action('Get updates','https://t.me/IE_Jornal_Club','telegram','btn'));
    strip.append(row);
    return strip;
  }
  function sectionTitle(label,symbol){
    const title=el('h2','reading-title');
    title.append(icon(symbol),label);
    return title;
  }
  function educationCard(rows){
    const box=el('section','education'), list=el('ol','degree-list');
    const heading=el('h2','reading-title','Education');
    heading.id='education-title';
    box.setAttribute('aria-labelledby',heading.id);
    for(const {label,symbol,subject,institution} of rows){
      const entry=el('li'), mark=el('span','degree-mark'), detail=el('div');
      const name=el('strong','degree-title'), major=el('span','',subject);
      major.dir='auto';
      mark.append(icon(symbol));
      name.append(el('span','degree-level',label),' ',major);
      detail.append(name);
      if(institution){
        const school=el('span','degree-school',institution);
        school.dir='auto';
        detail.append(school);
      }
      entry.append(mark,detail);
      list.append(entry);
    }
    box.append(heading,list);
    return box;
  }
  function prose(label,symbol,text,paperCount=0){
    const section=el('section','session-reading'), heading=el('div','reading-head');
    heading.append(sectionTitle(label,symbol));
    if(paperCount){
      const jump=el('a','jump-papers',paperCount===1?'Paper':paperCount+' papers');
      jump.href='#papers';
      jump.append(icon('down'));
      heading.append(jump);
    }
    section.append(heading);
    const paragraphs=text.split(/\r?\n(?:[ \t]*\r?\n)+/);
    for(const paragraph of paragraphs){
      if(symbol==='person'){
        const lines=paragraph.split(/\r?\n/);
        if(lines.length>1 && lines.every(line=>/^\s*[-•]\s+\S/.test(line))){
          const list=el('ul','session-prose speaker-topics');
          list.dir='auto';
          for(const line of lines)list.append(el('li','',line.replace(/^\s*[-•]\s+/,'')));
          section.append(list);
          continue;
        }
      }
      const p=el('p','session-prose',paragraph);
      p.dir='auto';
      section.append(p);
    }
    return section;
  }
  function paperList(papers){
    const section=el('section','session-papers'), list=el('ol','paper-list');
    section.id='papers';
    section.tabIndex=-1;
    const heading=sectionTitle(papers.length===1?'Related paper':'Related papers','book');
    heading.id='papers-title';
    section.setAttribute('aria-labelledby',heading.id);
    for(const {url,title,source} of papers){
      const item=el('li'), link=action('',url,null,'paper-link');
      const name=el('strong','paper-title',title||source);
      name.dir='auto';
      if(title)link.append(el('span','paper-source',source));
      link.append(name,icon('external'));
      item.append(link);
      list.append(item);
    }
    section.append(heading,list);
    return section;
  }
  function eventBody(s){
    const body=el('div','wrap session-body'), copy=el('div','session-copy');
    const sidebar=el('aside','session-materials');
    const simplePaper=s.papers.length===1&&!s.papers[0].title&&!s.papers[0].source.startsWith('arXiv · ');
    const listed=!simplePaper&&s.papers.length;
    // Keep the speaker and education together in reading order on small screens.
    if(s.bio && s.education.length){
      const intro=el('div','speaker-overview');
      intro.append(prose('About the speaker','person',s.bio),educationCard(s.education));
      body.append(intro);
    }else if(s.bio)copy.append(prose('About the speaker','person',s.bio));
    else if(s.education.length)copy.append(educationCard(s.education));
    if(s.status==='past' && s.film)copy.append(recording(s));
    if(s.abstract)copy.append(prose('Abstract','abstract',s.abstract,listed));
    const links=el('div','details-links');
    if(simplePaper)links.append(action('Paper',s.papers[0].url,'book'));
    for(const [field,name,ico] of [['slides','Slides','poster'],['code','Code','code']]){
      const url=web(s[field]);
      if(url)links.append(action(name,url,ico));
    }
    if(links.childElementCount)copy.append(links);
    if(listed)copy.append(paperList(s.papers));
    appendRating(copy,s,true);
    const permalink=el('a','session-url');
    permalink.href=new URL(sessionURL(s.id),'https://iejournalclub.github.io/').href;
    permalink.append(icon('website'),el('span','',permalink.href));
    copy.append(permalink);
    body.append(copy);
    if(s.poster){
      const poster=el('div','session-poster');
      sidebar.append(poster);
      loadPoster(s,poster,false);
    }
    if(sidebar.children.length)body.append(sidebar);
    return body;
  }
  let renderedSession, renderedStatus, showingPoster;
  function renderEvent(){
    const s=sessions.find(item=>item.id===sessionId);
    const full=Boolean(s?.poster && (location.hash==='#poster'||location.hash.startsWith('#poster-')));
    if(!s){
      renderedSession=null;
      const box=el('div','wrap page-status');
      const home=el('a','link','Return to IE Journal Club');
      home.href=location.pathname;
      const title=notice.hidden?'Session not found':'Session unavailable';
      document.title=title+' · IE Journal Club';
      box.append(el('h1','',title),home);
      page.replaceChildren(box);
      return;
    }
    if(renderedSession===s && renderedStatus===s.status && showingPoster===full)return;
    const firstVisit=!renderedSession;
    renderedSession=s;
    renderedStatus=s.status;
    showingPoster=full;
    document.title=(full?'Poster · ':'')+getTitle(s)+' · IE Journal Club';
    if(full)posterPage(s);
    else page.replaceChildren(eventHeader(s),eventSchedule(s),eventBody(s));
    if(firstVisit)focusSection();
  }
  function focusSection(){
    if(!['#rating','#papers'].includes(location.hash))return;
    const panel=$(location.hash.slice(1));
    panel?.focus({preventScroll:true});
    panel?.scrollIntoView({behavior:'instant'});
  }
  function renderTalk(s){
    const article=el('article','talk'), photo=el('div','portrait'), info=el('div','speaker'), attend=el('div','attend');
    article.id='session-'+s.id;
    function initials(){photo.replaceChildren(el('span','avatar',(s.speaker||'IE Club').split(' ').slice(0,2).map(n=>n[0]).join('')),el('i'))}
    if(s.photo){const img=picture(s.photo,s.speaker);img.onerror=initials;photo.append(img,el('i'))}else initials();
    const title=s.title||s.speaker;
    info.append(sessionLabel(s),cardTitle(s,title.length>25?'long':''));
    if(s.title && s.speaker)info.append(speakerLine(s));
    if(s.role)info.append(el('p','speaker-role',s.role));
    if(s.affiliation){const a=el('p');a.append(el('strong','',s.affiliation));info.append(a)}
    info.append(resLinks(s));
    const when=dateInfo(s);
    attend.append(meta('calendar',when||'Date to be announced','meta when'));
    if(s.venue)attend.append(venueLine(s.venue,'meta when'));
    if(register(s)){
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
  link.href=standalone?location.pathname+'#sessions':'#sessions';
  let anchors=[...nav.children];
  function markSection() {
    if(standalone)return;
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
    const visual=el('div','card-media');
    if(s.film?.poster){
      const cover=picture(s.film.poster);
      cover.loading='lazy';cover.onerror=()=>cover.remove();visual.append(cover);
    }
    if(s.film){
      const play=action('',s.film.watch,'play','card-play');
      play.setAttribute('aria-label','Watch recording · '+getTitle(s));
      visual.append(play);
    }else visual.append(icon('book'));
    const copy=el('div','card-text');
    copy.append(el('p','type',[s.type,s.language,dateInfo(s,false)].filter(Boolean).join(' · ')),cardTitle(s));
    if((s.title && s.speaker)||s.affiliation)copy.append(speakerLine(s,true));
    appendRating(copy,s);
    if(s.film)copy.append(action('Watch recording',s.film.watch,'play'));
    copy.append(resLinks(s));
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
        &&[s.title,s.speaker,s.type,s.affiliation,s.abstract,...s.papers.map(p=>p.title),dateInfo(s,false)].join(' ').toLowerCase().includes(term));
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
    if(standalone){
      if(sessions.some(s=>s.status!=='past'))nav.firstElementChild.after(link);
      else link.remove();
      renderEvent();
      return;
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
    const legacy=legacyLink();
    if(legacy){location.replace(legacyURL(legacy));return}
    if(standalone){
      if(loaded && (location.hash==='#poster' || showingPoster))renderEvent();
      focusSection();
      return;
    }
    if(location.hash==='#founder'){location.replace('#host');return}
    if(location.hash==='#sessions') $('sessions')?.scrollIntoView();
  }
  const notice=$('sync-status'), retry=$('retry-sync');
  // Render without a Google round trip. Even an empty live feed supersedes the build.
  const bundled=normalize(Array.isArray(window.IE_SESSIONS)?window.IE_SESSIONS:[],false);
  const assets=new Map(bundled.filter(s=>s.v>0).map(s=>[s.id,s]));
  // Never paint a feed from a previous website release over a newer snapshot.
  const build=document.querySelector('script[src^="sessions.js?"]')?.getAttribute?.('src') || '';
  const cacheKey='iejc.public.v2';
  let loaded=false, lastFetch=0, signature, revision=0;
  function publicFeed(data){
    if(data?.schema!==1 || !Array.isArray(data.sessions))throw Error('Invalid feed');
    const rows=[], items=normalize(data.sessions,true,rows);
    if(data.sessions.length && !items.length)throw Error('Invalid sessions');
    for(const s of items){
      const local=assets.get(s.id);
      if(!local || local.v!==s.v)continue;
      if(s.photo && local.photo)s.photo=local.photo;
      if(s.poster && local.poster)s.poster=local.poster;
    }
    return {items,rows,updated:Date.parse(data.updated)||0};
  }
  function saveFeed({rows,updated}){
    try {
      const sessions=rows.map(row=>{
        const entry={id:row.id,v:row.v,poster:row.poster===true,photo:inlineImage(row.photo)};
        for(const field of publicFields)if(typeof row[field]==='string')entry[field]=row[field];
        return entry;
      });
      const json=JSON.stringify({schema:1,build,checked:Date.now(),updated:updated?new Date(updated).toISOString():'',sessions});
      if(json.length<=2500000)window.localStorage.setItem(cacheKey,json);
      else window.localStorage.removeItem(cacheKey);
    } catch {} // Storage is optional in private or quota-limited browsers.
  }
  function savedFeed(){
    try {
      const data=JSON.parse(window.localStorage.getItem(cacheKey));
      const age=Date.now()-data?.checked;
      if(data?.build===build && age>=0 && age<86400000)return publicFeed(data);
    } catch {}
  }
  // Count one visible document, never a feed refresh, anchor change or timer.
  // No account, URL, referrer, cookies, persistent identifier or form data.
  function countVisiblePage(key) {
    if (location.origin !== 'https://iejournalclub.github.io' || window.top !== window.self ||
        (key !== 'home' && !/^s-[a-z0-9-]{8,46}$/.test(key))) return;
    function count(){
      if(document.visibilityState!=='visible')return;
      document.removeEventListener('visibilitychange',count);
      void fetch('https://script.google.com/macros/s/AKfycbzTABaoDVNOyw_zrdDVQMbP6YMKA9ycGei7uClLyu6iDzC_sVuDvzxMZrreR9CHeu_i/exec',{
        method:'POST',body:key,mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'manual',keepalive:true
      }).catch(()=>{});
    }
    document.addEventListener('visibilitychange',count);
    count();
  }
  let viewBooked=false;
  function countOnce(){
    if(viewBooked||(standalone&&!renderedSession))return;
    viewBooked=true;
    countVisiblePage(standalone?sessionId:'home');
  }
  function present(items){
    // Compare before render adds time-dependent status or resolves poster URLs.
    const key=JSON.stringify(items);
    if(loaded && key===signature && (!standalone || renderedSession))return;
    const first=!loaded;
    signature=key;
    sessions=items;
    loaded=true;
    render();
    countOnce();
    if(standalone || !first)return;
    if(['#guests','#host','#recordings','#about','#contact'].includes(location.hash))$(location.hash.slice(1))?.scrollIntoView();
    else followHash();
  }
  async function sync(){
    if(retry.disabled)return;
    retry.disabled=true;
    lastFetch=Date.now();
    let current;
    try {
      current=publicFeed(await request());
      if(current.updated && current.updated<revision)throw Error('Outdated feed');
      revision=current.updated;
      notice.hidden=true;
      saveFeed(current);
    } catch {
      notice.hidden=false;
    } finally {retry.disabled=false}
    if(current && notice.hidden)present(current.items);
    else if(!loaded)present([]);
  }
  retry.onclick=()=>sync();
  function refreshIfDue(){
    const video=page.querySelector('video');
    if(!document.hidden && (!video || video.paused) && Date.now()-lastFetch>=300000 &&
       !document.activeElement?.closest?.('#filters, #guest-grid, #recordings, #sessions, .recording')) sync();
  }
  window.setInterval?.(refreshIfDue,60000);
  document.addEventListener('visibilitychange',refreshIfDue);
  window.addEventListener('hashchange',followHash);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()>=nextBoundary) render()});
  markSection();
  const saved=savedFeed();
  const initial=saved?.items ?? bundled;
  revision=saved?.updated || 0;
  // Deep links newer than the snapshot stay in the loading state until verified.
  if((saved || initial.length) && (!standalone || initial.some(s=>s.id===sessionId)))present(initial);
  sync();
})();
