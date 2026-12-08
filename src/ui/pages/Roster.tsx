import { useMemo, useState } from 'react';
import { Avatar } from '../art';
import type { GameCtx } from '../App';
import { type Wrestler, summarize, formatMoney, regionName } from '../../engine';
import { Score, Panel, Bar } from '../components';

type SortKey = 'ovr' | 'inRing' | 'promo' | 'starPower' | 'popularity' | 'draw' | 'name';

export function RosterPage({ world }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const [scope, setScope] = useState<'mine' | 'free' | 'all'>('mine');
  const [sort, setSort] = useState<SortKey>('popularity');
  const [selected, setSelected] = useState<Wrestler | null>(null);

  const rows = useMemo(() => {
    const list = Object.values(world.wrestlers).filter((w) =>
      scope === 'mine' ? w.contract?.promotionId === me.id : scope === 'free' ? !w.contract : true);
    return list.map((w) => ({ w, s: summarize(w, me.homeRegion) }))
      .sort((a, b) => sort === 'name' ? a.w.name.localeCompare(b.w.name) : b.s[sort] - a.s[sort]);
  }, [world, scope, sort, me]);

  const th = (k: SortKey, label: string, title: string) => (
    <th className={`sortable ${sort === k ? 'sorted' : ''}`} title={title} onClick={() => setSort(k)}>{label}</th>
  );

  return (
    <div className="split">
      <div>
        <div className="row">
          {(['mine', 'free', 'all'] as const).map((s) => (
            <button key={s} className={scope === s ? 'active' : ''} onClick={() => setScope(s)}>{s === 'mine' ? 'My roster' : s === 'free' ? 'Free agents' : 'Everyone'}</button>
          ))}
          <span className="muted small">{rows.length} wrestlers · ratings for {regionName(me.homeRegion)}</span>
        </div>
        <table className="roster">
          <thead>
            <tr>
              {th('name', 'Name', 'Ring name')}
              <th>Style</th><th>Side</th><th>Age</th>
              {th('ovr', 'OVR', 'Overall = 50% In-Ring + 25% Promo + 25% Star Power')}
              {th('inRing', 'RING', 'In-ring work rate')}
              {th('promo', 'MIC', 'Promo ability')}
              {th('starPower', 'STAR', 'Star power / aura')}
              {th('popularity', 'POP', 'Popularity in your home region')}
              {th('draw', 'DRAW', 'Drawing power = 70% popularity + 20% star power + 10% momentum')}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ w, s }) => (
              <tr key={w.id} className={`link ${selected?.id === w.id ? 'selected' : ''}`} onClick={() => setSelected(w)}>
                <td><span className="who"><Avatar w={w} size={30} />{w.name}</span></td>
                <td className="small">{w.style}</td>
                <td className={`small side-${w.alignment}`}>{w.alignment}</td>
                <td className="small">{Math.floor((world.day - w.birthDay) / 365.25)}</td>
                <td><Score value={s.ovr} /></td>
                <td><Score value={s.inRing} /></td>
                <td><Score value={s.promo} /></td>
                <td><Score value={s.starPower} /></td>
                <td><Score value={s.popularity} /></td>
                <td><Score value={s.draw} /></td>
                <td className="small">{w.injuredUntil && w.injuredUntil > world.day ? <span className="neg">Injured</span> : w.condition < 60 ? 'Tired' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && <WrestlerCard w={selected} world={world} />}
    </div>
  );
}

function WrestlerCard({ w, world }: { w: Wrestler; world: GameCtx['world'] }) {
  const s = summarize(w);
  const a = w.attrs;
  const group = (title: string, keys: (keyof typeof a)[]) => (
    <div className="attr-group">
      <h4>{title}</h4>
      {keys.map((k) => (
        <div key={k} className="attr"><span>{k}</span><Bar value={a[k]} /><Score value={a[k]} /></div>
      ))}
    </div>
  );
  return (
    <Panel title={w.name}>
      <div className="small muted">{w.gender} · {w.style} · {w.alignment} · from {regionName(w.nationality)} · {w.contract ? `${world.promotions[w.contract.promotionId].abbr}, ${formatMoney(w.contract.amount)} ${w.contract.type === 'written' ? '/wk' : '/show'}` : 'free agent'}</div>
      <div className="summary-row">
        <div>OVR<br /><Score value={s.ovr} letter /></div>
        <div>RING<br /><Score value={s.inRing} letter /></div>
        <div>MIC<br /><Score value={s.promo} letter /></div>
        <div>STAR<br /><Score value={s.starPower} letter /></div>
        <div>DRAW<br /><Score value={s.draw} letter /></div>
      </div>
      {group('In-ring', ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety'])}
      {group('Physical', ['stamina', 'strength', 'agility', 'toughness'])}
      {group('Entertainment', ['charisma', 'mic', 'acting', 'starQuality'])}
      <h4>Popularity by region</h4>
      {Object.entries(w.popularity).map(([r, v]) => (
        <div key={r} className="attr"><span>{regionName(r as never)}</span><Bar value={v} /><Score value={v} /></div>
      ))}
      <div className="small muted">Momentum {w.momentum > 0 ? '+' : ''}{Math.round(w.momentum)} · Condition {Math.round(w.condition)}%</div>
    </Panel>
  );
}
