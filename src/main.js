import { request } from './api-client.js';
import { createDesigner, rasterize, renderDesign } from './design.js';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './style.css';

const icons = {
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h4v4h-4m-3-3v3m7-7v1"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  lock: '<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  edit: '<path d="m4 16 11-11 4 4L8 20H4zm9-9 4 4"/>',
  link: '<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>',
  text: '<path d="M4 5h16M4 10h16M4 15h16M4 20h10"/>',
  wifi: '<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 3h.01"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  chat: '<path d="M20 11a8 8 0 0 1-8 8H8l-4 2v-5a8 8 0 1 1 16-5Z"/><path d="M8 11h8m-8 3h5"/>',
  phone: '<path d="M7 3H4c-2 0-1 7 4 12s12 6 12 4v-3l-5-2-2 2a13 13 0 0 1-5-5l2-2-3-6Z"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  file: '<path d="M6 3h8l4 4v14H6zm8 0v5h4m-9 5h6m-6 4h6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 17 6-6 4 4 2-2 6 6"/><circle cx="16" cy="9" r="1"/>',
  video: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 8 5 4-5 4Z"/>',
  music: '<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  share: '<circle cx="5" cy="12" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="m7 11 9-5m-9 7 9 5"/>',
  wallet: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h3"/>',
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(element => {
  element.innerHTML = icon(element.dataset.icon);
});

const field = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
const optional = { required: false };
const url = (label, placeholder = 'https://example.com', help) => [field('url', label, 'text', { placeholder, help, inputmode: 'url' })];
const phone = field('phone', 'Phone number', 'tel', { placeholder: '+60123456789' });
const memo = (label, required = false) => field('message', label, 'textarea', { required });
function webURL(value) {
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(value) && !/^[\w.-]+:\d+(?:\/|$)/.test(value) ? value : `https://${value}`;
  const parsed = new URL(candidate);
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) {
    throw new Error('Enter a valid HTTP or HTTPS link.');
  }
  return parsed.href;
}
function phoneNumber(value) {
  const number = value.replace(/[\s().-]/g, '');
  if (!/^\+?\d{3,15}$/.test(number)) throw new Error('Enter a valid phone number with an area or country code.');
  return number;
}
const wifiEscape = value => value.replace(/[\\;,":]/g, '\\$&');
const cardEscape = value => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');
const utc = value => new Date(value).toISOString().replace(/[-:]/g, '').replace('.000', '');
const webType = (label, glyph, prompt, placeholder, help) => ({
  label, glyph, fields: url(prompt, placeholder, help), encode: values => webURL(values.url),
});
const publicLink = 'Use a public link your recipients can open.';
const types = {
  website: webType('Website', 'link', 'Website URL', 'https://example.com', 'Enter the link people should open when they scan.'),
  text: { label: 'Text', glyph: 'text', fields: [memo('Text', true)], encode: v => v.message },
  wifi: {
    label: 'Wi-Fi', glyph: 'wifi',
    fields: [field('ssid', 'Network name'), field('security', 'Security', 'select', { options: [['WPA', 'WPA / WPA2 / WPA3 Personal'], ['WEP', 'WEP'], ['nopass', 'Open network']] }), field('password', 'Network password', 'password'), field('hidden', 'Hidden network', 'select', { options: [['false', 'No'], ['true', 'Yes']] })],
    encode: v => `WIFI:T:${v.security};S:${wifiEscape(v.ssid)};${v.security === 'nopass' ? '' : `P:${wifiEscape(v.password)};`}H:${v.hidden};;`,
  },
  contact: {
    label: 'Contact', glyph: 'user',
    fields: [field('first', 'First name'), field('last', 'Last name', 'text', optional), { ...phone, ...optional }, field('email', 'Email address', 'email', optional), field('company', 'Company', 'text', optional), field('url', 'Website', 'text', optional)],
    encode: v => ['BEGIN:VCARD', 'VERSION:3.0', `N:${cardEscape(v.last)};${cardEscape(v.first)};;;`, `FN:${cardEscape([v.first, v.last].filter(Boolean).join(' '))}`, v.phone && `TEL:${phoneNumber(v.phone)}`, v.email && `EMAIL:${cardEscape(v.email)}`, v.company && `ORG:${cardEscape(v.company)}`, v.url && `URL:${webURL(v.url)}`, 'END:VCARD'].filter(Boolean).join('\r\n'),
  },
  email: {
    label: 'Email', glyph: 'email',
    fields: [field('email', 'Email address', 'email'), field('subject', 'Subject', 'text', optional), memo('Message')],
    encode: v => {
      const params = Object.entries({ subject: v.subject, body: v.message }).filter(([, value]) => value);
      const query = params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
      const address = encodeURIComponent(v.email).replace('%40', '@');
      return `mailto:${address}${query ? `?${query}` : ''}`;
    },
  },
  sms: { label: 'SMS', glyph: 'chat', fields: [phone, memo('Message')], encode: v => `SMSTO:${phoneNumber(v.phone)}:${v.message}` },
  phone: { label: 'Phone', glyph: 'phone', fields: [phone], encode: v => `tel:${phoneNumber(v.phone)}` },
  location: {
    label: 'Location', glyph: 'pin', fields: [field('place', 'Address or coordinates', 'text', { placeholder: 'Kuala Lumpur, Malaysia' })],
    encode: v => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.place)}`,
  },
  whatsapp: {
    label: 'WhatsApp', glyph: 'chat', fields: [{ ...phone, help: 'Include the international country code.' }, memo('Prefilled message')],
    encode: v => `https://wa.me/${phoneNumber(v.phone).replace(/^\+/, '')}${v.message ? `?text=${encodeURIComponent(v.message)}` : ''}`,
  },
  event: {
    label: 'Event', glyph: 'calendar', fields: [
      field('title', 'Event name'), field('start', 'Starts', 'datetime-local', { help: 'Times use your device’s time zone.' }),
      field('end', 'Ends', 'datetime-local'), field('location', 'Location', 'text', optional), memo('Description'),
    ],
    encode: v => {
      if (new Date(v.end) <= new Date(v.start)) throw new Error('The event must end after it starts.');
      return ['BEGIN:VEVENT', `SUMMARY:${cardEscape(v.title)}`, `DTSTART:${utc(v.start)}`, `DTEND:${utc(v.end)}`, v.location && `LOCATION:${cardEscape(v.location)}`, v.message && `DESCRIPTION:${cardEscape(v.message)}`, 'END:VEVENT'].filter(Boolean).join('\r\n');
    },
  },
  pdf: webType('PDF', 'file', 'PDF link', 'https://example.com/document.pdf', publicLink),
  image: webType('Image', 'image', 'Image link', 'https://example.com/image.jpg', publicLink),
  video: webType('Video', 'video', 'Video link', 'https://example.com/video', publicLink),
  audio: webType('Audio', 'music', 'Audio link', 'https://example.com/audio.mp3', publicLink),
  social: webType('Social media', 'share', 'Profile or post link', 'https://example.com/profile'),
  payment: webType('Payment', 'wallet', 'Payment link', 'https://example.com/pay', 'Use a shareable payment link from your provider.'),
  app: webType('App store', 'grid', 'App listing link', 'https://example.com/app'),
  file: webType('File', 'file', 'Download link', 'https://example.com/download', publicLink),
  form: webType('Form', 'edit', 'Form link', 'https://example.com/form'),
  menu: webType('Menu', 'text', 'Menu link', 'https://example.com/menu', publicLink),
};

