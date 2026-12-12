import QRCode from 'qrcode';
import toSJIS from 'qrcode/helper/to-sjis.js';

const dotStyles = [
  ['square', 'Square'], ['dots', 'Dots'], ['rounded', 'Rounded'],
  ['extra-rounded', 'Extra rounded'], ['classy', 'Classy'], ['classy-rounded', 'Classy rounded'],
];
const cornerStyles = [['inherit', 'Use square'], ...dotStyles.slice(0, 4)];
const select = (id, label, options) => `<label>${label}<select id="${id}">${options.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select></label>`;
const number = (id, label, value, min, max, step = 1) => `<label>${label}<input id="${id}" type="number" value="${value}" min="${min}" max="${max}" step="${step}" required></label>`;
const section = (title, content) => `<details class="design-section"><summary>${title}</summary><div class="design-fields">${content}</div></details>`;

function paintControls(id, color, clearable = false) {
  return `<div class="paint-controls" data-paint="${id}">
    ${select(`${id}-kind`, 'Color type', [['solid', 'Single color'], ['gradient', 'Color gradient']])}
    ${clearable ? `<label>Color<input id="${id}-color" type="color" value="${color}"></label><button type="button" class="more" data-clear="${id}">Use dots color</button>` : ''}
    <div class="gradient-fields" hidden>
      <label>End color<input id="${id}-end" type="color" value="${id === 'paper' ? '#eaf0fc' : '#245e98'}"></label>
      ${select(`${id}-gradient`, 'Gradient', [['linear', 'Linear'], ['radial', 'Radial']])}
      ${number(`${id}-angle`, 'Angle (°)', 0, 0, 360)}
    </div>
  </div>`;
}

export function createDesigner(onChange) {
  const panel = document.querySelector('#qr-design');
  document.querySelector('#design-options').innerHTML = [
    section('Size and margins', `
      ${number('qr-width', 'Width (px)', 1024, 64, 4096)}
      ${number('qr-height', 'Height (px)', 1024, 64, 4096)}
      ${number('qr-margin', 'Extra margin (px)', 0, 0, 1000)}
    `),
    section('Dots', select('dot-style', 'Dots style', dotStyles) + paintControls('dots')),
    section('Corner squares', select('frame-style', 'Corner square style', cornerStyles) + paintControls('frame', '#172438', true)),
    section('Corner dots', select('center-style', 'Corner dot style', cornerStyles) + paintControls('center', '#172438', true)),
    section('Background', paintControls('paper')),
    section('Logo placement', `
      <div class="logo-upload" id="logo-drop">
        <label for="logo-file">Upload a logo</label>
        <input id="logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-describedby="logo-help">
        <small id="logo-help">Choose or drop a PNG, JPEG, WebP, or GIF up to 5 MB.</small>
        <p id="logo-status" role="status"></p>
      </div>
      <button type="button" class="more" id="remove-logo" disabled>Remove logo</button>
      <label class="design-checkbox"><input id="hide-logo-dots" type="checkbox" checked> Hide dots behind logo</label>
      ${number('logo-size', 'Image size (%)', 18, 5, 20)}
      ${number('logo-margin', 'Image margin (px)', 0, 0, 50)}
      <small>Logos use high error correction and up to 20% of the code width. Padding may reduce the image size. Test before printing.</small>
    `),
    section('QR encoding', `
      ${number('qr-version', 'Type number (0 = automatic)', 0, 0, 40)}
      ${select('qr-mode', 'Mode', [['auto', 'Automatic'], ['numeric', 'Numeric'], ['alphanumeric', 'Alphanumeric'], ['byte', 'Byte'], ['kanji', 'Kanji']])}
      ${select('qr-correction', 'Error correction', [['M', 'Medium (M)'], ['L', 'Low (L)'], ['Q', 'Quartile (Q)'], ['H', 'High (H)']])}
    `),
  ].join('');

  const get = id => document.getElementById(id);
  const value = id => get(id).value;
  const inheritsColor = { frame: true, center: true };
  const upload = get('logo-file');
  const drop = get('logo-drop');
  const uploadStatus = get('logo-status');
  const remove = get('remove-logo');
  let logo;
  let uploadVersion = 0;
  const correction = get('qr-correction');
  let previousCorrection;

  panel.addEventListener('input', event => {
    const input = event.target;
    if (input === upload) return;
    const group = input.closest('[data-paint]');
    if (group) {
      inheritsColor[group.dataset.paint] = false;
      group.querySelector('.gradient-fields').hidden = value(`${group.dataset.paint}-kind`) !== 'gradient';
    }
    onChange();
  });

  for (const button of panel.querySelectorAll('[data-clear]')) {
    button.addEventListener('click', () => {
      const name = button.dataset.clear;
      inheritsColor[name] = true;
      get(`${name}-kind`).value = 'solid';
      button.closest('[data-paint]').querySelector('.gradient-fields').hidden = true;
      onChange();
    });
  }

  async function loadLogo(file) {
    if (!file) return;
    const current = ++uploadVersion;
    remove.disabled = false;
    try {
      const data = await readLogo(file);
      if (current !== uploadVersion) return;
      if (!logo) previousCorrection = correction.value;
      logo = data;
      uploadStatus.textContent = `Logo added: ${file.name}`;
      correction.value = 'H';
      correction.disabled = true;
      onChange();
    } catch (error) {
      if (current !== uploadVersion) return;
      remove.disabled = !logo;
      uploadStatus.textContent = error.message;
    }
  }

  upload.addEventListener('change', () => {
    const file = upload.files[0];
    upload.value = '';
    loadLogo(file);
  });
  drop.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  drop.addEventListener('drop', event => {
    event.preventDefault();
    loadLogo(event.dataTransfer.files[0]);
  });

  remove.addEventListener('click', () => {
    uploadVersion++;
    upload.value = '';
    if (logo) correction.value = previousCorrection;
    correction.disabled = false;
    logo = undefined;
    uploadStatus.textContent = 'Logo removed.';
    remove.disabled = true;
    onChange();
  });

  function readPaint(id, color) {
    if (inheritsColor[id]) return null;
    return {
      color: value(color),
      gradient: value(`${id}-kind`) === 'gradient' ? {
        type: value(`${id}-gradient`),
        end: value(`${id}-end`),
        angle: Number(value(`${id}-angle`)),
      } : null,
    };
  }

  return {
    read() {
      const invalid = panel.querySelector(':invalid');
      if (invalid) throw new Error(`Check the value for ${invalid.labels[0].textContent.trim().toLowerCase()}.`);
      return {
        width: Number(value('qr-width')),
        height: Number(value('qr-height')),
        margin: Number(value('qr-margin')),
        dots: { style: value('dot-style'), paint: readPaint('dots', 'foreground') },
        cornerSquare: { style: value('frame-style'), paint: readPaint('frame', 'frame-color') },
        cornerDot: { style: value('center-style'), paint: readPaint('center', 'center-color') },
        background: readPaint('paper', 'background'),
        logo: logo ? { ...logo, hideDots: get('hide-logo-dots').checked, size: Number(value('logo-size')) / 100, margin: Number(value('logo-margin')) } : null,
        qr: { version: Number(value('qr-version')), mode: value('qr-mode'), errorCorrectionLevel: value('qr-correction') },
      };
    },
  };
}

