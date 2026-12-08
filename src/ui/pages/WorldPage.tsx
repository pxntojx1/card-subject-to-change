import type { GameCtx } from '../App';
import { formatMoney, regionName, REGIONS, contractForTemplate, matchStyleOf } from '../../engine';
import { Panel, Score } from '../components';

export function WorldPage({ world }: GameCtx) {
  const promos = Object.values(world.promotions).sort((a, b) => b.prestige - a.prestige);
  return (
    <div className="grid">
      <Panel title="Promotions">
        <table>
          <thead><tr><th>Promotion</th><th>Size</th><th>Home</th>{REGIONS.map((r) => <th key={r.id} className="small">{r.name.split(' ')[0]}</th>)}<th>Bank</th><th>TV</th><th title="How this company's crowds judge a match">Ratings</th></tr></thead>
          <tbody>
            {promos.map((p) => (
              <tr key={p.id} className={p.id === world.playerPromotionId ? 'selected' : ''}>
                <td>{p.name}</td><td className="small">{p.size}</td><td className="small">{regionName(p.homeRegion)}</td>
                {REGIONS.map((r) => <td key={r.id}><Score value={p.popularity[r.id]} /></td>)}
                <td>{formatMoney(p.money)}</td>
                <td className="small">{p.shows.filter((s) => contractForTemplate(world, s.id)).map((s) => world.networks[contractForTemplate(world, s.id)!.networkId].name).join(', ') || '–'}</td>
                <td className="small">{matchStyleOf(world, p.id) === 'workrate' ? 'Workrate' : 'Entertainment'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
