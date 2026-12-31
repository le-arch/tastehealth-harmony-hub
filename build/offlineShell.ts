import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/** Cache the built application shell. Health records and remote requests stay outside this cache. */
export function offlineShell(): Plugin {
  let outputDir = '';
  return {
    name: 'tastehealth-offline-shell',
    apply: 'build',
    configResolved(config) {
      outputDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = resolve(dir, entry.name);
        return entry.isDirectory() ? walk(path) : [path];
      });
      const files = [
        ...walk(resolve(outputDir, 'assets')),
        ...['index.html', 'manifest.webmanifest', 'tastehealth-192.png', 'tastehealth-512.png'].map(name => resolve(outputDir, name)),
      ].filter(path => !path.endsWith('.map')).sort();
      const hash = createHash('sha256');
      files.forEach(path => hash.update(readFileSync(path)));
      const version = hash.digest('hex').slice(0, 16);
      const urls = files.map(path => '/' + relative(outputDir, path).split(sep).join('/'));
      writeFileSync(resolve(outputDir, 'sw.js'), `
const CACHE = 'tastehealth-shell-${version}';
const SHELL = ${JSON.stringify(urls)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('tastehealth-shell-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match('/index.html'))));
  } else if (SHELL.includes(url.pathname) && !url.search) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request).then(hit => hit || fetch(request))));
  }
});
`);
    },
  };
}
