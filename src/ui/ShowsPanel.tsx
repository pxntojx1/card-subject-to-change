import { useState } from 'react';
import {
  SHOW_MINUTES, TAPING, VENUES, PRODUCTION, PRODUCTION_LEVELS, dateOf, dayOf, displaced, draftFor, episodesAt, episodesOf, expectedProduction, maxEpisodes, planProblem,
  productionOf, recordable, showCosts, tapingCosts, tapingsOf, wouldRecord, type ProductionLevel, type Promotion, cancelShow, contractForTemplate,
  createShow, draftOf, formatDate, formatMoney, monthName, nextDate, showProblem, updateShow,
  type ShowCosts, type ShowDraft, type ShowTemplate, type VenueSize, type World,
} from '../engine';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKS: [number, string][] = [[1, 'First'], [2, 'Second'], [3, 'Third'], [4, 'Fourth'], [-1, 'Last']];
const KINDS: [ShowDraft['kind'], string][] = [['weekly_tv', 'TV show'], ['special', 'Special event'], ['house_show', 'House show'], ['taping', 'TV taping']];
const OFTEN: [ShowDraft['frequency'], string][] = [['once', 'Just this once'], ['weekly', 'Every week'], ['monthly', 'Once a month'], ['yearly', 'Once a year']];
const MINUTES = Array.from({ length: (SHOW_MINUTES.max - SHOW_MINUTES.min) / SHOW_MINUTES.step + 1 }, (_, i) => SHOW_MINUTES.min + i * SHOW_MINUTES.step);
const hours = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const total = (c: ShowCosts) => c.venue + c.crew + c.tv;

export function whenText(world: World, t: { frequency: ShowTemplate['frequency']; dayOfWeek: number; weekOfMonth?: number; month?: number; day?: number }) {
  if (t.frequency === 'once') return t.day === undefined ? 'No date yet' : formatDate(world.startDate, t.day);
  if (t.frequency === 'weekly') return `Every ${DAYS[t.dayOfWeek]}`;
  const wk = WEEKS.find(([n]) => n === (t.weekOfMonth ?? -1))?.[1] ?? 'Last';
  if (t.frequency === 'monthly') return `${wk} ${DAYS[t.dayOfWeek]} of each month`;
  return `${wk} ${DAYS[t.dayOfWeek]} of ${monthName(t.month ?? 0)}, once a year`;
}

/** What a new show looks like before the player changes anything: one night, on a day they picked or the next free one. */
export function newShow(world: World, day = nextFree(world)): ShowDraft {
  const me = world.promotions[world.playerPromotionId];
  return draftFor(world, day, {
    name: '', kind: 'special', durationMinutes: 150, venueSize: me.size === 'local' ? 'bar' : me.size === 'regional' ? 'hall' : 'arena',
    production: productionOf(me, {}), flagship: false,
  });
}

/** How often each kind of show can run. */
const oftenFor = (kind: ShowDraft['kind']) => OFTEN.filter(([f]) => (kind === 'taping' ? f === 'once' || f === 'monthly' : kind === 'weekly_tv' ? f !== 'once' : true));
const tapingName = (show?: ShowTemplate) => (show ? `${show.name} Taping`.slice(0, 40) : 'TV Taping');

