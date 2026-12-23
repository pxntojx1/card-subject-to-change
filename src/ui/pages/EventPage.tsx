import { Linked, PLink, WLink, SideLink, SidesLink, TLink, WLinks } from '../links';
import type React from 'react';
import type { GameCtx } from '../App';
import { PRODUCTION, TALK_STYLES, formatDate, castOf, formatMoney, formatViewers, sideName, styleOf, type Segment } from '../../engine';
import { CountScore, Panel, Score, Stars } from '../components';

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** The rating breakdown as labelled factors; tone marks the ones that hurt or helped most. */
function factors(b: Record<string, number>, match: boolean): [string, string, string][] {
  if (!match) return [['Talk', String(b.talk), ''], ['Crowd', String(b.crowd), ''],
    ...(b.style ? [['Fit', signed(b.style), b.style < 0 ? 'neg' : 'pos'] as [string, string, string]] : []),
    ...(b.Story ? [['Story', signed(b.Story), b.Story < 0 ? 'neg' : 'pos'] as [string, string, string]] : []),
    ...(b.length ? [['Length', String(b.length), b.length < 0 ? 'neg' : ''] as [string, string, string]] : [])];
  const out: [string, string, string][] = [
    ['Performance', String(b.performance), ''], ['Crowd', String(b.crowd), ''], ['Heat', String(Math.round(b.heat ?? 0)), ''],
    ['Chemistry', signed(b.chemistry), b.chemistry <= -4 ? 'neg' : b.chemistry >= 4 ? 'pos' : ''],
    ['Styles', signed(b.styleClash), b.styleClash <= -4 ? 'neg' : ''], ['Finish', signed(b.finish), b.finish < 0 ? 'neg' : ''],
    ['Luck', signed(b.noise), ''],
  ];
  if (b.aim !== undefined) out.push(['Aim', signed(b.aim), b.aim < 0 ? 'neg' : 'pos']);
  if (b.classic) out.push(['Instant classic', `+${b.classic}`, 'gold']);
  for (const k of ['Ending', 'Run-in', 'Managers', 'Agent', 'Referee', 'Gimmicks', 'Crowd taste', 'Backstage']) if (Math.abs(b[k] ?? 0) >= 0.5) out.push([k, signed(b[k]), b[k] < 0 ? 'neg' : 'pos']);
  if (b.Build) out.push(['Build', signed(b.Build), 'pos']);
  if (b.blowoff !== undefined) out.push(['Blowoff', signed(b.blowoff), b.blowoff < 0 ? 'neg' : 'gold']);
  if (b.raw > b.cap - 8) out.push(['Time limit', String(Math.round(b.cap)), 'neg']);
  return out;
}

export function segmentLabel(world: GameCtx['world'], s: Segment): string {
  const name = (id: string) => world.wrestlers[id]?.name ?? '?';
  if (s.kind === 'match') return s.sides.map((side) => sideName(world, side)).join(' vs. ');
  const { a, b } = castOf(s);
  const info = TALK_STYLES[styleOf(s)];
  const who = b.length ? `${a.map(name).join(', ')} vs. ${b.map(name).join(', ')}` : s.participants.map(name).join(', ');
  return `${info.label}: ${who}`;
}

/** The segment's label with every name a link. */
export function SegmentLabel({ s }: { s: Segment }) {
  if (s.kind === 'match') return <SidesLink sides={s.sides} />;
  const { a, b } = castOf(s);
  const info = TALK_STYLES[styleOf(s)];
  return <>{info.label}: {b.length ? <><WLinks ids={a} sep=", " /> vs. <WLinks ids={b} sep=", " /></> : <WLinks ids={s.participants} sep=", " />}</>;
}

