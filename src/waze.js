export function wazeLink(input) {
  const value = input.trim();
  const coords = value.match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  if (coords) {
    const lat = Number(coords[1]);
    const lon = Number(coords[2]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      throw new Error('Latitude must be between −90 and 90 and longitude between −180 and 180.');
    }
    return `https://www.waze.com/ul?ll=${lat},${lon}&navigate=yes`;
  }
  if (/^(?:https?:\/\/)?(?:www\.)?waze\.com\//i.test(value)) {
    const link = new URL(value.replace(/^(?:https?:\/\/)?/i, 'https://'));
    if (link.pathname !== '/' || link.search) return link.href;
  }
  throw new Error('Paste a Waze destination link or enter latitude, longitude.');
}
