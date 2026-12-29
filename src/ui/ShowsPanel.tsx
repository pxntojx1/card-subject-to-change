import { useState } from 'react';
import {
  SHOW_MINUTES, TAPING, VENUES, dealOf, episodeCosts, firstTaping, tapingPlanOf, tvShows, type Recording, PRODUCTION, PRODUCTION_LEVELS, dateOf, dayOf, displaced, draftFor, episodesAt, episodesOf, expectedProduction, planProblem,
  productionOf, tapingCosts, type ProductionLevel, type Promotion, cancelShow, contractForTemplate,
  createShow, draftOf, formatDate, formatMoney, monthName, nextDate, showProblem, updateShow,
  type ShowCosts, type ShowDraft, type ShowTemplate, type VenueSize, type World,
} from '../engine';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKS: [number, string][] = [[1, 'First'], [2, 'Second'], [3, 'Third'], [4, 'Fourth'], [-1, 'Last']];
const KINDS: [ShowDraft['kind'], string][] = [['weekly_tv', 'TV show'], ['special', 'Special event'], ['house_show', 'House show']];
const HOW: [Recording, string, string][] = [
  ['live', 'Live', 'Wrestled the night it airs. The full TV audience, at the full price.'],
  ['weekly', 'Weekly tapings', 'Recorded a few days ahead, every week. No live feed to pay for, a few viewers less.'],
  ['monthly', 'Monthly tapings', 'A month of episodes in one night. By far the cheapest, but the crowd tires, results leak and a recorded card can\'t change.'],
];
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

