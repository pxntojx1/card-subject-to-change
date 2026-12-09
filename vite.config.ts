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

// SINGLEFILE=1 builds one self-contained index.html (used for shareable previews).
export default defineConfig({
  plugins: [react(), ...(process.env.SINGLEFILE ? [viteSingleFile()] : []), escapeReplacementChar()],
  // Some tests simulate months of play; give them room on slow machines.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
