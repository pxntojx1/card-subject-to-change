import { CrowdTastePanel } from '../Taste';
import { Linked } from '../links';
import type { GameCtx } from '../App';
import {
  type Objective, type World, type PressFrequency, DEBT_WEEKS, FIRED_AT, FREQUENCY, formatDate, pressRelationLabel, pressTitle, setPressFrequency, formatMoney, growthStatus, EXPANSION, SHRINK_AT, TROUBLE_WEEKS,
  objectiveProgress, sizeLabel, academyCost, contractForTemplate, trainingBill,

  MATCH_STYLE_IDS, STYLE_PROFILES, SEVERITY_LABEL, matchStyleOf, styleChangePreview, changeMatchStyle, styleShiftEffect, type MatchStyle,
} from '../../engine';
import { useState } from 'react';
import {
  ensureSponsors, activeDeals, pendingOffers, sponsorInterest, pitchProblem, pitchSponsor, acceptSponsorOffer, declineSponsorOffer, counterSponsor,
  sponsorValue, sponsorWeekly, sponsorIncome, INDUSTRY_LABEL, SPONSOR_SLOTS, PITCH_COOLDOWN,
} from '../../engine';
import { Bar, Panel } from '../components';
import { Avatar, Icon } from '../art';
import { PromotionPage } from './PromotionPage';
import { PressHistory } from '../PressHistory';
import { worksFor, policyOf, POLICY_LABEL, contractsOf, type ContractPolicy } from '../../engine';

export function confidenceLabel(c: number) {
  return c >= 75 ? 'Thrilled' : c >= 55 ? 'Happy' : c >= 40 ? 'Watching closely' : c >= 25 ? 'Losing patience' : 'Your job is on the line';
}

function progressText(world: World, o: Objective) {
  const { value } = objectiveProgress(world, o);
  switch (o.kind) {
    case 'profit': return `${formatMoney(value)} of ${formatMoney(o.target)}`;
    case 'tv': return value ? 'Done' : 'No deal yet';
    case 'media': return value ? 'No broken promises' : 'A promise was broken';
    case 'morale': return `Average ${value} (need ${o.target})`;
    case 'great_show': case 'great_match': return value ? `Best so far ${Math.round(value)} (need ${o.target})` : `Nothing yet (need ${o.target})`;
    default: return `${value.toFixed(1)} of ${o.target}`;
  }
}

function progressPct(world: World, o: Objective) {
  const { value, met } = objectiveProgress(world, o);
  if (met) return 100;
  if (o.kind === 'tv' || o.kind === 'media') return value * 100;
  const from = o.base ?? 0;
  return Math.max(0, Math.min(100, ((value - from) / Math.max(1, o.target - from)) * 100));
}

export function CompanyPage(ctx: GameCtx) {
  return <PromotionPage {...ctx} id={ctx.world.playerPromotionId} />;
}

