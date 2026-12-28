import { useState } from 'react';
import type { GameCtx } from '../App';
import { Panel } from '../components';
import { addBrand, brandsOf, removeBrand, rosterOf, runDraft } from '../../engine';

/** Split the company into brands: name them, give each its shows and titles, and draft the roster. */
export function BrandsPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const brands = brandsOf(world, me.id);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const roster = rosterOf(world, me.id).filter((w) => !w.retired).sort((a, b) => a.name.localeCompare(b.name));
  const titles = Object.values(world.titles).filter((t) => t.promotionId === me.id && !t.retired);
  const shows = me.shows.filter((s) => s.kind !== 'taping');
  const count = (id?: string) => roster.filter((w) => (w.brandId ?? undefined) === id).length;
  return (
    <div className="grid company brands-page">
      <Panel title="Brands" actions={<span className="small muted">{brands.length ? `${brands.length} brands` : 'One roster'}</span>}>
        <p className="small muted">Each brand has its own wrestlers, shows and titles. Specials and shows without a brand can use everyone. Wrestlers without a brand can work any show.</p>
        {brands.map((b) => (
          <div key={b.id} className="brand-row">
            <input aria-label="Brand name" value={b.name} onChange={(e) => { b.name = e.target.value; refresh(); }} />
            <span className="small muted">{count(b.id)} wrestlers</span>
            <button className="pill ghost small" onClick={() => { removeBrand(world, me.id, b.id); refresh(); }}>Remove</button>
          </div>
        ))}
        <div className="brand-row">
          <input placeholder="New brand name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="pill" onClick={() => { addBrand(world, me.id, name); setName(''); refresh(); }}>Add brand</button>
        </div>
        {brands.length >= 2 && (
          <div className="brand-draft">
            <button className="pill primary" onClick={() => { setMsg(`${runDraft(world, me.id).length} wrestlers drafted.`); refresh(); }}>Draft the unassigned ({count(undefined)})</button>
            <button className="pill ghost" onClick={() => { setMsg(`Full draft: ${runDraft(world, me.id, true).length} wrestlers picked.`); refresh(); }}>Redraft everyone</button>
            {msg && <p className="small">{msg}</p>}
          </div>
        )}
      </Panel>

      {brands.length > 0 && (
        <Panel title="Shows and titles">
          <table className="plain-table staff-table">
            <tbody>
              {shows.map((s) => (
                <tr key={s.id}><td>{s.name}</td><td>
                  <select aria-label={`Brand of ${s.name}`} value={s.brandId ?? ''} onChange={(e) => { if (e.target.value) s.brandId = e.target.value; else delete s.brandId; refresh(); }}>
                    <option value="">Everyone</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select></td></tr>
              ))}
              {titles.map((t) => (
                <tr key={t.id}><td>{t.name}</td><td>
                  <select aria-label={`Brand of ${t.name}`} value={t.brandId ?? ''} onChange={(e) => { if (e.target.value) t.brandId = e.target.value; else delete t.brandId; refresh(); }}>
                    <option value="">Any brand</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select></td></tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {brands.length > 0 && (
        <Panel title="Roster" wide>
          <table className="plain-table staff-table">
            <tbody>
              {roster.map((w) => (
                <tr key={w.id}><td><button className="linkish name-link" onClick={() => go({ name: 'wrestler', id: w.id })}>{w.name}</button></td><td>
                  <select aria-label={`Brand of ${w.name}`} value={w.brandId ?? ''} onChange={(e) => { if (e.target.value) w.brandId = e.target.value; else delete w.brandId; refresh(); }}>
                    <option value="">No brand</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select></td></tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
