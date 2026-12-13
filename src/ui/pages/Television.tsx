import { useState } from 'react';
import type { GameCtx } from '../App';
import {
  type ShowTemplate, acceptTvOffer, declineTvOffer, estimateViewers, tvRating, formatDate, formatMoney, regionName, weekdayName,
  contractForTemplate, canShop, CLAUSE_TEXT, networkInterest, tvShowKind,
  type World, type RatingsWarNight, wonNight, warRecord, warRivals, weekGrid, moveProblem, moveShowNight,
} from '../../engine';
import { Panel } from '../components';
import { TvDealDialog } from '../TvDealDialog';

export function TelevisionPage({ world, refresh }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const mine = Object.values(world.tvContracts).filter((c) => c.promotionId === me.id && c.endDay >= world.day);
  const weekly = me.shows.filter((s) => s.kind === 'weekly_tv' || s.kind === 'special');
  const [shopping, setShopping] = useState<ShowTemplate | null>(null);

  return (
    <div className="grid">
      <Panel title="Our shows on TV">
        {weekly.map((s) => {
          const c = contractForTemplate(world, s.id);
          const future = mine.filter((x) => x.showTemplateId === s.id && x.startDay > world.day);
          const per = tvShowKind(s);
          return (
            <div key={s.id} className="tv-deal">
              <div className="tv-deal-head">
                <h4>{s.name} <span className="muted small">{s.kind === 'special' ? 'Special' : `${weekdayName(s.dayOfWeek)}s`}, {s.durationMinutes} minutes</span></h4>
                {canShop(world, s.id) && <button className="pill small-pill" onClick={() => setShopping(s)}>{c ? 'Find a new deal' : s.kind === 'special' ? 'Sell streaming rights' : 'Find a network'}</button>}
              </div>
              {c ? (
                <>
                  <div>{world.networks[c.networkId].name}, {formatMoney(c.feePerEpisode)} per {per}, ends {formatDate(world.startDate, c.endDay, false)} ({Math.ceil((c.endDay - world.day) / 7)} weeks){c.cancelledDay !== undefined && <span className="neg"> Cancelled.</span>}</div>
                  {s.kind !== 'special' && <div className="small muted">Network target {c.targetRating.toFixed(2)}, average of the last 8 shows {c.history.length ? (c.history.slice(-8).reduce((a, h) => a + h.rating, 0) / Math.min(8, c.history.length)).toFixed(2) : '–'}</div>}
                  {(c.clauses ?? []).length > 0 && (
                    <div className="small">Conditions: {c.clauses!.map((k) => CLAUSE_TEXT[k].rule).join(' ')} {c.strikes ? <span className="neg">Warnings: {c.strikes} of 3.</span> : null}</div>
                  )}
                  {s.kind !== 'special' && <Sparkline values={c.history.slice(-26).map((h) => h.rating)} target={c.targetRating} />}
                </>
              ) : <div className={s.kind === 'special' ? 'muted' : 'neg'}>{s.kind === 'special' ? (me.size === 'local' ? 'Live crowd only, local promotions have no PPV' : 'Sold on PPV') : 'No TV deal, live crowd only'}</div>}
              {future.map((f) => <div key={f.id} className="small">Next: {world.networks[f.networkId].name} from {formatDate(world.startDate, f.startDay, false)} at {formatMoney(f.feePerEpisode)} per {per}</div>)}
            </div>
          );
        })}
      </Panel>
      <RatingsWar world={world} onChange={refresh} />
      {shopping && <TvDealDialog world={world} show={shopping} onClose={() => setShopping(null)} onDone={refresh} />}
    </div>
  );
}

