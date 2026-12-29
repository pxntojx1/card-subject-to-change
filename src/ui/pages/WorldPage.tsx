import type { GameCtx } from '../App';
import { formatMoney, formatDate, regionName, REGIONS, dealOf, matchStyleOf, STYLE_PROFILES, type ChronicleKind } from '../../engine';
import { useState } from 'react';
import { Linked } from '../links';
import { Panel, Score } from '../components';

export function WorldPage({ world, go }: GameCtx) {
  const promos = Object.values(world.promotions).filter((p) => p.closed === undefined).sort((a, b) => b.prestige - a.prestige);
  const closed = Object.values(world.promotions).filter((p) => p.closed !== undefined).sort((a, b) => b.closed! - a.closed!);
  const [kind, setKind] = useState<'all' | ChronicleKind>('all');
  const log = [...(world.chronicle ?? [])].reverse().filter((e) => kind === 'all' || e.kind === kind).slice(0, 80);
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
                <td className="small">{[...new Set((['tv', 'specials'] as const).flatMap((k) => { const c = dealOf(world, p.id, k); return c ? [world.networks[c.networkId].name] : []; }))].join(', ') || '–'}</td>
                <td className="small">{STYLE_PROFILES[matchStyleOf(world, p.id)].label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Panel title="History" wide actions={
        <select className="fsel" aria-label="What to show" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {([['all', 'Everything'], ['world_champion', 'World champions'], ['founded', 'Companies opened'], ['closed', 'Companies closed'], ['owner', 'New owners'], ['legend_retired', 'Retirements'], ['debut', 'Big debuts']] as const).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>}>
        {log.length === 0 ? <p className="small muted">Nothing yet. Companies opening and closing, new world champions and legends retiring all end up here.</p> : (
          <ul className="chronicle">
            {log.map((e, i) => <li key={i}><span className="small muted">{formatDate(world.startDate, e.day, false)}</span> <Linked text={e.text} /></li>)}
          </ul>
        )}
      </Panel>
      {closed.length > 0 && (
        <Panel title="Closed companies">
          <ul className="chronicle">
            {closed.map((p) => <li key={p.id}><button className="linkish" onClick={() => go({ name: 'promotion', id: p.id })}>{p.name}</button> <span className="small muted">closed {formatDate(world.startDate, p.closed!, false)}</span></li>)}
          </ul>
        </Panel>
      )}
    </div>
  );
}
