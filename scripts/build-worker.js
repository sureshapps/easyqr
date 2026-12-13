import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

export async function buildWorker() {
  // Only Vite's public build output belongs in the offline shell.
  const assets = (await readdir('dist/assets')).sort().map(name => '/assets/' + name);
  const files = ['/index.html', '/manifest.webmanifest', '/easyqr-48.png', '/easyqr-maskable.png', '/easyqr-180.png', '/easyqr-192.png', '/easyqr-512.png', ...assets];
  const worker = await readFile(new URL('./worker.js', import.meta.url), 'utf8');
  const hash = createHash('sha256').update(worker);
  for (const path of files) hash.update(path).update(await readFile('dist' + path));
  const version = hash.digest('hex').slice(0, 16);
  await writeFile('dist/sw.js', `const cacheName = 'easyqr-shell-${version}';\nconst files = ${JSON.stringify(files)};\n${worker}`);
}