const form = document.querySelector('#qr-form');
const fields = document.querySelector('#fields');
const output = document.querySelector('#qr-output');
const caption = document.querySelector('.preview-caption');
const message = document.querySelector('#form-message');
const more = document.querySelector('#more');
const extra = document.querySelector('#extra-types');
const mobileTypes = window.matchMedia('(max-width: 540px)');
let mobileTypesExpanded = false;
const png = document.querySelector('#png');
const svg = document.querySelector('#svg');
const draftValues = new Map();
let activeType;
let generated;
let signedIn = false;
let generationVersion = 0;
let currentPreview;
const extraDownload = document.querySelector('#download-image');
const designMessage = document.querySelector('#design-message');
const designer = createDesigner(renderPreview);

Object.entries(types).forEach(([key, type], index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'type';
  button.dataset.type = key;
  button.innerHTML = `${icon(type.glyph)}<span>${type.label}</span>`;
  button.addEventListener('click', () => selectType(key));
  (index < 8 ? document.querySelector('#types') : extra).append(button);
});
function updateTypeVisibility() {
  more.hidden = !mobileTypes.matches;
  extra.hidden = mobileTypes.matches && !mobileTypesExpanded;
  more.setAttribute('aria-expanded', String(!extra.hidden));
  more.innerHTML = `${extra.hidden ? 'Show more types' : 'Show fewer types'} ${icon('chevron')}`;
}
more.addEventListener('click', () => {
  mobileTypesExpanded = !mobileTypesExpanded;
  updateTypeVisibility();
});
mobileTypes.addEventListener('change', () => {
  if (mobileTypes.matches && extra.querySelector('[aria-pressed="true"], :focus')) {
    mobileTypesExpanded = true;
  }
  updateTypeVisibility();
});
updateTypeVisibility();

