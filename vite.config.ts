import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes sw.js at build time: a small service worker that stores every file of the
 * app on the device at install, so the game opens and plays with no connection.
 */
function offline(): Plugin {
  const walk = (dir: string, base = ''): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`, `${base}${e.name}/`) : [`${base}${e.name}`]));
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', ...Object.keys(bundle), ...walk('public')];
      const version = createHash('sha1').update(files.join('|')).update(Date.now().toString()).digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'final-bell-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own short-term copy, so the page stored always matches this version's files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('final-bell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const page = e.request.mode === 'navigate';
  // ignoreVary: the copy was stored by a plain request, and page scripts ask with slightly different headers
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then(
      (hit) => hit || fetch(e.request).catch(() => (page ? caches.match('./', { ignoreVary: true }) : Response.error())),
    ),
  );
});
`,
      });
    },
  };
}

export default defineConfig({
  // relative paths, so the build works from any web address or sub-folder
  base: './',
  plugins: [react(), offline()],
  server: { host: true, port: 5173 },
});
