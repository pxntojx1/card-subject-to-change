import { ELink, Linked, PLink, TLink, TeamLink, WLinks } from '../links';
import { type PointerEvent, useMemo, useState } from 'react';
import type { GameCtx } from '../App';
import { Avatar, Icon } from '../art';
import { Bar, Score, Stars, StarRating, Trend } from '../components';
import { PostCard } from '../PostCard';
import { toggleCompare, useCompare } from '../compare';
import { NegotiationDialog } from '../Negotiation';
import { MovesPanel } from '../Moves';
import {
  godSet, godSetPopularity,
  type Attributes, type MatchSegment, type Wrestler, type World,
  ageOf, attrTrend, canPoach, potentialEstimate, FOCUS, FOCUS_IDS, CAMP_WEEKS, campCost, trainingCost, campProblem, sendToCamp, setTraining, atCamp, type TrainingFocus, abilityStars, drawRating, formatDate, formatMoney, inRingRating, moraleLabel, overallRating,
  outLabel, INJURY_SEVERITY_LABEL, canWorkHurt, injurySeverity, isInjured, isSaved, toggleSavedPost, personalityOf, popularityIn, promiseProgress, promiseText, promoRating, regionName, starPowerRating, starsLabel, stats, REGION_IDS, homeRegionOf, release, termsText, owed,
  reignsOf, teamsOf, announceRetirement, careerLine, farewellDraft, inHallOfFame, legacyOf, turnOutlook, outlookLabel, quietTurn, turnDraft, nextPlayerShow, daysSinceTurn, type Alignment,
} from '../../engine';
import { GIMMICKS, gimmickLabel, gimmickOptions, gimmickRating, gimmickWeeks, repackage, repackageProblem, type GimmickKind } from '../../engine';
import { ENEMY_AT, FRIEND_AT, leaderScore, lockerRoomLeaders, relationLabel, relationsOf } from '../../engine';
import { brandOf, canOffer, clausesText, clientsOf, contractWith, contractsOf, eligibleManagers, hireAsManager, isOpen, managerSalary, openToSideDeals, releaseCost, setManager, worksFor } from '../../engine';

const OVR_COLOR = '#0a9e98';
const POP_COLOR = '#e8833a';