/** How a TV show is made, in a line. */
export function recordingText(world: World, t: ShowTemplate) {
  const me = world.promotions[world.playerPromotionId];
  const plan = tapingPlanOf(me, t.id);
  if (!plan) return 'Live';
  return plan.frequency === 'weekly' ? `Taped every ${DAYS[plan.dayOfWeek]}` : `Taped once a month, on the ${(WEEKS.find(([n]) => n === (plan.weekOfMonth ?? -1))?.[1] ?? 'Last').toLowerCase()} ${DAYS[plan.dayOfWeek]}`;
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
const oftenFor = (kind: ShowDraft['kind']) => OFTEN.filter(([f]) => (kind === 'weekly_tv' ? f !== 'once' : true));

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

  /** A one-off keeps its date when it becomes a repeating show: that date is the first of many. */
  const pickDay = (day: number) => change({ ...d, ...draftFor(world, day, d), frequency: 'once' });
  const pickOften = (frequency: ShowDraft['frequency']) => {
    const next = { ...d, frequency };
    if (frequency === 'once' && next.day === undefined) Object.assign(next, draftFor(world, nextFree(world), d));
    if (frequency !== 'weekly') next.recording = 'live';
    change(next);
  };
  const pickKind = (kind: ShowDraft['kind']) => {
    const next: ShowDraft = { ...d, kind };
    if (!oftenFor(kind).some(([f]) => f === d.frequency)) next.frequency = 'weekly';
    if (kind === 'weekly_tv') {
      if (d.kind !== 'weekly_tv') { next.frequency = 'weekly'; next.durationMinutes = Math.min(120, d.durationMinutes); }
      next.recording = d.recording ?? 'live';
    } else { delete next.recording; delete next.offTv; }
    change(next);
  };
  /** Taping nights start on a night of yours that's free: two or three days before the show for weekly ones, the show's own for monthly ones. */
  const pickRecording = (recording: Recording) => {
    const busy = (x: number) => me.shows.some((s) => s.id !== editing?.id && s.id !== own?.id && s.frequency === 'weekly' && s.dayOfWeek === x);
    const before = [2, 3, 1, 4, 5, 6].map((n) => (d.dayOfWeek - n + 7) % 7);
    change({ ...d, recording, ...(recording === 'live' ? {} : recording === 'weekly' ? { tapeDay: before.find((x) => !busy(x)) ?? before[0] } : { tapeDay: d.dayOfWeek, tapeWeek: d.tapeWeek ?? 1 }) });
  };
  const holder = me.shows.find((s) => s.flagship && s.id !== editing?.id);
  const makeFlagship = (on: boolean) =>
    change({ ...d, flagship: on, ...(on ? { frequency: 'yearly' as const, durationMinutes: Math.max(d.durationMinutes, 180) } : {}) });
  const own = editing && tapingPlanOf(me, editing.id);
  const deal = dealOf(world, me.id, 'tv');
  // Would this show get a place in the TV deal? The ones already on the list go first.
  const ahead = tvShows(me).filter((s) => s.id !== editing?.id);
  const place = editing && !editing.offTv && editing.kind === 'weekly_tv' ? tvShows(me).indexOf(editing) : ahead.length;
  const onAir = d.kind === 'weekly_tv' && !d.offTv && Boolean(deal) && place < deal!.shows;
  const save = () => {
    const why = showProblem(world, d, editing) || (editing ? updateShow(world, editing.id, d) : createShow(world, d));
    if (why) setProblem(why); else onDone();
  };
  // A show that already exists stays what it is: a one-off or a regular show.
  const kinds = KINDS.filter(([k]) => !editing || editing.frequency !== 'once' || k !== 'weekly_tv');
  const often = oftenFor(d.kind).filter(([f]) => !editing || (editing.frequency === 'once') === (f === 'once'));
  const clash = d.frequency === 'once' && d.day === undefined ? '' : planProblem(world, d, editing);
  const out = clash ? [] : displaced(world, d, editing);
  return (
    <div className="show-form">
      <div className="create-grid">
        <label>Type <select value={d.kind} disabled={kinds.length < 2} onChange={(e) => pickKind(e.target.value as ShowDraft['kind'])}>
          {kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
        <label>Name <input value={d.name} maxLength={40} placeholder={`${me.abbr} Uprising`} onChange={(e) => set('name', e.target.value)} /></label>
        <label>How often <select value={d.frequency} disabled={often.length < 2} onChange={(e) => pickOften(e.target.value as ShowDraft['frequency'])}>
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
      {d.kind === 'weekly_tv' && d.frequency === 'weekly' && (
        <RecordingPick world={world} me={me} d={d} editing={editing} onAir={onAir} onPick={pickRecording} onChange={change} />
      )}
      {d.kind === 'weekly_tv' && (
        <label className={`flagship-pick ${d.offTv ? '' : 'on'}`}>
          <input type="checkbox" checked={!d.offTv} onChange={(e) => set('offTv', !e.target.checked)} />
          <span>
            <b>Put it on TV</b>
            <span className="small muted">{!deal ? 'You have no TV deal yet. It goes on the air when you sign one.' : d.offTv ? 'It plays to the crowd in the building only.' : onAir ? `It airs on ${world.networks[deal.networkId].name}.` : `Your deal with ${world.networks[deal.networkId].name} has no room for it, so it plays to live crowds only. Take another show off TV, or ask for new terms.`}</span>
          </span>
        </label>
      )}
      {d.kind === 'special' && d.frequency !== 'once' && (
        <label className={`flagship-pick ${d.flagship ? 'on' : ''}`}>
          <input type="checkbox" checked={Boolean(d.flagship)} onChange={(e) => makeFlagship(e.target.checked)} />
          <span>
            <b>Flagship event</b>
            <span className="small muted">The biggest night of your year. It runs once a year, draws far more fans and PPV buys, and is where belts change hands and feuds end.{holder ? ` It takes the spot from ${holder.name}.` : ''}</span>
          </span>
        </label>
      )}
      <CostLine me={me} d={d} editing={editing} televised={onAir || (d.kind === 'special' && (me.size !== 'local' || Boolean(dealOf(world, me.id, 'specials'))))} />
      {out.length > 0 && <p className="small warn">{out.length === 1
        ? `${out[0].name} gives up its date on ${formatDate(world.startDate, out[0].day, false)}: you run one show a night, and the bigger one stays.`
        : `${out[0].name} gives up ${out.length} dates in the next eight weeks: you run one show a night, and the bigger one stays.`}</p>}
      {editing && <p className="small muted">{whenText(world, d)}. {d.frequency === 'once' ? 'A new date takes the card with it.' : 'Changes apply to every date still to come; a new date for a special only moves dates that have no card yet.'}</p>}
      <div className="row">
        <button className="primary" disabled={Boolean(clash)} onClick={save}>{editing ? 'Save changes' : d.frequency === 'once' ? 'Add event' : 'Add show'}</button>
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

/** Live or taped: three ways to make a weekly TV show, with what each episode costs. */
function RecordingPick({ world, me, d, editing, onAir, onPick, onChange }: {
  world: World; me: Promotion; d: ShowDraft; editing?: ShowTemplate; onAir: boolean; onPick: (how: Recording) => void; onChange: (d: ShowDraft) => void;
}) {
  const how = d.recording ?? 'live';
  const first = firstTaping(world, d, editing);
  const show = { ...d, id: '' } as ShowTemplate;
  return (
    <div className="rec-pick">
      <span className="rec-title">How it's made</span>
      <div className="choice-list cols" role="radiogroup" aria-label="How it's made">
        {HOW.map(([k, label, text]) => (
          <button key={k} type="button" role="radio" aria-checked={how === k} className={`choice ${how === k ? 'on' : ''}`} onClick={() => onPick(k)}
            disabled={k === 'monthly' && d.durationMinutes > TAPING.monthlyMinutes}>
            <span className="choice-head"><strong>{label}</strong><span className="choice-cost">{formatMoney(total(episodeCosts(me, show, onAir, k)))}</span></span>
            <span className="small muted">{k === 'monthly' && d.durationMinutes > TAPING.monthlyMinutes ? 'Only for shows of two hours or less.' : text}</span>
          </button>
        ))}
      </div>
      {how !== 'live' && (
        <div className="create-grid">
          {how === 'monthly' && <label>Taping week <select value={d.tapeWeek ?? 1} onChange={(e) => onChange({ ...d, tapeWeek: Number(e.target.value) })}>
            {WEEKS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
          </select></label>}
          <label>Taping night <select value={d.tapeDay ?? d.dayOfWeek} onChange={(e) => onChange({ ...d, tapeDay: Number(e.target.value) })}>
            {DAYS.map((x, i) => (how === 'weekly' && i === d.dayOfWeek ? null : <option key={x} value={i}>{x}</option>))}
          </select></label>
        </div>
      )}
      {first && first.airs.length > 0 && <p className="small">{`First taping on ${shortDate(world, first.night)}: ${first.airs.length === 1 ? 'the episode' : `the ${first.airs.length} episodes`} of ${first.airs.map((x) => shortDate(world, x)).join(', ')}. Until then it goes out live.`}</p>}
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

function CostLine({ me, d, editing, televised }: { me: Promotion; d: ShowDraft; editing?: ShowTemplate; televised: boolean }) {
  const c = episodeCosts(me, { ...d, id: editing?.id ?? '' }, televised, d.kind === 'weekly_tv' && d.frequency === 'weekly' ? d.recording ?? 'live' : 'live');
  return (
    <div className="cost-line small">
      <span>{PRODUCTION[d.production].blurb}</span>
      <span>{d.frequency === 'once' ? 'It costs about' : d.kind === 'weekly_tv' ? 'Each episode costs about' : 'Each show costs about'} <b>{formatMoney(c.venue + c.crew + c.tv)}</b>: venue {formatMoney(c.venue)}, crew {formatMoney(c.crew)}{televised ? `, TV production ${formatMoney(c.tv)}` : ''}, plus wrestlers paid per appearance.</span>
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
  // A taped show's nights are part of the show, not a show of their own.
  const shows = me.shows.filter((s) => s.kind !== 'taping' || s.frequency === 'once').sort((a, b) => group(a) - group(b) || (a.day ?? 0) - (b.day ?? 0));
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
            const own = tapingPlanOf(me, t.id);
            const deal = contractForTemplate(world, recorded?.id ?? t.id);
            const next = nextDate(world, t.id);
            const eps = t.records ? nextEpisodes(world, t) : 0;
            if (editing === t.id) return <tr key={t.id}><td colSpan={9}><ShowForm world={world} editing={t} onDone={done} /></td></tr>;
            const cost = recorded ? tapingCosts(me, recorded, t.venueSize, eps, Boolean(deal)) : episodeCosts(me, t, Boolean(deal) || (t.kind === 'special' && me.size !== 'local'));
            const gone = [...episodesOf(world, t.id)].filter((e) => e.taped).length;
            return (
              <tr key={t.id}>
                <td><b>{t.name}</b>{t.flagship ? <span className="small gold"> flagship</span> : ''}<div className="small muted">{recorded ? <>Records {recorded.name}</> : KINDS.find(([k]) => k === t.kind)?.[1]}</div></td>
                <td className="small">{whenText(world, t)}{t.kind === 'weekly_tv' && t.frequency === 'weekly' && <div className="muted">{recordingText(world, t)}</div>}</td>
                <td className="small">{recorded ? (eps === 1 ? '1 episode' : `${eps} episodes`) : hours(t.durationMinutes)}</td>
                <td className="small">{VENUES[t.venueSize].label}</td>
                <td className="small">{PRODUCTION[productionOf(me, recorded ?? t)].label}</td>
                <td className="small">{formatMoney(total(cost))}</td>
                <td className="small">{deal ? world.networks[deal.networkId]?.name : <span className="muted">No TV</span>}</td>
                <td className="small">{next !== undefined ? formatDate(world.startDate, next, false) : '–'}</td>
                <td><div className="show-actions">
                  {confirm === t.id ? (
                    <>
                      <span className="small">{own ? 'Cancel this show and its tapings?' : 'Cancel this show?'}{gone > 0 && <> <span>{gone === 1 ? "The episode you recorded won't air." : `The ${gone} episodes you recorded won't air.`}</span></>}</span>
                      <button className="pill small-pill primary" onClick={() => { const why = cancelShow(world, t.id); setMsg(why); setConfirm(null); if (!why) refresh(); }}>Yes, cancel it</button>
                      <button className="pill small-pill ghost" onClick={() => setConfirm(null)}>Keep</button>
                    </>
                  ) : (
                    <>
                      {!recorded && <button className="pill small-pill ghost" disabled={editing !== null} onClick={() => { setEditing(t.id); setMsg(''); }}>Edit</button>}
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
