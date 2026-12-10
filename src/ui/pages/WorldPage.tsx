import type { GameCtx } from '../App';
import { formatMoney, regionName, REGIONS, contractForTemplate, matchStyleOf, STYLE_PROFILES } from '../../engine';
import { Panel, Score } from '../components';

export function WorldPage({ world, go }: GameCtx) {
  const promos = Object.values(world.promotions).sort((a, b) => b.prestige - a.prestige);
  return (
    <div className="grid">
      <Panel title="Promotions">
        <table>
          <thead><tr><th>Promotion</th><th>Size</th><th>Home</th>{REGIONS.map((r) => <th key={r.id} className="small">{r.name.split(' ')[0]}</th>)}<th>Bank</th><th>TV</th><th title="How this company's crowds judge a match">Ratings</th></tr></thead>
          <tbody>
            {promos.map((p) => (
              <tr key={p.id} className={`link ${p.id === world.playerPromotionId ? 'selected' : ''}`} onClick={() => go({ name: 'promotion', id: p.id })}>
                <td><button className="linkish" onClick={(e) => { e.stopPropagation(); go({ name: 'promotion', id: p.id }); }}>{p.name}</button></td><td className="small">{p.size}</td><td className="small">{regionName(p.homeRegion)}</td>
                {REGIONS.map((r) => <td key={r.id}><Score value={p.popularity[r.id]} /></td>)}
                <td>{formatMoney(p.money)}</td>
                <td className="small">{p.shows.filter((s) => contractForTemplate(world, s.id)).map((s) => world.networks[contractForTemplate(world, s.id)!.networkId].name).join(', ') || '–'}</td>
                <td className="small">{STYLE_PROFILES[matchStyleOf(world, p.id)].label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