function selectType(key) {
  if (key === activeType) return;
  if (activeType) draftValues.set(activeType, new FormData(form));
  activeType = key;
  document.querySelectorAll('.type').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.type === key));
  });
  fields.replaceChildren();
  types[key].fields.forEach(spec => {
    const wrapper = document.createElement('div');
    wrapper.className = 'field';
    const label = document.createElement('label');
    label.htmlFor = `field-${spec.name}`;
    label.textContent = spec.label;
    const control = document.createElement(['select', 'textarea'].includes(spec.type) ? spec.type : 'input');
    if (control.tagName === 'INPUT') control.type = spec.type;
    control.id = label.htmlFor;
    control.name = spec.name;
    control.required = spec.required !== false;
    if (spec.placeholder) control.placeholder = spec.placeholder;
    if (spec.inputmode) control.inputMode = spec.inputmode;
    spec.options?.forEach(([value, text]) => control.add(new Option(text, value)));
    const savedValue = draftValues.get(key)?.get(spec.name);
    if (savedValue != null) control.value = savedValue;
    wrapper.append(label, control);
    if (spec.help) {
      const help = document.createElement('small');
      help.id = `${control.id}-help`;
      help.textContent = spec.help;
      wrapper.append(help);
      control.setAttribute('aria-describedby', help.id);
    }
    fields.append(wrapper);
  });
  if (key === 'wifi') {
    const security = form.elements.namedItem('security');
    const password = form.elements.namedItem('password');
    const togglePassword = () => {
      password.disabled = security.value === 'nopass';
      password.closest('.field').hidden = password.disabled;
    };
    security.addEventListener('change', togglePassword);
    togglePassword();
  }
  clearResult();
}
function setMessage(text = '', success = false) {
  message.textContent = text;
  message.classList.toggle('success', success);
}
function clearResult() {
  generationVersion++;
  generated = undefined;
  setMessage();
  renderPreview();
}
function showDesignError(text) {
  designMessage.textContent = text;
}
function renderPreview() {
  png.disabled = svg.disabled = extraDownload.disabled = true;
  currentPreview = undefined;
  document.dispatchEvent(new Event('easyqr:generated'));
  showDesignError('');
  try {
    const design = designer.read();
    const example = { ...design, qr: { ...design.qr, mode: 'auto', version: 0 } };
    const markup = renderDesign(generated || 'https://easyqr.my/', generated ? design : example);
    output.innerHTML = markup;
    output.setAttribute('aria-label', generated ? 'Generated QR code' : 'Example QR code');
    caption.textContent = generated ? 'Scan or download your QR code.' : 'Your QR code will appear here.';
    if (generated && signedIn) {
      document.dispatchEvent(new CustomEvent('easyqr:generated', { detail: { type: activeType, payload: generated } }));
      currentPreview = { markup, design, type: activeType };
      png.disabled = svg.disabled = extraDownload.disabled = false;
    }
    return true;
  } catch (error) {
    output.replaceChildren();
    caption.textContent = 'Check your QR settings.';
    showDesignError(error.message);
    return false;
  }
}

form.addEventListener('input', () => {
  clearResult();
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!signedIn) return;
  const version = ++generationVersion;
  const values = Object.fromEntries(new FormData(form));
  Object.keys(values).forEach(name => {
    if (name !== 'password' && name !== 'ssid') values[name] = values[name].trim();
  });
  const required = types[activeType].fields.find(spec => spec.required !== false && values[spec.name] === '');
  if (required) {
    setMessage(`Enter ${required.label.toLowerCase()} to continue.`);
    form.elements.namedItem(required.name).focus();
    return;
  }
  try {
    const payload = types[activeType].encode(values);
    await request({ action: 'qr_authorize' });
    if (!signedIn || generationVersion !== version) return;
    generated = payload;
  } catch (error) {
    if (generationVersion !== version) return;
    if (error.status === 401) document.dispatchEvent(new Event('easyqr:expired'));
    else setMessage(error instanceof TypeError ? 'Enter a valid website or file link.' : error.message);
    return;
  }
  if (renderPreview()) setMessage('Your QR code is ready to download.', true);
  else setMessage('Check the message in the QR code preview.');
});

document.addEventListener('easyqr:session', event => {
  signedIn = Boolean(event.detail);
  if (signedIn) return;
  clearResult();
  draftValues.clear();
  const previousType = activeType;
  activeType = undefined;
  selectType(previousType);
  document.querySelector('#remove-logo').click();
});
document.addEventListener('easyqr:open-qr', event => {
  if (!signedIn) return;
  const { type, payload } = event.detail;
  if (Object.hasOwn(types, type)) selectType(type);
  generationVersion++;
  generated = payload;
  if (renderPreview()) setMessage('Saved QR code opened.', true);
});

function saveBlob(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function download(format) {
  if (!currentPreview) return;
  const { markup, design, type } = currentPreview;
  try {
    const blob = format === 'svg'
      ? new Blob([markup], { type: 'image/svg+xml' })
      : await rasterize(markup, format, design);
    saveBlob(blob, `easyqr-${type}.${format}`);
  } catch (error) {
    showDesignError(error.message);
  }
}
png.addEventListener('click', () => download('png'));
svg.addEventListener('click', () => download('svg'));
extraDownload.addEventListener('click', () => download(document.querySelector('#image-format').value));
document.querySelector('#export-options').addEventListener('click', () => {
  try {
    const options = { ...designer.read(), type: activeType };
    saveBlob(new Blob([JSON.stringify(options, null, 2)], { type: 'application/json' }), 'easyqr-options.json');
  } catch (error) {
    showDesignError(error.message);
  }
});
selectType('website');