/** The networks: who they reach, what we'd draw on each, and the offers on the table. */
export function NetworksPage({ world, refresh }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const offers = Object.values(world.tvOffers).filter((o) => o.promotionId === me.id && o.status === 'pending');
  const first = me.shows.find((s) => s.kind === 'weekly_tv');
  return (
    <div className="grid">
      <Panel title="Offers on the table">
        {offers.length === 0 && <p className="muted">No pending offers. Networks offer renewals 4 weeks before a deal ends and sometimes approach you about shows without TV. You can also pitch a show yourself.</p>}
        {offers.map((o) => (
          <div key={o.id} className="tv-deal">
            <h4>{world.networks[o.networkId].name} wants {me.shows.find((s) => s.id === o.showTemplateId)?.name}</h4>
            <div>{formatMoney(o.feePerEpisode)} per episode for {o.lengthWeeks} weeks, target {o.targetRating.toFixed(2)}, expires {formatDate(world.startDate, o.expiresDay, false)}</div>
            <div className="row">
              <button className="primary" onClick={() => { acceptTvOffer(world, o.id); refresh(); }}>Accept</button>
              <button onClick={() => { declineTvOffer(world, o.id); refresh(); }}>Decline</button>
            </div>
          </div>
        ))}
      </Panel>
      <Panel title="Networks" wide>
        <table>
          <thead><tr><th>Network</th><th>Type</th><th>Reach</th><th>Prestige</th><th title="If we aired on this network today">Our est. audience</th><th>Interest</th></tr></thead>
          <tbody>
            {Object.values(world.networks).map((n) => {
              const v = estimateViewers(me, n);
              return (
                <tr key={n.id}>
                  <td>{n.name}</td><td className="small">{n.type}</td>
                  <td className="small">{Object.entries(n.reach).map(([r, x]) => `${regionName(r as never)} ${x}%`).join(', ')}</td>
                  <td>{n.prestige}</td>
                  <td>{Math.round(v / 1000)}K <span className="muted small">({tvRating(v, n).toFixed(2)})</span></td>
                  <td className="small">{first ? networkInterest(world, n, first).label : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

function Sparkline({ values, target }: { values: number[]; target: number }) {
  if (values.length < 2) return null;
  const max = Math.max(target * 1.4, ...values);
  const w = 260, h = 48;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`).join(' ');
  const ty = h - (target / max) * h;
  return (
    <svg className="spark" width={w} height={h} role="img" aria-label="TV rating trend">
      <line x1={0} x2={w} y1={ty} y2={ty} className="target" />
      <polyline points={pts} />
    </svg>
  );
}

const fmtV = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}K`);

function RatingsWar({ world, onChange }: { world: World; onChange: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const rivals = warRivals(world);
  const [rival, setRival] = useState(rivals[0] ?? '');
  const shows = me.shows.filter((s) => s.kind === 'weekly_tv' && contractForTemplate(world, s.id));
  const [showId, setShowId] = useState(shows[0]?.id ?? '');
  const [msg, setMsg] = useState('');
  const show = shows.find((s) => s.id === showId);
  const grid = show ? weekGrid(world, show.id) : [];
  const cur = rivals.includes(rival) ? rival : rivals[0];

  return (
    <Panel title="Ratings war">
      {rivals.length === 0
        ? <p className="muted small">No head-to-head nights yet. When another promotion's TV show airs the same night on a network that reaches your viewers, the audience splits and every week becomes a fight.</p>
        : (
          <>
            <div className="war-records">
              {rivals.map((id) => {
                const r = warRecord(world, id);
                return (
                  <button key={id} className={`war-rec ${id === cur ? 'on' : ''}`} onClick={() => setRival(id)}>
                    <b>{world.promotions[id].abbr}</b>
                    <span>{r.wins}-{r.losses}</span>
                    <span className="small muted">{r.streak > 0 ? `Won the last ${r.streak}` : `Lost the last ${-r.streak}`}</span>
                  </button>
                );
              })}
            </div>
            {cur && <WarChart nights={warRecord(world, cur).nights.slice(-12)} us={me.abbr} them={world.promotions[cur].abbr} world={world} />}
          </>
        )}
      {show && (
        <>
          <h4 className="war-sub">Wrestling on TV each night</h4>
          {shows.length > 1 && (
            <select value={showId} onChange={(e) => setShowId(e.target.value)}>{shows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          )}
          <p className="small muted">Shows from other promotions on networks that share {show.name}'s audience.</p>
          <div className="week-grid">
            {grid.map((g) => {
              const here = g.dow === show.dayOfWeek;
              const why = moveProblem(world, show, g.dow);
              return (
                <div key={g.dow} className={`week-night ${here ? 'here' : ''}`}>
                  <div className="week-day">{weekdayName(g.dow)}</div>
                  {here && <div className="small"><b>{show.name}</b></div>}
                  {g.shows.map((x) => <div key={x.name} className="small">{x.name} <span className="muted">{x.overlap >= 0.6 ? 'same audience' : x.overlap >= 0.3 ? 'big overlap' : 'some overlap'}</span></div>)}
                  {!here && g.shows.length === 0 && <div className="small muted">Clear</div>}
                  {!here && (
                    <button className="ghost small" disabled={!!why} title={why}
                      onClick={() => {
                        if (!confirm(`Move ${show.name} to ${weekdayName(g.dow)}s? Booked shows move with it, some regulars will take a few weeks to find it, and a crowded night can pull your ratings under the network's target.`)) return;
                        const e = moveShowNight(world, me.id, show.id, g.dow);
                        setMsg(e || `${show.name} now airs on ${weekdayName(g.dow)}s.`);
                        onChange();
                      }}>Move here</button>
                  )}
                </div>
              );
            })}
          </div>
          {show.movedDay !== undefined && moveProblem(world, show, (show.dayOfWeek + 1) % 7)?.startsWith('It moved') && <div className="small muted">{moveProblem(world, show, (show.dayOfWeek + 1) % 7)}</div>}
          {msg && <div className="small">{msg}</div>}
        </>
      )}
    </Panel>
  );
}

const US = '#0a9e98', THEM = '#e8833a';

function WarChart({ world, nights, us, them }: { world: World; nights: RatingsWarNight[]; us: string; them: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  if (!nights.length) return null;
  const W = 520, H = 170, L = 44, R = 46, T = 10, B = 22;
  const max = Math.max(0.01, ...nights.flatMap((n) => [n.mineRating, n.theirsRating])) * 1.1;
  const x = (i: number) => L + (nights.length === 1 ? (W - L - R) / 2 : (i / (nights.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = (k: 'mineRating' | 'theirsRating') => nights.map((n, i) => `${x(i)},${y(n[k])}`).join(' ');
  const ticks = [0, 0.5, 1].map((f) => max * f / 1.1);
  const last = nights[nights.length - 1];
  let ly1 = y(last.mineRating), ly2 = y(last.theirsRating);
  if (Math.abs(ly1 - ly2) < 12) { const m = (ly1 + ly2) / 2; const up = ly1 < ly2; ly1 = m + (up ? -6 : 6); ly2 = m + (up ? 6 : -6); }
  const h = hover !== null ? nights[hover] : null;
  return (
    <div className="war-chart">
      <div className="war-chart-head">
        <span className="small muted">TV rating, last {nights.length} {nights.length === 1 ? 'night' : 'nights'}</span>
        <button className="ghost small" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
      </div>
      {table ? (
        <table>
          <thead><tr><th>Date</th><th>{us} rating</th><th>{us} viewers</th><th>{them} rating</th><th>{them} viewers</th><th>Winner</th></tr></thead>
          <tbody>{[...nights].reverse().map((n) => (
            <tr key={n.eventId + n.rivalEventId}><td>{formatDate(world.startDate, n.day, false)}</td><td>{n.mineRating.toFixed(2)}</td><td>{fmtV(n.mine)}</td><td>{n.theirsRating.toFixed(2)}</td><td>{fmtV(n.theirs)}</td><td>{wonNight(n) ? us : them}</td></tr>
          ))}</tbody>
        </table>
      ) : (
        <div className="war-plot">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`TV rating: ${us} against ${them}`}
            onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => {
              const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
              const px = ((e.clientX - r.left) / r.width) * W;
              let best = 0;
              nights.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
              setHover(best);
            }}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="war-grid" />
                <text x={L - 6} y={y(t) + 4} textAnchor="end" className="war-axis">{t.toFixed(2)}</text>
              </g>
            ))}
            {h && <line x1={x(hover!)} x2={x(hover!)} y1={T} y2={H - B} className="war-cross" />}
            <polyline points={line('theirsRating')} fill="none" stroke={THEM} strokeWidth={2} strokeLinejoin="round" />
            <polyline points={line('mineRating')} fill="none" stroke={US} strokeWidth={2} strokeLinejoin="round" />
            {nights.map((n, i) => (
              <g key={i}>
                <circle cx={x(i)} cy={y(n.theirsRating)} r={hover === i ? 5 : 3} fill={THEM} stroke="var(--panel)" strokeWidth={2} />
                <circle cx={x(i)} cy={y(n.mineRating)} r={hover === i ? 5 : 3} fill={US} stroke="var(--panel)" strokeWidth={2} />
              </g>
            ))}
            <text x={W - R + 8} y={ly1 + 4} className="war-label">{us}</text>
            <text x={W - R + 8} y={ly2 + 4} className="war-label">{them}</text>
          </svg>
          {h && (
            <div className="war-tip" style={{ left: `${(x(hover!) / W) * 100}%`, transform: `translateX(${hover! === 0 && nights.length > 1 ? 0 : hover! === nights.length - 1 && nights.length > 1 ? -100 : -50}%)`, ...(Math.min(y(h.mineRating), y(h.theirsRating)) < H / 2 ? { bottom: `${(B / H) * 100 + 4}%` } : { top: 0 }) }}>
              <div className="small muted">{formatDate(world.startDate, h.day, false)}</div>
              <div><i style={{ background: US }} />{us} {h.mineRating.toFixed(2)} <span className="muted small">{fmtV(h.mine)} viewers</span></div>
              <div><i style={{ background: THEM }} />{them} {h.theirsRating.toFixed(2)} <span className="muted small">{fmtV(h.theirs)} viewers</span></div>
              <div className="small">{wonNight(h) ? `${us} won the night` : `${them} won the night`}{Math.abs(h.mineRating - h.theirsRating) < 0.01 ? ' by a hair' : ''}</div>
              <div className="small muted">{h.lostMine > 0 ? `The clash cost you about ${fmtV(h.lostMine)} viewers` : ''}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