export function EventPage({ world, id }: GameCtx & { id: string }) {
  const ev = world.events[id];
  if (!ev?.result || !ev.card) return <p className="muted">This show has not happened yet.</p>;
  const r = ev.result;
  // Someone in two segments gets both changes; the ones who didn't move stay out of the list.
  const moved: Record<string, number> = {};
  for (const x of r.segments) for (const [id, d] of Object.entries(x.popularityChanges)) moved[id] = (moved[id] ?? 0) + d;
  const movers = Object.entries(moved).filter(([, d]) => Math.abs(d) >= 0.05).sort((a, b) => b[1] - a[1]);
  const profit = r.gate + r.tvRevenue + r.ppvRevenue + (r.merch ?? 0) - r.expenses;
  const name = (wid: string) => world.wrestlers[wid]?.name ?? '?';

  return (
    <div>
      <div className="event-head">
        <div>
          <h2>{ev.name}</h2>
          <div className="muted"><PLink id={ev.promotionId} />, {formatDate(world.startDate, ev.day)}</div>
        </div>
        <div className="event-score reveal-pop"><CountScore value={r.rating} /><Stars rating={r.rating} /></div>
      </div>
      <div className="grid">
        <Panel title="Card" wide>
          <table className="card-table report-card">
            <thead><tr><th>#</th><th>Segment</th><th>Result</th><th>Min</th><th>Rating</th><th>Why</th></tr></thead>
            <tbody>
              {ev.card.map((s, i) => {
                const sr = r.segments[i];
                const b = sr.breakdown;
                return (
                  <tr key={s.id} className="reveal-row" style={{ '--i': i } as React.CSSProperties}>
                    <td className="c-n">{i + 1}</td>
                    <td className="c-seg"><SegmentLabel s={s} />{s.kind === 'match' && s.titleId && <div className="small gold"><TLink id={s.titleId} /></div>}</td>
                    <td className="small c-res">{s.kind === 'match' ? (s.winner !== null ? <><SideLink ids={s.sides[s.winner]} /> ({s.finish.replace('_', ' ')})</> : 'No winner') : null}{(sr.match?.map((x) => x.text) ?? sr.beats?.map((x) => x.text) ?? sr.story ?? []).map((t) => <p key={t} className="seg-line"><Linked text={t} /></p>)}</td>
                    <td className="c-min">{s.minutes}</td>
                    <td className="nowrap c-rate"><Score value={sr.rating} /> {s.kind === 'match' && <Stars rating={sr.rating} />}</td>
                    <td className="small muted c-why">
                      <span className="factors">
                        {factors(b, s.kind === 'match').map(([k, v, tone]) => <span key={k} className={`factor ${tone}`}>{k} <b>{v}</b></span>)}
                      </span>
                      {sr.notes.map((n) => <div key={n}>• <Linked text={n} /></div>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel title="Business">
          <dl className="kv">
            <dt>Attendance</dt><dd>{r.attendance.toLocaleString('en-US')}</dd>
            <dt>Gate</dt><dd>{formatMoney(r.gate)}</dd>
            {r.tvRating !== undefined && <><dt>TV rating</dt><dd>{r.tvRating.toFixed(2)} ({formatViewers(r.viewers!)} viewers)</dd><dt>TV fee</dt><dd>{formatMoney(r.tvRevenue)}</dd></>}
            {r.ppvBuys !== undefined && <><dt>PPV buys</dt><dd>{r.ppvBuys.toLocaleString('en-US')} ({formatMoney(r.ppvRevenue)})</dd></>}
            {r.buzz && <><dt>Advertising</dt><dd>{r.buzz.attendance > 0 ? `+${Math.round(r.buzz.attendance * 100)}% crowd${r.tvRating !== undefined ? `, +${Math.round(r.buzz.viewers * 100)}% viewers` : ''}` : 'No effect'}{r.buzz.broken.length ? <span className="neg">. Broken promise: {r.buzz.broken.join(', ')}</span> : null}</dd></>}
            {r.merch !== undefined && <><dt>Merch</dt><dd>{formatMoney(r.merch)}</dd></>}
            {r.production && <><dt>Production</dt><dd>{PRODUCTION[r.production].label}</dd></>}
            {r.costs ? <>
              <dt>Venue</dt><dd className="neg">-{formatMoney(r.costs.venue)}</dd>
              <dt>Crew</dt><dd className="neg">-{formatMoney(r.costs.crew)}</dd>
              {r.costs.tv > 0 && <><dt>TV production</dt><dd className="neg">-{formatMoney(r.costs.tv)}</dd></>}
              {r.costs.talent > 0 && <><dt>Paid per appearance</dt><dd className="neg">-{formatMoney(r.costs.talent)}</dd></>}
            </> : <><dt>Expenses</dt><dd className="neg">-{formatMoney(r.expenses)}</dd></>}
            <dt>Show profit</dt><dd className={profit < 0 ? 'neg' : ''}>{formatMoney(profit)}</dd>
          </dl>
        </Panel>
        <Panel title="Popularity movers">
          {!movers.length && <p className="muted small">Nobody's popularity moved.</p>}
          <table>
            <tbody>
              {movers.map(([wid, d]) => (
                  <tr key={wid}><td><WLink id={wid}>{name(wid)}</WLink></td><td className={d > 0 ? 'pos' : 'neg'}>{d > 0 ? '+' : ''}{d.toFixed(1)}</td></tr>
                ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  );
}
