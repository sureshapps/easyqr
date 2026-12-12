import jsQR from 'jsqr';

// Decode the actual export locally, including its embedded logo and compression.
export async function checkExport(blob, expected) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // Only the central square contains QR data, even for rectangular exports.
    for (const size of new Set([Math.min(side, 1024), Math.min(side * 3, 512)])) {
      canvas.width = canvas.height = size;
      ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      const pixels = ctx.getImageData(0, 0, size, size);
      const result = jsQR(pixels.data, size, size);
      if (result) return result.data === expected;
    }
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}
