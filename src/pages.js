import QRCode from 'qrcode';
import { request } from './api-client.js';
import { loadReport, clearReport } from './reports.js';
import { icon } from '@fortawesome/fontawesome-svg-core';
import { faHouse, faSquarePlus, faFolder, faUser, faUsers, faQrcode, faChartColumn,
  faClipboardList, faGear, faRightFromBracket, faShield, faBuilding, faCamera, faDownload } from '@fortawesome/free-solid-svg-icons';

const get = id => document.getElementById(id);
const personal = get('personal');
const security = get('secure-form');
const main = document.querySelector('.dashboard-main');
const overview = document.querySelector('.dashboard-overview');
const links = [...document.querySelectorAll('.dashboard-nav nav > *')];
const zones = ['UTC', ...Intl.supportedValuesOf('timeZone')];
for (const zone of zones) personal.elements.timezone.add(new Option(zone.replaceAll('_',' '),zone));
const icons = [faHouse,faSquarePlus,faFolder,faUser,faUsers,faQrcode,faChartColumn,faClipboardList,faGear,faRightFromBracket];
links.forEach((el, i) => el.prepend(icon(icons[i]).node[0]));
document.querySelector('#security h2').prepend(icon(faShield).node[0]);
document.querySelector('.profile-grid section:last-child h2').prepend(icon(faBuilding).node[0]);
get('pick-photo').prepend(icon(faCamera).node[0]);
get('export').prepend(icon(faDownload).node[0]);

let viewer, photo, action, secret;
function drawPhoto() {
  const avatar = get('avatar');
  avatar.textContent = viewer.name.trim().split(/\s+/).slice(0,2).map(s => s[0]).join('').toUpperCase();
  if (photo) {
    const img = new Image();
    img.src = photo;
    img.alt = 'Profile';
    avatar.replaceChildren(img);
  }
}
function fill() {
  for (const field of ['name','username','email','phone','bio']) personal.elements[field].value = viewer[field] || '';
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  personal.elements.timezone.value = viewer.timezone || (zones.includes(local) ? local : 'UTC');
  photo = viewer.avatar;
  drawPhoto();
  get('role').textContent = viewer.role === 'admin' ? 'Administrator' : 'User';
  get('factor').setAttribute('aria-checked', String(!!viewer.twoFactor));
  get('profile-message').textContent = '';
}
get('cancel-profile').onclick = fill;
get('pick-photo').onclick = () => get('photo').click();
get('photo').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  const owner = viewer;
  try {
    if (file.size > 2097152 || !['image/jpeg','image/png'].includes(file.type)) throw Error();
    const image = await createImageBitmap(file);
    const size = Math.min(image.width,image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,200,200);
    ctx.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,200,200);
    image.close();
    if (viewer !== owner) return;
    photo = canvas.toDataURL('image/jpeg',0.85);
    drawPhoto();
    get('profile-message').textContent = 'Save changes to update your photo.';
  } catch { get('profile-message').textContent = 'Choose a JPG or PNG up to 2 MB.'; }
};

function resetSecurity() {
  secret = undefined;
  security.hidden = true;
  security.reset();
  get('enroll').querySelector('img').removeAttribute('src');
  get('enroll').querySelector('code').textContent = '';
  get('secure-message').textContent = '';
}
function configure(next) {
  resetSecurity();
  action = next;
  const enable = next === 'enable_otp';
  get('enroll').hidden = !enable;
  if (enable) {
    secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[n % 32]).join('');
    get('enroll').querySelector('code').textContent = secret;
    const canvas = document.createElement('canvas');
    QRCode.toCanvas(canvas, 'otpauth://totp/EasyQR:' + encodeURIComponent(viewer.email) + '?issuer=EasyQR&secret=' + secret, {width:240}, error => {
      if (!error) get('enroll').querySelector('img').src = canvas.toDataURL();
    });
  }
  for (const [name, visible] of [['next',next === 'password'], ['otp', enable || viewer.twoFactor]]) {
    const input = security.elements[name];
    input.disabled = input.parentElement.hidden = !visible;
  }
  security.querySelector('.cta').textContent = next === 'password' ? 'Save password' : enable ? 'Enable' : 'Disable';
  security.hidden = false;
  security.elements.current.focus();
}
get('change-pass').onclick = () => configure('password');
get('factor').onclick = () => configure(viewer.twoFactor ? 'disable_otp' : 'enable_otp');
get('cancel-security').onclick = resetSecurity;

function showPage(manage = false) {
  if (!viewer) return;
  const admin = viewer.role === 'admin';
  const hash = location.hash;
  const profile = ['#profile','#security'].includes(hash);
  const audit = admin && hash === '#audit';
  const reports = admin && !profile && !audit && !manage && !['#generator','#qr-library'].includes(hash);
  get('profile').hidden = !profile;
  get('audit').hidden = !audit;
  get('reports').hidden = !reports;
  main.hidden = profile || audit || reports;
  overview.hidden = admin;
  if (!profile) resetSecurity();
  const active = manage ? get('workspace-admin-qr') : links.find(el => el.hash === hash) || links[0];
  links.forEach(el => {
    if (el === active) el.setAttribute("aria-current","page");
    else el.removeAttribute("aria-current");
  });
  if (reports || audit) loadReport(audit);
  else clearReport();
  if (manage) return;
  if (hash === '#security' || hash === '#generator' || hash === '#qr-library') get(hash.slice(1)).scrollIntoView();
  else window.scrollTo(0,0);
}

export function connectPages(setUser) {
  window.addEventListener('hashchange', () => showPage());
  document.addEventListener('easyqr:manage', () => {
    history.replaceState(null,'','#qr-library');
    showPage(true);
  });
  get('all-codes').onclick = () => get('workspace-admin-qr').click();
  document.addEventListener('easyqr:session', ({detail}) => {
    viewer = detail;
    resetSecurity();
    get('dashboard').classList.toggle('is-admin',viewer?.role === 'admin');
    if (!viewer) {
      clearReport();
      personal.reset();
      photo = null;
      get('avatar').replaceChildren();
      get('profile-message').textContent = '';
      get('admin-dialog').close();
      return;
    }
    fill();
    showPage();
  });
  for (const form of [security,personal]) {
    form.onsubmit = async event => {
      event.preventDefault();
      const owner = viewer;
      const save = form === personal;
      const message = get(save ? 'profile-message' : 'secure-message');
      const button = event.submitter || form.querySelector('.cta');
      button.disabled = true;
      try {
        const body = save ? {action:'profile',avatar:photo} : {action,secret};
        const {user} = await request({...body,...Object.fromEntries(new FormData(form))});
        if (owner !== viewer) return;
        setUser(user);
        message.textContent = save ? 'Profile saved.' : 'Security settings updated.';
      } catch (error) {
        if (error.status === 401) document.dispatchEvent(new Event('easyqr:expired'));
        else message.textContent = error.message;
      } finally { button.disabled = false; }
    };
  }
}
