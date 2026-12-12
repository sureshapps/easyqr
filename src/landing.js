import QRCode from 'qrcode';
import { typeTile } from './type-catalog.js';

const get = id => document.getElementById(id);
get('footer-login').onclick = () => get('account-open').click();

// Only the fixed public example is available before sign-in.
const sample = QRCode.create('https://easyqr.my/', { errorCorrectionLevel: 'H' });
const { size, data } = sample.modules;
const path = Array.from(data, (dark, i) => dark ? `M${i % size} ${Math.floor(i / size)}h1v1h-1z` : '').join('');
get('sample-code').innerHTML = `<svg viewBox="-4 -4 ${size + 8} ${size + 8}" role="img" aria-label="Sample QR for easyqr.my"><path fill="currentColor" d="${path}"/></svg>`;

const colors = { Navy: '#010066', Red: '#cc0001', Black: '#101010' };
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
  'Enter your website URL, then select Generate QR code to see the preview.',
  'Choose colors, adjust the dots or add a logo. Scan the preview to test it, then download a PNG for screens or an SVG for print.',
];
const walkthrough = document.querySelector('.walkthrough');
const screens = walkthrough.querySelectorAll('picture');
// Align the generator card below the workspace overview in each screenshot.
const alignScreen = () => {
  const image = walkthrough.querySelector('picture:not([hidden]) img');
  const offset = matchMedia('(max-width: 750px)').matches ? 580 / 410 : 376 / 1340;
  walkthrough.scrollTop = image.clientWidth * offset;
};
const observer = new ResizeObserver(alignScreen);
screens.forEach(screen => observer.observe(screen.querySelector('img')));
const steps = document.querySelectorAll('#how .steps button');
steps.forEach((step, index) => {
  step.onclick = () => {
    steps.forEach(item => item.setAttribute('aria-pressed', String(item === step)));
    get('instruction').textContent = instructions[index];
    screens.forEach((screen, i) => { screen.hidden = i !== index; });
    alignScreen();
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
