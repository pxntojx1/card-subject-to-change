import type { GameCtx } from '../App';
import { formatDate, formatMoney, type Segment } from '../../engine';
import { Panel, Score, Stars } from '../components';

export function segmentLabel(world: GameCtx['world'], s: Segment): string {
  const name = (id: string) => world.wrestlers[id]?.name ?? '?';
  if (s.kind === 'match') return s.sides.map((side) => side.map(name).join(' & ')).join(' vs. ');
  return `${s.kind === 'promo' ? 'Promo' : 'Angle'}: ${s.participants.map(name).join(', ')}`;
}

export function EventPage({ world, id }: GameCtx & { id: string }) {
  const ev = world.events[id];
  if (!ev?.result || !ev.card) return <p className="muted">This show has not happened yet.</p>;
  const r = ev.result;
  const name = (wid: string) => world.wrestlers[wid]?.name ?? '?';

  return (
    <div>
      <div className="event-head">
        <div>
          <h2>{ev.name}</h2>
          <div className="muted">{world.promotions[ev.promotionId].name} · {formatDate(world.startDate, ev.day)}</div>
        </div>
        <div className="event-score"><Score value={r.rating} /><Stars rating={r.rating} /></div>
      </div>
      <div className="grid">
        <Panel title="Card" wide>
          <table className="card-table">
            <thead><tr><th>#</th><th>Segment</th><th>Result</th><th>Min</th><th>Rating</th><th>Why</th></tr></thead>
            <tbody>
              {ev.card.map((s, i) => {
                const sr = r.segments[i];
                const b = sr.breakdown;
                return (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    <td>{segmentLabel(world, s)}{s.kind === 'match' && s.titleId && <div className="small gold">{world.titles[s.titleId].name}</div>}</td>
                    <td className="small">{s.kind === 'match' ? (s.winner !== null ? `${s.sides[s.winner].map(name).join(' & ')} (${s.finish.replace('_', ' ')})` : 'No winner') : ''}</td>
                    <td>{s.minutes}</td>
                    <td className="nowrap"><Score value={sr.rating} /> {s.kind === 'match' && <Stars rating={sr.rating} />}</td>
                    <td className="small muted">
                      {s.kind === 'match'
                        ? `Perf ${b.performance} · Crowd ${b.crowd} · Heat ${Math.round(b.heat ?? 0)} · Chem ${b.chemistry > 0 ? '+' : ''}${b.chemistry} · Style ${b.styleClash} · Finish ${b.finish} · Luck ${b.noise > 0 ? '+' : ''}${b.noise}${b.classic ? ` · CLASSIC +${b.classic}` : ''}${b.raw > b.cap - 8 ? ` · time cap ${Math.round(b.cap)}` : ''}`
                        : `Talk ${b.talk} · Crowd ${b.crowd}${b.length ? ` · Length ${b.length}` : ''}`}
                      {sr.notes.map((n) => <div key={n}>• {n}</div>)}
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
            {r.tvRating !== undefined && <><dt>TV rating</dt><dd>{r.tvRating.toFixed(2)} ({Math.round(r.viewers! / 1000)}K viewers)</dd><dt>TV fee</dt><dd>{formatMoney(r.tvRevenue)}</dd></>}
            {r.ppvBuys !== undefined && <><dt>PPV buys</dt><dd>{r.ppvBuys.toLocaleString('en-US')} ({formatMoney(r.ppvRevenue)})</dd></>}
            <dt>Expenses</dt><dd className="neg">-{formatMoney(r.expenses)}</dd>
            <dt>Show profit</dt><dd>{formatMoney(r.gate + r.tvRevenue + r.ppvRevenue - r.expenses)}</dd>
          </dl>
        </Panel>
        <Panel title="Popularity movers">
          <table>
            <tbody>
              {Object.entries(Object.assign({}, ...r.segments.map((s) => s.popularityChanges)) as Record<string, number>)
                .sort((a, b) => b[1] - a[1]).map(([wid, d]) => (
                  <tr key={wid}><td>{name(wid)}</td><td className={d >= 0 ? 'pos' : 'neg'}>{d > 0 ? '+' : ''}{d.toFixed(1)}</td></tr>
                ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  );
}
