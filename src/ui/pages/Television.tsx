import { useState } from 'react';
import type { GameCtx } from '../App';
import {
  type ShowTemplate, acceptTvOffer, declineTvOffer, estimateViewers, tvRating, formatDate, formatMoney, regionName, weekdayName,
  contractForTemplate, canShop, CLAUSE_TEXT, networkInterest, tvShowKind,
} from '../../engine';
import { Panel } from '../components';
import { TvDealDialog } from '../TvDealDialog';

export function TelevisionPage({ world, refresh }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const mine = Object.values(world.tvContracts).filter((c) => c.promotionId === me.id && c.endDay >= world.day);
  const offers = Object.values(world.tvOffers).filter((o) => o.promotionId === me.id && o.status === 'pending');
  const weekly = me.shows.filter((s) => s.kind === 'weekly_tv' || s.kind === 'special');
  const [shopping, setShopping] = useState<ShowTemplate | null>(null);
  const first = me.shows.find((s) => s.kind === 'weekly_tv');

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
                {canShop(world, s.id) && <button className="pill small-pill primary" onClick={() => setShopping(s)}>{c ? 'Find a new deal' : s.kind === 'special' ? 'Sell streaming rights' : 'Find a network'}</button>}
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
              ) : <div className={s.kind === 'special' ? 'muted' : 'neg'}>{s.kind === 'special' ? (me.size === 'local' ? 'Live crowd only: local promotions have no PPV.' : 'Sold on PPV.') : 'No TV deal: live crowd only.'}</div>}
              {future.map((f) => <div key={f.id} className="small">Next: {world.networks[f.networkId].name} from {formatDate(world.startDate, f.startDay, false)} at {formatMoney(f.feePerEpisode)} per {per}</div>)}
            </div>
          );
        })}
      </Panel>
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
      <Panel title="Networks">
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
      {shopping && <TvDealDialog world={world} show={shopping} onClose={() => setShopping(null)} onDone={refresh} />}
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
