import { useState } from 'react';
import type { GameCtx } from '../App';
import { type Alignment, type Gender, type NewWrestler, type Style, DUTIES, GOD_REGIONS, createWrestler, regionName, rosterGoal, setDuty, standingDuties } from '../../engine';
import { Panel } from '../components';
import { setTheme, useTheme } from '../theme';
import { type Lang, getLang, setLang } from '../i18n';
import { exportWorld } from '../storage';
import { CopyReport } from '../ErrorBoundary';
import { dayPace, setDayPace } from '../DayTicker';
import { VERSION } from '../report';

const STYLES: Style[] = ['technician', 'brawler', 'highflyer', 'powerhouse', 'allrounder', 'entertainer', 'hardcore'];

export function SettingsPage({ world, refresh, go, slot }: GameCtx & { slot: string | null }) {
  const theme = useTheme();
  const [exported, setExported] = useState(false);
  const [pace, setPace] = useState(dayPace);
  return (
    <div className="grid settings">
      <Panel title="Look">
        <div className="seg-toggle" role="radiogroup" aria-label="Theme">
          {(['light', 'dark'] as const).map((t) => (
            <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>{t === 'light' ? 'Light mode' : 'Dark mode'}</button>
          ))}
        </div>
      </Panel>

      <Panel title="Between days">
        <div className="seg-toggle" role="radiogroup" aria-label="Between days">
          {([['posts', "The day's posts"], ['date', 'Just the date'], ['none', 'Nothing']] as const).map(([p, label]) => (
            <button key={p} role="radio" aria-checked={pace === p} className={pace === p ? 'on' : ''} onClick={() => { setDayPace(p); setPace(p); }}>{label}</button>
          ))}
        </div>
        <p className="small muted">What you see each time you press Advance.</p>
      </Panel>

      <Panel title="Language">
        <select className="fsel" value={getLang()} aria-label="Language" onChange={(e) => setLang(e.target.value as Lang)} data-no-i18n>
          <option value="en">English</option>
          <option value="es">Español</option>
        </select>
        <p className="small muted">{getLang() === 'es' ? 'Spanish covers the whole game: menus, stories, news and posts. Names of people, shows and titles stay as they are.' : 'Español covers the whole game: menus, stories, news and posts.'}</p>
      </Panel>

      <Panel title="Your save">
        <p className="small muted">Download this save as a file to keep a backup or move it to another browser. Load it from Load save on the main menu.</p>
        <button className="pill" disabled={!slot} onClick={async () => { await exportWorld(world); setExported(true); }}>Export save</button>
        {exported && <p className="small pos">Saved to your downloads.</p>}
      </Panel>

      <Panel title="Report a problem">
        <p className="small muted">Copy the details, say what you were doing, and send them with your save. They hold the game version, the page, the date in your save and any errors, and nothing about you.</p>
        <CopyReport world={world} />
        <p className="small muted">Version <span data-no-i18n>{VERSION}</span></p>
      </Panel>

      <Panel title="Assistant">
        <p className="small muted">Jobs your assistant handles every day. You get a message each time it acts. On holiday it does all of them.</p>
        {DUTIES.map(([id, label, text]) => (
          <label key={id} className="toggle-row">
            <input type="checkbox" checked={standingDuties(world).has(id)} onChange={(e) => { setDuty(world, id, e.target.checked); refresh(); }} />
            <span><strong>{label}</strong><br /><span className="small muted">{text}{id === 'signings' ? ` Keeps at least ${rosterGoal(world)} wrestlers.` : ''}</span></span>
          </label>
        ))}
      </Panel>

      <Panel title="God mode" wide>
        <label className="toggle-row">
          <input type="checkbox" checked={Boolean(world.godMode)} onChange={(e) => { world.godMode = e.target.checked; refresh(); }} />
          <span><strong>Turn on God mode</strong><br /><span className="small muted">Create wrestlers and edit anyone's skills, hidden traits, popularity, morale and condition from their profile.</span></span>
        </label>
        {world.godMode && <CreateWrestler world={world} refresh={refresh} go={go} />}
      </Panel>
    </div>
  );
}

function CreateWrestler({ world, refresh, go }: Pick<GameCtx, 'world' | 'refresh' | 'go'>) {
  const me = world.promotions[world.playerPromotionId];
  const [f, setF] = useState<NewWrestler>({
    name: '', gender: me.womenOnly ? 'female' : 'male', nationality: me.homeRegion, style: 'allrounder', alignment: 'face', age: 26, level: 60, popularity: 30, signToMe: true,
  });
  const set = <K extends keyof NewWrestler>(k: K, v: NewWrestler[K]) => setF({ ...f, [k]: v });
  const num = (k: 'age' | 'level' | 'popularity', label: string, min: number, max: number) => (
    <label className="god-field"><span className="small muted">{label}</span>
      <span className="god-range"><input type="range" min={min} max={max} value={f[k]} onChange={(e) => set(k, Number(e.target.value))} /><strong>{f[k]}</strong></span>
    </label>
  );
  return (
    <form className="god-form" onSubmit={(e) => { e.preventDefault(); const w = createWrestler(world, f); refresh(); go({ name: 'wrestler', id: w.id }); }}>
      <h4 className="sub">Create a wrestler</h4>
      <div className="god-grid">
        <label className="god-field"><span className="small muted">Ring name</span><input value={f.name} placeholder="Leave empty for a random name" onChange={(e) => set('name', e.target.value)} /></label>
        <label className="god-field"><span className="small muted">Gender</span>
          <select value={f.gender} onChange={(e) => set('gender', e.target.value as Gender)}><option value="male">Man</option><option value="female">Woman</option></select></label>
        <label className="god-field"><span className="small muted">From</span>
          <select value={f.nationality} onChange={(e) => set('nationality', e.target.value as NewWrestler['nationality'])}>{GOD_REGIONS.map((r) => <option key={r} value={r}>{regionName(r)}</option>)}</select></label>
        <label className="god-field"><span className="small muted">Style</span>
          <select value={f.style} onChange={(e) => set('style', e.target.value as Style)}>{STYLES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        <label className="god-field"><span className="small muted">Side</span>
          <select value={f.alignment} onChange={(e) => set('alignment', e.target.value as Alignment)}><option value="face">Face</option><option value="heel">Heel</option><option value="tweener">Tweener</option></select></label>
        {num('age', 'Age', 18, 55)}
        {num('level', 'Talent', 20, 99)}
        {num('popularity', 'Popularity at home', 0, 100)}
      </div>
      <label className="toggle-row"><input type="checkbox" checked={f.signToMe} onChange={(e) => set('signToMe', e.target.checked)} /> <span>Sign to {me.name} on a one-year deal (otherwise a free agent)</span></label>
      <button className="pill primary" type="submit">Create wrestler</button>
    </form>
  );
}
