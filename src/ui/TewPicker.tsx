import { useMemo, useState } from 'react';
import { type TewCompany, type TewTables, databaseToSheets, regionName, tewCompanies, tewToDatabase, writeXlsx } from '../engine';
import { download } from './storage';

/** Read a TEW .mdb file into a table getter. */
export async function readMdb(file: File): Promise<{ get: TewTables; title: string }> {
  const { Buffer } = await import('buffer');
  // mdb-reader's dependencies expect a couple of Node globals.
  const g = globalThis as { Buffer?: unknown; process?: unknown };
  g.Buffer ??= Buffer;
  g.process ??= { env: {}, browser: true, version: '', versions: {}, nextTick: (f: (...a: unknown[]) => void, ...a: unknown[]) => queueMicrotask(() => f(...a)) };
  const { default: MDBReader } = await import('mdb-reader');
  const reader = new MDBReader(Buffer.from(await file.arrayBuffer()) as never);
  const names = new Set(reader.getTableNames());
  const cache = new Map<string, Record<string, unknown>[]>();
  const get: TewTables = (name) => {
    if (!cache.has(name)) cache.set(name, names.has(name) ? (reader.getTable(name).getData() as Record<string, unknown>[]) : []);
    return cache.get(name)!;
  };
  if (!names.has('tblWorker') || !names.has('tblFed')) throw new Error('This is not a Total Extreme Wrestling database.');
  const title = String(get('tblInfo')[0]?.Title ?? file.name);
  return { get, title };
}

const regionLabel = (r: string) => (r === 'other' ? 'Other' : regionName(r as never));

/** Choose which companies of a TEW database come into the game, and which one you run. */
export function TewPicker({ get, title, onStart, onCancel }: {
  get: TewTables; title: string;
  onStart: (db: Record<string, unknown>) => void; onCancel: () => void;
}) {
  const companies = useMemo(() => tewCompanies(get), [get]);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [player, setPlayer] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState('');
  const shown = companies.filter((c) => c.active || closed);
  const nClosed = companies.filter((c) => !c.active).length;

  const toggle = (c: TewCompany) => {
    const next = new Set(chosen);
    if (next.has(c.uid)) next.delete(c.uid); else next.add(c.uid);
    setChosen(next);
    if (!next.has(player ?? -1)) setPlayer(next.size ? [...next][0] : null);
    else if (player === null) setPlayer(c.uid);
  };
  const build = () => tewToDatabase(get, { companies: [...chosen], player: player ?? [...chosen][0] }).db;
  const run = (f: () => void) => { try { setError(''); f(); } catch (e) { setError((e as Error).message); } };
  const me = companies.find((c) => c.uid === player);

  return (
    <div className="tew-picker">
      <h3>{title}</h3>
      <p className="muted small">Pick the companies to bring into the game and the one you run. Anyone still wrestling who isn't signed to one of them becomes a free agent.</p>
      <div className="tew-list">
        <table>
          <thead><tr><th>Include</th><th>You run</th><th>Company</th><th>Based in</th><th>Prestige</th><th>Roster</th></tr></thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.uid} className={chosen.has(c.uid) ? 'on' : ''}>
                <td><input type="checkbox" aria-label={`Include ${c.name}`} checked={chosen.has(c.uid)} onChange={() => toggle(c)} /></td>
                <td><input type="radio" name="tew-player" aria-label={`Run ${c.name}`} disabled={!chosen.has(c.uid)} checked={player === c.uid} onChange={() => setPlayer(c.uid)} /></td>
                <td><b>{c.abbr}</b> <span className="muted small">{c.name}{c.womenOnly ? ', women\'s' : ''}{c.active ? '' : ', closed'}</span></td>
                <td className="small">{regionLabel(c.region)}</td>
                <td>{c.prestige}</td>
                <td>{c.roster || <span className="muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nClosed > 0 && (
        <label className="check-row small"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Show closed companies ({nClosed})</label>
      )}
      <p className="small">
        {chosen.size === 0 ? 'No companies picked yet.' : `${chosen.size} ${chosen.size === 1 ? 'company' : 'companies'}. You run ${me?.name ?? '?'}.`}
      </p>
      <div className="row">
        <button className="primary" disabled={!chosen.size} onClick={() => run(() => onStart(build()))}>Start new game</button>
        <button className="pill ghost" disabled={!chosen.size} onClick={() => run(() => void download('tew-world.xlsx', writeXlsx(databaseToSheets(build()))))}>Download as a spreadsheet</button>
        <button className="pill ghost" onClick={onCancel}>Cancel</button>
      </div>
      {error && <div className="neg small">{error}</div>}
    </div>
  );
}
