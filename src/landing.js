import QRCode from 'qrcode';
import { typeTile } from './type-catalog.js';

const get = id => document.getElementById(id);
get('footer-login').onclick = () => get('account-open').click();

// Only the fixed public example is available before sign-in.
const sample = QRCode.create('https://easyqr.my/', { errorCorrectionLevel: 'H' });
const { size, data } = sample.modules;
const path = Array.from(data, (dark, i) => dark ? `M${i % size} ${Math.floor(i / size)}h1v1h-1z` : '').join('');
get('sample-code').innerHTML = `<svg viewBox="-4 -4 ${size + 8} ${size + 8}" role="img" aria-label="Sample QR for easyqr.my"><path fill="currentColor" d="${path}"/></svg>`;

const colors = { Black: '#101010', Blue: '#155bea', Purple: '#7137c8', Green: '#04785b', Red: '#bc293e' };
for (const [name, color] of Object.entries(colors)) {
  const button = document.createElement('button');
  button.setAttribute('aria-label', name);
  button.style.setProperty('--ink', color);
  button.onclick = () => {
    get('sample-code').style.color = color;
    for (const item of get('swatches').children) item.setAttribute('aria-pressed', String(item === button));
  };
  get('swatches').append(button);
}
get('swatches').firstElementChild.click();

const instructions = [
  get('instruction').textContent,
  'Enter the details people should receive when they scan. For a menu or PDF, paste a public link to the file.',
  'Choose colors and shapes or add your logo. Keep the code dark against a light background for easy scanning.',
  'Generate your code and test it with your camera. Download PNG for screens or SVG for printing.',
];
const steps = document.querySelectorAll('#how .steps button');
steps.forEach((step, index) => {
  step.onclick = () => {
    steps.forEach(item => item.setAttribute('aria-pressed', String(item === step)));
    get('instruction').textContent = instructions[index];
  };
});

let pendingType;
for (const [key, label] of Object.entries({ website: 'Website', wifi: 'Wi-Fi', whatsapp: 'WhatsApp', contact: 'vCard', pdf: 'PDF' })) {
  const button = document.createElement('button');
  button.innerHTML = typeTile(key, label);
  button.onclick = () => {
    pendingType = key;
    get('landing-signup').click();
  };
  get('formats').append(button);
}
get('account-dialog').addEventListener('close', () => {
  if (pendingType && document.body.classList.contains('has-session')) {
    location.hash = "generator";
    document.querySelector(`.type[data-type="${pendingType}"]`).click();
    get('generator').scrollIntoView();
  }
  pendingType = undefined;
});
