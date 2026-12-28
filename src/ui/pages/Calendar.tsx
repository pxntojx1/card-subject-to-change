import { useEffect, useRef, useState } from 'react';
import type { GameCtx } from '../App';
import { ShowForm, ShowsPanel, newShow, shortDate } from '../ShowsPanel';
import { Icon } from '../art';
import { Stars } from '../components';
import { contractWith, dateOf, dayOf, episodesAt, formatDate, formatMoney, goOnHoliday, isOpen, monthName, plannedDates, resultOf, upcomingEvents, type ScheduledEvent } from '../../engine';

export function ShowsPage({ world, refresh }: GameCtx) {
  return <ShowsPanel world={world} refresh={refresh} />;
}

/** The last ten shows the player ran, each opening its show report. */
export function HistoryPage({ world, go }: GameCtx) {
  const me = world.playerPromotionId;
  const shows = Object.values(world.events).filter((e) => e.promotionId === me && e.result).sort((a, b) => b.day - a.day).slice(0, 10);
  if (!shows.length) return <section className="panel"><p className="muted">No shows yet. Once your first show runs, its report shows up here.</p></section>;
  return (
    <section className="panel">
      <div className="panel-head"><h3>Your last {shows.length} shows</h3></div>
      <table className="plain-table history-table">
        <thead><tr><th>Date</th><th>Show</th><th>Rating</th><th className="num">Crowd</th><th className="num">Viewers</th><th className="num">Profit</th></tr></thead>
        <tbody>
          {shows.map((e) => {
            const r = e.result!;
            const profit = r.gate + r.tvRevenue + r.ppvRevenue + (r.merch ?? 0) - r.expenses;
            return (
              <tr key={e.id} className="history-row" onClick={() => go({ name: 'event', id: e.id })}>
                <td className="small muted">{formatDate(world.startDate, e.day)}</td>
                <td><button className="linkish name-link" onClick={(ev) => { ev.stopPropagation(); go({ name: 'event', id: e.id }); }}>{e.name}</button></td>
                <td><Stars rating={r.rating} /></td>
                <td className="num">{r.attendance.toLocaleString('en-US')}</td>
                <td className="num">{r.viewers ? r.viewers.toLocaleString('en-US') : '-'}</td>
                <td className={`num ${profit < 0 ? 'loss' : ''}`}>{formatMoney(profit)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function CalendarPage({ world, go, refresh }: GameCtx) {
  const [onlyMine, setOnlyMine] = useState(true);
  const [offset, setOffset] = useState(0);
  const [holiday, setHoliday] = useState(false);
  const [adding, setAdding] = useState<number | null>(null);
  const me = world.promotions[world.playerPromotionId];
  const now = dateOf(world.startDate, world.day);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const firstDay = dayOf(world.startDate, monthStart);
  const start = firstDay - monthStart.getUTCDay(); // the Sunday on or before the 1st
  const days = Array.from({ length: 42 }, (_, i) => start + i);
  const events = Object.values(world.events).filter((e) => !onlyMine || e.promotionId === me.id);
  const planned = plannedDates(world, days[0], days[41]);
  const openShow = (e: ScheduledEvent) => {
    if (resultOf(e)) go({ name: 'event', id: e.id });
    else if (e.promotionId === me.id) go({ name: 'booking', id: e.id });
  };
  /** The chip's second line: what a recording means for that date. */
  const note = (e: ScheduledEvent) => {
    if (e.kind === 'taping') { const n = episodesAt(world, e).length; return n === 1 ? '1 episode' : `${n} episodes`; }
    if (e.taped) return 'Recorded';
    return e.night !== undefined && !e.result ? `Tapes ${shortDate(world, e.night)}` : '';
  };
  // Deals that run out: our wrestlers' contracts and our TV deals.
  const endings = new Map<number, { label: string; id?: string; kind: 'contract' | 'tv' }[]>();
  const add = (d: number, x: { label: string; id?: string; kind: 'contract' | 'tv' }) => endings.set(d, [...(endings.get(d) ?? []), x]);
  for (const w of Object.values(world.wrestlers)) {
    const c = contractWith(w, me.id);
    if (c && !w.retired && c.endDay >= days[0] && c.endDay <= days[41]) add(c.endDay, { label: w.name, id: w.id, kind: 'contract' });
  }
  for (const c of Object.values(world.tvContracts)) {
    if (c.promotionId === me.id && c.endDay >= days[0] && c.endDay <= days[41]) add(c.endDay, { label: `${world.networks[c.networkId].name} deal`, kind: 'tv' });
  }

  return (
    <div>
      <div className="row cal-title">
        <div className="cal-nav">
          <button className="icon-btn" aria-label="Previous month" onClick={() => setOffset(offset - 1)}><Icon name="prev" size={18} /></button>
          <h2>{monthName(monthStart.getUTCMonth())} {monthStart.getUTCFullYear()}</h2>
          <button className="icon-btn" aria-label="Next month" onClick={() => setOffset(offset + 1)}><Icon name="next" size={18} /></button>
          <button className="pill small-pill" disabled={offset === 0} onClick={() => setOffset(0)}>Today</button>
        </div>
        <label className="small"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only my promotion</label>
        <span className="spacer" />
        <button className="pill" onClick={() => setHoliday(true)}>Go on holiday</button>
      </div>
      <div className="calendar">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="cal-head">{d}</div>)}
        {days.map((d) => {
          const evs = events.filter((e) => e.day === d);
          const date = dateOf(world.startDate, d);
          const other = date.getUTCMonth() !== monthStart.getUTCMonth();
          const free = d >= world.day;
          return (
            // Any empty spot of a day works; the button in its corner is there for the keyboard and screen readers.
            <div key={d} className={`cal-day ${d === world.day ? 'today' : ''} ${d < world.day ? 'past' : ''} ${other ? 'other-month' : ''} ${free ? 'can-add' : ''}`}
              onClick={free ? (e) => { if (!(e.target as HTMLElement).closest('button')) setAdding(d); } : undefined}>
              <div className="cal-date">
                <span>{date.getUTCDate() === 1 ? `${monthName(date.getUTCMonth()).slice(0, 3)} 1` : date.getUTCDate()}</span>
                {free && <button className="cal-add" aria-label={`Add an event on ${formatDate(world.startDate, d)}`} title="Add an event" onClick={() => setAdding(d)}><Icon name="plus" size={14} /></button>}
              </div>
              {evs.map((e) => {
                const r = resultOf(e);
                const extra = note(e);
                const inside = <>
                  <span>{onlyMine ? '' : `${world.promotions[e.promotionId].abbr} `}{e.name.replace(world.promotions[e.promotionId].abbr + ' ', '')}{extra && <span className="cal-note">{extra}</span>}</span>
                  {r && <span className="cal-rating">{Math.round(r.rating)}</span>}
                </>;
                const cls = `cal-ev kind-${e.kind} ${e.flagship ? 'flagship' : ''} ${e.promotionId === me.id ? 'mine' : ''}`;
                const title = `${e.name}, ${formatDate(world.startDate, e.day)}${extra ? `. ${extra}` : ''}`;
                return r || e.promotionId === me.id
                  ? <button key={e.id} className={cls} title={title} onClick={() => openShow(e)}>{inside}</button>
                  : <div key={e.id} className={cls} title={title}>{inside}</div>;
              })}
              {planned.filter((x) => x.day === d).map((x) => (
                <div key={x.show.id} className={`cal-ev planned kind-${x.show.kind} ${x.show.flagship ? 'flagship' : ''}`} title={`${x.show.name}. Planned`}>
                  <span>{onlyMine ? '' : `${me.abbr} `}{x.show.name.replace(me.abbr + ' ', '')}</span>
                </div>
              ))}
              {(endings.get(d) ?? []).map((x, i) => (
                <button key={i} className={`cal-end ${x.kind}`} title={x.kind === 'contract' ? `${x.label}'s contract ends` : `The ${x.label} ends`}
                  onClick={() => (x.id ? go({ name: 'wrestler', id: x.id }) : go({ name: 'networks' }))}>
                  {x.kind === 'contract' ? 'Contract ends: ' : 'Ends: '}{x.label}
                </button>
              ))}
            </div>
          );
        })}
      </div>
      <p className="muted small">Click a day to add an event. Your weekly shows and specials go on the calendar by themselves, and you can book them eight weeks ahead; the faded ones are planned further out. You run one show a night: a one-off or yearly event takes the date from a monthly special, and a monthly special from a weekly show.</p>
      {adding !== null && <AddShowDialog world={world} day={adding} onClose={() => setAdding(null)} onDone={() => { setAdding(null); refresh(); }} />}
      {holiday && <HolidayDialog world={world} onClose={() => setHoliday(false)} onGo={(until) => { goOnHoliday(world, until); setHoliday(false); refresh(); go({ name: 'inbox' }); }} />}
    </div>
  );
}

/** A new event on the day the player clicked. */
function AddShowDialog({ world, day, onClose, onDone }: { world: GameCtx['world']; day: number; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const before = useRef(world.promotions[world.playerPromotionId].shows.length);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="seg-dialog nego add-show" aria-labelledby="add-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id="add-title">New event</h2>
      <ShowForm world={world} preset={newShow(world, day)} onDone={() => (world.promotions[world.playerPromotionId].shows.length > before.current ? onDone() : onClose())} />
    </dialog>
  );
}

function HolidayDialog({ world, onClose, onGo }: { world: GameCtx['world']; onClose: () => void; onGo: (untilDay: number) => void }) {
  const special = upcomingEvents(world, world.playerPromotionId, 120).find((e) => e.kind === 'special' && isOpen(e));
  const options: [string, number][] = [['One week', world.day + 7], ['Two weeks', world.day + 14], ['Four weeks', world.day + 28]];
  if (special) options.push([`Until ${special.name} (you book that one)`, special.day]);
  const [pick, setPick] = useState(0);
  const until = options[pick][1];
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="seg-dialog nego holiday" aria-labelledby="hol-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
        <h2 id="hol-title">Go on holiday</h2>
        <p className="small muted">Your assistant books every show, handles the press, renews contracts, signs free agents if the roster runs short, and takes TV and sponsor deals. Messages that need an answer wait for you. You come back on {formatDate(world.startDate, until)}.</p>
        <div className="choice-list" role="radiogroup">
          {options.map(([label], i) => (
            <button key={label} role="radio" aria-checked={pick === i} className={`choice ${pick === i ? 'on' : ''}`} onClick={() => setPick(i)}><strong>{label}</strong></button>
          ))}
        </div>
        <div className="nego-actions">
          <button className="pill ghost" onClick={onClose}>Stay</button>
          <span className="spacer" />
          <button className="pill primary" autoFocus onClick={() => onGo(until)}>Go</button>
        </div>
    </dialog>
  );
}
