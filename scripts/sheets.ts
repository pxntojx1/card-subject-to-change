// The world database as a spreadsheet, and back.
//
//   npm run sheets -- export [world.xlsx]   data/world/*.json -> one .xlsx (open it in Google Sheets or Excel)
//   npm run sheets -- import world.xlsx     the .xlsx -> data/world/*.json (then rebuild)
//
// In Google Sheets: File > Import > Upload the .xlsx; when done, File > Download > Microsoft Excel (.xlsx).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { databaseToSheets, formatJson, readXlsx, sheetsToDatabase, writeXlsx } from '../src/engine';

const dir = join(import.meta.dirname, '..', 'data', 'world');
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const [cmd, file] = process.argv.slice(2);

if (cmd === 'export') {
  const out = file ?? 'world.xlsx';
  const db = { ...read('database.json'), networks: read('networks.json'), promotions: read('promotions.json'), wrestlers: read('wrestlers.json'), teams: read('teams.json') };
  writeFileSync(out, writeXlsx(databaseToSheets(db)));
  console.log(`Wrote ${out}`);
} else if (cmd === 'import' && file) {
  const { db, warnings } = sheetsToDatabase(await readXlsx(new Uint8Array(readFileSync(file))));
  for (const w of warnings) console.warn(`! ${w}`);
  const { networks, promotions, wrestlers, teams, ...settings } = db;
  writeFileSync(join(dir, 'database.json'), formatJson(settings));
  if (networks) writeFileSync(join(dir, 'networks.json'), formatJson(networks));
  if (promotions) writeFileSync(join(dir, 'promotions.json'), formatJson(promotions));
  if (wrestlers) writeFileSync(join(dir, 'wrestlers.json'), formatJson(wrestlers));
  if (teams) writeFileSync(join(dir, 'teams.json'), formatJson(teams));
  console.log('Updated data/world/. Rebuild to use it.');
} else {
  console.log('Usage: npm run sheets -- export [world.xlsx] | import world.xlsx');
}
