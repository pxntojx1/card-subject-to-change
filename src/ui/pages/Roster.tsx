import { toggleCompare, useCompare } from '../compare';
import { PLink } from '../links';
import { useMemo } from 'react';
import { Avatar } from '../art';
import type { GameCtx } from '../App';
import { summarize, regionName, moraleLabel, demands, formatMoney, outLabel, potentialEstimate, abilityStars, attrTrend, expiringElsewhere, formatDate, type Wrestler } from '../../engine';
import { Score, StarRating, Trend } from '../components';
import { useSticky } from '../sticky';
import { CARD_LABEL, FilterBar, NO_FILTER, feuding, matchesFilter } from '../WrestlerFilter';
import { TalentCard } from '../TalentCard';
import { worksFor, openToSideDeals } from '../../engine';

type Scope = 'mine' | 'free' | 'all';
const CARD_RANK = { main: 0, upper: 1, mid: 2, lower: 3, opener: 4, jobber: 5 } as const;

const SORTS: [string, string][] = [
  ['card', 'Spot on the card'], ['popularity', 'Popularity'], ['ovr', 'Overall'], ['draw', 'Drawing power'], ['inRing', 'In-ring'], ['promo', 'Mic'],
  ['starPower', 'Star power'], ['pot', 'Potential'], ['age', 'Age'], ['name', 'Name'], ['contract', 'Contract'],
];

