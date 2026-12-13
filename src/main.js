import './pwa.js';
import { checkExport } from './scan.js';
import { wazeLink } from './waze.js';
import { firstTypes, linkedTypes, typeTile } from './type-catalog.js';
import { request } from './api-client.js';
import { createDesigner, rasterize, renderDesign } from './design.js';
import '@fontsource-variable/dm-sans';
import './style.css';
import './landing.css';
import './landing.js';

const icons = {
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h4v4h-4m-3-3v3m7-7v1"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  lock: '<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  edit: '<path d="m4 16 11-11 4 4L8 20H4zm9-9 4 4"/>',
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
document.querySelectorAll('span[data-icon]').forEach(element => {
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
const webType = (label, prompt, placeholder, help) => ({
  label, fields: url(prompt, placeholder, help), encode: values => webURL(values.url),
});
const publicLink = 'Use a public link your recipients can open.';
const types = {
  website: webType('Website', 'Website URL', 'https://example.com', 'Enter the link people should open when they scan.'),
  text: { label: 'Text', fields: [memo('Text', true)], encode: v => v.message },
  wifi: {
    label: 'Wi-Fi',
    fields: [field('ssid', 'Network name'), field('security', 'Security', 'select', { options: [['WPA', 'WPA / WPA2 / WPA3 Personal'], ['WEP', 'WEP'], ['nopass', 'Open network']] }), field('password', 'Network password', 'password'), field('hidden', 'Hidden network', 'select', { options: [['false', 'No'], ['true', 'Yes']] })],
    encode: v => `WIFI:T:${v.security};S:${wifiEscape(v.ssid)};${v.security === 'nopass' ? '' : `P:${wifiEscape(v.password)};`}H:${v.hidden};;`,
  },
  contact: {
    label: 'vCard',
    fields: [field('first', 'First name'), field('last', 'Last name', 'text', optional), { ...phone, ...optional }, field('email', 'Email address', 'email', optional), field('company', 'Company', 'text', optional), field('url', 'Website', 'text', optional)],
    encode: v => ['BEGIN:VCARD', 'VERSION:3.0', `N:${cardEscape(v.last)};${cardEscape(v.first)};;;`, `FN:${cardEscape([v.first, v.last].filter(Boolean).join(' '))}`, v.phone && `TEL:${phoneNumber(v.phone)}`, v.email && `EMAIL:${cardEscape(v.email)}`, v.company && `ORG:${cardEscape(v.company)}`, v.url && `URL:${webURL(v.url)}`, 'END:VCARD'].filter(Boolean).join('\r\n'),
  },
  email: {
    label: 'Email',
    fields: [field('email', 'Email address', 'email'), field('subject', 'Subject', 'text', optional), memo('Message')],
    encode: v => {
      const params = Object.entries({ subject: v.subject, body: v.message }).filter(([, value]) => value);
      const query = params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
      const address = encodeURIComponent(v.email).replace('%40', '@');
      return `mailto:${address}${query ? `?${query}` : ''}`;
    },
  },
  sms: { label: 'SMS', fields: [phone, memo('Message')], encode: v => `SMSTO:${phoneNumber(v.phone)}:${v.message}` },
  phone: { label: 'Phone call', fields: [phone], encode: v => `tel:${phoneNumber(v.phone)}` },
  waze: {
    label: 'Waze',
    fields: [field('destination', 'Waze link or coordinates', 'text', {
      placeholder: 'https://waze.com/ul/…',
      help: 'In Waze, share a destination and copy its link, or enter latitude and longitude (e.g. 3.1579, 101.7116).',
    })],
    encode: v => wazeLink(v.destination),
  },
  location: {
    label: 'Map', fields: [field('place', 'Address or coordinates', 'text', { placeholder: 'Kuala Lumpur, Malaysia' })],
    encode: v => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.place)}`,
  },
  whatsapp: {
    label: 'WhatsApp', fields: [{ ...phone, help: 'Include the international country code.' }, memo('Prefilled message')],
    encode: v => `https://wa.me/${phoneNumber(v.phone).replace(/^\+/, '')}${v.message ? `?text=${encodeURIComponent(v.message)}` : ''}`,
  },
  event: {
    label: 'Calendar', fields: [
      field('title', 'Event name'), field('start', 'Starts', 'datetime-local', { help: 'Times use your device’s time zone.' }),
      field('end', 'Ends', 'datetime-local'), field('location', 'Location', 'text', optional), memo('Description'),
    ],
    encode: v => {
      if (new Date(v.end) <= new Date(v.start)) throw new Error('The event must end after it starts.');
      return ['BEGIN:VEVENT', `SUMMARY:${cardEscape(v.title)}`, `DTSTART:${utc(v.start)}`, `DTEND:${utc(v.end)}`, v.location && `LOCATION:${cardEscape(v.location)}`, v.message && `DESCRIPTION:${cardEscape(v.message)}`, 'END:VEVENT'].filter(Boolean).join('\r\n');
    },
  },
  pdf: webType('PDF', 'PDF link', 'https://example.com/document.pdf', publicLink),
  image: webType('Image', 'Image link', 'https://example.com/image.jpg', publicLink),
  video: webType('Video', 'Video link', 'https://example.com/video', publicLink),
  audio: webType('Audio', 'Audio link', 'https://example.com/audio.mp3', publicLink),
  social: webType('Social media', 'Profile or post link', 'https://example.com/profile'),
  payment: webType('Payment', 'Payment link', 'https://example.com/pay', 'Use a shareable payment link from your provider.'),
  app: webType('Play Store / App Store', 'App listing link', 'https://example.com/app'),
  file: webType('File', 'Download link', 'https://example.com/download', publicLink),
  form: webType('Google Forms', 'Form link', 'https://example.com/form'),
  menu: webType('Menu', 'Menu link', 'https://example.com/menu', publicLink),
  logo: webType('Logo', 'Destination link', undefined, 'Generate the QR code, then upload your image under Customize → Logo placement.'),
  shaped: webType('Shaped', 'Destination link', undefined, 'Generate the QR code, then choose shapes under Customize.'),
  upi: {
    label: 'UPI',
    fields: [field('address', 'UPI ID', 'text', { placeholder: 'name@provider' }),
      field('name', 'Payee name'), field('amount', 'Amount (INR, optional)', 'number', { ...optional, min: '0.01', step: '0.01' })],
    encode: ({ address, name, amount }) => {
      if (!/^[a-z0-9._-]+@[a-z0-9.-]+$/i.test(address)) throw new Error('Enter a UPI ID in the form name@provider.');
      const params = new URLSearchParams({ pa: address, pn: name, cu: 'INR' });
      if (amount) params.set('am', amount);
      return `upi://pay?${params}`;
    },
  },
  ...Object.fromEntries(Object.entries(linkedTypes).map(([key, [label, prompt, help]]) =>
    [key, webType(label, prompt, undefined, help || publicLink)])),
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

const generator = document.querySelector('#generator');
const picker = document.querySelector('#type-picker');
const contentStep = document.querySelector('#content-step');
const previewPanel = generator.querySelector('.preview');

const designStep = document.querySelector('#qr-design');
const editContent = document.querySelector('#edit-content');

function showStep(step) {
  picker.hidden = step !== picker;
  contentStep.hidden = step !== contentStep;
  designStep.hidden = previewPanel.hidden = step !== designStep;
}

function showContent() {
  showStep(contentStep);
  document.querySelector('#type-name').textContent = types[activeType].label;
  fields.querySelector('input, textarea, select')?.focus({ preventScroll: true });
  generator.scrollIntoView({ block: 'start' });
}

function customize(saved = false) {
  showStep(designStep);
  document.querySelector('#design-type').textContent = types[activeType].label;
  editContent.textContent = saved ? 'New QR code' : 'Edit content';
  editContent.onclick = () => {
    clearResult();
    if (saved) {
      showStep(picker);
      generator.scrollIntoView();
    } else showContent();
  };
  renderPreview();
  editContent.focus({ preventScroll: true });
  generator.scrollIntoView({ block: 'start' });
}

document.querySelector('#change-type').addEventListener('click', () => {
  clearResult();
  showStep(picker);
  const selected = picker.querySelector('[aria-pressed="true"]');
  if (extra.contains(selected) && extra.hidden) {
    mobileTypesExpanded = true;
    updateTypeVisibility();
  }
  selected.focus({ preventScroll: true });
  selected.scrollIntoView({ block: 'nearest' });
});

const topTypes = [...firstTypes, 'youtube', 'instagram', 'facebook', 'telegram'];
const typeOrder = [...topTypes, ...Object.keys(types).filter(key => !topTypes.includes(key))];
typeOrder.forEach((key, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'type';
  button.dataset.type = key;
  button.innerHTML = typeTile(key, types[key].label);
  button.addEventListener('click', () => {
    selectType(key);
    showContent();
    if (key === 'logo') document.querySelector('#logo-file').closest('details').open = true;
    if (key === 'shaped') document.querySelector('#dot-style').closest('details').open = true;
  });
  (index < firstTypes.length ? document.querySelector('#types') : extra).append(button);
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
    if (spec.min) control.min = spec.min;
    if (spec.step) control.step = spec.step;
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
      currentPreview = { markup, design, type: activeType, payload: generated };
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
  customize();
});

document.addEventListener('easyqr:session', event => {
  signedIn = Boolean(event.detail);
  if (signedIn) return;
  clearResult();
  showStep(picker);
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
  customize(true);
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
  const preview = currentPreview;
  const { markup, design, type, payload } = preview;
  showDesignError('');
  caption.textContent = 'Checking the exported code…';
  try {
    const blob = format === 'svg'
      ? new Blob([markup], { type: 'image/svg+xml' })
      : await rasterize(markup, format, design);
    const matches = await checkExport(blob, payload);
    if (preview !== currentPreview) return;
    if (!matches) throw new Error('Scan check failed. Try a smaller logo, square dots, a dark foreground and a white background.');
    saveBlob(blob, `easyqr-${type}.${format}`);
    caption.textContent = 'Scan check passed. Test with your phone before printing.';
  } catch (error) {
    if (preview !== currentPreview) return;
    caption.textContent = 'Download paused.';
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
import './mobile.js';
