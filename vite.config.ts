import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { type Plugin, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Some dependencies (text decoders) carry a literal U+FFFD inside JS strings. Write it as an
 * escape so the built page is plain, valid UTF-8 everywhere it is served.
 */
const escapeReplacementChar = (): Plugin => ({
  name: 'escape-replacement-char',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const f of Object.values(bundle)) {
      if (f.type === 'chunk') f.code = f.code.replaceAll('\uFFFD', '\\uFFFD');
      else if (typeof f.source === 'string') f.source = f.source.replaceAll('\uFFFD', '\\uFFFD');
    }
  },
});

/** The hosted game can be added to a phone's home screen. The one-file build has no other files to link to. */
const installable = (): Plugin => ({
  name: 'installable',
  transformIndexHtml: () => [
    { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' }, injectTo: 'head' },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }, injectTo: 'head' },
  ],
});

/** Which commit a build came from, for bug reports. */
const build = () => {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
};

// SINGLEFILE=1 builds one self-contained index.html (used for shareable previews).
export default defineConfig({
  publicDir: process.env.SINGLEFILE ? false : 'public',
  plugins: [react(), ...(process.env.SINGLEFILE ? [viteSingleFile()] : [installable()]), escapeReplacementChar()],
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version), __BUILD__: JSON.stringify(build()) },
  // Some tests simulate months of play; give them room on slow machines.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