const endsIn = (d: number) => (d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`);

export function RosterPage({ world, go, free = false }: GameCtx & { free?: boolean }) {
  const picked = useCompare();
  const me = world.promotions[world.playerPromotionId];
  // My roster is just ours; the Free agents page can widen to everyone.
  const [freeScope, setScope] = useSticky<'free' | 'all'>('roster.freescope', 'free');
  const scope: Scope = free ? freeScope : 'mine';
  const [sort, setSort] = useSticky<{ key: string; dir: 1 | -1 }>('roster.sort', { key: 'popularity', dir: -1 });
  const [filter, setFilter] = useSticky('roster.filter', NO_FILTER);
  // Your own roster opens as cards, the wider lists as a table.
  const [view, setView] = useSticky<'table' | 'cards'>(`roster.view.${scope}`, scope === 'mine' ? 'cards' : 'table');

  const rows = useMemo(() => {
    const inFeud = feuding(world);
    const ending = new Set(scope === 'free' ? expiringElsewhere(world).map((w) => w.id) : []);
    return Object.values(world.wrestlers)
      .filter((w) => !w.retired && (scope === 'mine' ? worksFor(w, me.id) : scope === 'free' ? !w.contract || ending.has(w.id) || (openToSideDeals(w) && !worksFor(w, me.id)) : true))
      .filter((w) => matchesFilter(world, w, filter, inFeud))
      .map((w) => {
        const pot = potentialEstimate(world, w);
        const side = Boolean(w.contract) && openToSideDeals(w) && !worksFor(w, me.id);
        const asking = w.contract && !side ? 0 : demands(world, w, me.id, side ? 'per_appearance' : undefined).amount;
        return { w, s: { ...summarize(w, me.homeRegion), pot: pot.mid }, pot, asking, trend: attrTrend(world, w).ovr, ending: ending.has(w.id) };
      });
  }, [world, scope, me, filter]);

  type Row = (typeof rows)[number];
  const age = (w: Wrestler) => Math.floor((world.day - w.birthDay) / 365.25);
  // What each column sorts by. Text sorts A-Z first, numbers high to low.
  const value: Record<string, (r: Row) => number | string> = {
    name: (r) => r.w.name,
    promotion: (r) => (r.w.contract ? world.promotions[r.w.contract.promotionId]?.abbr ?? '' : '~'),
    card: (r) => -CARD_RANK[r.w.cardPosition],
    style: (r) => r.w.style,
    side: (r) => r.w.alignment,
    age: (r) => age(r.w),
    ovr: (r) => r.s.ovr, pot: (r) => r.s.pot, inRing: (r) => r.s.inRing, promo: (r) => r.s.promo,
    starPower: (r) => r.s.starPower, popularity: (r) => r.s.popularity, draw: (r) => r.s.draw,
    mood: (r) => (r.w.contract ? r.w.morale : -1),
    contract: (r) => (r.w.contract ? r.w.contract.endDay : r.asking),
    status: (r) => Math.max(0, (r.w.injuredUntil ?? 0) - world.day) * 1000 + (100 - r.w.condition),
  };
  const textKeys = new Set(['name', 'promotion', 'style', 'side']);
  const get = value[sort.key] ?? value.popularity;
  // Deals running out elsewhere stay pinned on top of the free agents, whatever the sort.
  const sorted = [...rows].sort((a, b) => {
    if (a.ending !== b.ending) return a.ending ? -1 : 1;
    const x = get(a), y = get(b);
    const c = typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number);
    return (c || a.w.name.localeCompare(b.w.name)) * sort.dir;
  });

  const th = (k: string, label: string, title?: string) => (
    <th className={`sortable ${sort.key === k ? `sorted ${sort.dir === 1 ? 'asc' : 'desc'}` : ''}`} title={title} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
      onClick={() => setSort(sort.key === k ? { key: k, dir: sort.dir === 1 ? -1 : 1 } : { key: k, dir: textKeys.has(k) ? 1 : -1 })}>{label}</th>
  );

  return (
    <div className="roster-page">
      <div>
        <div className="row">
          {free && (['free', 'all'] as const).map((s) => (
            <button key={s} className={scope === s ? 'active' : ''} onClick={() => setScope(s)}>{s === 'free' ? 'Free agents' : 'Everyone'}</button>
          ))}
          <span className="muted small">{sorted.length} wrestlers, ratings for {regionName(me.homeRegion)}</span>
          <span className="spacer" />
          <div className="tabs view-toggle" role="tablist" aria-label="View">
            <button role="tab" aria-selected={view === 'table'} className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>Table</button>
            <button role="tab" aria-selected={view === 'cards'} className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>Cards</button>
          </div>
        </div>
        <FilterBar value={filter} onChange={setFilter} />
        {view === 'cards' && (
          <>
            <div className="card-sort">
              <select className="fsel" aria-label="Order" value={sort.key} onChange={(e) => setSort({ key: e.target.value, dir: textKeys.has(e.target.value) ? 1 : -1 })}>
                {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <button className="fchip" aria-label={sort.dir === 1 ? 'Ascending' : 'Descending'} title="Flip the order" onClick={() => setSort({ ...sort, dir: sort.dir === 1 ? -1 : 1 })}>{sort.dir === 1 ? 'Low to high' : 'High to low'}</button>
            </div>
            <ul className="talent-grid">
              {sorted.map(({ w, s, asking, ending }) => {
                const held = Object.values(world.titles).filter((t) => t.holderIds.includes(w.id));
                const hurt = (w.injuredUntil ?? -1) > world.day;
                const sub = ending && w.contract
                  ? (w.preContract?.promotionId === me.id ? `Joins you ${formatDate(world.startDate, w.contract.endDay, false)}` : `${world.promotions[w.contract.promotionId]?.abbr} deal ends ${endsIn(w.contract.endDay - world.day)}`)
                  : !w.contract ? `Free agent, asks ${formatMoney(asking)}/wk`
                    : scope === 'free' && openToSideDeals(w) ? `Non-exclusive with ${world.promotions[w.contract.promotionId]?.abbr}, asks ${formatMoney(asking)} a show`
                    : held.length ? held.map((t) => t.name).join(', ')
                      : `${scope === 'all' ? `${world.promotions[w.contract.promotionId]?.abbr}, ` : ''}${CARD_LABEL[w.cardPosition]}`;
                return (
                  <li key={w.id}>
                    <TalentCard w={w} onOpen={() => go({ name: 'wrestler', id: w.id })} belt={held.length ? held.map((t) => t.name).join(', ') : undefined}
                      corner={<span className="ovr-num">{Math.round(s.ovr)}</span>} sub={<>{sub}{hurt ? `, ${outLabel(w).toLowerCase()}` : ''}</>} />
                  </li>
                );
              })}
            </ul>
            {sorted.length === 0 && <p className="muted">No one matches these filters.</p>}
          </>
        )}
        {view === 'table' && <>
        <table className="roster">
          <thead>
            <tr>
              <th className="cmp-col"><span className="sr-only">Compare</span></th>
              {th('name', 'Name', 'Ring name')}
              {scope === 'all' && th('promotion', 'Promotion')}
              {th('card', 'Card', 'Spot on the card, ranked against the rest of their roster')}
              {th('style', 'Style')}{th('side', 'Side')}{th('age', 'Age')}
              {th('ovr', 'OVR', 'Overall = 50% In-Ring + 25% Promo + 25% Star Power')}
              {th('pot', 'POT', 'Potential: what your scouts think they can become, in stars')}
              {th('inRing', 'RING', 'In-ring work rate')}
              {th('promo', 'MIC', 'Promo ability')}
              {th('starPower', 'STAR', 'Star power / aura')}
              {th('popularity', 'POP', 'Popularity in your home region')}
              {th('draw', 'DRAW', 'Drawing power = 70% popularity + 20% star power + 10% momentum')}
              {th('mood', 'Mood', 'Morale')}
              {th('contract', scope === 'free' ? 'Asking' : 'Contract', scope === 'free' ? 'What they ask per week' : 'Time left on the deal')}
              {th('status', 'Status', 'Injuries first, then the most tired')}
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ w, s, pot, asking, trend, ending }) => (
              <tr key={w.id} className="link" onClick={() => go({ name: 'wrestler', id: w.id })}>
                <td className="cmp-col" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`Compare ${w.name}`} title="Compare" checked={picked.includes(w.id)} onChange={() => toggleCompare(w.id)} />
                </td>
                <td><span className="who"><Avatar w={w} size={30} />{w.name}</span></td>
                {scope === 'all' && <td className="small">{w.contract ? <button className="linkish" onClick={(e) => { e.stopPropagation(); go({ name: 'promotion', id: w.contract!.promotionId }); }}>{world.promotions[w.contract.promotionId]?.abbr}</button> : <span className="muted">Free agent</span>}</td>}
                <td className="small">{w.contract ? CARD_LABEL[w.cardPosition] : <span className="muted">–</span>}</td>
                <td className="small">{w.style}</td>
                <td className={`small side-${w.alignment}`}>{w.alignment}</td>
                <td className="small">{age(w)}</td>
                <td><span className="score-trend"><Score value={s.ovr} /><Trend d={trend} what="Overall" min={0.5} /></span></td>
                <td><StarRating stars={abilityStars(pot.mid)} label={`Potential: ${abilityStars(pot.mid)} stars (${pot.confidence.toLowerCase()})`} /></td>
                <td><Score value={s.inRing} /></td>
                <td><Score value={s.promo} /></td>
                <td><Score value={s.starPower} /></td>
                <td><Score value={s.popularity} /></td>
                <td><Score value={s.draw} /></td>
                <td className="small">{w.contract ? <span className={`mood mood-${w.morale >= 65 ? 'good' : w.morale >= 45 ? 'ok' : 'bad'}`}>{moraleLabel(w.morale)}</span> : ''}</td>
                <td className="small">{ending && w.contract
                  ? (w.preContract?.promotionId === me.id
                    ? <span className="pos">Joins you {formatDate(world.startDate, w.contract.endDay, false)}</span>
                    : <span className="warn" title={`Under contract with ${world.promotions[w.contract.promotionId]?.name} until ${formatDate(world.startDate, w.contract.endDay, false)}. You can agree a deal that starts when it ends.`}><PLink id={w.contract.promotionId} abbr /> deal ends {endsIn(w.contract.endDay - world.day)}</span>)
                  : w.contract && scope === 'free' && openToSideDeals(w)
                  ? <span className="muted" title="Their deal is non-exclusive, so they can sign with you too and work both.">Non-exclusive with <PLink id={w.contract.promotionId} abbr />, {formatMoney(asking)} a show</span>
                  : w.contract
                  ? (() => { const left = Math.ceil((w.contract.endDay - world.day) / 7); return <span className={left <= 8 ? 'warn' : 'muted'}>{left <= 8 ? `${left} wk left` : `${Math.round(left / 4.3)} mo`}{w.rivalOffer && w.contract.promotionId === me.id ? ' · offer' : ''}</span>; })()
                  : <span className="muted">{formatMoney(asking)}/wk</span>}</td>
                <td className="small">{w.injuredUntil && w.injuredUntil > world.day ? <span className="neg">{outLabel(w)}</span> : w.condition < 60 ? 'Tired' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && <p className="muted">No one matches these filters.</p>}
        </>}
      </div>
    </div>
  );
}