const GROUPS: [string, (keyof Attributes)[]][] = [
  ['In-ring', ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety']],
  ['Physical', ['stamina', 'strength', 'agility', 'toughness']],
  ['Entertainment', ['charisma', 'mic', 'acting', 'starQuality']],
];

const LABELS: Partial<Record<keyof Attributes, string>> = { starQuality: 'Star quality' };
const label = (k: keyof Attributes) => LABELS[k] ?? k.charAt(0).toUpperCase() + k.slice(1);

const POSITION: Record<Wrestler['cardPosition'], string> = {
  main: 'Main eventer', upper: 'Upper card', mid: 'Midcard', lower: 'Lower card', opener: 'Opener', jobber: 'Enhancement talent',
};

function tier(v: number) {
  return v >= 85 ? 's' : v >= 70 ? 'a' : v >= 55 ? 'b' : v >= 40 ? 'c' : 'd';
}

const TRAIT_SLIDERS = [
  { key: 'ambition', label: 'Ambition', low: 'Easygoing', high: 'Driven', hint: 'How much they want pushes, titles and main events.' },
  { key: 'loyalty', label: 'Loyalty', low: 'Mercenary', high: 'Loyal', hint: 'How likely they are to stay through bad times.' },
  { key: 'temperament', label: 'Temperament', low: 'Even-tempered', high: 'Hot-headed', hint: 'How hard mood swings hit, and how loud the complaints get.' },
  { key: 'wildness', label: 'Wild side', low: 'Clean living', high: 'Trouble magnet', hint: 'Off-screen risk: controversies, arrests and failed tests become more likely.' },
] as const;

/** Words for personality, the way a scout would describe someone. */
function describe(w: Wrestler): string[] {
  const p = personalityOf(w);
  const h = w.hidden;
  const out: string[] = [];
  if (p.ambition >= 70) out.push('Driven'); else if (p.ambition <= 30) out.push('Easygoing');
  if (p.loyalty >= 70) out.push('Loyal'); else if (p.loyalty <= 30) out.push('Mercenary');
  if (p.temperament >= 70) out.push('Hot-headed'); else if (p.temperament <= 30) out.push('Even-tempered');
  if (p.wildness >= 70) out.push('Trouble magnet'); else if (p.wildness <= 20) out.push('Clean living');
  if (h.professionalism >= 75) out.push('Consummate pro'); else if (h.professionalism <= 30) out.push('Unreliable');
  if (h.ego >= 75) out.push('Big ego'); else if (h.ego <= 25) out.push('Humble');
  if (h.consistency >= 75) out.push('Consistent'); else if (h.consistency <= 30) out.push('Erratic');
  if (!out.length) out.push('Balanced');
  return out;
}

interface MatchRow { id: string; day: number; show: string; opponents: string; opp: string[][]; titleId?: string; result: 'W' | 'L' | 'D'; rating: number; title?: string }

function recentMatches(world: World, w: Wrestler, limit = 8): MatchRow[] {
  const rows: MatchRow[] = [];
  for (const ev of Object.values(world.events)) {
    if (!ev.result || !ev.card) continue;
    ev.card.forEach((seg, i) => {
      if (seg.kind !== 'match') return;
      const side = seg.sides.findIndex((s) => s.includes(w.id));
      if (side < 0) return;
      const m = seg as MatchSegment;
      rows.push({
        id: ev.id, day: ev.day, show: ev.name,
        opponents: m.sides.filter((_, j) => j !== side).map((s) => s.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ')).join(', '),
        opp: m.sides.filter((_, j) => j !== side),
        titleId: m.titleId,
        result: m.winner === null ? 'D' : m.winner === side ? 'W' : 'L',
        rating: ev.result!.segments[i]?.rating ?? 0,
        title: m.titleId ? world.titles[m.titleId]?.name : undefined,
      });
    });
  }
  return rows.sort((a, b) => b.day - a.day).slice(0, limit);
}

export function ProfilePage(props: GameCtx & { id: string; negotiate?: boolean }) {
  const w = props.world.wrestlers[props.id];
  if (!w) return <p className="muted">That wrestler doesn't exist.</p>;
  return <Profile {...props} w={w} key={w.id} />;
}

function Profile({ world, go, refresh, talk, w, negotiate: openTalks }: GameCtx & { w: Wrestler; negotiate?: boolean }) {
  const [talking, setTalking] = useState(Boolean(openTalks));
  const [confirmRelease, setConfirmRelease] = useState(false);
  const me = world.promotions[world.playerPromotionId];
  const region = me.homeRegion;
  const s = stats(w);
  const age = ageOf(w, world.day);
  const titles = Object.values(world.titles).filter((t) => t.holderIds.includes(w.id));
  const reigns = reignsOf(world, w.id);
  const groups = teamsOf(world, w.id);
  const hurt = (w.injuredUntil ?? -1) > world.day;
  const promo = w.contract ? world.promotions[w.contract.promotionId] : undefined;
  const matches = useMemo(() => recentMatches(world, w), [world, w, world.day]);
  const posts = useMemo(
    () => (world.feed ?? []).filter((p) => p.author.wrestlerId === w.id || p.text.includes(w.name)).slice(-5).reverse(),
    [world, w, world.day],
  );
  const avg = s.matches ? s.ratingSum / s.matches : 0;
  const pr = promiseProgress(w);
  const trend = attrTrend(world, w);

  const headline = [
    { k: 'OVR', v: overallRating(w.attrs), hint: 'Overall: in-ring, promo and star power' },
    { k: 'Ring', v: inRingRating(w.attrs), hint: 'In-ring work rate' },
    { k: 'Mic', v: promoRating(w.attrs), hint: 'Promo ability' },
    { k: 'Star', v: starPowerRating(w.attrs), hint: 'Star power and aura' },
    { k: 'Pop', v: popularityIn(w, region), hint: `Popularity in ${regionName(region)}` },
    { k: 'Draw', v: drawRating(w, region), hint: `Drawing power in ${regionName(region)}` },
  ];

  return (
    <div className="profile">
      <button className="pill ghost back" onClick={() => go({ name: 'roster' })}><Icon name="next" size={14} /> Roster</button>

      <section className={`profile-hero align-${w.alignment}`}>
        <div className="profile-portrait">
          <Avatar w={w} size={190} shape="portrait" belt={titles.length > 0} />
          <PhotoEditor w={w} onChange={refresh} />
        </div>
        <div className="profile-id">
          <div className="profile-tags">
            <span className={`tag side-tag side-${w.alignment}`}>{w.alignment}</span>
            <span className="tag">{POSITION[w.cardPosition]}</span>
            {titles.map((t) => <span key={t.id} className="tag gold"><Icon name="belt" size={14} /> {t.name}</span>)}
            {hurt && <span className="tag bad">{isInjured(w, world.day) ? INJURY_SEVERITY_LABEL[injurySeverity(w, world.day)!] : outLabel(w)} until {formatDate(world.startDate, w.injuredUntil!, false)}{canWorkHurt(w, world.day) ? ', can work hurt' : ''}</span>}
            {w.masked && <span className="tag">Masked</span>}
            {w.barred && w.barred.until > world.day && <span className="tag bad">Barred from {world.promotions[w.barred.promotionId]?.abbr} until {formatDate(world.startDate, w.barred.until, false)}</span>}
          </div>
          <h2 className="profile-name">{w.name}</h2>
          {w.retired && <RetiredLine world={world} w={w} onOpen={() => go({ name: 'legends' })} />}
          {(w.unmasked || w.shaved) && (
            <p className="small muted stake-line">
              {w.unmasked && <>Lost the mask to <WLinks ids={w.unmasked.by} /> on {formatDate(world.startDate, w.unmasked.day, false)}. </>}
              {w.shaved && <>Head shaved after losing to <WLinks ids={w.shaved.by} /> on {formatDate(world.startDate, w.shaved.day, false)}.</>}
            </p>
          )}
          <p className="profile-meta">
            {age} years old, {w.style}, from {regionName(w.nationality)}.{' '}
            {promo && w.contract
              ? <><button className="linkish" onClick={() => go({ name: 'promotion', id: promo.id })}>{promo.abbr}</button>{brandOf(world, w, promo.id) ? ` (${brandOf(world, w, promo.id)!.name})` : ''}: {formatMoney(w.contract.amount)} {w.contract.type === 'written' ? 'a week' : 'per show'}, until {formatDate(world.startDate, w.contract.endDay, false)}.{w.sideDeals?.length ? <> Also works for {w.sideDeals.map((d, i) => <span key={d.promotionId}>{i ? ', ' : ''}<PLink id={d.promotionId} /></span>)}.</> : ''}</>
              : w.retired ? '' : 'Free agent.'}
          </p>
          {(() => {
            const offerable = canOffer(world, w, me.id);
            const mine = worksFor(w, world.playerPromotionId);
            return (
              <div className="row hero-actions">
                {offerable && <button className="pill primary" onClick={() => setTalking(true)}>{worksFor(w, me.id) ? 'Negotiate' : w.contract && openToSideDeals(w) ? 'Offer a deal' : w.contract ? 'Negotiate' : 'Offer a contract'}</button>}
                {mine && <button className="pill" onClick={() => talk(w.id)}><Icon name="chat" size={16} /> Talk to {w.name.split(' ')[0]}</button>}
                <CompareButton id={w.id} />
              </div>
            );
          })()}
          {(() => {
            const e = potentialEstimate(world, w);
            const ovr = overallRating(w.attrs);
            return (
              <div className="scout-line">
                <span><span className="small muted">Ability</span> <StarRating stars={abilityStars(ovr)} label={`Overall ${Math.round(ovr)}`} /></span>
                <span><span className="small muted">Potential</span> <StarRating stars={abilityStars(e.mid)} label={`Potential: ${abilityStars(e.mid)} stars`} /></span>
                <span className="small muted" title="Scouts and coaches get a clearer picture the longer a wrestler works for you. The real potential stays hidden.">{e.confidence}</span>
              </div>
            );
          })()}
          <div className="profile-headline">
            {headline.map((h) => (
              <div key={h.k} className={`hl tier-${tier(h.v)}`} title={h.hint}>
                <span>{h.k}{h.k === 'OVR' && <Trend d={trend.ovr} what="Overall" min={0.5} />}</span><strong>{Math.round(h.v)}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>

      {talking && <NegotiationDialog world={world} w={w} onClose={() => setTalking(false)} onDone={refresh} />}
      <div className="grid profile-grid">
          <section className="panel attrs-panel span2">
            <div className="panel-head"><h3>Attributes</h3><span className="muted small">Arrows show the change over the last month</span></div>
            <div className="attr-cols">
              {GROUPS.map(([title, keys]) => (
                <div key={title}>
                  <h4>{title}</h4>
                  {keys.map((k) => {
                    return (
                      <div key={k} className="fm-attr">
                        <span>{label(k)}</span>
                        <Trend d={trend.attrs[k] ?? 0} what={label(k)} />
                        <b className={`tier-${tier(w.attrs[k])}`}>{w.attrs[k]}</b>
                      </div>
                    );
                  })}
                </div>
              ))}
              <Radar w={w} />
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h3>Career</h3></div>
            <div className="stat-tiles">
              <Tile label="Matches" value={s.matches} />
              <Tile label="Record" value={`${s.wins}-${s.losses}-${s.draws}`} />
              <Tile label="Win rate" value={s.matches ? `${Math.round((s.wins / s.matches) * 100)}%` : '–'} />
              <Tile label="Avg match" value={s.matches ? starsLabel(avg) : '–'} />
              <Tile label="Best match" value={s.best ? starsLabel(s.best) : '–'} />
              <Tile label="Main events" value={s.mainEvents} />
              <Tile label="Title wins" value={s.titleWins} />
              <Tile label="Promos" value={s.talks} />
            </div>
          </section>

          {reigns.length > 0 && (
            <section className="panel">
              <div className="panel-head"><h3>Championships</h3><button className="linkish small" onClick={() => go({ name: 'titles' })}>All titles</button></div>
              <ul className="title-reigns">
                {reigns.map(({ title, reign, days }, i) => (
                  <li key={`${title.id}-${reign.wonDay}-${i}`}>
                    <span><span className="gold"><TLink id={title.id} /></span>{reign.holderIds.length > 1 ? <span className="small muted"> with <WLinks ids={reign.holderIds.filter((id) => id !== w.id)} /></span> : null}</span>
                    <span className="small muted">{formatDate(world.startDate, reign.wonDay, false)}{reign.wonAt ? <> at <ELink id={reign.wonAt.eventId}>{reign.wonAt.eventName}</ELink></> : ''}, {days} days, {reign.defenses} def.{reign.lostDay === undefined ? ' (current)' : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {groups.length > 0 && (
            <section className="panel">
              <div className="panel-head"><h3>Teams</h3>{worksFor(w, world.playerPromotionId) && <button className="linkish small" onClick={() => go({ name: 'teams' })}>All teams</button>}</div>
              <ul className="title-reigns">
                {groups.map((t) => (
                  <li key={t.id}>
                    <span><strong><TeamLink id={t.id} /></strong><span className="small muted"> {t.kind === 'tag' ? 'tag team' : t.leaderId === w.id ? 'faction, leader' : 'faction'} with <WLinks ids={t.memberIds.filter((id) => id !== w.id)} sep=", " /></span></span>
                    <span className="small muted">{t.wins}-{t.losses}, chemistry {Math.round(t.chemistry)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel">
            <div className="panel-head"><h3>Development</h3><span className="muted small">Monthly</span></div>
            <DevChart w={w} world={world} />
          </section>

          <section className="panel span2">
            <div className="panel-head"><h3>Recent matches</h3></div>
            {matches.length ? (
              <table className="matches">
                <thead><tr><th>Date</th><th>Show</th><th>Opponent</th><th>Result</th><th>Rating</th></tr></thead>
                <tbody>
                  {matches.map((m, i) => (
                    <tr key={i} className="link" onClick={() => go({ name: 'event', id: m.id })}>
                      <td className="small muted">{formatDate(world.startDate, m.day, false)}</td>
                      <td className="small"><ELink id={m.id}>{m.show}</ELink>{m.title && <span className="muted">, <TLink id={m.titleId}>{m.title}</TLink></span>}</td>
                      <td>{m.opp.map((s, k) => <span key={k}>{k > 0 && ', '}<WLinks ids={s} /></span>)}</td>
                      <td><span className={`res res-${m.result}`}>{m.result}</span></td>
                      <td><Stars rating={m.rating} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="muted">No matches yet.</p>}
          </section>

          <section className="panel contract-panel">
            <div className="panel-head"><h3>Contract</h3></div>
            {w.contract ? contractsOf(w).map((c) => {
              const left = Math.ceil((c.endDay - world.day) / 7);
              return (
                <div key={c.promotionId} className="deal">
                  <p className="contract-terms"><button className="linkish" onClick={() => go({ name: 'promotion', id: c.promotionId })}>{world.promotions[c.promotionId].name}</button>
                    <span className={`tag ${c.exclusive ? '' : 'soft'}`}>{c.exclusive ? 'Exclusive' : 'Non-exclusive'}</span><br />
                    <strong>{formatMoney(c.amount)}</strong> {c.type === 'written' ? 'a week' : 'per show'}</p>
                  <p className={`small ${left <= 8 ? 'warn' : 'muted'}`}>{c.notice ? 'Gave notice, leaves' : 'Ends'} {formatDate(world.startDate, c.endDay, false)} ({left} week{left === 1 ? '' : 's'} left)</p>
                  {clausesText(c.clauses).length > 0 && <ul className="clause-list small">{clausesText(c.clauses).map((t) => <li key={t}>{t}</li>)}</ul>}
                </div>
              );
            }) : <p className="muted small">Free agent. Anyone can sign them.</p>}
            {openToSideDeals(w) && !worksFor(w, me.id) && <p className="small muted">All their deals are non-exclusive: you can sign them now, on the side or exclusively.</p>}
            {w.noCompete && w.noCompete.until > world.day && <p className="small warn">Non-compete: can only sign with {world.promotions[w.noCompete.promotionId]?.abbr} until {formatDate(world.startDate, w.noCompete.until, false)}.</p>}
            {w.formerNames?.length ? <p className="small muted">Formerly known as {w.formerNames.join(', ')}.</p> : null}
            {w.preContract?.promotionId === me.id && w.contract && (
              <p className="small pos">Agreed to join <PLink id={me.id} /> when this deal ends: {termsText(w.preContract)}.</p>
            )}
            {canPoach(world, w, me.id) && (
              <p className="small muted">Their deal ends {(() => { const d = w.contract!.endDay - world.day; return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`; })()}. You can agree terms now that start when it ends.</p>
            )}
            {w.rivalOffer && worksFor(w, me.id) && (
              <p className="nego-rival small"><PLink id={w.rivalOffer.promotionId} /> offered {termsText(w.rivalOffer)}. If the deal runs out, they leave.</p>
            )}
            <div className="row">
              {worksFor(w, me.id) && !confirmRelease && <button className="pill ghost" onClick={() => setConfirmRelease(true)}>Release</button>}
            </div>
            {confirmRelease && contractWith(w, me.id) && (
              <div className="confirm-inline small">
                <span>Release {w.name}?{releaseCost(contractWith(w, me.id)!) ? ` You pay ${formatMoney(releaseCost(contractWith(w, me.id)!))}${contractWith(w, me.id)!.clauses?.buyout !== undefined ? ' (exit clause)' : ' (four weeks)'}.` : ''} Titles and storylines end.{contractWith(w, me.id)!.clauses?.nameRights ? ' You keep the ring name.' : ''}</span>
                <div className="row">
                  <button className="pill primary" onClick={() => { release(world, w.id, me.id); setConfirmRelease(false); refresh(); }}>Release</button>
                  <button className="pill ghost" onClick={() => setConfirmRelease(false)}>Keep</button>
                </div>
              </div>
            )}
          </section>

          <MovesPanel key={w.id} world={world} w={w} refresh={refresh} />
          {!w.retired && <GimmickPanel world={world} w={w} refresh={refresh} />}
          <BackstagePanel world={world} w={w} go={go} />
          <ManagerPanel world={world} w={w} refresh={refresh} go={go} />
          {world.godMode && <GodPanel w={w} world={world} refresh={refresh} />}
          {worksFor(w, me.id) && !w.retired && <TrainingPanel world={world} w={w} refresh={refresh} />}

          <section className="panel">
            <div className="panel-head"><h3>Happiness</h3><span className={`mood mood-${w.morale >= 65 ? 'good' : w.morale >= 45 ? 'ok' : 'bad'}`}>{moraleLabel(w.morale)}</span></div>
            <div className="meter"><div style={{ width: `${w.morale}%` }} className={w.morale >= 65 ? 'good' : w.morale >= 45 ? 'ok' : 'bad'} /></div>
            {w.happiness?.factors.length ? (
              <ul className="mood-factors">
                {w.happiness.factors.slice(0, 6).map((f) => (
                  <li key={f.label}><span>{f.label}</span><b className={f.value > 0 ? 'pos' : 'neg'}>{f.value > 0 ? '+' : ''}{f.value}</b></li>
                ))}
              </ul>
            ) : <p className="muted small">Nothing on their mind yet. Their mood is checked every Saturday.</p>}
            {pr && w.promise && (
              <p className={`promise small ${owed(w, w.promise.kind) ? '' : 'kept'}`}>You promised {promiseText(w.promise)}: {Math.min(pr.done, pr.needed)} of {pr.needed} by {formatDate(world.startDate, pr.dueDay, false)}.</p>
            )}
          </section>

          <section className="panel">
            <div className="panel-head"><h3>Form</h3></div>
            <div className="form-row">
              {s.last.length ? s.last.map((r, i) => (
                <span key={i} className={`res res-${r}`} title={s.form[i] !== undefined ? starsLabel(s.form[i]) : ''}>{r}</span>
              )) : <span className="muted small">No matches yet.</span>}
            </div>
            <div className="mini-tiles">
              <div><span>Condition</span><strong>{Math.round(w.condition)}%</strong></div>
              <div><span>Momentum</span><strong className={w.momentum >= 0 ? 'pos' : 'neg'}>{w.momentum > 0 ? '+' : ''}{Math.round(w.momentum)}</strong></div>
            </div>
          </section>

          <RetirementPanel world={world} w={w} onChange={refresh} onBook={(seg, evId) => go({ name: 'booking', id: evId, fromIdea: { seg, postId: '' } })} />
          <TurnPanel world={world} w={w} onChange={refresh} onBook={(seg, evId) => go({ name: 'booking', id: evId, fromIdea: { seg, postId: '' } })} />

          <section className="panel">
            <div className="panel-head"><h3>Personality</h3></div>
            <div className="traits">{describe(w).map((t) => <span key={t} className="tag">{t}</span>)}</div>
            <div className="trait-sliders">
              {TRAIT_SLIDERS.map((t) => {
                const v = personalityOf(w)[t.key];
                return (
                  <div key={t.key} className="trait-slider" title={t.hint}>
                    <div className="trait-slider-head"><span>{t.label}</span><span className="muted small">{v}</span></div>
                    <div className={`trait-track ${t.key === 'wildness' ? 'risk' : ''}`} role="meter" aria-label={t.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
                      <span className="trait-knob" style={{ left: `${v}%` }} />
                    </div>
                    <div className="trait-ends small muted"><span>{t.low}</span><span>{t.high}</span></div>
                  </div>
                );
              })}
            </div>
          </section>

          {(w.incidents?.length ?? 0) > 0 && (
            <section className="panel">
              <div className="panel-head"><h3>Off-screen</h3></div>
              <ul className="incident-list">
                {[...w.incidents!].reverse().slice(0, 8).map((r, i) => (
                  <li key={i} className={`incident incident-${r.mood}`}>
                    <span className="incident-dot" />
                    <span><Linked text={r.text} /></span>
                    <span className="muted small">{formatDate(world.startDate, r.day, false)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel">
            <div className="panel-head"><h3>Popularity</h3></div>
            {REGION_IDS.map((r) => (
              <div key={r} className="attr">
                <span>{regionName(r)}</span>
                <div className="bar"><div style={{ width: `${w.popularity[r]}%`, background: POP_COLOR }} /></div>
                <Score value={w.popularity[r]} />
              </div>
            ))}
          </section>

          {posts.length > 0 && (
            <section className="panel">
              <div className="panel-head"><h3>On social</h3></div>
              <div className="feed compact">
                {posts.map((p) => <PostCard key={p.id} world={world} post={p} onOpenEvent={(eid) => go({ name: 'event', id: eid })} onOpenWrestler={(wid) => go({ name: 'wrestler', id: wid })}
                  onTalk={(wid, post) => talk(wid, { kind: post.report!.kind, source: post.author.name, text: post.text })}
                  saved={isSaved(world, p.id)} onToggleSave={(post) => { toggleSavedPost(world, post); refresh(); }} />)}
              </div>
            </section>
          )}
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return <div className="stat-tile"><span>{label}</span><strong>{value}</strong></div>;
}

/** Six-axis shape of the wrestler's game. Values are 0-100 on one scale. */
function Radar({ w }: { w: Wrestler }) {
  const a = w.attrs;
  const axes: [string, number][] = [
    ['Technique', Math.max(a.technical, a.brawling, a.aerial)],
    ['Psychology', a.psychology],
    ['Conditioning', 0.65 * a.stamina + 0.35 * a.agility],
    ['Power', 0.5 * a.strength + 0.5 * a.toughness],
    ['Mic', 0.6 * a.mic + 0.4 * a.acting],
    ['Charisma', 0.5 * a.charisma + 0.5 * a.starQuality],
  ];
  const c = 110, R = 72;
  const pt = (i: number, v: number) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [c + Math.cos(ang) * R * (v / 100), c + Math.sin(ang) * R * (v / 100)];
  };
  const shape = axes.map(([, v], i) => pt(i, v).join(',')).join(' ');
  return (
    <figure className="radar" aria-label={axes.map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')}>
      <svg viewBox="0 0 220 220" width="100%" role="img">
        {[25, 50, 75, 100].map((ring) => (
          <polygon key={ring} points={axes.map((_, i) => pt(i, ring).join(',')).join(' ')} className="radar-ring" />
        ))}
        {axes.map((_, i) => { const [x, y] = pt(i, 100); return <line key={i} x1={c} y1={c} x2={x} y2={y} className="radar-ring" />; })}
        <polygon points={shape} className="radar-shape" />
        {axes.map(([k, v], i) => {
          const [x, y] = pt(i, 128);
          return (
            <text key={k} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="radar-label">
              <title>{`${k}: ${Math.round(v)}`}</title>{k}
            </text>
          );
        })}
        {axes.map(([k, v], i) => { const [x, y] = pt(i, v); return <circle key={k} cx={x} cy={y} r={4} className="radar-dot"><title>{`${k}: ${Math.round(v)}`}</title></circle>; })}
      </svg>
    </figure>
  );
}

/** OVR and popularity, month by month, on one 0-100 axis. */
function DevChart({ w, world }: { w: Wrestler; world: World }) {
  const region = homeRegionOf(world, w);
  const hist = [...stats(w).history.filter((h) => h.day < world.day), { day: world.day, ovr: overallRating(w.attrs), pop: w.popularity[region] }];
  const [hover, setHover] = useState<number | null>(null);
  if (hist.length < 3) return <p className="muted small">Check back after a couple of months. Progress is recorded every four weeks.</p>;
  const W = 560, H = 170, L = 30, Rr = 56, T = 10, B = 24;
  const lo = Math.max(0, Math.floor(Math.min(...hist.flatMap((h) => [h.ovr, h.pop])) / 10) * 10 - 10);
  const hi = Math.min(100, Math.ceil(Math.max(...hist.flatMap((h) => [h.ovr, h.pop])) / 10) * 10 + 10);
  const x = (i: number) => L + (i / (hist.length - 1)) * (W - L - Rr);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = (k: 'ovr' | 'pop') => hist.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(h[k]).toFixed(1)}`).join('');
  const ticks = [lo, (lo + hi) / 2, hi];
  const last = hist[hist.length - 1];
  const first = hist[0];
  const d = (n: number) => { const v = Math.round(n * 10) / 10; return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(1); };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * (W - L - Rr);
    setHover(Math.max(0, Math.min(hist.length - 1, Math.round((px / (W - L - Rr)) * (hist.length - 1)))));
  };
  return (
    <div className="dev-chart">
      <div className="legend small">
        <span><i style={{ background: OVR_COLOR }} /> OVR {d(last.ovr - first.ovr)}</span>
        <span><i style={{ background: POP_COLOR }} /> Popularity in {regionName(region)} {d(last.pop - first.pop)}</span>
        <span className="muted">since {formatDate(world.startDate, first.day, false)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`OVR from ${first.ovr.toFixed(0)} to ${last.ovr.toFixed(0)}, popularity from ${first.pop.toFixed(0)} to ${last.pop.toFixed(0)}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - Rr} y1={y(t)} y2={y(t)} className="grid" />
            <text x={L - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" className="axis">{Math.round(t)}</text>
          </g>
        ))}
        <path d={line('pop')} stroke={POP_COLOR} className="series" />
        <path d={line('ovr')} stroke={OVR_COLOR} className="series" />
        <text x={x(hist.length - 1) + 8} y={y(last.ovr)} dominantBaseline="middle" className="end-label">OVR {last.ovr.toFixed(0)}</text>
        <text x={x(hist.length - 1) + 8} y={y(last.pop) + (Math.abs(y(last.pop) - y(last.ovr)) < 12 ? (last.pop < last.ovr ? 12 : -12) : 0)} dominantBaseline="middle" className="end-label">Pop {last.pop.toFixed(0)}</text>
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="crosshair" />
            <circle cx={x(hover)} cy={y(hist[hover].ovr)} r={4.5} fill={OVR_COLOR} className="dot" />
            <circle cx={x(hover)} cy={y(hist[hover].pop)} r={4.5} fill={POP_COLOR} className="dot" />
          </g>
        )}
        <rect x={L} y={0} width={W - L - Rr} height={H} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hover !== null && (
        <div className="dev-tip small" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{formatDate(world.startDate, hist[hover].day, false)}</b>
          <span>OVR {hist[hover].ovr.toFixed(1)}</span><span>Pop {hist[hover].pop.toFixed(1)}</span>
        </div>
      )}
    </div>
  );
}

/** Their alignment, past turns, and booking the next one. */
function TurnPanel({ world, w, onChange, onBook }: {
  world: World; w: Wrestler; onChange: () => void; onBook: (seg: ReturnType<typeof turnDraft>, eventId: string) => void;
}) {
  const mine = worksFor(w, world.playerPromotionId);
  const [to, setTo] = useState<Alignment>(w.alignment === 'heel' ? 'face' : 'heel');
  const [on, setOn] = useState('');
  const [confirmQuiet, setConfirmQuiet] = useState(false);
  const turns = [...(w.turns ?? [])].reverse();
  if (!mine && !turns.length) return null;
  const options = (['face', 'heel', 'tweener'] as Alignment[]).filter((a) => a !== w.alignment);
  const target = options.includes(to) ? to : options[0];
  const out = turnOutlook(world, w, target, on || undefined);
  const next = nextPlayerShow(world);
  const partners = new Set(teamsOf(world, w.id).flatMap((t) => t.memberIds));
  const roster = Object.values(world.wrestlers).filter((x) => worksFor(x, world.playerPromotionId) && x.id !== w.id && !x.retired)
    .sort((a, b) => Number(partners.has(b.id)) - Number(partners.has(a.id)) || a.name.localeCompare(b.name));
  const since = daysSinceTurn(world, w);
  const RESULT = { hit: 'a big hit', ok: 'went over', flop: 'flopped', quiet: 'off-screen' } as const;

  return (
    <section className="panel">
      <div className="panel-head"><h3>Alignment</h3><span className={`small side-${w.alignment}`}>{w.alignment}</span></div>
      {turns.length > 0 && (
        <ul className="turn-list">
          {turns.slice(0, 5).map((t, i) => (
            <li key={i}><span>Turned {t.to}{t.eventName ? ` at ${t.eventName}` : ''}</span><span className="small muted">{formatDate(world.startDate, t.day, false)}, {RESULT[t.result]}</span></li>
          ))}
        </ul>
      )}
      {mine && (
        <div className="turn-form">
          {turns.length === 0 && since > 365 && <p className="small muted">They have been a {w.alignment} for over a year.</p>}
          <div className="row">
            <span className="small muted">Turn them</span>
            <div className="segmented" role="radiogroup" aria-label="Turn them">
              {options.map((a) => <button key={a} type="button" role="radio" aria-checked={target === a} className={target === a ? 'on' : ''} onClick={() => setTo(a)}>{a}</button>)}
            </div>
            <select value={on} onChange={(e) => setOn(e.target.value)} aria-label="Turning on">
              <option value="">On nobody in particular</option>
              {roster.map((x) => <option key={x.id} value={x.id}>On {x.name}{partners.has(x.id) ? ' (partner)' : ''}</option>)}
            </select>
          </div>
          <div className="small">
            <strong className={out.score >= 50 ? 'pos' : out.score >= 35 ? 'warn' : 'neg'}>{outlookLabel(out.score)}</strong>
            <span className="muted"> {out.reasons.join(', ') || 'nothing for or against it'}. How the segment goes matters too.</span>
          </div>
          <div className="row">
            <button className="pill primary small-pill" disabled={!next} title={next ? '' : 'No show scheduled'}
              onClick={() => next && onBook(turnDraft(world, w, target, on || undefined), next.id)}>Book the turn{next ? ` on ${next.name}` : ''}</button>
            {confirmQuiet ? (
              <>
                <span className="small">No story, no boost, and a little momentum lost.</span>
                <button className="pill small-pill" onClick={() => { quietTurn(world, w, target); setConfirmQuiet(false); onChange(); }}>Turn {target} now</button>
                <button className="pill ghost small-pill" onClick={() => setConfirmQuiet(false)}>Cancel</button>
              </>
            ) : <button className="pill ghost small-pill" onClick={() => setConfirmQuiet(true)}>Change it quietly</button>}
          </div>
        </div>
      )}
    </section>
  );
}

function RetiredLine({ world, w, onOpen }: { world: World; w: Wrestler; onOpen: () => void }) {
  const hof = inHallOfFame(world, w.id);
  const from = w.retiredFrom ? world.promotions[w.retiredFrom]?.name : undefined;
  return (
    <p className="retired-line">
      Retired{w.legend ? ` in ${w.legend.to}` : w.retiredDay !== undefined ? ` ${formatDate(world.startDate, w.retiredDay, false)}` : ''}{from ? <> from <PLink id={w.retiredFrom} /></> : ''}. {careerLine(world, w)}.{' '}
      {hof ? <button className="linkish gold" onClick={onOpen}>Hall of Fame, class of {hof.year}</button> : <span className="muted">Legacy {legacyOf(world, w).score}</span>}
    </p>
  );
}

/** Farewell tours, and asking a veteran to plan their retirement. */
function RetirementPanel({ world, w, onChange, onBook }: {
  world: World; w: Wrestler; onChange: () => void; onBook: (seg: ReturnType<typeof farewellDraft>, eventId: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const mine = worksFor(w, world.playerPromotionId);
  if (!mine || (ageOf(w, world.day) < 33 && !w.farewell)) return null;
  const next = nextPlayerShow(world);
  const specials = Object.values(world.events)
    .filter((e) => e.promotionId === world.playerPromotionId && isOpen(e) && e.kind === 'special' && e.day >= world.day && (!w.farewell || e.day <= w.farewell.byDay))
    .sort((a, b) => a.day - b.day);
  const stage = specials[0] ?? next;
  return (
    <section className="panel">
      <div className="panel-head"><h3>Retirement</h3></div>
      {w.farewell ? (
        <>
          <p className="small">On their farewell tour. They retire after their farewell match, or on {formatDate(world.startDate, w.farewell.byDay, false)} at the latest.</p>
          {stage && <button className="pill primary small-pill" onClick={() => onBook(farewellDraft(world, w), stage.id)}>Book the farewell match on {stage.name}</button>}
        </>
      ) : confirm ? (
        <div className="row">
          <span className="small">Announce their retirement? They get up to six weeks and a farewell match.</span>
          <button className="pill primary small-pill" onClick={() => { announceRetirement(world, w); setConfirm(false); onChange(); }}>Announce it</button>
          <button className="pill ghost small-pill" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      ) : (
        <>
          <p className="small muted">A farewell match is a big draw and an emotional night. Retiring stars can go into your Hall of Fame.</p>
          <button className="pill ghost small-pill" onClick={() => setConfirm(true)}>Plan their retirement</button>
        </>
      )}
    </section>
  );
}

/** Set or remove a wrestler's picture by link. */
/** Shrink a picture from the device to a small JPEG kept inside the save, so it shows anywhere. */
async function fileToPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PhotoEditor({ w, onChange }: { w: Wrestler; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const embedded = w.photo?.startsWith('data:');
  if (!open) {
    return <button className="ghost small photo-btn" onClick={() => { setUrl(embedded ? '' : w.photo ?? ''); setError(''); setOpen(true); }}>{w.photo ? 'Change photo' : 'Add photo'}</button>;
  }
  const save = () => {
    const v = url.trim();
    if (v && !/^https?:\/\/\S+$/i.test(v)) { setError('Paste a full link that starts with https://'); return; }
    if (v) w.photo = v; else if (!embedded) delete w.photo;
    setOpen(false);
    onChange();
  };
  const upload = async (file: File) => {
    try {
      w.photo = await fileToPhoto(file);
      setOpen(false);
      onChange();
    } catch {
      setError('That file is not a picture this browser can open. Try a JPEG or PNG.');
    }
  };
  return (
    <div className="photo-edit">
      <label className="pill small-pill primary photo-upload">
        Upload a picture
        <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
      <div className="small muted">Or paste a link. Links to other sites don't load on claude.ai, so uploading is the safe choice there.</div>
      <input type="url" placeholder="https://… link to a picture" value={url} aria-label="Photo link"
        onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setOpen(false); }} />
      <div className="row">
        <button className="pill small-pill ghost" onClick={save}>Save link</button>
        {w.photo && <button className="pill small-pill ghost" onClick={() => { delete w.photo; setOpen(false); onChange(); }}>Remove photo</button>}
        <button className="pill small-pill ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {error && <div className="small neg">{error}</div>}
    </div>
  );
}

/** Weekly training focus and training camps, for the player's own wrestlers. */
function TrainingPanel({ world, w, refresh }: Pick<GameCtx, 'world' | 'refresh'> & { w: Wrestler }) {
  const me = world.promotions[world.playerPromotionId];
  const [weeks, setWeeks] = useState<number>(CAMP_WEEKS[0]);
  const [focus, setFocus] = useState<TrainingFocus>(w.training?.focus ?? 'in_ring');
  const [msg, setMsg] = useState('');
  if (atCamp(world, w) && w.camp) {
    return (
      <section className="panel training-panel">
        <div className="panel-head"><h3>Training</h3></div>
        <p className="small">At training camp working on {FOCUS[w.camp.focus].label.toLowerCase()}. Back {formatDate(world.startDate, w.injuredUntil!, false)}.</p>
      </section>
    );
  }
  const why = campProblem(world, w);
  const cost = campCost(me, weeks);
  return (
    <section className="panel training-panel">
      <div className="panel-head"><h3>Training</h3><span className="muted small">{formatMoney(trainingCost(me))} a week</span></div>
      <label className="field small">
        <span>Weekly focus</span>
        <select value={w.training?.focus ?? ''} onChange={(e) => { setTraining(world, w, (e.target.value || null) as TrainingFocus | null); refresh(); }}>
          <option value="">No extra training</option>
          {FOCUS_IDS.map((f) => <option key={f} value={f}>{FOCUS[f].label}</option>)}
        </select>
      </label>
      <p className="small muted">{w.training ? FOCUS[w.training.focus].blurb : 'Matches are where they learn most. Extra training adds steady work on one area.'}</p>
      <h4 className="sub">Training camp</h4>
      <p className="small muted">Weeks away from the shows, learning much faster. Young wrestlers like it; veterans would rather be wrestling.</p>
      <div className="row camp-row">
        <select aria-label="Camp focus" value={focus} onChange={(e) => setFocus(e.target.value as TrainingFocus)}>
          {FOCUS_IDS.map((f) => <option key={f} value={f}>{FOCUS[f].label}</option>)}
        </select>
        <select aria-label="Camp length" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
          {CAMP_WEEKS.map((n) => <option key={n} value={n}>{n} weeks</option>)}
        </select>
      </div>
      <div className="row">
        <button className="pill primary" disabled={!!why || me.money < cost} title={why || undefined}
          onClick={() => { const r = sendToCamp(world, w, weeks, focus); setMsg(r); refresh(); }}>
          Send to camp, {formatMoney(cost)}
        </button>
      </div>
      {(msg || why) && <p className="small muted">{msg || why}</p>}
    </section>
  );
}

const HIDDEN_LABELS: [keyof Wrestler['hidden'], string][] = [['potential', 'Potential'], ['consistency', 'Consistency'], ['professionalism', 'Professionalism'], ['ego', 'Ego'], ['injuryProneness', 'Injury proneness']];

/** God mode: every number on the wrestler, editable. */
function GodPanel({ world, w, refresh }: Pick<GameCtx, 'world' | 'refresh'> & { w: Wrestler }) {
  const [open, setOpen] = useState(false);
  const home = world.promotions[world.playerPromotionId].homeRegion;
  const slider = (key: string, text: string, value: number, onSet: (v: number) => void) => (
    <label key={key} className="god-field"><span className="small muted">{text}</span>
      <span className="god-range"><input type="range" min={0} max={100} value={Math.round(value)} onChange={(e) => { onSet(Number(e.target.value)); refresh(); }} /><strong>{Math.round(value)}</strong></span>
    </label>
  );
  return (
    <section className="panel god-panel">
      <div className="panel-head"><h3>God mode</h3><button className="linkish small" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Edit numbers'}</button></div>
      {!open ? <p className="small muted">Edit skills, hidden traits, popularity, morale and condition.</p> : (
        <div className="god-edit">
          <label className="god-field"><span className="small muted">Ring name</span><input value={w.name} onChange={(e) => { w.name = e.target.value; refresh(); }} /></label>
          <label className="god-field god-check"><input type="checkbox" checked={Boolean(w.masked)} onChange={(e) => { w.masked = e.target.checked; refresh(); }} /> <span className="small">Wears a mask</span></label>
          {GROUPS.map(([g, keys]) => (
            <div key={g}><h4 className="sub">{g}</h4>{keys.map((k) => slider(k, label(k), w.attrs[k], (v) => godSet(w, 'attrs', k, v)))}</div>
          ))}
          <div><h4 className="sub">Hidden</h4>{HIDDEN_LABELS.map(([k, t]) => slider(k, t, w.hidden[k], (v) => godSet(w, 'hidden', k, v)))}</div>
          <div><h4 className="sub">Status</h4>
            {slider('pop', `Popularity in ${regionName(home)}`, w.popularity[home], (v) => godSetPopularity(w, home, v))}
            {slider('morale', 'Morale', w.morale, (v) => { w.morale = v; })}
            {slider('cond', 'Condition', w.condition, (v) => { w.condition = v; })}
            {(w.injuredUntil ?? -1) > world.day && <button className="pill small-pill" onClick={() => { w.injuredUntil = world.day; delete w.outReason; refresh(); }}>Heal now</button>}
          </div>
        </div>
      )}
    </section>
  );
}

function CompareButton({ id }: { id: string }) {
  const on = useCompare().includes(id);
  return <button className={`pill ${on ? 'on' : 'ghost'}`} aria-pressed={on} onClick={() => toggleCompare(id)}>{on ? 'In comparison' : 'Compare'}</button>;
}

/** Manager or valet: assign one to a wrestler on your roster, see who they manage, or bring a retired name back to manage. */
function ManagerPanel({ world, w, refresh, go }: Pick<GameCtx, 'world' | 'refresh' | 'go'> & { w: Wrestler }) {
  const me = world.playerPromotionId;
  const mine = worksFor(w, me);
  const mgr = w.managerId ? world.wrestlers[w.managerId] : undefined;
  const clients = clientsOf(world, w);
  const [hire, setHire] = useState(false);
  if (w.retired) {
    if (w.contract) return null;
    const cost = managerSalary(w, world.promotions[me]);
    return (
      <section className="panel">
        <div className="panel-head"><h3>Manager</h3></div>
        <p className="small muted">Retired from the ring, but they could still work as a manager or valet.</p>
        {!hire ? <button className="pill" onClick={() => setHire(true)}>Hire as manager</button> : (
          <div className="confirm-inline small">
            <span>Bring {w.name} back as a manager for {formatMoney(cost)} a week, for a year? They won't wrestle.</span>
            <div className="row">
              <button className="pill primary" onClick={() => { hireAsManager(world, w, me); setHire(false); refresh(); }}>Hire</button>
              <button className="pill ghost" onClick={() => setHire(false)}>Cancel</button>
            </div>
          </div>
        )}
      </section>
    );
  }
  if (!mine && !mgr && !clients.length) return null;
  const options = mine ? eligibleManagers(world, w, me) : [];
  return (
    <section className="panel manager-panel">
      <div className="panel-head"><h3>Manager</h3>{w.managerOnly && <span className="tag">Manager only</span>}</div>
      {mgr ? (
        <p className="small">
          Managed by <button className="linkish" onClick={() => go({ name: 'wrestler', id: mgr.id })}>{mgr.name}</button>.
        </p>
      ) : !w.managerOnly && <p className="small muted">No manager. A manager talks for them in promos when they're better on the mic, and helps at ringside.</p>}
      {mine && !w.managerOnly && (
        <label className="small mgr-pick">Manager
          <select value={w.managerId ?? ''} onChange={(e) => { setManager(world, w, e.target.value || undefined); refresh(); }}>
            <option value="">None</option>
            {options.sort((a, b) => b.attrs.mic - a.attrs.mic).map((m) => (
              <option key={m.id} value={m.id}>{m.name} (mic {Math.round(m.attrs.mic)}, charisma {Math.round(m.attrs.charisma)}){m.managerOnly ? ', manager' : ''}</option>
            ))}
          </select>
        </label>
      )}
      {clients.length > 0 && (
        <p className="small">Manages {clients.map((c, i) => <span key={c.id}>{i ? ', ' : ''}<button className="linkish" onClick={() => go({ name: 'wrestler', id: c.id })}>{c.name}</button></span>)}.</p>
      )}
      {mine && (
        <label className="check small">
          <input type="checkbox" checked={Boolean(w.managerOnly)} onChange={(e) => { if (e.target.checked) { w.managerOnly = true; setManager(world, w, undefined); } else delete w.managerOnly; refresh(); }} />
          <span>Works only as a manager (doesn't wrestle)</span>
        </label>
      )}
    </section>
  );
}

/** The character they play: how well it suits them, how worn it is, and a change for your own wrestlers. */
function GimmickPanel({ world, w, refresh }: Pick<GameCtx, 'world' | 'refresh'> & { w: Wrestler }) {
  const mine = worksFor(w, world.playerPromotionId);
  const opts = gimmickOptions(world, w);
  const [pick, setPick] = useState<GimmickKind>(opts.find((o) => o.kind !== w.gimmick?.kind)?.kind ?? opts[0].kind);
  const [msg, setMsg] = useState('');
  if (!w.gimmick) return null;
  const r = gimmickRating(world, w);
  const weeks = gimmickWeeks(world, w);
  const problem = repackageProblem(world, w, pick);
  return (
    <section className="panel gimmick-panel">
      <div className="panel-head"><h3>Gimmick</h3><span className="small muted">{gimmickLabel(r)} ({r})</span></div>
      <p><strong>{GIMMICKS[w.gimmick.kind].label}</strong> <span className="small muted">{GIMMICKS[w.gimmick.kind].blurb}</span></p>
      <Bar value={r} />
      <p className="small muted">
        {weeks < 4 ? 'Brand new: the crowd is still getting used to it.'
          : weeks > 104 ? `Running for ${Math.round(weeks / 52)} years. It's starting to feel stale.`
            : `Running for ${weeks >= 52 ? `${Math.round(weeks / 52 * 10) / 10} years` : `${weeks} weeks`}.`}
        {w.formerGimmicks?.length ? ` Before: ${w.formerGimmicks.map((k) => GIMMICKS[k].label).join(', ')}.` : ''}
      </p>
      {mine && (
        <div className="gimmick-change">
          <label className="small">Repackage as
            <select value={pick} onChange={(e) => { setPick(e.target.value as GimmickKind); setMsg(''); }}>
              {opts.map((o) => <option key={o.kind} value={o.kind} disabled={o.kind === w.gimmick?.kind}>{GIMMICKS[o.kind].label} (fit {o.fit})</option>)}
            </select>
          </label>
          <button className="pill" disabled={Boolean(problem)} title={problem ?? undefined} onClick={() => { setMsg(repackage(world, w, pick)); refresh(); }}>Repackage</button>
          <p className="small muted">{problem ?? GIMMICKS[pick].blurb + (r >= 60 ? ' Their current act works: changing it costs some popularity and they won\'t be happy.' : '')}</p>
          {msg && <p className="small">{msg}</p>}
        </div>
      )}
    </section>
  );
}

/** Friends, enemies and standing in the locker room. */
function BackstagePanel({ world, w, go }: Pick<GameCtx, 'world' | 'go'> & { w: Wrestler }) {
  const rel = relationsOf(world, w.id);
  const leader = Boolean(w.contract && lockerRoomLeaders(world, w.contract.promotionId).some((l) => l.id === w.id));
  if (!rel.length && !leader) return null;
  const list = (ws: typeof rel) => ws.map((r, i) => <span key={r.other.id}>{i ? ', ' : ''}<button className="linkish name-link" onClick={() => go({ name: 'wrestler', id: r.other.id })}>{r.other.name}</button> <span className="small muted">({relationLabel(r.value).toLowerCase()})</span></span>);
  const friends = rel.filter((r) => r.value >= FRIEND_AT);
  const enemies = rel.filter((r) => r.value <= ENEMY_AT);
  return (
    <section className="panel backstage-panel">
      <div className="panel-head"><h3>Backstage</h3>{leader && <span className="tag">Locker room leader</span>}</div>
      {leader && <p className="small muted">The room follows them (standing {leaderScore(world, w)}). Their mood spreads.</p>}
      {friends.length > 0 && <p className="small"><strong>Friends:</strong> {list(friends)}</p>}
      {enemies.length > 0 && <p className="small"><strong>Doesn't get along with:</strong> {list(enemies)}</p>}
    </section>
  );
}
