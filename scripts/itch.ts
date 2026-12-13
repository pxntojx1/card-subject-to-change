// Build the game and pack it for itch.io: dist/itch.zip with index.html at the top.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { zipStore } from '../src/engine/db/xlsx';

execSync('npx tsc --noEmit -p .', { stdio: 'inherit' });
execSync('npx vite build', { stdio: 'inherit', env: { ...process.env, SINGLEFILE: '1' } });
const html = new Uint8Array(readFileSync('dist/index.html'));
writeFileSync('dist/itch.zip', zipStore([{ name: 'index.html', data: html }]));
console.log(`dist/itch.zip ready (${Math.round(html.length / 1024)} KB). Upload it to itch.io as an HTML game.`);
