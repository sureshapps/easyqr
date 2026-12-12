import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import { renderDesign } from '../src/design.js';

test('oversized square logos use high correction and a bounded central cutout', () => {
  const data = 'https://easyqr.my/';
  const size = QRCode.create(data, { errorCorrectionLevel: 'H' }).modules.size;
  const style = { style: 'rounded', paint: { color: '#101010' } };
  const design = {
    width: 1024, height: 1024, margin: 0, background: { color: '#ffffff' },
    dots: style, cornerSquare: style, cornerDot: style,
    qr: { mode: 'auto', version: 0, errorCorrectionLevel: 'L' },
    logo: { size: .4, ratio: 1, hideDots: true, margin: 0, url: 'test.png' },
  };
  const svg = renderDesign(data, design);
  assert.ok(svg.includes('scale(' + 1024 / (size + 8) + ')'));
  const edge = Number(svg.match(/<image [^>]*width="([\d.]+)"/)[1]);
  assert.ok(edge > 0 && edge <= size * .2);
  assert.equal((size - edge) % 2, 0);
});
