import logoDark from './assets/logo-dark.png';
import logoLight from './assets/logo-light.png';
import { Icon } from './art';
import { setTheme, useTheme } from './theme';
import { useState } from 'react';
import type { SaveMeta } from './storage';
import { VERSION_NUMBER } from './report';
import { CopyReport } from './ErrorBoundary';

interface Props {
  saves: SaveMeta[];
  onLoad: (slot: string) => void;
  onNew: () => void;
  onDelete: (slot: string) => void;
  onExport: (slot: string) => void;
  /** The save just picked would not open. */
  broken?: boolean;
  /** Brings back a save's older copy as a new save. */
  onRestore: (slot: string) => Promise<boolean>;
  /** Resolves to an error message, or '' when the save was added. */
  onImport: (file: File) => Promise<string>;
}

function ago(ts: number) {
  if (!ts) return 'a while ago';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** First screen: start a new save or pick one up. */
export function TitleScreen({ saves, broken, onLoad, onNew, onDelete, onExport, onImport, onRestore }: Props) {
  const [view, setView] = useState<'menu' | 'load'>(broken ? 'load' : 'menu');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState('');
  const latest = saves[0];
  const theme = useTheme();

  return (
    <div className="title-screen">
      <button className="icon-btn theme-toggle" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} />
      </button>
      <div className="title-card">
        <img className="title-logo" src={theme === 'dark' ? logoLight : logoDark} alt="" width={92} height={100} />
        <p className="title-kicker">A wrestling booking game</p>
        <h1 className="title-word">Card Subject<br />To Change</h1>

        {view === 'menu' ? (
          <div className="title-menu">
            {latest && (
              <button className="title-btn primary" onClick={() => onLoad(latest.slot)}>
                <span>Continue</span>
                <small>{latest.promotion} · {latest.date}</small>
              </button>
            )}
            <button className={`title-btn ${latest ? '' : 'primary'}`} onClick={onNew}>
              <span>New save</span>
              <small>Pick a promotion and start booking</small>
            </button>
            <button className="title-btn" onClick={() => setView('load')}>
              <span>Load save</span>
              <small>{saves.length ? `${saves.length} save${saves.length === 1 ? '' : 's'}` : 'Or bring in a save file'}</small>
            </button>
          </div>
        ) : (
          <div className="title-load">
            <div className="title-load-head">
              <h2>Load save</h2>
              <button className="pill ghost" onClick={() => { setView('menu'); setDeleting(null); setImportMsg(''); }}>Back</button>
            </div>
            <p className="small muted">Saves live in this browser. To play on another site or computer, export a save here and import it there.</p>
            {broken && <div className="notice" role="alert"><span>That save would not open. Bring back its older copy if it has one, or export it and send it along with the details.</span><CopyReport /></div>}
            {saves.length === 0 && <p className="small">No saves in this browser yet.</p>}
            <ul className="save-list">
              {saves.map((s) => (
                <li key={s.slot} className="save-row">
                  <span className="save-abbr" aria-hidden="true">{s.abbr}</span>
                  <div className="save-info">
                    <strong>{s.promotion}</strong>
                    <span className="small muted">{s.date} · {s.money} · saved {ago(s.savedAt)}</span>
                    {s.backup && <button className="linkish small" title="Adds it to this list as a save of its own" onClick={async () => { setImportMsg((await onRestore(s.slot)) ? 'Imported the older copy.' : 'There is no older copy to bring back.'); }}>{`Bring back the copy from ${s.backup.date}`}</button>}
                  </div>
                  {deleting === s.slot ? (
                    <span className="save-confirm">
                      <span className="small">Delete this save?</span>
                      <button className="pill primary" onClick={() => { onDelete(s.slot); setDeleting(null); }}>Delete</button>
                      <button className="pill ghost" onClick={() => setDeleting(null)}>Keep</button>
                    </span>
                  ) : (
                    <span className="save-actions">
                      <button className="pill primary" onClick={() => onLoad(s.slot)}>Load</button>
                      <button className="pill ghost" aria-label={`Export ${s.promotion} save`} onClick={() => onExport(s.slot)}>Export</button>
                      <button className="pill ghost" aria-label={`Delete ${s.promotion} save`} onClick={() => setDeleting(s.slot)}>Delete</button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div className="row">
              <label className="pill ghost file-pill">
                Import a save file
                <input type="file" accept=".json,application/json" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const err = await onImport(f);
                  setImportMsg(err || `Imported ${f.name}.`);
                }} />
              </label>
              {importMsg && <span className={`small ${importMsg.startsWith('Imported') ? '' : 'neg'}`}>{importMsg}</span>}
            </div>
          </div>
        )}
      </div>
      <span className="title-version" data-no-i18n>{VERSION_NUMBER}</span>
    </div>
  );
}
