import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLEFILE=1 builds one self-contained index.html (used for shareable previews).
export default defineConfig({
  plugins: [react(), ...(process.env.SINGLEFILE ? [viteSingleFile()] : [])],
  // Some tests simulate months of play; give them room on slow machines.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
