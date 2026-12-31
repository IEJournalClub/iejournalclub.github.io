// node _snapshot.mjs · Node 22+, no credentials, no dependencies.
import {createHash} from 'node:crypto';
import {lstatSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {crc32} from 'node:zlib';

const endpoint = 'https://script.google.com/macros/s/AKfycbzkytKJeDvkJaAPqBjFIL_YNe3ZTWjflpPLMDGBZOkq1vxt5dQXrujMaRXTOBQL9mcN/exec';
const header = `// Public first paint. Studio remains authoritative, including removals.
// Only a matching session ID and revision may reuse an asset from this build.
window.IE_SESSIONS = `;
const generated = /^(?:photo|poster)-s-[a-z0-9-]{8,46}-[1-9]\d{0,15}\.(?:jpg|png|webp)$/;
const limits = {id:48,type:30,title:200,speaker:110,role:130,affiliation:130,venue:160,date:10,start:5,end:5,
  registration:1500,poster:0,abstract:20000,paper:42500,bio:2400,profile:12000,slides:1500,code:1500,video:1500,v:0,photo:0};
const profileKeys = ['profile','scholar','linkedin','github','researchgate','x','orcid','education','language','sessionRating'];
const imageLimit = {photo:380000,poster:1250000};
function check(ok, reason='Invalid public data') {
  if (!ok) throw new Error(reason);
}
function fields(obj, keys) {
  check(obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).every(key=>keys.includes(key)),
    'Unexpected public fields');
}

// Follow only the Apps Script ContentService redirect. No URL from a row is fetched.
async function get(query, timeout) {
  const options = {method:'GET',credentials:'omit',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(timeout)};
  let res = await fetch(endpoint+query,options);
  if ([301,302,303,307,308].includes(res.status)) {
    await res.body?.cancel();
    const url = new URL(res.headers.get('location'));
    check(url.origin==='https://script.googleusercontent.com' && url.pathname==='/macros/echo' && !url.username && !url.password,
      'Unexpected reader redirect');
    res = await fetch(url,options);
  }
  check(res.status===200 && /^application\/json\b/i.test(res.headers.get('content-type')), 'Public reader unavailable');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of res.body) {
    bytes += chunk.byteLength;
    check(bytes <= (query ? 2_000_000 : 32_000_000), 'Response too large');
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
}

