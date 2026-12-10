import { useMemo } from 'react';
import type { GameCtx } from '../App';
import { Avatar, Icon } from '../art';
import { Panel } from '../components';
import { PopularityPanel } from '../PopChart';
import { useSticky } from '../sticky';
import { CARD_LABEL } from '../WrestlerFilter';
import {
  type Wrestler, STYLE_PROFILES, contractForTemplate, formatMoney, matchStyleOf, popularityIn, promotionTitles, regionName, sizeLabel, teamsIn,
} from '../../engine';

type Tab = 'all' | 'male' | 'female' | 'tag' | 'champions';
const TABS: [Tab, string][] = [['all', 'Everyone'], ['male', 'Men'], ['female', 'Women'], ['tag', 'Tag teams'], ['champions', 'Champions']];
const CARD_RANK: Record<Wrestler['cardPosition'], number> = { main: 0, upper: 1, mid: 2, lower: 3, opener: 4, jobber: 5 };
const WEEKDAY = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

export function PromotionPage({ world, go, id }: GameCtx & { id: string }) {
  const p = world.promotions[id];
  const [tab, setTab] = useSticky<Tab>('promo.tab', 'all');
  const [sort, setSort] = useSticky<'card' | 'pop' | 'name'>('promo.sort', 'card');
  const roster = useMemo(() => (p ? Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === p.id && !w.retired) : []), [world, p, world.day]);
  if (!p) return <p className="muted">That promotion doesn't exist.</p>;
  const mine = p.id === world.playerPromotionId;
  const titles = promotionTitles(world, p.id);
  const champIds = new Set(titles.flatMap((t) => t.holderIds));
  const tags = teamsIn(world, p.id, 'tag');
  const pop = (w: Wrestler) => popularityIn(w, p.homeRegion);
  const sorted = [...roster].sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'pop' ? pop(b) - pop(a)
        : CARD_RANK[a.cardPosition] - CARD_RANK[b.cardPosition] || pop(b) - pop(a));
  const shown = tab === 'male' || tab === 'female' ? sorted.filter((w) => w.gender === tab) : tab === 'champions' ? sorted.filter((w) => champIds.has(w.id)) : sorted;
  const count = (t: Tab) => (t === 'all' ? roster.length : t === 'tag' ? tags.length : t === 'champions' ? champIds.size : roster.filter((w) => w.gender === t).length);
  const titleOf = (w: Wrestler) => titles.filter((t) => t.holderIds.includes(w.id));

  return (
    <div className="promo-page">
      <section className="promo-hero">
        <div className="promo-badge" aria-hidden="true">{p.abbr}</div>
        <div className="promo-id">
          <h2>{p.name}</h2>
          <p className="muted">{sizeLabel(p.size)} promotion from {regionName(p.homeRegion)}{p.womenOnly ? ', women only' : ''}. Crowds like {STYLE_PROFILES[matchStyleOf(world, p.id)].label.toLowerCase()}.</p>
          <dl className="promo-facts">
            <div><dt>Popularity at home</dt><dd>{Math.round(p.popularity[p.homeRegion])}</dd></div>
            <div><dt>Prestige</dt><dd>{Math.round(p.prestige)}</dd></div>
            <div><dt>Roster</dt><dd>{roster.length}</dd></div>
            <div><dt>Bank</dt><dd>{formatMoney(p.money)}</dd></div>
          </dl>
        </div>
        {mine && <button className="pill ghost" onClick={() => go({ name: 'company' })}>Company office</button>}
      </section>

      <div className="promo-grid">
        <PopularityPanel world={world} p={p} />
        <div className="promo-side">
          <Panel title="Champions">
            {titles.length === 0 ? <p className="muted small">No titles.</p> : (
              <ul className="promo-champs">
                {titles.map((t) => {
                  const holders = t.holderIds.map((h) => world.wrestlers[h]).filter(Boolean);
                  return (
                    <li key={t.id}>
                      <span className="champ-faces">{holders.length ? holders.map((w) => <Avatar key={w.id} w={w} size={36} />) : <span className="vacant-face" aria-hidden="true"><Icon name="belt" size={18} /></span>}</span>
                      <span className="promo-champ-text">
                        <span className="small gold">{t.name}</span>
                        {holders.length
                          ? <span>{holders.map((w, i) => <span key={w.id}>{i ? ' & ' : ''}<button className="linkish" onClick={() => go({ name: 'wrestler', id: w.id })}>{w.name}</button></span>)}</span>
                          : <span className="muted">Vacant</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="Shows">
            <ul className="promo-shows">
              {p.shows.map((s) => {
                const tv = contractForTemplate(world, s.id);
                return (
                  <li key={s.id}>
                    <strong>{s.name}</strong>
                    <span className="small muted">
                      {s.frequency === 'weekly' ? WEEKDAY[s.dayOfWeek] : s.frequency === 'monthly' ? 'Monthly' : 'Yearly'}, {s.durationMinutes} min{tv ? `, on ${world.networks[tv.networkId].name}` : s.kind === 'special' ? ', PPV' : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>

      <section className="promo-roster">
        <div className="promo-roster-head">
          <div className="tabs" role="tablist" aria-label="Roster">
            {TABS.map(([t, label]) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {label} <span className="tab-n">{count(t)}</span>
              </button>
            ))}
          </div>
          {tab !== 'tag' && (
            <select className="fsel" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
              <option value="card">By spot on the card</option><option value="pop">By popularity</option><option value="name">A to Z</option>
            </select>
          )}
        </div>

        {tab === 'tag' ? (
          tags.length === 0 ? <p className="muted">No tag teams.</p> : (
            <ul className="talent-grid teams">
              {tags.map((t) => {
                const members = t.memberIds.map((m) => world.wrestlers[m]).filter(Boolean);
                const champ = members.some((w) => champIds.has(w.id));
                return (
                  <li key={t.id} className="talent-card team-card">
                    <div className="talent-pics">{members.slice(0, 3).map((w) => (
                      <button key={w.id} className="talent-pic" onClick={() => go({ name: 'wrestler', id: w.id })} aria-label={w.name}><Avatar w={w} size={200} shape="portrait" /></button>
                    ))}</div>
                    <div className="talent-name">
                      {champ && <span className="talent-belt" title="Champions"><Icon name="belt" size={14} /></span>}
                      <strong>{t.name}</strong>
                      <span className="small">{members.map((w) => w.name).join(' & ')}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : shown.length === 0 ? <p className="muted">Nobody here.</p> : (
          <ul className="talent-grid">
            {shown.map((w) => {
              const held = titleOf(w);
              const hurt = (w.injuredUntil ?? -1) > world.day;
              return (
                <li key={w.id}>
                  <button className="talent-card" onClick={() => go({ name: 'wrestler', id: w.id })}>
                    <Avatar w={w} size={200} shape="portrait" />
                    {held.length > 0 && <span className="talent-belt" title={held.map((t) => t.name).join(', ')}><Icon name="belt" size={14} /></span>}
                    <span className="talent-name">
                      <strong>{w.name}</strong>
                      <span className="small">{held.length ? held.map((t) => t.name).join(', ') : CARD_LABEL[w.cardPosition]}{hurt ? ', out' : ''}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