/** Create a show or change one. `preset` starts a new one from a draft, for example a day picked on the calendar. */
export function ShowForm({ world, editing, preset, onDone }: { world: World; editing?: ShowTemplate; preset?: ShowDraft; onDone: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const [d, setD] = useState<ShowDraft>(() => (editing ? draftOf(editing, world) : preset ?? newShow(world)));
  const [problem, setProblem] = useState('');
  const change = (next: ShowDraft) => {
    // The flagship is a yearly special; changing either away from that drops the flag.
    if (next.kind !== 'special' || next.frequency !== 'yearly') next.flagship = false;
    setD(next); setProblem('');
  };
  const set = <K extends keyof ShowDraft>(k: K, v: ShowDraft[K]) => change({ ...d, [k]: v });
  const canRecord = recordable(world);
  const taping = d.kind === 'taping';
  const recorded = taping ? canRecord.find((s) => s.id === d.records?.showId) : undefined;

  /** A one-off keeps its date when it becomes a repeating show: that date is the first of many. */
  const pickDay = (day: number) => change({ ...d, ...draftFor(world, day, d), frequency: 'once' });
  const pickOften = (frequency: ShowDraft['frequency']) => {
    const next = { ...d, frequency };
    if (frequency === 'once' && next.day === undefined) Object.assign(next, draftFor(world, nextFree(world), d));
    if (taping) next.records = { ...d.records!, episodes: frequency === 'once' ? d.records?.episodes ?? Math.min(4, maxEpisodes(recorded?.durationMinutes ?? 60)) : undefined };
    change(next);
  };
  const pickKind = (kind: ShowDraft['kind']) => {
    const next: ShowDraft = { ...d, kind };
    if (!oftenFor(kind).some(([f]) => f === d.frequency)) next.frequency = kind === 'taping' ? 'monthly' : 'weekly';
    if (kind === 'taping') {
      const show = canRecord[0];
      if (show) {
        next.records = { showId: show.id, ...(next.frequency === 'once' ? { episodes: Math.min(4, maxEpisodes(show.durationMinutes)) } : {}) };
        next.venueSize = show.venueSize;
      }
      if (!d.name.trim()) next.name = tapingName(show);
    } else {
      delete next.records;
      if (d.name === tapingName(recorded)) next.name = '';
    }
    change(next);
  };
  const pickShow = (showId: string) => {
    const show = canRecord.find((s) => s.id === showId)!;
    const n = d.records?.episodes;
    change({ ...d, venueSize: show.venueSize, name: d.name === tapingName(recorded) ? tapingName(show) : d.name, records: { showId, ...(n ? { episodes: Math.min(n, maxEpisodes(show.durationMinutes)) } : {}) } });
  };
  const holder = me.shows.find((s) => s.flagship && s.id !== editing?.id);
  const makeFlagship = (on: boolean) =>
    change({ ...d, flagship: on, ...(on ? { frequency: 'yearly' as const, durationMinutes: Math.max(d.durationMinutes, 180) } : {}) });
  const tv = editing && contractForTemplate(world, editing.id);
  const save = () => {
    const why = showProblem(world, d, editing) || (editing ? updateShow(world, editing.id, d) : createShow(world, d));
    if (why) setProblem(why); else onDone();
  };
  // A show that already exists stays what it is: a one-off, a regular show or a taping.
  const kinds = KINDS.filter(([k]) => !editing || (editing.kind === 'taping' ? k === 'taping' : k !== 'taping' && (editing.frequency !== 'once' || k !== 'weekly_tv')));
  const often = oftenFor(d.kind).filter(([f]) => !editing || (editing.frequency === 'once') === (f === 'once'));
  const clash = d.frequency === 'once' && d.day === undefined ? '' : planProblem(world, d, editing);
  const out = clash ? [] : displaced(world, d, editing);
  return (
    <div className="show-form">
      <div className="create-grid">
        <label>Type <select value={d.kind} disabled={!!tv || kinds.length < 2} onChange={(e) => pickKind(e.target.value as ShowDraft['kind'])}>
          {kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
        <label>Name <input value={d.name} maxLength={40} placeholder={`${me.abbr} Uprising`} onChange={(e) => set('name', e.target.value)} /></label>
        {taping && canRecord.length > 0 && <>
          <label>Show to record <select value={d.records?.showId} onChange={(e) => pickShow(e.target.value)}>
            {canRecord.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></label>
          <label>Episodes <select value={d.records?.episodes ?? 0} onChange={(e) => set('records', { showId: d.records!.showId, ...(Number(e.target.value) ? { episodes: Number(e.target.value) } : {}) })}>
            {d.frequency !== 'once' && <option value={0}>All until the next taping</option>}
            {Array.from({ length: maxEpisodes(recorded?.durationMinutes ?? 60) - TAPING.min + 1 }, (_, i) => TAPING.min + i).map((n) => <option key={n} value={n}>{n}</option>)}
          </select></label>
        </>}
        <label>How often <select value={d.frequency} disabled={!!tv || often.length < 2} onChange={(e) => pickOften(e.target.value as ShowDraft['frequency'])}>
          {often.map(([f, l]) => <option key={f} value={f}>{l}</option>)}
        </select></label>
        {d.frequency === 'once' ? (
          <label>Date <input type="date" value={d.day === undefined ? '' : isoDay(world, d.day)} min={isoDay(world, world.day)}
            onChange={(e) => { if (e.target.value) pickDay(dayOf(world.startDate, new Date(`${e.target.value}T00:00:00Z`))); }} /></label>
        ) : (
          <label>Day <select value={d.dayOfWeek} onChange={(e) => set('dayOfWeek', Number(e.target.value))}>
            {DAYS.map((x, i) => <option key={x} value={i}>{x}</option>)}
          </select></label>
        )}
        {(d.frequency === 'monthly' || d.frequency === 'yearly') && (
          <label>Week of the month <select value={d.weekOfMonth} onChange={(e) => set('weekOfMonth', Number(e.target.value))}>
            {WEEKS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
          </select></label>
        )}
        {d.frequency === 'yearly' && (
          <label>Month <select value={d.month} onChange={(e) => set('month', Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{monthName(i)}</option>)}
          </select></label>
        )}
        {!taping && <label>Length <select value={d.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))}>
          {MINUTES.map((m) => <option key={m} value={m}>{hours(m)}</option>)}
        </select></label>}
        <label>Venue <select value={d.venueSize} onChange={(e) => set('venueSize', e.target.value as VenueSize)}>
          {(Object.keys(VENUES) as VenueSize[]).map((v) => <option key={v} value={v}>{VENUES[v].label}, {VENUES[v].capacity.toLocaleString('en-US')} seats, {formatMoney(VENUES[v].cost)}</option>)}
        </select></label>
        {!taping && <label>Production <select value={d.production} onChange={(e) => set('production', Number(e.target.value) as ProductionLevel)}>
          {PRODUCTION_LEVELS.map((l) => <option key={l} value={l}>{l}. {PRODUCTION[l].label}</option>)}
        </select></label>}
      </div>
      {d.kind === 'special' && d.frequency !== 'once' && (
        <label className={`flagship-pick ${d.flagship ? 'on' : ''}`}>
          <input type="checkbox" checked={Boolean(d.flagship)} onChange={(e) => makeFlagship(e.target.checked)} />
          <span>
            <b>Flagship event</b>
            <span className="small muted">The biggest night of your year. It runs once a year, draws far more fans and PPV buys, and is where belts change hands and feuds end.{holder ? ` It takes the spot from ${holder.name}.` : ''}</span>
          </span>
        </label>
      )}
      {taping
        ? recorded && <TapingLines world={world} me={me} show={recorded} d={d} editing={editing} />
        : <CostLine me={me} d={d} televised={Boolean(tv) || (d.kind === 'special' && me.size !== 'local')} />}
      {out.length > 0 && <p className="small warn">{out.length === 1
        ? `${out[0].name} gives up its date on ${formatDate(world.startDate, out[0].day, false)}: you run one show a night, and the bigger one stays.`
        : `${out[0].name} gives up ${out.length} dates in the next eight weeks: you run one show a night, and the bigger one stays.`}</p>}
      {editing && !taping && <p className="small muted">{whenText(world, d)}. {tv ? 'Its TV deal fixes the type and how often it runs. ' : ''}{d.frequency === 'once' ? 'A new date takes the card with it.' : 'Changes apply to every date still to come; a new date for a special only moves dates that have no card yet.'}</p>}
      <div className="row">
        <button className="primary" disabled={Boolean(clash)} onClick={save}>{editing ? 'Save changes' : taping ? 'Schedule the taping' : d.frequency === 'once' ? 'Add event' : 'Add show'}</button>
        <button className="pill ghost" onClick={onDone}>Cancel</button>
      </div>
      {(problem || clash) && <div className="neg small" role="alert">{problem || clash}</div>}
    </div>
  );
}

const isoDay = (world: World, day: number) => dateOf(world.startDate, day).toISOString().slice(0, 10);

/** The first day from tomorrow on with no show of ours. */
function nextFree(world: World) {
  let day = world.day + 1;
  while (Object.values(world.events).some((e) => e.promotionId === world.playerPromotionId && e.day === day)) day++;
  return day;
}

/** What a taping records, what it saves and what it costs you besides money. */
function TapingLines({ world, me, show, d, editing }: { world: World; me: Promotion; show: ShowTemplate; d: ShowDraft; editing?: ShowTemplate }) {
  const days = wouldRecord(world, d, editing);
  const n = days.length;
  const televised = Boolean(contractForTemplate(world, show.id));
  if (!n) return null;
  const night = tapingCosts(me, show, d.venueSize, n, televised);
  const apart = total(showCosts(me, show, televised)) * n;
  return (
    <div className="cost-line small">
      <span>{`${d.frequency === 'once' ? 'It records' : 'The first one records'} ${n === 1 ? '1 episode' : `${n} episodes`} of ${show.name}, to air on ${days.map((x) => shortDate(world, x)).join(', ')}.`}</span>
      <span>{`The whole night costs about ${formatMoney(total(night))}. Those episodes on nights of their own cost about ${formatMoney(apart)}. Wrestlers paid per appearance are paid once.`}</span>
      <span className="muted">In return you sell tickets for one night, the crowd gets tired in the last hours, spoilers cost some viewers, and a recorded card can't change.</span>
    </div>
  );
}

export const shortDate = (world: World, day: number) => formatDate(world.startDate, day, false).replace(/, \d{4}$/, '');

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
      <span>{d.frequency === 'once' ? 'It costs about' : 'Each show costs about'} <b>{formatMoney(c.venue + c.crew + c.tv)}</b>: venue {formatMoney(c.venue)}, crew {formatMoney(c.crew)}{televised ? `, TV production ${formatMoney(c.tv)}` : ''}, plus wrestlers paid per appearance.</span>
      <span className="muted">{productionVerdict(me, d.production)}</span>
    </div>
  );
}

