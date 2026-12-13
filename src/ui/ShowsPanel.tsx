import { useState } from 'react';
import {
  MAX_SHOWS, SHOW_MINUTES, VENUES, PRODUCTION, PRODUCTION_LEVELS, expectedProduction, productionOf, showCosts, type ProductionLevel, type Promotion, cancelShow, contractForTemplate, createShow, draftOf, formatDate, formatMoney, monthName, nextDate, showProblem, updateShow,
  type ShowDraft, type ShowTemplate, type VenueSize, type World,
} from '../engine';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKS: [number, string][] = [[1, 'First'], [2, 'Second'], [3, 'Third'], [4, 'Fourth'], [-1, 'Last']];
const KINDS: [ShowDraft['kind'], string][] = [['weekly_tv', 'TV show'], ['special', 'Special event'], ['house_show', 'House show']];
const MINUTES = Array.from({ length: (SHOW_MINUTES.max - SHOW_MINUTES.min) / SHOW_MINUTES.step + 1 }, (_, i) => SHOW_MINUTES.min + i * SHOW_MINUTES.step);
const hours = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

export function whenText(t: { frequency: ShowTemplate['frequency']; dayOfWeek: number; weekOfMonth?: number; month?: number }) {
  if (t.frequency === 'weekly') return `Every ${DAYS[t.dayOfWeek]}`;
  const wk = WEEKS.find(([n]) => n === (t.weekOfMonth ?? -1))?.[1] ?? 'Last';
  if (t.frequency === 'monthly') return `${wk} ${DAYS[t.dayOfWeek]} of each month`;
  return `${wk} ${DAYS[t.dayOfWeek]} of ${monthName(t.month ?? 0)}, once a year`;
}