async function readLogo(file) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, WebP or GIF logo under 5 MB.');
  }
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('This logo could not be opened. Choose a different image.');
  }
  try {
    const scale = Math.min(1, 512 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return { url: canvas.toDataURL('image/png'), ratio: canvas.width / canvas.height };
  } finally {
    image.close();
  }
}

function createMatrix(data, { mode, version, errorCorrectionLevel }) {
  if (mode === 'numeric' && !/^\d+$/.test(data)) throw new Error('Numeric mode accepts digits only.');
  if (mode === 'alphanumeric' && !/^[0-9A-Z $%*+./:-]+$/.test(data)) {
    throw new Error('Alphanumeric mode accepts uppercase letters, digits and QR alphanumeric symbols.');
  }
  if (mode === 'kanji' && Array.from(data).some(character => !toSJIS(character))) {
    throw new Error('Kanji mode requires characters supported by QR Kanji encoding. Use Byte mode for mixed text.');
  }
  try {
    const input = mode === 'auto' ? data : [{ data, mode }];
    return QRCode.create(input, {
      version: version || undefined,
      errorCorrectionLevel,
      ...(mode === 'kanji' ? { toSJISFunc: toSJIS } : {}),
    }).modules;
  } catch {
    throw new Error(version ? 'The content does not fit the selected type number. Try a larger number or use 0.' : 'The content does not fit a QR code at this error correction level.');
  }
}

function paint(id, spec, defs) {
  if (!spec.gradient) return spec.color;
  const { end, type, angle } = spec.gradient;
  const stops = `<stop offset="0" stop-color="${spec.color}"/><stop offset="1" stop-color="${end}"/>`;
  if (type === 'radial') {
    defs.push(`<radialGradient id="${id}">${stops}</radialGradient>`);
  } else {
    const radians = angle * Math.PI / 180;
    const x = Math.cos(radians) / 2;
    const y = Math.sin(radians) / 2;
    defs.push(`<linearGradient id="${id}" x1="${.5 - x}" y1="${.5 - y}" x2="${.5 + x}" y2="${.5 + y}">${stops}</linearGradient>`);
  }
  return `url(#${id})`;
}