function text(value, max) {
  check(typeof value==='string' && value.length<=max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value));
  let decoded = value;
  for(let i=0;i<6 && /%[a-f0-9]{2}/i.test(decoded);i++)
    decoded = decoded.replace(/(?:%[a-f0-9]{2})+/gi,decodeURIComponent);
  const normalized = decoded.normalize('NFKC').replace(/[\s\u200b-\u200f]/g,'').replaceAll('\\','/');
  check(!/meet\.google\.com|zoom\.us|teams\.(?:microsoft|live)\.com|webex\.com|script\.google\.com|docs\.google\.com\/[^?#]*\/edit\b|JC[a-f0-9]{32}|[?&](?:[a-z_]*token|api_?key|secret|password|entry\.\d+)=/i.test(normalized),
    'Non-public link or code');
  return value.trim();
}
function link(value) {
  const raw = text(value,1500);
  check(/^https:\/\/[^\s<>"\\]+$/i.test(raw) && !/%(?![a-f0-9]{2})/i.test(raw));
  const url = new URL(raw);
  check(!url.username && !url.password && /\.[a-z]{2,63}$/.test(url.hostname));
  return raw;
}
function profile(value) {
  if (!value.startsWith('{')) return link(value);
  const data = JSON.parse(value);
  fields(data,profileKeys);
  for(const [key,val] of Object.entries(data)){
    if(key==='language'){
      check(text(val,32) && !/[\r\n]/.test(val),'Invalid session language');
      continue;
    }
    if(key==='education'){
      fields(val,['phd','msc','bsc']);
      for(const degree of Object.values(val)){
        check(text(degree,180) && !/[\r\n]/.test(degree),'Invalid degree');
      }
      continue;
    }
    if(key!=='sessionRating'){link(val);continue}
    fields(val,['count','score','criteria']);
    const valid=n=>Number.isFinite(n) && n>=1 && n<=10 && Number.isInteger(n*10);
    check(Number.isSafeInteger(val.count) && val.count>=3 && valid(val.score));
    if('criteria' in val)check(Array.isArray(val.criteria) && val.criteria.length===5 && val.criteria.every(valid));
  }
  return JSON.stringify(data);
}
function papers(value) {
  if (!value.startsWith('[')) return link(value);
  const seen = new Map();
  for (const paper of JSON.parse(value)) {
    fields(paper,['url','title']);
    const url=link(paper.url), title=text(paper.title??'',500), key=new URL(url).href;
    const existing=seen.get(key);
    if(existing && !title)continue;
    check(!existing?.title || existing.title===title,'Conflicting paper titles');
    seen.set(key,{url,title});
  }
  return JSON.stringify([...seen.values()]);
}

function feed(data) {
  fields(data,['schema','updated','sessions']);
  // Missing storage also returns an empty list, but without an authoritative timestamp.
  check(data.schema===1 && Array.isArray(data.sessions) && typeof data.updated==='string' &&
    new Date(data.updated).toISOString()===data.updated,'Invalid feed schema or revision');
  const unique=new Map();
  for (const raw of data.sessions) {
    fields(raw,Object.keys(limits));
    const row = {};
    for(const [key,max] of Object.entries(limits)){
      if(max && key in raw){
        const value=text(raw[key],max);
        if(value)row[key]=value;
      }else if(!max && raw[key])row[key]=raw[key];
    }
    check(/^s-[a-z0-9-]{8,46}$/.test(row.id) && row.id===raw.id && Number.isSafeInteger(row.v) && row.v>0);
    check(row.title && ['Guest talk','Paper discussion','Workshop'].includes(row.type) && row.venue);
    check(/^20\d\d-\d\d-\d\d$/.test(row.date) && new Date(row.date).toISOString().slice(0,10)===row.date);
    const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
    check(time.test(row.start) && time.test(row.end) && row.start<row.end);
    check(/^https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[\w-]+\/viewform(?:\?[^\s#]*)?$/.test(link(row.registration)));
    check(typeof raw.poster==='boolean' && (!('photo' in raw) || typeof raw.photo==='string'));
    for(const key of ['slides','code','video'])if(row[key])link(row[key]);
    if(row.profile)row.profile=profile(row.profile);
    if(row.paper)row.paper=papers(row.paper);
    check(!unique.has(row.id) || JSON.stringify(unique.get(row.id))===JSON.stringify(row),'Conflicting duplicate session');
    unique.set(row.id,row);
  }
  return [...unique.keys()].sort().map(key=>unique.get(key));
}

// Check file signatures, framing and dimensions before giving any bytes an image extension.
function format(b) {
  const size=(w,h)=>check(w>0 && h>0 && w<=8192 && h<=8192 && w*h<=24_000_000,'Invalid image size');
  if(b.readUInt16BE(0)===0xffd8 && b.readUInt16BE(b.length-2)===0xffd9) {
    let frame=false;
    for(let i=2;i<b.length-4;){
      check(b[i]===255);
      const tag=b[i+1], n=b.readUInt16BE(i+2);
      check(n>=2 && i+2+n<b.length-2);
      if([0xc0,0xc1,0xc2].includes(tag)){size(b.readUInt16BE(i+7),b.readUInt16BE(i+5));frame=true}
      if(tag===0xda && frame)return 'jpg';
      i+=n+2;
    }
  }else if(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'){
    check(b.readUInt32BE(8)===13 && b.toString('ascii',12,16)==='IHDR');
    size(b.readUInt32BE(16),b.readUInt32BE(20));
    let pixels=false;
    for(let i=8;i<b.length;){
      const end=i+8+b.readUInt32BE(i), tag=b.toString('ascii',i+4,i+8);
      check(end+4<=b.length && crc32(b.subarray(i+4,end))===b.readUInt32BE(end));
      if(tag==='IDAT' && end>i+8)pixels=true;
      if(tag==='IEND' && pixels && end+4===b.length && end===i+8)return 'png';
      i=end+4;
    }
  }else if(b.toString('latin1',0,4)==='RIFF' && b.readUInt32LE(4)+8===b.length && b.toString('latin1',8,12)==='WEBP'){
    for(let i=12;i+8<b.length;){
      const n=b.readUInt32LE(i+4), tag=b.toString('latin1',i,i+4), p=i+8;
      check(p+n<=b.length);
      if(tag==='VP8 ' && n>10 && b.readUIntLE(p+3,3)===0x2a019d){
        size(b.readUInt16LE(p+6)&16383,b.readUInt16LE(p+8)&16383);return 'webp';
      }
      if(tag==='VP8L' && n>5 && b[p]===47){
        const dims=b.readUInt32LE(p+1);
        size((dims&16383)+1,((dims>>>14)&16383)+1);return 'webp';
      }
      i=p+n+(n&1);
    }
  }
  throw Error('Invalid image');
}
function decode(raw,kind) {
  check(typeof raw==='string' && raw.length<=imageLimit[kind]);
  const match=/^data:image\/(jpeg|png|webp);base64,([a-z\d+/]+={0,2})$/i.exec(raw);
  check(match,'Invalid image envelope');
  const bytes=Buffer.from(match[2],'base64'), ext=format(bytes);
  check(bytes.toString('base64')===match[2] && ext===match[1].toLowerCase().replace('jpeg','jpg'),'Image mismatch');
  return {bytes,ext};
}

// Prepare every change first. On a failed rename restore the previous files.
function apply(root,changes){
  if(!changes.size)return;
  const tmp=mkdtempSync(join(root,'.snapshot-')),undo=[];
  try{
    for(const [name,data] of changes)if(data)writeFileSync(join(tmp,name),data,{flag:'wx'});
    for(const [name,data] of changes){
      const target=join(root,name), backup=join(tmp,'old-'+name);
      const prior=lstatSync(target,{throwIfNoEntry:false});
      if(prior){check(prior.isFile());renameSync(target,backup)}
      undo.push(()=>prior?renameSync(backup,target):rmSync(target,{force:true}));
      if(data)renameSync(join(tmp,name),target);
    }
  }catch(error){
    for(const restore of undo.reverse())restore();
    throw error;
  }finally{rmSync(tmp,{recursive:true,force:true})}
}

export async function snapshot(root=fileURLToPath(new URL('./',import.meta.url)),timeout=25_000){
  const read=name=>readFileSync(join(root,name));
  const old=new Set(readdirSync(root).filter(name=>generated.test(name)));
  for(const name of ['sessions.js','index.html',...old])check(lstatSync(join(root,name)).isFile(),'Unexpected file type');
  const previous=read('sessions.js').toString(), html=read('index.html').toString();
  const first=await get('',timeout), rows=feed(first), changes=new Map();
  let downloaded=false, total=0;
  for(const row of rows){
    const photo=row.photo??'';
    for(const kind of ['photo','poster']){
      if(!row[kind])continue;
      const prefix=kind+'-'+row.id+'-'+row.v+'.';
      let asset;
      if(kind==='photo')asset=decode(row.photo,kind);
      else{
        const name=['jpg','png','webp'].map(ext=>prefix+ext).find(file=>old.has(file));
        if(name){
          const bytes=read(name), ext=format(bytes);
          check(name===prefix+ext && bytes.length<=imageLimit.poster*0.75);
          asset={bytes,ext};
        }else{
          const payload=await get('?asset='+encodeURIComponent(row.id)+'&v='+row.v,timeout);
          fields(payload,['poster','photo']);
          check(!('photo' in payload) || payload.photo===photo,'Asset changed during download');
          asset=decode(payload.poster,kind);
          downloaded=true;
        }
      }
      const name=prefix+asset.ext;
      check(generated.test(name));
      total+=asset.bytes.length;
      check(total<=128_000_000,'Asset budget exceeded');
      if(!old.delete(name) || !read(name).equals(asset.bytes))changes.set(name,asset.bytes);
      row[kind]=name;
    }
  }
  if(downloaded){
    const last=await get('',timeout);
    check(last.updated===first.updated && JSON.stringify(feed(last))===JSON.stringify(feed(first)),'Feed changed during download');
  }
  const output=header+JSON.stringify(rows,null,2).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029')+';\n';
  const re=/(\bsrc="sessions\.js\?v=)[a-zA-Z0-9._-]+(")/g;
  check([...html.matchAll(re)].length===1,'Missing or ambiguous sessions script');
  if(previous!==output){
    const hash=createHash('sha256').update(output).digest('hex').slice(0,16);
    changes.set('sessions.js',output);
    changes.set('index.html',html.replace(re,(_,start,end)=>start+hash+end));
  }
  for(const name of old)changes.set(name,null);
  apply(root,changes);
  return {sessions:rows.length,changed:changes.size};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const {sessions,changed}=await snapshot();
    console.log(`Snapshot checked (${sessions} public sessions, ${changed} file changes).`);
  }catch(error){
    // Avoid echoing input data, download URLs or response bodies to CI logs.
    console.error('Snapshot not updated.',error.name==='TimeoutError'?'Reader timeout.':'Check the public feed, assets and checkout.');
    process.exitCode=1;
  }
}
