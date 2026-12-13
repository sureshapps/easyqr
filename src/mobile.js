import './mobile.css';
import jsQR from 'jsqr';
import { icon } from '@fortawesome/fontawesome-svg-core';
import { faExpand, faLayerGroup, faClockRotateLeft, faSquarePlus, faGear, faImage, faBolt, faCamera, faQrcode, faFolder, faUser, faCircleInfo, faArrowLeft, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import portrait from './assets/suresh.webp';
import phone from './assets/qr-phone.webp';

const mobile = matchMedia('(max-width: 640px)');
const get = id => document.getElementById(id);
const svg = symbol => icon(symbol).html[0];
const app = document.createElement('div');
app.id = 'phone-app';
document.body.append(app);
const tabs = ['scan','tools','history','create'];
let user, pending, stream, timer, version = 0;
let scans = [];
let language = 'en';
let visited = false;
try {
  language = localStorage.getItem('qr-language') || 'en';
  visited = !!localStorage.getItem('qr-welcome');
} catch {}
const t = (en, ms) => language === 'ms' ? ms : en;
const store = (key, value) => {
  try { localStorage.setItem(key, value); } catch {}
};
const labels = () => [t('Scan','Imbas'),t('Tools','Alat'),t('History','Sejarah'),t('Create','Cipta')];
const button = (id, text, cls='') => `<button id="m-${id}" class="${cls}">${text}</button>`;
const on = (id, fn) => { get('m-'+id).onclick = fn; };
function stop() {
  version++;
  clearTimeout(timer);
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
}
function screen(title, content, active, cls='') {
  stop();
  document.body.dataset.phone = active;
  app.innerHTML = `<div class="m-page ${cls}">
    <div class="m-head"><img src="/easyqr-192.png" alt=""><strong>${title}</strong>
    <button id="m-options" aria-label="${t('Settings','Tetapan')}">${svg(faGear)}</button></div>
    <div class="m-sheet">${content}</div></div>`;
  on('options', () => go('settings'));
  nav(active);
  window.scrollTo(0,0);
}
function nav(active) {
  app.insertAdjacentHTML('beforeend',`<nav aria-label="EasyQR">${labels().map((name,i) =>
    `<button aria-current="${tabs[i]===active?'page':'false'}">${svg([faExpand,faLayerGroup,faClockRotateLeft,faSquarePlus][i])}${name}</button>`).join('')}</nav>`);
  app.querySelectorAll('nav button').forEach((el,i) => el.onclick = () => go(tabs[i]));
}
function go(page) {
  if (page==='create' && user) return create();
  if (location.hash === '#'+page) render();
  else location.hash = page;
}
function workspace() {
  if (!user) return get('account-open').click();
  get('dashboard').querySelector('a[href="#dashboard"]').click();
}
function create(type, value) {
  if (!user) {
    pending = { type, value };
    get('account-open').click();
    return;
  }
  location.hash = 'generator';
  render();
  if (type) {
    document.querySelector(`#generator .type[data-type="${type}"]`).click();
    if (value) {
      const field = document.querySelector('#fields input,#fields textarea');
      field.value = value;
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
  }
}
get('account-dialog').addEventListener('close', () => {
  if (mobile.matches && pending && user) create(pending.type,pending.value);
  pending = null;
});
function welcome(step=0) {
  stop();
  document.body.dataset.phone = 'welcome';
  const headings = [t('Welcome to EasyQR','Selamat datang ke EasyQR'),t('Scan a QR code','Imbas kod QR'),t('Create your own QR code','Cipta kod QR anda')];
  const copy = [t('Scan and create QR codes on your phone. Camera images stay on this device.','Imbas dan cipta kod QR pada telefon anda. Imej kamera kekal pada peranti ini.'),
    t('Aim straight at the code, avoid glare or choose a photo. Check the result before opening any link.','Halakan kamera ke kod, elakkan silau atau pilih foto. Semak pautan sebelum membukanya.'),
    t('Sign in to customize your codes and save them to your library. Scan history is optional.','Log masuk untuk menyesuaikan dan menyimpan kod anda. Sejarah imbasan adalah pilihan.')];
  const art = [
    '<img src="/easyqr-512.png" alt="">',
    `<div class="m-reader">${svg(faQrcode)}<i></i></div>`,
    `<div class="m-phone"><img src="${phone}" alt=""><i></i></div>`,
  ];
  app.innerHTML = `<div class="m-welcome" lang="${language}">
    <div class="m-top">${button('lang',t('Bahasa Melayu','English'))}${button('skip',t('Skip','Langkau'))}</div>
    <div class="m-art" aria-hidden="true">${art[step]}<strong>Easy<b>QR</b></strong></div>
    <svg class="m-wave" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true">
      <path fill="#202189" d="M0 20Q95 25 170 80H0Z"/>
      <path fill="#cc0001" d="M400 0Q359 74 135 80H400Z"/>
      <path fill="#ffcc00" d="M400 36Q370 69 270 80H400Z"/>
    </svg>
    <div class="m-sheet">
      <div class="m-progress" aria-label="${step+1} / 3">${art.map((_,i)=>`<i class="${i===step?'current':''}"></i>`).join('')}</div>
      <h1 tabindex="-1">${headings[step]}</h1><p>${copy[step]}</p>
      <div class="m-actions">
        ${step ? button('back',svg(faArrowLeft)+t('Back','Kembali')) : ''}
        ${button('next',(step===2?t('Start scanning','Mula mengimbas'):t('Next','Seterusnya'))+' '+svg(faArrowRight),'primary')}
      </div>
    </div></div>`;
  if (step) on('back',()=>welcome(step-1));
  const slide = app.querySelector('.m-welcome');
  let start;
  slide.ontouchstart = e => { start = e.touches.length===1 ? e.touches[0] : null; };
  slide.ontouchend = e => {
    if (!start) return;
    const end = e.changedTouches[0];
    const dx = end.clientX-start.clientX;
    if (Math.abs(dx)>Math.max(60,Math.abs(end.clientY-start.clientY)*2)) {
      if (dx>0 && step>0) welcome(step-1);
      if (dx<0 && step<2) welcome(step+1);
    }
    start=null;
  };
  window.scrollTo(0,0);
  const finish = () => { visited=true; store('qr-welcome','1'); go('scan'); };
  on('skip',finish);
  on('next',()=>step===2?finish():welcome(step+1));
  on('lang',()=>{ toggleLanguage(); welcome(step); });
}
function toggleLanguage() {
  language = t('ms','en');
  store('qr-language',language);
}
function result(text) {
  screen(t('Scan result','Hasil imbasan'),`<pre></pre><p role="status"></p>
    ${button('copy',t('Copy','Salin'),'primary')}${button('again',t('Scan again','Imbas lagi'))}`,'scan');
  const pre = app.querySelector('pre');
  pre.textContent = text;
  try {
    const url = new URL(text);
    if (['https:','http:'].includes(url.protocol) && !url.username && !url.password) {
      const link = document.createElement('a');
      link.href = url.href;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      link.textContent = t('Open ','Buka ')+url.hostname;
      pre.after(link);
    }
  } catch {}
  on('copy',async()=>{
    const status = app.querySelector('p');
    try { await navigator.clipboard.writeText(text); status.textContent=t('Copied','Disalin'); }
    catch { status.textContent=t('Select the text to copy it.','Pilih teks untuk menyalin.'); }
  });
  on('again',scanner);
}
let remember = false;
function scanner() {
  screen('EasyQR',`<div class="m-view"><video muted playsinline></video>
    <svg class="m-frame" aria-hidden="true" viewBox="0 0 260 260">
      <path d="M3 42V15Q3 3 15 3H42 M218 3H245Q257 3 257 15V42 M257 218V245Q257 257 245 257H218 M42 257H15Q3 257 3 245V218"/>
    </svg>
    <button id="m-light" aria-label="Flashlight" aria-pressed="false" hidden>${svg(faBolt)}</button></div>
    <div class="m-controls"><h2>${t('Scan a QR code','Imbas kod QR')}</h2>
    <p role="status">${t('Use your camera or select an image.','Gunakan kamera atau pilih imej.')}</p>
    <input type="file" accept="image/*" id="m-file" hidden>
    <div class="m-pair">${button('camera',svg(faCamera)+t(' Camera',' Kamera'),'primary')}${button('photo',svg(faImage)+t(' Gallery',' Galeri'))}</div></div>`,'scan','m-scanner');
  const video = app.querySelector('video');
  const status = app.querySelector('[role=status]');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  function read(source,w,h,max) {
    const scale = Math.min(1,max/Math.max(w,h));
    canvas.width = Math.max(1,Math.round(w*scale));
    canvas.height = Math.max(1,Math.round(h*scale));
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
    const decoded = jsQR(pixels.data,pixels.width,pixels.height);
    if (!decoded) return false;
    if (remember) scans = [decoded.data,...scans].slice(0,50);
    result(decoded.data);
    return true;
  }
  function idle() {
    stop();
    video.srcObject = null;
    get('m-light').hidden = true;
    video.parentElement.classList.remove('live');
    get('m-camera').disabled = false;
    get('m-camera').innerHTML = svg(faCamera)+t(' Camera',' Kamera');
    status.textContent=t('Use your camera or select an image.','Gunakan kamera atau pilih imej.');
  }
  on('camera',async()=>{
    if (stream) return idle();
    idle();
    const token = version;
    get('m-camera').disabled = true;
    status.textContent = t('Allow camera access to scan.','Benarkan akses kamera.');
    try {
      const media = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if (token!==version) return media.getTracks().forEach(track=>track.stop());
      stream = media;
      video.srcObject = stream;
      await video.play();
      if (token!==version) return;
      video.parentElement.classList.add('live');
      get('m-camera').disabled = false;
      get('m-camera').textContent = t('Stop camera','Hentikan kamera');
      status.textContent = t('Center the code and avoid glare.','Letak kod di tengah dan elakkan silau.');
      const track = stream.getVideoTracks()[0];
      const light = get('m-light');
      if (track.getCapabilities?.().torch) {
        light.hidden = false;
        light.ariaPressed = 'false';
        light.onclick = async()=>{
          const torch = light.ariaPressed!=='true';
          try { await track.applyConstraints({advanced:[{torch}]}); light.ariaPressed=String(torch); }
          catch { light.hidden=true; }
        };
      }
      function tick() {
        if (token!==version) return;
        if (track.readyState==='ended') return idle();
        if (video.readyState>=2 && read(video,video.videoWidth,video.videoHeight,800)) return;
        timer=setTimeout(tick,180);
      }
      tick();
    } catch {
      if (token!==version) return;
      idle();
      status.textContent=t('Camera unavailable. Check permissions or choose Gallery.','Kamera tidak tersedia. Semak kebenaran atau pilih Galeri.');
    }
  });
  on('photo',()=>get('m-file').click());
  get('m-file').onchange=async event=>{
    const file = event.target.files[0];
    if (!file) return;
    event.target.value='';
    idle();
    const token=version;
    const image=new Image();
    image.src=URL.createObjectURL(file);
    status.textContent=t('Reading image…','Membaca imej…');
    try {
      await image.decode();
      if (token!==version || read(image,image.naturalWidth,image.naturalHeight,1600)) return;
      status.textContent=t('No QR code found. Try another photo.','Kod QR tidak ditemui. Cuba foto lain.');
    } catch { status.textContent=t('Cannot read image.','Imej tidak dapat dibaca.'); }
    finally { URL.revokeObjectURL(image.src); }
  };
}
function render() {
  stop();
  app.replaceChildren();
  delete document.body.dataset.phone;
  if (!mobile.matches) return;
  const page=location.hash.slice(1);
  if (!page && !visited && !user) return welcome();
  if (page==='settings') {
    screen(t('Settings','Tetapan'),`
      ${button('language',t('App language · English','Bahasa aplikasi · Bahasa Melayu'))}
      <label><input type="checkbox" ${remember?'checked':''}> ${t('Keep scans in this tab','Simpan imbasan dalam tab ini')}</label>
      <p>${t('Up to 50 scans. Cleared on reload or sign out.','Sehingga 50 imbasan. Dipadam apabila dimuat semula atau log keluar.')}</p>
      ${button('tour',t('Welcome guide','Panduan'))}
      ${button('account',user?t('Workspace','Ruang kerja'):t('Sign in','Log masuk'),'primary')}
      ${button('note',t('Developer Note','Nota Pembangun'))}
      <a href="/privacy-policy.html" style="text-align:center">${t('Privacy Policy','Dasar Privasi')}</a>
      <a href="/privacy-policy.html#deletion" style="text-align:center">${t('Request account deletion','Mohon pemadaman akaun')}</a>
      <dialog id="m-about" aria-labelledby="m-name">
        <div class="m-note-top"><small>${t('About','Tentang')}</small>
          <button id="m-dismiss" aria-label="${t('Close','Tutup')}">×</button>
        </div>
        <div class="m-bio"><div><h2 id="m-name">Suresh<br>Kaleyannan</h2>
          <small>DevOps · Web<br>Developer · MY</small></div>
          <img src="${portrait}" alt="Suresh Kaleyannan">
        </div>
        <blockquote lang="en">Where today's technology meets tomorrow's imagination, code becomes possibility, creativity evolves into intelligence, and the digital world becomes a canvas for realities yet to exist.</blockquote>
        <a href="https://www.suresh.app/" target="_blank" rel="noopener noreferrer">www.suresh.app</a>
      </dialog>`,'tools');
    on('note',()=>get('m-about').showModal());
    on('dismiss',()=>get('m-about').close());
    app.querySelector('input').onchange=e=>{remember=e.target.checked;if(!remember) scans=[];};
    on('language',()=>{toggleLanguage();render();});
    on('tour',()=>welcome());
    on('account',workspace);
  } else if (page==='history') {
    screen(t('Scan history','Sejarah imbasan'),`<div id="m-list"></div>${scans.length?button('clear',t('Clear history','Padam sejarah')):`<div class="m-empty">${svg(faClockRotateLeft)}<p>${remember?t('No scans yet','Tiada imbasan'):t('Scan history is off','Sejarah imbasan dimatikan')}</p>${button('prefs',t('Settings','Tetapan'))}</div>`}`,'history');
    scans.forEach(text=>{
      const item=document.createElement('button');
      item.textContent=text;
      item.onclick=()=>result(text);
      get('m-list').append(item);
    });
    if(scans.length) on('clear',()=>{scans=[];render();});
    else on('prefs',()=>go('settings'));
  } else if (page==='tools') {
    const tools=[
      [faCamera,t('Camera','Kamera'),()=>{scanner();get('m-camera').click();}],
      [faImage,t('Gallery','Galeri'),()=>{scanner();get('m-photo').click();}],
      [faQrcode,t('Create QR','Cipta QR'),()=>create()],
      [faFolder,t('Saved codes','Kod disimpan'),()=>user?document.querySelector('.dashboard-nav a[href="#qr-library"]').click():get('account-open').click()],
      [faUser,user?t('Workspace','Ruang kerja'):t('Sign in','Log masuk'),workspace],
      [faCircleInfo,t('Quick guide','Panduan'),()=>welcome()]
    ];
    screen(labels()[1],`<div class="m-grid">${tools.map(([symbol,label],i)=>button(i,label+svg(symbol))).join('')}</div>`,'tools');
    tools.forEach((entry,i)=>on(i,entry[2]));
  } else if (page==='generator' && user) {
    document.body.dataset.phone='create';
    nav('create');
    window.scrollTo(0,0);
  } else if (page==='create' || page==='generator') {
    screen(labels()[3],`<h2>${t('Choose QR code type','Pilih jenis kod QR')}</h2><p>${t('Sign in to generate and save codes.','Log masuk untuk menjana dan menyimpan kod.')}</p>
      ${button('login',t('Sign in','Log masuk'),'primary')}${button('signup',t('Create account','Daftar'))}<div class="m-types"></div>`,'create');
    on('login',()=>create());
    on('signup',()=>{pending={};get('landing-signup').click();});
    for(const el of document.querySelectorAll('#types .type')) {
      const copy=el.cloneNode(true);
      copy.onclick=()=>create(el.dataset.type);
      app.querySelector('.m-types').append(copy);
    }
  } else if (!page || page==='scan') scanner();
  else nav('workspace');
}
const createHeader=document.createElement('div');
createHeader.id='m-create-head';
createHeader.innerHTML='<strong>Create</strong>'+button('records','Saved codes')+button('settings',svg(faGear));
get('dashboard').before(createHeader);
on('records',()=>document.querySelector('.dashboard-nav a[href="#qr-library"]').click());
get('m-settings').setAttribute('aria-label','Settings');
on('settings',()=>go('settings'));
const quick=document.createElement('div');
quick.id='m-quick';
quick.innerHTML='<textarea placeholder="Paste a link or text" aria-label="Link or text"></textarea><div class="m-pair">'+button('paste','Paste')+button('make','Create','primary')+'</div>';
get('type-picker').prepend(quick);
const input=quick.querySelector('textarea');
on('paste',async()=>{
  try {input.value=await navigator.clipboard.readText();}
  catch { input.focus();input.placeholder='Touch and hold to paste'; }
});
on('make',()=>{
  const value=input.value.trim();
  if(!value) return input.focus();
  create(/^https?:\/\//i.test(value)?'website':'text',value);
  get('qr-form').requestSubmit();
});
document.addEventListener('easyqr:session',({detail})=>{
  if(user?.email!==detail?.email) {scans=[];input.value='';remember=false;}
  user=detail;
  if(mobile.matches && !stream && (!app.querySelector('.m-welcome') || user)) render();
});
window.addEventListener('hashchange',render);
mobile.addEventListener('change',render);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && app.querySelector('video') && (stream || get('m-camera').disabled)) scanner();
});
window.addEventListener('pagehide',stop);
render();
