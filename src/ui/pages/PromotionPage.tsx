import { CrowdTastePanel } from '../Taste';
import { activeStorylines, phaseInfo, storyName } from '../../engine';
import { WLink, WLinks, ELink } from '../links';
import { useMemo, useState } from 'react';
import type { GameCtx } from '../App';
import { Avatar, Icon } from '../art';
import { Bar, Panel, Stars } from '../components';
import { PopularityPanel } from '../PopChart';
import { TalentCard } from '../TalentCard';
import { useSticky } from '../sticky';
import { CARD_LABEL } from '../WrestlerFilter';
import {
  type Wrestler, STYLE_PROFILES, contractForTemplate, formatMoney, matchStyleOf, popularityIn, promotionTitles, regionName, sizeLabel, teamsIn,
  activeFeuds, formatDate, sideName, starsLabel, overallRating,
  productionLabel,
} from '../../engine';
import { worksFor, policyOf, POLICY_LABEL, type ContractPolicy } from '../../engine';

type Tab = 'all' | 'male' | 'female' | 'tag' | 'champions';
const TABS: [Tab, string][] = [['all', 'Everyone'], ['male', 'Men'], ['female', 'Women'], ['tag', 'Tag teams'], ['champions', 'Champions']];
const CARD_RANK: Record<Wrestler['cardPosition'], number> = { main: 0, upper: 1, mid: 2, lower: 3, opener: 4, jobber: 5 };
const WEEKDAY = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