/** The owner: confidence, the quarter's objectives, growing the company and the product it sells. */
export function BoardPage({ world, refresh }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const board = world.board!;
  const active = board.objectives.filter((o) => o.status === 'active');
  const past = board.objectives.filter((o) => o.status !== 'active').slice(-6).reverse();
  const growth = growthStatus(world);
  return (
    <div className="grid company">
      <Panel title={board.selfOwned ? 'Your company' : 'The owner'}>
        {board.selfOwned ? (
          <p className="small">You own {me.name}. Nobody can fire you; the objectives are targets to aim for. If the company spends {DEBT_WEEKS} weeks in a row in debt, the bank closes it.{board.debtWeeks ? <span className="neg"> In debt for {board.debtWeeks} week{board.debtWeeks === 1 ? '' : 's'}.</span> : null}</p>
        ) : <>
        <div className="confidence">
          <div className="confidence-num"><strong>{Math.round(board.confidence)}</strong><span className="small muted">confidence</span></div>
          <div className="confidence-body">
            <p className={board.confidence <= 25 ? 'neg' : board.confidence >= 55 ? 'pos' : ''}>{confidenceLabel(board.confidence)}</p>
            <div className="confidence-bar"><Bar value={board.confidence} /><span className="confidence-fire" style={{ left: `${FIRED_AT}%` }} title={`Fired at ${FIRED_AT}`} /></div>
            <p className="small muted">Meet objectives to raise it. If it drops to {FIRED_AT}, you're fired.</p>
          </div>
        </div>
        <ul className="board-log">
          {board.log.slice(-6).reverse().map((l, i) => (
            <li key={i}><span className={l.delta >= 0 ? 'pos' : 'neg'}>{l.delta >= 0 ? '+' : ''}{Math.round(l.delta)}</span> <Linked text={l.text} /> <span className="small muted">{formatDate(world.startDate, l.day, false)}</span></li>
          ))}
          {board.log.length === 0 && <li className="muted small">Nothing yet. The owner is watching.</li>}
        </ul>
        </>}
      </Panel>

      <Panel title="This quarter's objectives">
        <ul className="objectives">
          {active.map((o) => {
            const met = objectiveProgress(world, o).met;
            return (
              <li key={o.id} className={met ? 'met' : ''}>
                <div className="objective-head"><strong><Linked text={o.text} /></strong>{met && <span className="tag gold">On track</span>}</div>
                <Bar value={progressPct(world, o)} />
                <div className="small muted">{progressText(world, o)}. Due {formatDate(world.startDate, o.dueDay, false)}, reward {formatMoney(o.reward)}</div>
              </li>
            );
          })}
        </ul>
        {past.length > 0 && (
          <>
            <h4 className="sub">Earlier</h4>
            <ul className="objectives past">
              {past.map((o) => <li key={o.id}><span className={`tag ${o.status === 'met' ? 'gold' : 'bad'}`}>{o.status === 'met' ? 'Met' : 'Missed'}</span> <Linked text={o.text} /></li>)}
            </ul>
          </>
        )}
      </Panel>

      <Panel title="Growing the company">
        <p>{me.name} is a <strong>{sizeLabel(me.size).toLowerCase()}</strong> promotion.</p>
        {growth ? (
          <>
            <p className="small muted">To become {sizeLabel(growth.next).toLowerCase()} (bigger venues, bigger names, bigger costs):</p>
            <ul className="checklist">
              {growth.checks.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : ''}>
                  <span className="check" aria-hidden="true">{c.ok && <Icon name="check" size={14} />}</span>
                  {c.label}
                  {!c.ok && <span className="small muted"> (now {c.label.includes('bank') ? formatMoney(c.value) : Math.round(c.value * 10) / 10})</span>}
                </li>
              ))}
            </ul>
            <p className="small muted">You grow as soon as every box is ticked. Expanding costs {formatMoney(EXPANSION[growth.next as keyof typeof EXPANSION])}, taken from the bank.</p>
          </>
        ) : <p className="muted">You're at the top. Stay there.</p>}
        {me.size !== 'local' && (
          <p className={`small ${(me.troubleWeeks ?? 0) > 0 ? 'neg' : 'muted'}`}>
            {(me.troubleWeeks ?? 0) > 0
              ? `Warning: ${me.troubleWeeks} of ${TROUBLE_WEEKS} weeks in trouble. Half a year with home popularity under ${SHRINK_AT[me.size]} or money in debt and the company shrinks back.`
              : `If home popularity stays under ${SHRINK_AT[me.size]} or the company sits in debt for half a year, it shrinks back a size.`}
          </p>
        )}
      </Panel>

      <ProductPanel world={world} refresh={refresh} />
      <CrowdTastePanel world={world} pid={world.playerPromotionId} />
      <PolicyPanel world={world} refresh={refresh} />
      <Panel title="Year-end awards" wide>
        {!(world.awards ?? []).length && <p className="muted">Ringside Monthly hands out its awards at the end of every year.</p>}
        {[...(world.awards ?? [])].reverse().map((y) => (
          <div key={y.year} className="award-year">
            <h4>{y.year}</h4>
            <ul className="awards">
              {y.awards.map((a) => {
                const mine = a.promotionId === me.id;
                const face = a.wrestlerIds?.[0] ? world.wrestlers[a.wrestlerIds[0]] : undefined;
                return (
                  <li key={a.category} className={mine ? 'mine' : ''}>
                    {face ? <Avatar w={face} size={40} /> : <span className="award-icon"><Icon name="trophy" size={20} /></span>}
                    <span className="show-row-text">
                      <span className="small muted">{a.category}</span>
                      <strong>{a.winner}</strong>
                      <span className="small muted">{a.detail}</span>
                    </span>
                    {mine && <span className="tag gold">Ours</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </Panel>

    </div>
  );
}

/** Press conferences: how often, how the media sees us, every answer given and every promise made. */
export function PressPage({ world, refresh, go }: GameCtx) {
  const press = world.press!;
  const recentPress = press.queue.filter((c) => c.status !== 'pending').slice(-5).reverse();
  const promises = [...(world.mediaPromises ?? [])].reverse();
  const open = promises.filter((m) => m.status === 'open');
  const closed = promises.filter((m) => m.status !== 'open').slice(0, 5);
  return (
    <div className="grid company">
      <Panel title="The press" actions={<span className="small muted">{pressRelationLabel(press.relation)} ({Math.round(press.relation)})</span>}>
        <Bar value={press.relation} />
        <label className="press-freq">
          <span className="small muted">Press conferences</span>
          <select value={press.frequency} onChange={(e) => { setPressFrequency(world, e.target.value as PressFrequency); refresh(); }}>
            {(Object.keys(FREQUENCY) as PressFrequency[]).map((f) => <option key={f} value={f}>{FREQUENCY[f].label}</option>)}
          </select>
        </label>
        <p className="small muted">{FREQUENCY[press.frequency].blurb} Better media relations mean more hype from every answer and fewer pointed questions.</p>
        {recentPress.length > 0 && <h4 className="sub">Recently</h4>}
        <ul className="promises">
          {recentPress.map((c) => (
            <li key={c.id}>
              <span className={`tag ${c.status === 'done' ? 'gold' : c.status === 'walked' || c.status === 'missed' ? 'bad' : ''}`}>{{ done: 'Attended', delegated: 'Assistant', walked: 'Walked out', missed: 'Ignored', pending: '' }[c.status]}</span>
              {' '}{pressTitle(world, c)} <span className="small muted">{formatDate(world.startDate, c.day, false)}</span>
            </li>
          ))}
        </ul>
        {open.length > 0 && <h4 className="sub">Open promises</h4>}
        <ul className="promises">
          {open.map((m) => (
            <li key={m.id}><strong><Linked text={m.text} /></strong> <span className="small muted">by {formatDate(world.startDate, m.dueDay, false)}</span></li>
          ))}
          {closed.map((m) => (
            <li key={m.id}><span className={`tag ${m.status === 'kept' ? 'gold' : 'bad'}`}>{m.status === 'kept' ? 'Kept' : 'Broken'}</span> <Linked text={m.text} /></li>
          ))}
          {promises.length === 0 && <li className="muted small">No promises made yet.</li>}
        </ul>
      </Panel>

      <PressHistory world={world} go={go} />
    </div>
  );
}

export function FinancesPage({ world, go, refresh }: GameCtx) {
  return (
    <div className="grid company">
      <Finances world={world} go={go} refresh={refresh} />
    </div>
  );
}

/** Money in and out: where it comes from, where it goes, each show, and the sponsors. */
function Finances({ world, go, refresh }: Pick<GameCtx, 'world' | 'go' | 'refresh'>) {
  const me = world.promotions[world.playerPromotionId];
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, me.id) && !w.retired);
  const payroll = roster.filter((w) => w.contract!.type === 'written').reduce((s, w) => s + w.contract!.amount, 0);
  const perShow = roster.filter((w) => w.contract!.type === 'per_appearance').length;
  const academy = academyCost(me);
  const training = trainingBill(world);
  const sponsorsWeekly = sponsorWeekly(world);
  const weeklyTv = me.shows.filter((s) => s.frequency === 'weekly').reduce((sum, s) => sum + (contractForTemplate(world, s.id)?.feePerEpisode ?? 0), 0);
  const shows = Object.values(world.events)
    .filter((e) => e.promotionId === me.id && e.result && e.day > world.day - 28)
    .sort((a, b) => b.day - a.day);
  const sum = (f: (r: NonNullable<(typeof shows)[number]['result']>) => number) => shows.reduce((s, e) => s + f(e.result!), 0);
  const inflow: [string, number][] = [
    ['Tickets', sum((r) => r.gate)], ['Merch', sum((r) => r.merch ?? 0)], ['TV', sum((r) => r.tvRevenue)], ['PPV and streaming', sum((r) => r.ppvRevenue)], ['Sponsors', sponsorIncome(world, 28)],
  ];
  const outflow: [string, number][] = [
    ['Salaries', payroll * 4], ['Show costs', sum((r) => r.expenses)], ['Academy', academy * 4], ['Training', training * 4],
  ];
  const totalIn = inflow.reduce((s, [, v]) => s + v, 0);
  const totalOut = outflow.reduce((s, [, v]) => s + v, 0);
  const top = Math.max(1, ...inflow.map(([, v]) => v), ...outflow.map(([, v]) => v));
  const money = (n: number) => <span className={n < 0 ? 'neg' : ''}>{formatMoney(n)}</span>;
  const flow = (rows: [string, number][], kind: 'in' | 'out') => (
    <ul className={`flow flow-${kind}`}>
      {rows.map(([label, v]) => (
        <li key={label}><span className="flow-label">{label}</span><span className="flow-bar"><span style={{ width: `${(v / top) * 100}%` }} /></span><span className="flow-num">{formatMoney(v)}</span></li>
      ))}
    </ul>
  );

  return (
    <>
      <Panel title="The last four weeks" wide>
        <div className="fin-kpis">
          <div><span className="small muted">Bank</span><strong>{money(me.money)}</strong></div>
          <div><span className="small muted">Money in</span><strong>{formatMoney(totalIn)}</strong></div>
          <div><span className="small muted">Money out</span><strong>{formatMoney(totalOut)}</strong></div>
          <div><span className="small muted">Net</span><strong>{money(totalIn - totalOut)}</strong></div>
        </div>
        <div className="fin-flows">
          <div><h4 className="sub">Money in</h4>{flow(inflow, 'in')}</div>
          <div><h4 className="sub">Money out</h4>{flow(outflow, 'out')}</div>
        </div>
        <p className="small muted">Salaries, academy and training are this week's bills times four. Wrestlers paid per show are in each show's costs.</p>
      </Panel>

      <Panel title="Every week">
        <dl className="facts">
          <div><dt>Salaries</dt><dd>{formatMoney(payroll)}</dd></div>
          <div><dt>Paid per show</dt><dd>{perShow} wrestlers</dd></div>
          <div><dt>TV money</dt><dd>{formatMoney(weeklyTv)}</dd></div>
          <div><dt>Sponsors</dt><dd>{formatMoney(sponsorsWeekly)}</dd></div>
          <div><dt>Academy</dt><dd>{formatMoney(academy)}</dd></div>
          {training > 0 && <div><dt>Training</dt><dd>{formatMoney(training)}</dd></div>}
        </dl>
        <p className="small muted">Salaries go out and sponsors pay every Saturday.</p>
      </Panel>

      <SponsorsPanel world={world} refresh={refresh} />

      <Panel title="Shows in the last 4 weeks" wide>
        {shows.length === 0 ? <p className="muted small">No shows yet. Each show's gate, merch, TV and costs will be listed here.</p> : (
          <table className="finance-table">
            <thead><tr><th>Show</th><th>Tickets</th><th>Merch</th><th>TV</th><th>PPV</th><th>Costs</th><th>Profit</th></tr></thead>
            <tbody>
              {shows.map((e) => {
                const r = e.result!;
                const income = r.gate + (r.merch ?? 0) + r.tvRevenue + r.ppvRevenue;
                return (
                  <tr key={e.id}>
                    <td><button className="linkish" onClick={() => go({ name: 'event', id: e.id })}>{e.name}</button> <span className="small muted">{formatDate(world.startDate, e.day, false)}</span></td>
                    <td>{formatMoney(r.gate)}</td><td>{r.merch ? formatMoney(r.merch) : '–'}</td><td>{r.tvRevenue ? formatMoney(r.tvRevenue) : '–'}</td><td>{r.ppvRevenue ? formatMoney(r.ppvRevenue) : '–'}</td>
                    <td>{formatMoney(r.expenses)}</td><td>{money(income - r.expenses)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}

/** Our sponsors, the offers on the table, and everyone we could pitch. */
function SponsorsPanel({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const sp = ensureSponsors(world);
  const me = world.promotions[world.playerPromotionId];
  const deals = activeDeals(world);
  const offers = pendingOffers(world);
  const [talking, setTalking] = useState<string | null>(null);
  const [ask, setAsk] = useState(0);
  const [said, setSaid] = useState('');
  const [showAll, setShowAll] = useState(false);
  const pool = Object.values(sp.sponsors)
    .map((s) => ({ s, i: sponsorInterest(world, s), why: pitchProblem(world, s) }))
    .filter((x) => !deals.some((d) => d.sponsorId === x.s.id))
    .sort((a, b) => b.i.value - a.i.value);
  const shown = showAll ? pool : pool.slice(0, 8);
  return (
    <Panel title="Sponsors" wide actions={<span className="small muted">{deals.length} of {SPONSOR_SLOTS[me.size]} slots</span>}>
      {said && <p className="small sponsor-said">{said}</p>}
      <div className="sponsor-cols">
        <div>
          <h4 className="sub">Current deals</h4>
          {deals.length === 0 && <p className="muted small">No sponsors yet. Offers arrive in your inbox, or pitch one yourself.</p>}
          <ul className="sponsor-list">
            {deals.map((d) => {
              const s = sp.sponsors[d.sponsorId];
              return (
                <li key={d.id}>
                  <span className="show-row-text"><strong>{s.name}</strong><span className="small muted">{INDUSTRY_LABEL[s.industry]}{s.family ? ', family brand' : ''}, until {formatDate(world.startDate, d.endDay, false)}</span></span>
                  <span className="sponsor-fee">{formatMoney(d.weekly)}/wk</span>
                </li>
              );
            })}
          </ul>
          {offers.length > 0 && <h4 className="sub">Offers on the table</h4>}
          <ul className="sponsor-list">
            {offers.map((o) => {
              const s = sp.sponsors[o.sponsorId];
              const open = talking === o.id;
              return (
                <li key={o.id} className="sponsor-offer">
                  <span className="show-row-text"><strong>{s.name}</strong><span className="small muted">{formatMoney(o.weekly)} a week for {o.weeks} weeks, expires {formatDate(world.startDate, o.expiresDay, false)}</span></span>
                  <span className="row nowrap">
                    <button className="pill small-pill primary" onClick={() => { setSaid(acceptSponsorOffer(world, o.id)); setTalking(null); refresh(); }}>Accept</button>
                    <button className="pill small-pill" onClick={() => { setTalking(open ? null : o.id); setAsk(Math.round(o.weekly * 1.15 / 50) * 50); }}>Negotiate</button>
                    <button className="pill ghost small-pill" onClick={() => { declineSponsorOffer(world, o.id); refresh(); }}>Decline</button>
                  </span>
                  {open && (
                    <div className="sponsor-nego">
                      <label className="god-field"><span className="small muted">Ask for, per week</span>
                        <span className="god-range"><input type="range" min={o.weekly} max={Math.round(o.weekly * 1.8)} step={50} value={ask} onChange={(e) => setAsk(Number(e.target.value))} /><strong className="nego-ask">{formatMoney(ask)}</strong></span>
                      </label>
                      <p className="small muted">Ask a little more and they may agree or meet you halfway. Ask too much, or haggle three times, and they walk.</p>
                      <button className="pill small-pill" onClick={() => { const r = counterSponsor(world, o.id, ask); setSaid(r.text); if (r.result !== 'counter') setTalking(null); refresh(); }}>Ask for {formatMoney(ask)}</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h4 className="sub">Find a sponsor</h4>
          <ul className="sponsor-list">
            {shown.map(({ s, i, why }) => (
              <li key={s.id}>
                <span className="show-row-text"><strong>{s.name}</strong><span className="small muted">{INDUSTRY_LABEL[s.industry]}{s.family ? ', family brand' : ''}, around {formatMoney(sponsorValue(world, s))}/wk</span></span>
                <span className={`small interest i-${i.value >= 50 ? 'hi' : i.value >= 30 ? 'mid' : 'lo'}`}>{i.label}</span>
                <button className="pill small-pill" disabled={Boolean(why)} title={why || 'Pitch your company to them'}
                  onClick={() => { const r = pitchSponsor(world, s.id); setSaid(r.text); refresh(); }}>Pitch</button>
              </li>
            ))}
          </ul>
          {pool.length > 8 && <button className="linkish small" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${pool.length}`}</button>}
          <p className="small muted">Interest grows with your popularity, prestige and show quality. Family brands don't like hardcore matches. A sponsor that says no won't hear another pitch for {PITCH_COOLDOWN / 7} weeks.</p>
        </div>
      </div>
    </Panel>
  );
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** The crowd style the company books for. Changing it costs fans, more the further it moves. */
function ProductPanel({ world, refresh }: { world: World; refresh: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const current = matchStyleOf(world, me.id);
  const [pick, setPick] = useState<MatchStyle>(current);
  const pre = styleChangePreview(world, pick);
  const shift = me.styleShift && world.day < me.styleShift.until ? me.styleShift : undefined;
  const now = styleShiftEffect(me, world.day);
  const [sure, setSure] = useState(false);
  const choose = (k: MatchStyle) => { setPick(k); setSure(false); };
  const change = () => {
    if (!sure) { setSure(true); return; }
    setSure(false);
    if (changeMatchStyle(world, pick)) refresh();
  };
  return (
    <Panel title="The product" actions={<span className="small muted">How your crowds judge a match</span>}>
      <p className="product-now"><strong>{STYLE_PROFILES[current].label}</strong> <span className="muted">{STYLE_PROFILES[current].blurb}</span></p>
      {shift && (
        <p className="small product-shift">
          Fans are still getting used to the change from {STYLE_PROFILES[shift.from].label}. For {shift.until - world.day} more days the company grows at {pct(now.growth)} of its pace and crowds are at {pct(now.attendance)}.
        </p>
      )}
      <div className="product-styles" role="radiogroup" aria-label="Crowd style">
        {MATCH_STYLE_IDS.map((k) => (
          <button key={k} role="radio" aria-checked={pick === k} className={`ss-style ${pick === k ? 'on' : ''}`} onClick={() => choose(k)}>
            {STYLE_PROFILES[k].label}{k === current ? ' (now)' : ''}
          </button>
        ))}
      </div>
      {pick !== current && (
        <div className={`product-preview sev${pre.severity}`}>
          <p><strong>{SEVERITY_LABEL[pre.severity]}.</strong> {STYLE_PROFILES[pick].blurb}</p>
          <ul className="small">
            {pre.popLoss > 0 && <li>You lose {pre.popLoss} popularity at home right away, and some abroad.</li>}
            <li>For about {Math.round(pre.days / 30) || 1} {pre.days >= 45 ? 'months' : 'month'}, growth starts at {pct(pre.growth)} and crowds at {pct(pre.attendance)}. Both recover as fans settle in.</li>
            {pre.confidence < 0 && <li>The owner doesn't like it: confidence {pre.confidence}.</li>}
            <li>You can't change the product again for 180 days.</li>
          </ul>
          {pre.blocked ? <p className="small neg">{pre.blocked}</p> : (
            <div className="row">
              <button className="pill primary" onClick={change}>{sure ? `Yes, switch to ${STYLE_PROFILES[pick].label}` : `Change to ${STYLE_PROFILES[pick].label}`}</button>
              {sure && <button className="pill ghost" onClick={() => setSure(false)}>Keep {STYLE_PROFILES[current].label}</button>}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/** How the company signs talent: everyone exclusive, everyone on side deals, or a mix. */
function PolicyPanel({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const me = world.promotions[world.playerPromotionId];
  const pol = policyOf(me);
  const deals = Object.values(world.wrestlers).flatMap((w) => contractsOf(w)).filter((c) => c.promotionId === me.id);
  const excl = deals.filter((c) => c.exclusive).length;
  return (
    <Panel title="Signing policy">
      <div className="segmented policy-seg" role="radiogroup" aria-label="Signing policy">
        {(['exclusive', 'mixed', 'open'] as ContractPolicy[]).map((k) => (
          <button key={k} role="radio" aria-checked={pol === k} className={pol === k ? 'on' : ''} title={POLICY_LABEL[k]} onClick={() => { me.contractPolicy = k; refresh(); }}>{k === 'exclusive' ? 'Exclusive only' : k === 'open' ? 'Non-exclusive only' : 'Both'}</button>
        ))}
      </div>
      <p className="small muted">
        {pol === 'exclusive' ? 'Everyone you sign works only for you. Stars cost more, but nobody can be booked elsewhere.'
          : pol === 'open' ? 'Everyone you sign is free to work for other companies too. Cheaper, but they can be booked somewhere else the night of your show.'
            : 'You choose exclusive or non-exclusive with each offer.'}
      </p>
      <p className="small">{excl} of {deals.length} current deals are exclusive. Existing deals keep their terms until they end.</p>
    </Panel>
  );
}