function roundedPath(x, y, size, [tl, tr, br, bl]) {
  const right = x + size;
  const bottom = y + size;
  return `M${x + tl} ${y}H${right - tr}Q${right} ${y} ${right} ${y + tr}V${bottom - br}Q${right} ${bottom} ${right - br} ${bottom}H${x + bl}Q${x} ${bottom} ${x} ${bottom - bl}V${y + tl}Q${x} ${y} ${x + tl} ${y}Z`;
}

function shape(x, y, size, style, matrix) {
  if (style === 'dots') {
    const center = size / 2;
    const radius = center * .86;
    return `M${x + center - radius} ${y + center}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 -${radius * 2} 0Z`;
  }
  if (style === 'inherit' || style === 'square') return `M${x} ${y}h${size}v${size}h-${size}Z`;
  const radius = size * (['extra-rounded', 'classy-rounded'].includes(style) ? .48 : .29);
  if (style.startsWith('classy')) return roundedPath(x, y, size, [radius, 0, radius, 0]);
  const has = (row, col) => row >= 0 && col >= 0 && row < matrix.size && col < matrix.size && matrix.get(row, col);
  if (!matrix) return roundedPath(x, y, size, [radius, radius, radius, radius]);
  const north = has(y - 1, x);
  const south = has(y + 1, x);
  const west = has(y, x - 1);
  const east = has(y, x + 1);
  return roundedPath(x, y, size, [
    north || west ? 0 : radius, north || east ? 0 : radius,
    south || east ? 0 : radius, south || west ? 0 : radius,
  ]);
}

function logoBox(size, logo, scale) {
  if (!logo) return null;
  // Align the maximum cutout to complete modules. An odd-sized matrix
  // needs an odd-sized central square, including any image padding.
  const limit = 2 * Math.floor((size * .22 - 1) / 2) + 1;
  const margin = Math.min(logo.margin / scale, limit * .15);
  const edge = Math.min(size * Math.min(.20, logo.size), limit - margin * 2);
  const width = edge * Math.min(1, logo.ratio);
  const height = edge * Math.min(1, 1 / logo.ratio);
  return { x: (size - width) / 2, y: (size - height) / 2, width, height, margin };
}

export function renderDesign(data, design) {
  const { width, height, margin, dots, cornerSquare, cornerDot, background, logo, qr } = design;
  const matrix = createMatrix(data, logo ? { ...qr, errorCorrectionLevel: 'H' } : qr);
  const size = matrix.size;
  const scale = (Math.min(width, height) - margin * 2) / (size + 8);
  if (scale < 1) throw new Error('Increase the width and height or reduce the margin to fit the QR code.');
  const left = (width - size * scale) / 2;
  const top = (height - size * scale) / 2;
  const origins = [[0, 0], [size - 7, 0], [0, size - 7]];
  const box = logoBox(size, logo, scale);
  const defs = [];
  const dotFill = paint('qr-dots', dots.paint, defs);
  const frameFill = cornerSquare.paint ? paint('qr-frame', cornerSquare.paint, defs) : dotFill;
  const centerFill = cornerDot.paint ? paint('qr-center', cornerDot.paint, defs) : dotFill;
  const backgroundFill = paint('qr-paper', background, defs);

  const modules = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!matrix.get(y, x) || origins.some(([ox, oy]) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7)) continue;
      if (box && logo.hideDots && x + 1 > box.x - box.margin && x < box.x + box.width + box.margin
          && y + 1 > box.y - box.margin && y < box.y + box.height + box.margin) continue;
      modules.push(shape(x, y, 1, matrix.isReserved(y, x) ? 'square' : dots.style, matrix));
    }
  }

  const frames = origins.map(([x, y]) => shape(x, y, 7, cornerSquare.style) + shape(x + 1, y + 1, 5, cornerSquare.style)).join('');
  const centers = origins.map(([x, y]) => shape(x + 2, y + 2, 3, cornerDot.style)).join('');
  const image = box ? `<image x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" href="${logo.url}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><defs>${defs.join('')}</defs><rect width="${width}" height="${height}" fill="${backgroundFill}"/><g transform="translate(${left} ${top}) scale(${scale})"><path fill="${dotFill}" d="${modules.join('')}"/><path fill="${frameFill}" fill-rule="evenodd" d="${frames}"/><path fill="${centerFill}" d="${centers}"/>${image}</g></svg>`;
}

export async function rasterize(markup, format, { width, height }) {
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, `image/${format}`, .95));
    if (!blob || blob.type !== `image/${format}`) throw new Error('The browser could not export this format.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