export function PromotionPage({ world, go, id, refresh }: GameCtx & { id: string }) {
  const p = world.promotions[id];
  const [tab, setTab] = useSticky<Tab>('promo.tab', 'all');
  const [sort, setSort] = useSticky<'card' | 'pop' | 'name'>('promo.sort', 'card');
  const [allTitles, setAllTitles] = useState(false);
  const roster = useMemo(() => (p ? Object.values(world.wrestlers).filter((w) => worksFor(w, p.id) && !w.retired) : []), [world, p, world.day]);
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
  const top = [...roster].sort((a, b) => pop(b) - pop(a)).slice(0, 5);
  const played = Object.values(world.events).filter((e) => e.promotionId === p.id && e.result);
  const lastShows = [...played].sort((a, b) => b.day - a.day).slice(0, 5);
  const feuds = activeFeuds(world, p.id).slice(0, 6);
  const best = played
    .flatMap((e) => e.result!.segments.map((s) => ({ e, s, seg: e.card?.find((c) => c.id === s.segmentId) })))
    .flatMap((x) => (x.seg?.kind === 'match' ? [{ e: x.e, s: x.s, sides: x.seg.sides }] : []))
    .sort((a, b) => b.s.rating - a.s.rating)
    .slice(0, 6);

  return (
    <div className="promo-page">
      <section className="promo-hero">
        <div className="promo-badge" aria-hidden="true">{p.abbr}</div>
        <div className="promo-id">
          <h2>{p.name}</h2>
          {p.closed !== undefined && <p className="warn">Closed on {formatDate(world.startDate, p.closed, false)}.</p>}
          <p className="muted">{sizeLabel(p.size)} promotion from {regionName(p.homeRegion)}{p.womenOnly ? ', women only' : ''}. Crowds like {STYLE_PROFILES[matchStyleOf(world, p.id)].label.toLowerCase()}.</p>
          <dl className="promo-facts">
            <div><dt>Popularity at home</dt><dd>{Math.round(p.popularity[p.homeRegion])}</dd></div>
            <div><dt>Prestige</dt><dd>{Math.round(p.prestige)}</dd></div>
            <div><dt>Roster</dt><dd>{roster.length}</dd></div>
            <div><dt>Bank</dt><dd>{formatMoney(p.money)}</dd></div>
            {p.brands?.length ? <div><dt>Brands</dt><dd>{p.brands.map((b) => b.name).join(', ')}</dd></div> : null}
            <div><dt>Contracts</dt><dd>{world.godMode && !mine ? (
              <select className="policy-select" value={policyOf(p)} onChange={(e) => { p.contractPolicy = e.target.value as ContractPolicy; refresh(); }}>
                {(['exclusive', 'mixed', 'open'] as ContractPolicy[]).map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}
              </select>
            ) : POLICY_LABEL[policyOf(p)]}</dd></div>
          </dl>
        </div>
      </section>

      <div className="promo-grid">
        <PopularityPanel world={world} p={p} />
        <div className="promo-side">
          <Panel title="Champions" actions={mine ? <button className="linkish small" onClick={() => go({ name: 'titles' })}>Titles</button> : undefined}>
            {titles.length === 0 ? <p className="muted small">No titles.</p> : (
              <ul className="promo-champs">
                {(allTitles ? titles : titles.slice(0, 5)).map((t) => {
                  const holders = t.holderIds.map((h) => world.wrestlers[h]).filter(Boolean);
                  return (
                    <li key={t.id}>
                      <span className="champ-faces">{holders.length ? holders.map((w) => <Avatar key={w.id} w={w} size={36} />) : <span className="vacant-face" aria-hidden="true"><Icon name="belt" size={18} /></span>}</span>
                      <span className="promo-champ-text">
                        <span className="small gold">{t.name}</span>
                        {holders.length
                          ? <span>{holders.map((w, i) => <span key={w.id}>{i ? ' & ' : ''}<WLink id={w.id} /></span>)}</span>
                          : <span className="muted">Vacant</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {titles.length > 5 && !allTitles && <button className="linkish small more-link" onClick={() => (mine ? go({ name: 'titles' }) : setAllTitles(true))}>All {titles.length} titles</button>}
          </Panel>
          <Panel title="Shows">
            <ul className="promo-shows">
              {p.shows.filter((s) => s.kind !== 'taping' || s.frequency === 'once').map((s) => {
                const tv = contractForTemplate(world, s.id);
                const recorded = s.records && p.shows.find((x) => x.id === s.records!.showId);
                return (
                  <li key={s.id}>
                    <strong>{s.name}</strong>
                    <span className="small muted">
                      {s.frequency === 'weekly' ? WEEKDAY[s.dayOfWeek] : s.frequency === 'monthly' ? 'Monthly' : s.frequency === 'once' ? formatDate(world.startDate, s.day!, false) : 'Yearly'}, {recorded ? <>records {recorded.name}</> : <>{s.durationMinutes} min, {productionLabel(p, s).toLowerCase()} production{tv ? `, on ${world.networks[tv.networkId].name}` : s.kind === 'special' ? ', PPV' : ''}</>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>

      <section className="promo-top">
        <div className="panel-head"><h3>Top stars</h3></div>
        <ul className="talent-grid top5">
          {top.map((w) => {
            const held = titleOf(w);
            return (
              <li key={w.id}>
                <TalentCard w={w} belt={held.length ? held.map((t) => t.name).join(', ') : undefined} onOpen={() => go({ name: 'wrestler', id: w.id })}
                  corner={<span className="ovr-num">{Math.round(overallRating(w.attrs))}</span>} sub={held.length ? held.map((t) => t.name).join(', ') : CARD_LABEL[w.cardPosition]} />
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid promo-more">
        <Panel title="Last shows">
          {lastShows.length === 0 ? <p className="muted small">No shows yet.</p> : (
            <ul className="promo-shows">
              {lastShows.map((e) => (
                <li key={e.id}>
                  <button className="linkish" onClick={() => go({ name: 'event', id: e.id })}><strong>{e.name}</strong></button>
                  <span className="small muted">{formatDate(world.startDate, e.day, false)}, {starsLabel(e.result!.rating)}, {e.result!.tvRating !== undefined ? `${e.result!.tvRating.toFixed(2)} TV rating` : `${e.result!.attendance.toLocaleString('en-US')} fans`}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Feuds" actions={mine ? <button className="linkish small" onClick={() => go({ name: 'feuds' })}>Manage feuds</button> : undefined}>
          {feuds.length === 0 ? <p className="muted small">No running feuds.</p> : (
            <ul className="promo-feuds">
              {feuds.map((f) => (
                <li key={f.id}>
                  <span>{sideName(world, f.sideA)} <span className="muted">vs</span> {sideName(world, f.sideB)}</span>
                  <span className="pf-heat"><Bar value={f.heat} /><span className="small muted">heat {Math.round(f.heat)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Storylines" actions={mine ? <button className="linkish small" onClick={() => go({ name: 'storylines' })}>Manage storylines</button> : undefined}>
          {activeStorylines(world, p.id).length === 0 ? <p className="muted small">No storylines running.</p> : (
            <ul className="promo-feuds">
              {activeStorylines(world, p.id).map((s) => (
                <li key={s.id}>
                  <span>{storyName(world, s)}<br /><span className="small muted">Phase {s.phase + 1} of {s.phases.length}: {phaseInfo(s.phases[s.phase]).title}</span></span>
                  <span className="pf-heat"><Bar value={s.heat} /><span className="small muted">interest {Math.round(s.heat)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <CrowdTastePanel world={world} pid={p.id} />
        <Panel title="Best matches">
          {best.length === 0 ? <p className="muted small">No matches on record yet.</p> : (
            <ol className="best-matches">
              {best.map(({ e, s, sides }) => (
                <li key={e.id + s.segmentId}>
                  <button className="linkish" onClick={() => go({ name: 'event', id: e.id })}><strong>{sides.map((x) => sideName(world, x)).join(' vs ')}</strong></button>
                  <span className="small muted"> <ELink id={e.id} />, {formatDate(world.startDate, e.day, false)}</span>
                  <Stars rating={s.rating} />
                </li>
              ))}
            </ol>
          )}
        </Panel>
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
                      <span className="small"><WLinks ids={members.map((w) => w.id)} /></span>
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
                  <TalentCard w={w} belt={held.length ? held.map((t) => t.name).join(', ') : undefined} onOpen={() => go({ name: 'wrestler', id: w.id })}
                    sub={<>{held.length ? held.map((t) => t.name).join(', ') : CARD_LABEL[w.cardPosition]}{hurt ? ', out' : ''}</>} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