function ShowForm({ world, editing, onDone }: { world: World; editing?: ShowTemplate; onDone: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const [d, setD] = useState<ShowDraft>(editing ? draftOf(editing, world) : {
    name: '', kind: 'special', frequency: 'monthly', dayOfWeek: 0, weekOfMonth: -1, month: 0,
    durationMinutes: 150, venueSize: me.size === 'local' ? 'bar' : me.size === 'regional' ? 'hall' : 'arena',
    production: productionOf(me, {}),
    flagship: false,
  });
  const [problem, setProblem] = useState('');
  const set = <K extends keyof ShowDraft>(k: K, v: ShowDraft[K]) => {
    const next = { ...d, [k]: v };
    // The flagship is a yearly special; changing either away from that drops the flag.
    if ((k === 'kind' && v !== 'special') || (k === 'frequency' && v !== 'yearly')) next.flagship = false;
    setD(next); setProblem('');
  };
  const holder = me.shows.find((s) => s.flagship && s.id !== editing?.id);
  const makeFlagship = (on: boolean) => {
    setD({ ...d, flagship: on, ...(on ? { frequency: 'yearly' as const, weekOfMonth: d.weekOfMonth, durationMinutes: Math.max(d.durationMinutes, 180) } : {}) });
    setProblem('');
  };
  const tv = editing && contractForTemplate(world, editing.id);
  const save = () => {
    const why = showProblem(world, d, editing) || (editing ? updateShow(world, editing.id, d) : createShow(world, d));
    if (why) setProblem(why); else onDone();
  };
  return (
    <div className="show-form">
      <div className="create-grid">
        <label>Name <input value={d.name} maxLength={40} placeholder={`${me.abbr} Uprising`} onChange={(e) => set('name', e.target.value)} /></label>
        <label>Type <select value={d.kind} disabled={!!tv} onChange={(e) => set('kind', e.target.value as ShowDraft['kind'])}>
          {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
        <label>How often <select value={d.frequency} disabled={!!tv} onChange={(e) => set('frequency', e.target.value as ShowDraft['frequency'])}>
          <option value="weekly">Every week</option><option value="monthly">Once a month</option><option value="yearly">Once a year</option>
        </select></label>
        <label>Day <select value={d.dayOfWeek} onChange={(e) => set('dayOfWeek', Number(e.target.value))}>
          {DAYS.map((x, i) => <option key={x} value={i}>{x}</option>)}
        </select></label>
        {d.frequency !== 'weekly' && (
          <label>Week of the month <select value={d.weekOfMonth} onChange={(e) => set('weekOfMonth', Number(e.target.value))}>
            {WEEKS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
          </select></label>
        )}
        {d.frequency === 'yearly' && (
          <label>Month <select value={d.month} onChange={(e) => set('month', Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{monthName(i)}</option>)}
          </select></label>
        )}
        <label>Length <select value={d.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))}>
          {MINUTES.map((m) => <option key={m} value={m}>{hours(m)}</option>)}
        </select></label>
        <label>Venue <select value={d.venueSize} onChange={(e) => set('venueSize', e.target.value as VenueSize)}>
          {(Object.keys(VENUES) as VenueSize[]).map((v) => <option key={v} value={v}>{VENUES[v].label}, {VENUES[v].capacity.toLocaleString('en-US')} seats, {formatMoney(VENUES[v].cost)}</option>)}
        </select></label>
        <label>Production <select value={d.production} onChange={(e) => set('production', Number(e.target.value) as ProductionLevel)}>
          {PRODUCTION_LEVELS.map((l) => <option key={l} value={l}>{l}. {PRODUCTION[l].label}</option>)}
        </select></label>
      </div>
      {d.kind === 'special' && (
        <label className={`flagship-pick ${d.flagship ? 'on' : ''}`}>
          <input type="checkbox" checked={Boolean(d.flagship)} onChange={(e) => makeFlagship(e.target.checked)} />
          <span>
            <b>Flagship event</b>
            <span className="small muted">The biggest night of your year. It runs once a year, draws far more fans and PPV buys, and is where belts change hands and feuds end.{holder ? ` It takes the spot from ${holder.name}.` : ''}</span>
          </span>
        </label>
      )}
      <CostLine me={me} d={d} televised={Boolean(tv) || (d.kind === 'special' && me.size !== 'local')} />
      <p className="small muted">{whenText(d)}. {tv ? 'Its TV deal fixes the type and how often it runs. ' : ''}Changes apply to every date still to come; a new date for a special only moves dates that have no card yet.</p>
      <div className="row">
        <button className="primary" onClick={save}>{editing ? 'Save changes' : 'Add show'}</button>
        <button className="pill ghost" onClick={onDone}>Cancel</button>
      </div>
      {problem && <div className="neg small">{problem}</div>}
    </div>
  );
}

/** What fans expect from the production, in words. */
export function productionVerdict(p: Promotion, level: ProductionLevel) {
  const gap = level - expectedProduction(p);
  if (gap <= -1.5) return 'Fans expect a lot more: it will feel cheap and hurt the show.';
  if (gap <= -0.5) return 'A bit below what fans expect.';
  if (gap < 0.5) return 'About what fans expect.';
  if (gap < 1.5) return 'Above what fans expect: the show feels bigger.';
  return 'Far beyond what fans expect: impressive, but costly for what it adds.';
}

function CostLine({ me, d, televised }: { me: Promotion; d: ShowDraft; televised: boolean }) {
  const c = showCosts(me, d, televised);
  return (
    <div className="cost-line small">
      <span>{PRODUCTION[d.production].blurb}</span>
      <span>Each show costs about <b>{formatMoney(c.venue + c.crew + c.tv)}</b>: venue {formatMoney(c.venue)}, crew {formatMoney(c.crew)}{televised ? `, TV production ${formatMoney(c.tv)}` : ''}, plus wrestlers paid per appearance.</span>
      <span className="muted">{productionVerdict(me, d.production)}</span>
    </div>
  );
}

/** The player's recurring shows: rename, retime, add and cancel. */
export function ShowsPanel({ world, refresh }: { world: World; refresh: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const done = () => { setEditing(null); refresh(); };
  return (
    <div className="panel shows-panel">
      <div className="row">
        <h3>Your shows</h3>
        <span className="spacer" />
        {editing === null && me.shows.length < MAX_SHOWS && <button className="pill" onClick={() => { setEditing('new'); setMsg(''); }}>New show</button>}
      </div>
      {editing === 'new' && <ShowForm world={world} onDone={done} />}
      <table className="shows-table">
        <thead><tr><th>Show</th><th>When</th><th>Length</th><th>Venue</th><th>Production</th><th>Cost per show</th><th>TV</th><th>Next</th><th /></tr></thead>
        <tbody>
          {me.shows.map((t) => {
            const deal = contractForTemplate(world, t.id);
            const next = nextDate(world, t.id);
            if (editing === t.id) return <tr key={t.id}><td colSpan={9}><ShowForm world={world} editing={t} onDone={done} /></td></tr>;
            return (
              <tr key={t.id}>
                <td><b>{t.name}</b>{t.flagship ? <span className="small gold"> flagship</span> : ''}<div className="small muted">{KINDS.find(([k]) => k === t.kind)?.[1]}</div></td>
                <td className="small">{whenText(t)}</td>
                <td className="small">{hours(t.durationMinutes)}</td>
                <td className="small">{VENUES[t.venueSize].label}</td>
                <td className="small">{PRODUCTION[productionOf(me, t)].label}</td>
                <td className="small">{(() => { const c = showCosts(me, t, Boolean(deal) || (t.kind === 'special' && me.size !== 'local')); return formatMoney(c.venue + c.crew + c.tv); })()}</td>
                <td className="small">{deal ? world.networks[deal.networkId]?.name : <span className="muted">No TV</span>}</td>
                <td className="small">{next !== undefined ? formatDate(world.startDate, next, false) : '–'}</td>
                <td><div className="show-actions">
                  {confirm === t.id ? (
                    <>
                      <span className="small">Cancel this show?</span>
                      <button className="pill small-pill primary" onClick={() => { const why = cancelShow(world, t.id); setMsg(why); setConfirm(null); if (!why) refresh(); }}>Yes, cancel it</button>
                      <button className="pill small-pill ghost" onClick={() => setConfirm(null)}>Keep</button>
                    </>
                  ) : (
                    <>
                      <button className="pill small-pill ghost" disabled={editing !== null} onClick={() => { setEditing(t.id); setMsg(''); }}>Edit</button>
                      <button className="pill small-pill ghost" disabled={editing !== null} onClick={() => { setConfirm(t.id); setMsg(''); }}>Cancel show</button>
                    </>
                  )}
                </div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {msg && <p className="neg small">{msg}</p>}
    </div>
  );
}
