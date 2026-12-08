import type { GameCtx } from '../App';
import { acceptTvOffer, declineTvOffer, estimateViewers, tvRating, formatDate, formatMoney, regionName, weekdayName, contractForTemplate } from '../../engine';
import { Panel } from '../components';

export function TelevisionPage({ world, refresh }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const mine = Object.values(world.tvContracts).filter((c) => c.promotionId === me.id && c.endDay >= world.day);
  const offers = Object.values(world.tvOffers).filter((o) => o.promotionId === me.id && o.status === 'pending');
  const weekly = me.shows.filter((s) => s.kind === 'weekly_tv');

  return (
    <div className="grid">
      <Panel title="Our TV deals">
        {weekly.map((s) => {
          const c = contractForTemplate(world, s.id);
          const future = mine.filter((x) => x.showTemplateId === s.id && x.startDay > world.day);
          return (
            <div key={s.id} className="tv-deal">
              <h4>{s.name} <span className="muted small">{weekdayName(s.dayOfWeek)}s, {s.durationMinutes} minutes</span></h4>
              {c ? (
                <>
                  <div>{world.networks[c.networkId].name}, {formatMoney(c.feePerEpisode)} per episode, ends {formatDate(world.startDate, c.endDay, false)} ({Math.ceil((c.endDay - world.day) / 7)} weeks)</div>
                  <div className="small muted">Network target {c.targetRating.toFixed(2)}, average of the last 8 shows {c.history.length ? (c.history.slice(-8).reduce((a, h) => a + h.rating, 0) / Math.min(8, c.history.length)).toFixed(2) : '–'}</div>
                  <Sparkline values={c.history.slice(-26).map((h) => h.rating)} target={c.targetRating} />
                </>
              ) : <div className="neg">No TV deal: live event only.</div>}
              {future.map((f) => <div key={f.id} className="small">Renewed: {world.networks[f.networkId].name} from {formatDate(world.startDate, f.startDay, false)} at {formatMoney(f.feePerEpisode)}/ep</div>)}
            </div>
          );
        })}
      </Panel>
      <Panel title="Offers on the table">
        {offers.length === 0 && <p className="muted">No pending offers. Networks make renewal offers 4 weeks before a deal ends, and may approach you on the 1st of each month about untelevised shows.</p>}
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
          <thead><tr><th>Network</th><th>Type</th><th>Reach</th><th>Prestige</th><th title="If we aired on this network today">Our est. audience</th></tr></thead>
          <tbody>
            {Object.values(world.networks).map((n) => {
              const v = estimateViewers(me, n);
              return (
                <tr key={n.id}>
                  <td>{n.name}</td><td className="small">{n.type}</td>
                  <td className="small">{Object.entries(n.reach).map(([r, x]) => `${regionName(r as never)} ${x}%`).join(', ')}</td>
                  <td>{n.prestige}</td>
                  <td>{Math.round(v / 1000)}K <span className="muted small">({tvRating(v, n).toFixed(2)})</span></td>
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
