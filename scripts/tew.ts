// Convert a Total Extreme Wrestling database (.mdb) into this game's database.
//
//   npm run tew -- TEW.mdb                                   list the companies
//   npm run tew -- TEW.mdb --companies WWE,AEW,NWA --player NWA --out world.xlsx   (or .json)
//
// Everyone who still wrestles but isn't signed to a chosen company becomes a free agent.
// The same conversion runs in the game: New game > load a custom database > pick the .mdb.
import { readFileSync, writeFileSync } from 'node:fs';
import MDBReader from 'mdb-reader';
import { databaseToSheets, formatJson, tewCompanies, tewToDatabase, writeXlsx } from '../src/engine';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && /\.mdb$|\.accdb$/i.test(a));
const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
if (!file) { console.log('Usage: npm run tew -- TEW.mdb [--companies A,B,C --player A --out world.xlsx]'); process.exit(1); }

const reader = new MDBReader(readFileSync(file));
const get = (name: string) => (reader.getTableNames().includes(name) ? reader.getTable(name).getData() : []) as Record<string, unknown>[];
const companies = tewCompanies(get);
const pick = opt('companies');
if (!pick) {
  for (const c of companies) console.log(`${c.active ? ' ' : 'x'} ${c.abbr.padEnd(14)} ${c.name.padEnd(48)} ${c.region.padEnd(8)} prestige ${String(c.prestige).padStart(3)}  roster ${c.roster}${c.womenOnly ? '  women' : ''}`);
  console.log('\nx = closed. Pick with --companies ABBR,ABBR --player ABBR --out file.xlsx');
  process.exit(0);
}
const find = (s: string) => companies.find((c) => c.abbr.toLowerCase() === s.trim().toLowerCase() || String(c.uid) === s.trim());
const chosen = pick.split(',').map((s) => { const c = find(s); if (!c) throw new Error(`No company "${s}"`); return c.uid; });
const player = opt('player') ? find(opt('player')!)?.uid ?? chosen[0] : chosen[0];
const { db, summary } = tewToDatabase(get, { companies: chosen, player });
const out = opt('out') ?? 'tew-world.xlsx';
writeFileSync(out, /\.json$/i.test(out) ? formatJson(db) : writeXlsx(databaseToSheets(db)));
console.log(`Wrote ${out}:`, summary);
