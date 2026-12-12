import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Precache every emitted chunk, worker and font so lazy routes work offline. */
export function offlinePlugin(): Plugin {
  return {
    name: 'mindsprite-offline',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_options, bundle) {
      const publicFiles: string[] = [];
      const scan = async (directory: string, prefix = '') => {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          const relative = `${prefix}${entry.name}`;
          if (entry.isDirectory())
            await scan(resolve(directory, entry.name), `${relative}/`);
          else publicFiles.push(relative);
        }
      };
      await scan(resolve('public'));
      const files = [
        ...new Set(['index.html', ...Object.keys(bundle), ...publicFiles]),
      ].sort();
      const digest = createHash('sha256');
      for (const [name, item] of Object.entries(bundle)) {
        digest.update(name);
        digest.update(item.type === 'chunk' ? item.code : item.source);
      }
      for (const path of publicFiles)
        digest.update(await readFile(resolve('public', path)));
      // Version cache behavior too; a failed new install must never delete an active cache.
      digest.update(await readFile(resolve('scripts/offline-plugin.ts')));
      const version = digest.digest('hex').slice(0, 16);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const PREFIX = 'mindsprite-shell-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(files)};
const url = path => new URL(path, self.registration.scope).href;
self.addEventListener('install', event => event.waitUntil((async () => {
  try { const cache = await caches.open(CACHE); await cache.addAll(FILES.map(url)); }
  catch (error) { await caches.delete(CACHE); throw error; }
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('message', event => { if (event.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requested = new URL(event.request.url);
  if (requested.origin !== self.location.origin || !requested.href.startsWith(self.registration.scope)) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(CACHE)).match(url('index.html'), { ignoreVary: true })));
  } else if (FILES.some(path => url(path) === requested.href)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(event.request, { ignoreVary: true })) || fetch(event.request))());
  }
});
`,
      });
    },
  };
}