/** The player's shows: rename, retime, add and cancel. Regular ones first, then tapings and one-offs by date. */
export function ShowsPanel({ world, refresh }: { world: World; refresh: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const done = () => { setEditing(null); refresh(); };
  const group = (t: ShowTemplate) => (t.frequency === 'once' ? 2 : t.kind === 'taping' ? 1 : 0);
  const shows = [...me.shows].sort((a, b) => group(a) - group(b) || (a.day ?? 0) - (b.day ?? 0));
  return (
    <div className="panel shows-panel">
      <div className="row">
        <h3>Your shows</h3>
        <span className="spacer" />
        {editing === null && <button className="pill" onClick={() => { setEditing('new'); setMsg(''); }}>New show</button>}
      </div>
      {editing === 'new' && <ShowForm world={world} onDone={done} />}
      <table className="shows-table">
        <thead><tr><th>Show</th><th>When</th><th>Length</th><th>Venue</th><th>Production</th><th>Cost per show</th><th>TV</th><th>Next</th><th /></tr></thead>
        <tbody>
          {shows.map((t) => {
            const recorded = t.records && me.shows.find((s) => s.id === t.records!.showId);
            const deal = contractForTemplate(world, recorded?.id ?? t.id);
            const next = nextDate(world, t.id);
            const eps = t.records ? nextEpisodes(world, t) : 0;
            if (editing === t.id) return <tr key={t.id}><td colSpan={9}><ShowForm world={world} editing={t} onDone={done} /></td></tr>;
            const cost = recorded ? tapingCosts(me, recorded, t.venueSize, eps, Boolean(deal)) : showCosts(me, t, Boolean(deal) || (t.kind === 'special' && me.size !== 'local'));
            const gone = [...episodesOf(world, t.id)].filter((e) => e.taped).length;
            return (
              <tr key={t.id}>
                <td><b>{t.name}</b>{t.flagship ? <span className="small gold"> flagship</span> : ''}<div className="small muted">{recorded ? <>Records {recorded.name}</> : KINDS.find(([k]) => k === t.kind)?.[1]}</div></td>
                <td className="small">{whenText(world, t)}</td>
                <td className="small">{recorded ? (eps === 1 ? '1 episode' : `${eps} episodes`) : hours(t.durationMinutes)}</td>
                <td className="small">{VENUES[t.venueSize].label}</td>
                <td className="small">{PRODUCTION[productionOf(me, recorded ?? t)].label}</td>
                <td className="small">{formatMoney(total(cost))}</td>
                <td className="small">{deal ? world.networks[deal.networkId]?.name : <span className="muted">No TV</span>}</td>
                <td className="small">{next !== undefined ? formatDate(world.startDate, next, false) : '–'}</td>
                <td><div className="show-actions">
                  {confirm === t.id ? (
                    <>
                      <span className="small">{tapingsOf(world, t.id).length ? 'Cancel this show and its tapings?' : 'Cancel this show?'}{gone > 0 && <> <span>{gone === 1 ? "The episode you recorded won't air." : `The ${gone} episodes you recorded won't air.`}</span></>}</span>
                      <button className="pill small-pill primary" onClick={() => { const why = cancelShow(world, t.id); setMsg(why); setConfirm(null); if (!why) refresh(); }}>Yes, cancel it</button>
                      <button className="pill small-pill ghost" onClick={() => setConfirm(null)}>Keep</button>
                    </>
                  ) : (
                    <>
                      <button className="pill small-pill ghost" disabled={editing !== null} onClick={() => { setEditing(t.id); setMsg(''); }}>Edit</button>
                      <button className="pill small-pill ghost" disabled={editing !== null} onClick={() => { setConfirm(t.id); setMsg(''); }}>{t.kind === 'taping' ? 'Cancel taping' : 'Cancel show'}</button>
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

/** How many episodes the next night of a taping records. */
function nextEpisodes(world: World, t: ShowTemplate) {
  const next = [...episodesOf(world, t.id)].filter((e) => !e.result).sort((a, b) => a.day - b.day)[0];
  return next ? episodesAt(world, next).length : t.records?.episodes ?? 4;
}
