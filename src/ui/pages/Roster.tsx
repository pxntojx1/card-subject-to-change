import { useMemo, useState } from 'react';
import { Avatar } from '../art';
import type { GameCtx } from '../App';
import { summarize, regionName, moraleLabel, demands, formatMoney, outLabel, potentialEstimate, abilityStars } from '../../engine';
import { Score, StarRating } from '../components';

type SortKey = 'ovr' | 'pot' | 'inRing' | 'promo' | 'starPower' | 'popularity' | 'draw' | 'name';

export function RosterPage({ world, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const [scope, setScope] = useState<'mine' | 'free' | 'all'>('mine');
  const [sort, setSort] = useState<SortKey>('popularity');

  const rows = useMemo(() => {
    const list = Object.values(world.wrestlers).filter((w) => !w.retired && (
      scope === 'mine' ? w.contract?.promotionId === me.id : scope === 'free' ? !w.contract : true));
    return list.map((w) => ({ w, s: { ...summarize(w, me.homeRegion), pot: potentialEstimate(world, w).mid } }))
      .sort((a, b) => sort === 'name' ? a.w.name.localeCompare(b.w.name) : b.s[sort] - a.s[sort]);
  }, [world, scope, sort, me]);

  const th = (k: SortKey, label: string, title: string) => (
    <th className={`sortable ${sort === k ? 'sorted' : ''}`} title={title} onClick={() => setSort(k)}>{label}</th>
  );

  return (
    <div className="roster-page">
      <div>
        <div className="row">
          {(['mine', 'free', 'all'] as const).map((s) => (
            <button key={s} className={scope === s ? 'active' : ''} onClick={() => setScope(s)}>{s === 'mine' ? 'My roster' : s === 'free' ? 'Free agents' : 'Everyone'}</button>
          ))}
          <span className="muted small">{rows.length} wrestlers, ratings for {regionName(me.homeRegion)}</span>
        </div>
        <table className="roster">
          <thead>
            <tr>
              {th('name', 'Name', 'Ring name')}
              <th>Style</th><th>Side</th><th>Age</th>
              {th('ovr', 'OVR', 'Overall = 50% In-Ring + 25% Promo + 25% Star Power')}
              {th('pot', 'POT', 'Potential: what your scouts think they can become. The real number is hidden.')}
              {th('inRing', 'RING', 'In-ring work rate')}
              {th('promo', 'MIC', 'Promo ability')}
              {th('starPower', 'STAR', 'Star power / aura')}
              {th('popularity', 'POP', 'Popularity in your home region')}
              {th('draw', 'DRAW', 'Drawing power = 70% popularity + 20% star power + 10% momentum')}
              <th title="Morale">Mood</th>
              <th>{scope === 'free' ? 'Asking' : 'Contract'}</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ w, s }) => (
              <tr key={w.id} className="link" onClick={() => go({ name: 'wrestler', id: w.id })}>
                <td><span className="who"><Avatar w={w} size={30} />{w.name}</span></td>
                <td className="small">{w.style}</td>
                <td className={`small side-${w.alignment}`}>{w.alignment}</td>
                <td className="small">{Math.floor((world.day - w.birthDay) / 365.25)}</td>
                <td><Score value={s.ovr} /></td>
                <td>{(() => { const e = potentialEstimate(world, w); return <StarRating stars={abilityStars(e.mid)} label={`Potential ${e.low}-${e.high} (${e.confidence.toLowerCase()})`} />; })()}</td>
                <td><Score value={s.inRing} /></td>
                <td><Score value={s.promo} /></td>
                <td><Score value={s.starPower} /></td>
                <td><Score value={s.popularity} /></td>
                <td><Score value={s.draw} /></td>
                <td className="small">{w.contract ? <span className={`mood mood-${w.morale >= 65 ? 'good' : w.morale >= 45 ? 'ok' : 'bad'}`}>{moraleLabel(w.morale)}</span> : ''}</td>
                <td className="small">{w.contract
                  ? (() => { const left = Math.ceil((w.contract.endDay - world.day) / 7); return <span className={left <= 8 ? 'warn' : 'muted'}>{left <= 8 ? `${left} wk left` : `${Math.round(left / 4.3)} mo`}{w.rivalOffer && w.contract.promotionId === me.id ? ' · offer' : ''}</span>; })()
                  : (() => { const d = demands(world, w, me.id); return <span className="muted">{formatMoney(d.amount)}/wk</span>; })()}</td>
                <td className="small">{w.injuredUntil && w.injuredUntil > world.day ? <span className="neg">{outLabel(w)}</span> : w.condition < 60 ? 'Tired' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
