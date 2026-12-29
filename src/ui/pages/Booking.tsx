import { MixHint } from '../Taste';
import { MatchTypeField, StakesField } from '../MatchPicker';
import { Linked, PLink, TLink, WLinks } from '../links';
import { type CSSProperties, type DragEvent, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useSticky } from '../sticky';
import { readyMatches, roundName, entrantName, tournamentSegment, entranceMinutes, AIM_ORDER, MATCH_AIMS, aimEffect, matchStyleOf, tagTeamOf } from '../../engine';
import { SideTeam, TeamPicks } from '../TeamPicks';
import { StorylinesPanel } from '../FeudDialog';
import { CARD_LABEL, FilterBar, NO_FILTER, feuding, matchesFilter } from '../WrestlerFilter';
import { Avatar, Icon } from '../art';
import type { GameCtx } from '../App';
import { outLabel,
  type Finish, type MatchSegment, type Segment, type TalkSegment, type World, type ScheduledEvent, type Wrestler,
  FORMATS, RULES, Rng, STAKES, INJURY_SEVERITY_LABEL, canWorkHurt, injurySeverity, isInjured, formatOf, matchLabel, ruleOf, slotsOf, activeFeuds, applyTemplate, cardIssues, fillCard, findTemplate, isEmptySegment, contractForEvent, estimateCard, findFeud,
  formatDate, inRingRating, owed, promiseProgress, promiseText, newMatch, newTalk, participantsOf, popularityIn, promoRating, startFeud,
  promotionTitles, sideName,
  turnOutlook, outlookLabel, type TurnPlan, type Alignment,
  adCost, adProblem, advertOf, advertiseMatch, announces, appealLabel, matchAppeal, toggleAnnounce, upcomingMatches, televised, formatMoney,
  rivalsOn, allOutCost, goAllOut, warRecord,
  HOW_IT_ENDS, endsInAFall, TALK_STYLES, matchHeatDelta, rematchCheck, blowoffOutlook, randomWinnerOdds, recentBlowoff, estimateSegment, styleOf, castOf, ensureBeats, feudOfTalk, needsRival, withBeats, SUBJECTS, ENDINGS, OPENINGS,
} from '../../engine';
import { Bar, Panel, Score } from '../components';
import { CardTemplates } from '../CardTemplates';
import { SegmentBoard } from '../SegmentBoard';
import { HowField } from '../Moves';
import { AfterMatchField } from '../AfterMatch';
import { bookPending, episodesAt, isOpen, nightOf, tapingOf, tiredCrowd, upcomingEvents, worksFor, beatFor, storyName, runInOptions, runInFeuds, feudsInMatch, RUN_IN_HEAT, afterMinutes, attackCast, attackLabel, canTurnIn } from '../../engine';
import { shortDate } from '../ShowsPanel';

export const FINISHES: [Finish, string][] = [
  ['clean', 'Clean pin or submission'], ['cheating', 'Cheating'], ['interference', 'Interference'],
  ['dq', 'Disqualification'], ['countout', 'Count-out'], ['squash', 'Squash'], ['no_contest', 'No contest'], ['draw', 'Draw'],
];

/** A segment being created (index null) or edited (index into the card). */
type Draft = { seg: Segment; index: number | null };

const issueMark = (level: string) => <Icon name={level === 'error' ? 'close' : 'alert'} size={14} />;

export function BookingPage({ world, refresh, go, id, onRun, fromIdea }: GameCtx & { id: string; onRun: (id: string) => void; fromIdea?: { seg: Segment; postId: string } }) {
  const ev = world.events[id];
  const me = world.promotions[world.playerPromotionId];
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(fromIdea ? { seg: fromIdea.seg, index: null } : null);
  const [templates, setTemplates] = useState(false);
  // A show with a default template opens with its shape laid out.
  useState(() => {
    if (!ev || !isOpen(ev) || ev.card?.length) return 0;
    const t = findTemplate(world, me.shows.find((s) => s.id === ev.templateId)?.cardTemplateId);
    if (t) ev.card = applyTemplate(world, ev, t);
    return 0;
  });
  const card: Segment[] = ev?.card ?? [];

  const est = useMemo(() => estimateCard(world, ev, card), [world, ev, card, world.nextId]);
  const issues = useMemo(() => cardIssues(world, ev, card), [world, ev, card, world.nextId]);

  if (!ev) return <p className="muted">Show not found.</p>;
  if (ev.result) return <p className="muted">This show already happened. <button onClick={() => go({ name: 'event', id })}>See the report</button></p>;
  if (ev.taped) return <p className="muted">{`This episode was recorded on ${formatDate(world.startDate, nightOf(ev))}, so its card can't change. It airs on ${formatDate(world.startDate, ev.day)}.`} <button onClick={() => go({ name: 'event', id })}>See the report</button></p>;

  const update = (fn: (c: Segment[]) => Segment[]) => { ev.card = fn(structuredClone(card)); refresh(); };
  const assist = () => { const rng = new Rng(world.rngState); ev.card = fillCard(world, ev, rng); world.rngState = rng.state; refresh(); };
  const move = (from: number, to: number) => update((c) => { const [x] = c.splice(from, 1); c.splice(to, 0, x); return c; });
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, me.id));
  const titles = promotionTitles(world, me.id);
  const feuds = activeFeuds(world, me.id);
  const promised = roster.filter((w) => w.promise && owed(w, w.promise.kind)).sort((a, b) => a.promise!.dueDay - b.promise!.dueDay);
  const tv = contractForEvent(world, ev);
  const isToday = nightOf(ev) === world.day;
  const taping = tapingOf(world, ev);
  const tired = tiredCrowd(world, ev);
  const errors = issues.filter((i) => i.level === 'error');
  const toggle = (segId: string) => setOpen((s) => { const n = new Set(s); if (n.has(segId)) n.delete(segId); else n.add(segId); return n; });

  const save = (d: Draft) => {
    // Booked from a fan idea: remember where, on the post and on the saved copy.
    if (fromIdea && d.seg.id === fromIdea.seg.id) {
      for (const p of [...(world.feed ?? []), ...(world.saved ?? [])]) if (p.id === fromIdea.postId) { p.bookedEventId = ev.id; p.bookedSegmentId = d.seg.id; }
    }
    update((c) => {
      if (d.index === null) return [...c, d.seg];
      c[d.index] = d.seg;
      return c;
    });
    setDraft(null);
  };

  return (
    <div className="booking">
      {taping && <TapingBar world={world} taping={taping} ev={ev} onOpen={(e) => go({ name: 'booking', id: e })} onRun={onRun} refresh={refresh} />}
      <div className="booking-head">
        <div>
          <h2>{ev.name}</h2>
          <div className="muted">
            {taping ? `Airs ${formatDate(world.startDate, ev.day)}` : formatDate(world.startDate, ev.day)}, {ev.durationMinutes} minutes. {ev.flagship ? 'Flagship event' : ev.kind === 'special' ? (tv ? `Special event on ${world.networks[tv.networkId].name}` : 'Special event (PPV)') : tv ? `TV on ${world.networks[tv.networkId].name}` : 'Live event, no TV'}
          </div>
        </div>
        <div className="booking-estimate">
          <div className="muted small">Running time</div>
          <div className="time-bar" title={`${est.used} of ~${est.budget} minutes, ${est.entrances} of them entrances`}>
            <Bar value={est.used} max={est.budget} /><span className={`small ${est.used > est.budget * 1.1 ? 'neg' : ''}`}>{est.used}/{est.budget} min</span>
          </div>
          <MixHint world={world} ev={ev} card={card} />
          {tired > 0 && <span className="small muted">{`The crowd will be tired by this episode: every segment loses about ${tired.toFixed(1)}.`}</span>}
        </div>
        <div className="row">
          {card.length > 0 && <button onClick={assist}>{card.some(isEmptySegment) ? 'Assistant: fill the slots' : 'Assistant: fill the rest'}</button>}
          <button className={templates ? 'on' : 'ghost'} aria-expanded={templates} onClick={() => setTemplates(!templates)}>Templates</button>
          {card.length > 0 && <button className="ghost" onClick={() => update(() => [])}>Clear card</button>}
          {isToday && !taping && card.length > 0 && <button className="primary" disabled={errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={() => onRun(ev.id)}>Run the show</button>}
        </div>
      </div>

      {templates && <CardTemplates world={world} ev={ev} card={card} onApply={(c) => update(() => c)} refresh={refresh} onClose={() => setTemplates(false)} />}

      <div className="booking-grid">
        <section>
          {card.length === 0 && (
            <div className="panel empty-card">
              <h3>Nothing booked yet</h3>
              <p className="muted">{`About ${Math.max(3, Math.round(ev.durationMinutes / 12))} segments fill ${ev.durationMinutes} minutes. Let the assistant book them and change what you like, or build the card yourself below.`}</p>
              <div className="row">
                <button className="pill primary" onClick={assist}>Let the assistant book it</button>
                {!templates && <button className="pill" onClick={() => setTemplates(true)}>Use a template</button>}
              </div>
            </div>
          )}
          <ol className="seg-list">
            {card.map((seg, i) => (
              <SegmentPanel key={seg.id} world={world} ev={ev} seg={seg} index={i} count={card.length}
                issues={issues.filter((x) => x.segmentId === seg.id)}
                open={open.has(seg.id)} onToggle={() => toggle(seg.id)} onOpen={(wid) => go({ name: 'wrestler', id: wid })}
                onEdit={() => setDraft({ seg: structuredClone(seg), index: i })}
                onMove={(to) => move(i, to)} onRemove={() => update((c) => c.filter((s) => s.id !== seg.id))}
                onAdvertise={() => { if (seg.kind === 'match') advertiseMatch(world, ev, seg); refresh(); }}
                onDropSegment={(from) => move(from, i)} />
            ))}
          </ol>
          <div className="add-row">
            <button className={`pill ${card.length ? 'primary' : ''}`} onClick={() => setDraft({ seg: newMatch(world), index: null })}><Icon name="plus" size={16} /> Add match</button>
            <button className="pill" onClick={() => setDraft({ seg: newTalk(world, 'promo'), index: null })}><Icon name="plus" size={16} /> Add segment</button>
            {(() => {
              const ready = readyMatches(world, world.playerPromotionId);
              if (!ready.length) return null;
              return (
                <select className="pill tour-pick" aria-label="Add a tournament match" value="" onChange={(e) => {
                  const r = ready[Number(e.target.value)];
                  if (r) setDraft({ seg: tournamentSegment(world, r.t, r.round, r.slot), index: null });
                }}>
                  <option value="">Add tournament match ({ready.length})</option>
                  {ready.map((r, i) => <option key={`${r.t.id}${r.round}${r.slot}`} value={i}>{r.t.name}, {roundName(r.t, r.round).toLowerCase()}: {entrantName(world, r.m.sides[0])} vs {entrantName(world, r.m.sides[1])}</option>)}
                </select>
              );
            })()}
          </div>
          {card.length > 0 && issues.filter((x) => !x.segmentId).map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{issueMark(x.level)} <Linked text={x.text} /></div>)}
        </section>

        <aside>
          {promised.length > 0 && (
            <Panel title="Promises">
              {promised.map((w) => {
                const pr = promiseProgress(w)!;
                const daysLeft = pr.dueDay - world.day;
                return (
                  <div key={w.id} className="promise-row">
                    <Avatar w={w} size={30} />
                    <div>
                      <button className="linkish name-link" onClick={() => go({ name: 'wrestler', id: w.id })}>{w.name}</button>
                      <div className="small muted">{promiseText(w.promise!)}: {Math.min(pr.done, pr.needed)} of {pr.needed}</div>
                    </div>
                    <span className={`small ${daysLeft <= 7 ? 'neg' : daysLeft <= 14 ? 'warn' : 'muted'}`}>{daysLeft <= 0 ? 'due' : `${daysLeft}d left`}</span>
                  </div>
                );
              })}
            </Panel>
          )}
          <OwedMatches world={world} ev={ev} card={card} onChange={refresh} />
          <HeadToHead world={world} ev={ev} onChange={refresh} />
          <AnnouncePanel world={world} ev={ev} onChange={refresh} onOpen={(e) => go({ name: 'booking', id: e })} />
          <StorylinesPanel world={world} refresh={refresh} go={go} />
        </aside>
      </div>

      {draft && (
        <SegmentDialog world={world} ev={ev} card={card} draft={draft} titles={titles} feuds={feuds}
          onCancel={() => setDraft(null)} onSave={save}
          onMakeFeud={(a, b, titleId) => { const f = startFeud(world, me.id, a, b, titleId); refresh(); return f.id; }} />
      )}
    </div>
  );
}

// ---------- A TV taping: several episodes, one night ----------

type CardState = 'empty' | 'errors' | 'ready';
export const cardState = (world: World, e: ScheduledEvent): CardState =>
  (!e.card?.length ? 'empty' : e.card.some(isEmptySegment) || cardIssues(world, e, e.card).some((i) => i.level === 'error') ? 'errors' : 'ready');

/** The episodes a taping records, one tab each. The night runs once every card is ready. */
function TapingBar({ world, taping, ev, onOpen, onRun, refresh }: { world: World; taping: ScheduledEvent; ev: ScheduledEvent; onOpen: (id: string) => void; onRun: (id: string) => void; refresh: () => void }) {
  const eps = episodesAt(world, taping);
  const states = eps.map((e) => cardState(world, e));
  const ready = states.filter((s) => s === 'ready').length;
  const fillAll = () => {
    const rng = new Rng(world.rngState);
    // In the order they air, so each card knows who is already busy that night.
    for (const e of eps) if (cardState(world, e) !== 'ready') e.card = fillCard(world, e, rng);
    world.rngState = rng.state;
    refresh();
  };
  const left = ready === eps.length ? '' : ready === 0 ? ' None of the cards is ready yet.' : ` ${ready} of ${eps.length} cards ready.`;
  return (
    <section className="taping-bar" aria-label={taping.name}>
      <div className="taping-head">
        <div>
          <strong>{taping.name}</strong>
          <div className="small muted">{`${taping.day === world.day ? 'Tonight you record' : `On ${formatDate(world.startDate, taping.day)} you record`} ${eps.length === 1 ? '1 episode' : `${eps.length} episodes, one after another`}.${left}`}</div>
        </div>
        <span className="spacer" />
        {ready < eps.length && <button className="pill" onClick={fillAll}>Assistant: fill every card</button>}
        {taping.day === world.day && <button className="pill primary" disabled={ready < eps.length} title={ready < eps.length ? 'Every episode needs a card first' : ''} onClick={() => onRun(eps[0].id)}>Run the taping</button>}
      </div>
      <div className="taping-tabs" role="tablist" aria-label="Episodes">
        {eps.map((e, i) => (
          <button key={e.id} role="tab" aria-selected={e.id === ev.id} className={`taping-tab ${e.id === ev.id ? 'on' : ''}`} onClick={() => onOpen(e.id)}>
            <span className="taping-n">{i + 1}</span>
            <span><b>{shortDate(world, e.day)}</b><span className={`small ${states[i] === 'errors' ? 'neg' : states[i] === 'ready' ? 'pos' : 'muted'}`}>{states[i] === 'ready' ? 'Card ready' : states[i] === 'errors' ? 'Needs a fix' : 'Empty'}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- Collapsible card entry ----------

/**
 * Drag with a clean copy of the row's summary as the drag image. Snapshotting the live row
 * picks up whatever overlaps its box (buttons, the storylines panel) in some browsers.
 */
function dragGhost(d: DragEvent, row: HTMLElement) {
  const summary = row.querySelector('.seg-summary');
  if (!summary) return;
  const ghost = document.createElement('div');
  ghost.className = 'seg-drag-ghost';
  ghost.style.width = `${row.offsetWidth}px`;
  ghost.appendChild(summary.cloneNode(true));
  document.body.appendChild(ghost);
  d.dataTransfer.effectAllowed = 'move';
  d.dataTransfer.setDragImage(ghost, 20, 20);
  // The browser copies the image right away; the element can go on the next frame.
  requestAnimationFrame(() => ghost.remove());
  row.classList.add('dragging');
}

function SegmentPanel({ world, ev, seg, index, count, issues, open, onToggle, onEdit, onMove, onRemove, onDropSegment, onOpen, onAdvertise }: {
  world: World; ev: ScheduledEvent; seg: Segment; index: number; count: number;
  issues: { level: string; text: string }[];
  open: boolean; onToggle: () => void; onEdit: () => void; onMove: (to: number) => void; onRemove: () => void; onDropSegment: (from: number) => void;
  onOpen: (wrestlerId: string) => void; onAdvertise: () => void;
}) {
  const main = index === count - 1;
  const advert = advertOf(ev, seg.id);
  const beat = ev.result ? undefined : beatFor(world, ev.promotionId, seg);
  const label = main ? 'Main event' : index === 0 ? 'Opener' : `Segment ${index + 1}`;
  const who = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const headline = seg.kind === 'match'
    ? (seg.sides.some((s) => s.length) ? seg.sides.map((s) => (s.length ? sideName(world, s) : 'TBD')).join(' vs ') : 'Nobody booked yet')
    : (seg.participants.length ? talkHeadline(world, seg) : 'Nobody booked yet');
  const tour = seg.kind === 'match' && seg.tournament ? world.tournaments?.[seg.tournament.id] : undefined;
  const kind = seg.kind === 'match'
    ? `${matchLabel(seg)}${seg.stakes ? `, ${STAKES[seg.stakes].label.toLowerCase()}` : ''}${seg.blowoff ? ', blowoff' : ''}${seg.kind === 'match' && seg.dark ? ', dark match' : ''}${seg.kind === 'match' && seg.runIn ? ', faction run-in' : ''}${seg.kind === 'match' && seg.runIns?.length ? `, run-in${seg.runIns.length > 1 ? 's' : ''}` : ''}${seg.kind === 'match' && seg.after ? ', attack after' : ''}${seg.randomWinner ? ', random winner' : ''}${tour && seg.kind === 'match' && seg.tournament ? `, ${tour.name} ${roundName(tour, seg.tournament.round).toLowerCase()}` : ''}`
    : TALK_STYLES[styleOf(seg)].label;
  const faces = who(participantsOf(seg)).slice(0, 4);
  const worst = issues.find((x) => x.level === 'error') ?? issues[0];
  const bodyId = `seg-body-${seg.id}`;

  return (
    <li className={`seg-panel ${main ? 'main-event' : ''} ${open ? 'open' : ''}`}
      onDragOver={(d) => d.preventDefault()}
      onDrop={(d) => { const from = d.dataTransfer.getData('text/segment'); if (from !== '') { d.preventDefault(); onDropSegment(Number(from)); } }}>
      <span className="seg-grip" draggable title="Drag to reorder" aria-hidden="true"
        onDragStart={(d) => { d.dataTransfer.setData('text/segment', String(index)); dragGhost(d, d.currentTarget.parentElement!); }}
        onDragEnd={(d) => d.currentTarget.parentElement!.classList.remove('dragging')}><Icon name="grip" size={16} /></span>
      <button className="seg-summary" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}>
        <span className="seg-faces" aria-hidden="true">
          {faces.length ? faces.map((w) => <Avatar key={w.id} w={w} size={34} />) : <span className="vacant small">?</span>}
        </span>
        <span className="seg-title">
          <span className="seg-label">{label}, {kind.toLowerCase()}, {seg.minutes} min{entranceMinutes(seg) ? ` + ${entranceMinutes(seg)} entrances` : ''}{afterMinutes(seg) ? ` + ${afterMinutes(seg)} after the bell` : ''}{advert ? <span className="ad-badge">Advertised</span> : null}{seg.turn ? <span className="ad-badge">{world.wrestlers[seg.turn.wrestlerId]?.name.split(' ').slice(-1)[0]} turns {seg.turn.to}</span> : null}{beat ? <span className="ad-badge" title={storyName(world, beat.storyline)}>{beat.twist ? 'Twist: ' : 'Story: '}{beat.phase}</span> : null}</span>
          <strong>{headline}</strong>
        </span>
        {worst && <span className={`seg-flag ${worst.level === 'error' ? 'neg' : 'warn'}`} title={worst.text}>{issueMark(worst.level)}</span>}
        <span className="chev" aria-hidden="true"><Icon name="next" size={18} /></span>
      </button>
      <div className="seg-body" id={bodyId} inert={!open}>
        <div className="seg-body-inner"><div className="seg-body-pad">
          <SegmentDetails world={world} ev={ev} seg={seg} onOpen={onOpen} />
          {seg.kind === 'match' && <AdvertRow world={world} ev={ev} seg={seg} onAdvertise={onAdvertise} />}
          {issues.map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{issueMark(x.level)} <Linked text={x.text} /></div>)}
          <div className="seg-actions">
            <button className="pill primary" onClick={onEdit}>Edit</button>
            <button className="pill" disabled={index === 0} onClick={() => onMove(index - 1)}>Move up</button>
            <button className="pill" disabled={main} onClick={() => onMove(index + 1)}>Move down</button>
            <span className="spacer" />
            <button className="pill ghost" onClick={onRemove}>Remove</button>
          </div>
        </div></div>
      </div>
    </li>
  );
}

function SegmentDetails({ world, ev, seg, onOpen }: { world: World; ev: ScheduledEvent; seg: Segment; onOpen: (id: string) => void }) {
  const people = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const feudName = (fid?: string) => {
    const f = fid ? world.feuds[fid] : undefined;
    return f ? <><WLinks ids={people(f.sideA).map((w) => w.id)} /> vs <WLinks ids={people(f.sideB).map((w) => w.id)} /></> : undefined;
  };
  return (
    <div className="seg-details">
      {seg.kind === 'match' ? (
        <div className="lineup">
          {seg.sides.map((side, si) => (
            <div key={si} className={`lineup-side ${seg.winner === si && !seg.randomWinner ? 'won' : ''}`}>
              {people(side).map((w) => (
                <span key={w.id} className="who"><Avatar w={w} size={30} /><span><button className="linkish name-link" onClick={() => onOpen(w.id)}>{w.name}</button><span className="small muted"> pop {Math.round(popularityIn(w, ev.region))}</span></span></span>
              ))}
              {side.length === 0 && <span className="muted small">Empty</span>}
              {seg.randomWinner
                ? <span className="tag odds">{Math.round(randomWinnerOdds(world, seg, ev.region)[si] * 100)}% to win</span>
                : seg.winner === si && <span className="tag">Winner</span>}
            </div>
          ))}
        </div>
      ) : (
        <div className="lineup">
          {[castOf(seg).a, castOf(seg).b, castOf(seg).savers].filter((x, i) => i === 0 || x.length).map((side, i) => (
            <div key={i} className="lineup-side">{people(side).map((w) => <span key={w.id} className="who"><Avatar w={w} size={30} /><button className="linkish name-link" onClick={() => onOpen(w.id)}>{w.name}</button></span>)}</div>
          ))}
        </div>
      )}
      <dl className="facts compact">
        {seg.kind === 'match' && <div><dt>Finish</dt><dd>{FINISHES.find(([k]) => k === seg.finish)?.[1]}{seg.how && endsInAFall(seg) ? <>, <span>{HOW_IT_ENDS[seg.how].label.toLowerCase()}</span></> : null}</dd></div>}
        {seg.kind === 'match' && <div><dt>Title</dt><dd>{seg.titleId ? <TLink id={seg.titleId} /> : 'Non-title'}</dd></div>}
        {seg.kind === 'match' && seg.after && <AfterFact world={world} ev={ev} seg={seg} />}
        {seg.kind !== 'match' && seg.beats && <>
          <div><dt>Starts</dt><dd>{OPENINGS[seg.beats.open].label}</dd></div>
          <div><dt>About</dt><dd>{SUBJECTS[seg.beats.about].label}</dd></div>
          <div><dt>Ends</dt><dd>{ENDINGS[seg.beats.end].label}</dd></div>
        </>}
        {seg.kind !== 'match' && <div><dt>Feud</dt><dd>{feudName(feudOfTalk(world, seg)?.id) ?? 'No feud'}</dd></div>}
      </dl>
    </div>
  );
}

/** The attack booked after a match, in a line. */
function AfterFact({ world, ev, seg }: { world: World; ev: ScheduledEvent; seg: MatchSegment }) {
  const c = attackCast(world, ev, seg);
  if (!c) return null;
  const open = seg.randomWinner && seg.after!.from !== 'pick';
  return <div><dt>After the match</dt><dd><span>{attackLabel(seg.after!.kind, c.betrayal && !open)}</span>{open ? null : <>, <span>{`${sideName(world, c.by)} vs ${sideName(world, c.on)}`}</span></>}</dd></div>;
}

// ---------- Create / edit dialog: a fighting-game style select screen ----------

const sideClass = (i: number) => `p${(i % 4) + 1}`;

function SegmentDialog({ world, ev, card, draft, titles, feuds, onCancel, onSave, onMakeFeud }: {
  world: World; ev: ScheduledEvent; card: Segment[]; draft: Draft;
  titles: { id: string; name: string; holderIds: string[] }[];
  feuds: { id: string; sideA: string[]; sideB: string[] }[];
  onCancel: () => void; onSave: (d: Draft) => void; onMakeFeud: (a: string[], b: string[], titleId?: string) => string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [seg, setSeg] = useState<Segment>(() => {
    // Segments from older saves only say their type: work out their beats before showing them.
    if (draft.seg.kind === 'match' || draft.seg.beats) return draft.seg;
    const s = structuredClone(draft.seg);
    ensureBeats(world, s, ev.promotionId, nightOf(ev));
    return s;
  });
  const [side, setSide] = useState(0);
  // The roster only opens once a spot is picked: the match itself comes first.
  const [picking, setPicking] = useState(false);
  const [filter, setFilter] = useSticky('booking.filter', NO_FILTER);
  const [peek, setPeek] = useState<string | null>(null);
  const me = world.promotions[world.playerPromotionId];

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const hypothetical = useMemo(() => {
    const c = card.slice();
    if (draft.index === null) c.push(seg); else c[draft.index] = seg;
    return c;
  }, [card, seg, draft.index]);
  const issues = useMemo(() => cardIssues(world, ev, hypothetical).filter((x) => x.segmentId === seg.id), [world, ev, hypothetical, seg.id]);

  const others = card.filter((s) => s.id !== seg.id);
  const elsewhere = new Set(others.flatMap(participantsOf));
  // Only a second match is a conflict; anyone can also cut a promo or appear in an angle.
  const inMatch = new Set(others.filter((s) => s.kind === 'match').flatMap(participantsOf));
  const blocked = (wid: string) => seg.kind === 'match' && inMatch.has(wid);
  const [rival, setRival] = useState('');
  const [rivalTitle, setRivalTitle] = useState('');
  const set = (patch: Partial<MatchSegment> | Partial<TalkSegment>) => setSeg((s) => ({ ...s, ...patch }) as Segment);
  const cast = seg.kind === 'match' ? undefined : castOf(seg);
  const saving = seg.kind !== 'match' && seg.beats?.end === 'save';
  const groups: string[][] = seg.kind === 'match' ? seg.sides : [cast!.a, cast!.b, ...(saving ? [cast!.savers] : [])];
  const sideLabel = (i: number) => (seg.kind === 'match' ? `Side ${i + 1}` : i === 0 ? 'Who leads it' : i === 2 ? 'Who makes the save' : needsRival(seg.beats!) ? 'The other side' : 'The other side (optional)');
  const sideOf = (wid: string) => groups.findIndex((g) => g.includes(wid));
  const slots = seg.kind === 'match' ? slotsOf(seg) : [6, 6, 6];
  const perSide = slots[side] ?? 1;
  const cap = (i: number) => (seg.kind === 'match' ? slotsOf(seg)[i] ?? 1 : 6);
  const odds = seg.kind === 'match' && seg.randomWinner ? randomWinnerOdds(world, seg, ev.region) : [];
  const closes = draft.index === card.length - 1 || (draft.index === null && seg.kind === 'match');
  const estimate = useMemo(() => estimateSegment(world, ev, seg, closes), [world, ev, seg, closes]);

  const add = (wid: string) => setSeg((s) => {
    if (s.kind !== 'match') {
      const participants = s.participants.includes(wid) ? s.participants : [...s.participants, wid];
      const targets = (s.targets ?? []).filter((y) => y !== wid);
      const savers = (s.savers ?? []).filter((y) => y !== wid);
      const next = {
        ...s, participants, targets: side === 1 ? [...targets, wid] : targets,
        ...(s.beats!.end === 'save' ? { savers: side === 2 ? [...savers, wid] : savers } : {}),
      };
      // Like a match: once a side has someone, the cursor moves to the next one the segment can't do without.
      const c = castOf(next);
      if (side === 0 && !c.b.length && needsRival(s.beats!)) setSide(1);
      else if (side === 1 && s.beats!.end === 'save' && !c.savers.length) setSide(2);
      return withBeats(world, next, s.beats!, true);
    }
    const sides = s.sides.map((x) => x.filter((y) => y !== wid));
    sides[side] = [...sides[side], wid];
    // Like a select screen: once a side is full, the cursor hands over to the next side with room.
    if (sides[side].length >= (slotsOf(s)[side] ?? 1)) {
      const next = sides.findIndex((x, i) => i !== side && x.length < (slotsOf(s)[i] ?? 1));
      if (next >= 0) setSide(next);
      else setPicking(false);
    }
    return { ...s, sides };
  });
  const remove = (wid: string) => setSeg((s) => s.kind === 'match'
    ? { ...s, sides: s.sides.map((x) => x.filter((y) => y !== wid)) }
    : withBeats(world, { ...s, participants: s.participants.filter((y) => y !== wid), targets: s.targets?.filter((y) => y !== wid), ...(s.savers ? { savers: s.savers.filter((y) => y !== wid) } : {}) }, s.beats!, true));

  // Out and unbookable here. A minor or moderate injury can still wrestle (working hurt), and anyone injured can talk.
  const hurt = (w: Wrestler) => w.injuredUntil !== undefined && w.injuredUntil >= nightOf(ev)
    && !(isInjured(w, nightOf(ev)) && (seg.kind !== 'match' || canWorkHurt(w, nightOf(ev))));
  const sore = (w: Wrestler) => isInjured(w, nightOf(ev)) && !hurt(w);
  const isProtected = (wid: string) => seg.kind === 'match' && (seg.protect ?? []).includes(wid);
  const toggleProtect = (wid: string) => setSeg((s) => {
    if (s.kind !== 'match') return s;
    const cur = s.protect ?? [];
    const protect = cur.includes(wid) ? cur.filter((x) => x !== wid) : [...cur, wid];
    return { ...s, protect: protect.length ? protect : undefined };
  });
  const inFeud = useMemo(() => feuding(world), [world]);
  // Free wrestlers first, then those already on the card, then the injured.
  const rank = (w: Wrestler) => (hurt(w) ? 3 : sore(w) ? 2 : blocked(w.id) ? 1 : 0);
  const roster = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, me.id))
    // Anyone already picked for this segment stays visible whatever the filter.
    .filter((w) => sideOf(w.id) >= 0 || matchesFilter(world, w, filter, inFeud))
    .sort((a, b) => rank(a) - rank(b) || popularityIn(b, ev.region) - popularityIn(a, ev.region));
  // With the tag-team filter on, partners sit together under their team's name.
  const byTeam = filter.team === 'tag'
    ? [...new Set(roster.map((w) => tagTeamOf(world, w.id)?.name ?? ''))].sort()
      .map((name) => ({ name: name || 'Other', members: roster.filter((w) => (tagTeamOf(world, w.id)?.name ?? '') === name) }))
    : undefined;
  const tile = (w: Wrestler) => {
    const s = sideOf(w.id);
    const out = hurt(w);
    const busy = blocked(w.id);
    const onCard = !busy && elsewhere.has(w.id);
    return (
      <button key={w.id} className={`ss-tile ${s >= 0 ? `picked ${sideClass(s)}` : ''} ${busy ? 'busy' : ''}`} disabled={out}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPeek(w.id); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setPeek(w.id); }}
        onClick={() => (s >= 0 ? remove(w.id) : add(w.id))} aria-pressed={s >= 0}
        aria-label={`${w.name}${out ? `, ${outLabel(w).toLowerCase()}` : sore(w) ? `, ${injurySeverity(w, nightOf(ev))} injury` : busy ? ', already in a match' : onCard ? ', also on the card' : ''}`}>
        <Avatar w={w} size={84} shape="portrait" />
        <span className="ss-tile-name">{w.name}</span>
        {champOf(w.id) && <span className="ss-belt" title={champOf(w.id)!.name}>★</span>}
        {w.promise && owed(w, w.promise.kind) && <span className="ss-promise" title={`You promised ${promiseText(w.promise)}`}>Promised</span>}
        {out && <span className="ss-out">{outLabel(w)}</span>}
        {!out && sore(w) && <span className="ss-out soft">Hurt ({injurySeverity(w, nightOf(ev))})</span>}
        {busy && !out && !sore(w) && <span className="ss-out soft">In a match</span>}
        {onCard && !out && s < 0 && <span className="ss-out tiny">On card</span>}
      </button>
    );
  };
  const randomPick = () => {
    const pool = roster.filter((w) => !hurt(w) && !sore(w) && !elsewhere.has(w.id) && sideOf(w.id) < 0);
    if (!pool.length && seg.kind !== 'match') pool.push(...roster.filter((w) => !hurt(w) && !sore(w) && sideOf(w.id) < 0));
    if (pool.length) add(pool[Math.floor(Math.random() * pool.length)].id);
  };

  const turnPicker = <TurnPicker world={world} seg={seg} onChange={(turn) => setSeg((s) => ({ ...s, turn }) as Segment)} />;
  const faceSize = (n: number) => (picking ? (n > 2 || groups.length > 2 ? 48 : 64) : seg.kind !== 'match' ? (n > 2 ? 48 : 64) : n > 2 ? 64 : groups.length > 2 ? 76 : 104);
  const empty = participantsOf(seg).length === 0;
  const isNew = draft.index === null;
  const noun = seg.kind === 'match' ? 'match' : 'segment';
  const maxMinutes = seg.kind === 'match' ? 60 : 20;
  const name = (wid: string) => world.wrestlers[wid]?.name ?? '?';
  const shown = peek ? world.wrestlers[peek] : undefined;
  const champOf = (wid: string) => titles.find((t) => t.holderIds.includes(wid));

  return (
    <dialog ref={ref} className={`seg-dialog select-screen ${picking ? 'picking' : ''}`} aria-labelledby="seg-dialog-title"
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      onClick={(e) => { if (e.target === ref.current) onCancel(); }}>
      <div className="ss-top">
        <h2 id="seg-dialog-title">{isNew ? `New ${noun}` : `Edit ${noun}`}</h2>
        <span className="spacer" />
        <button className="rail-btn ss-close" aria-label="Close" onClick={onCancel}><Icon name="close" size={18} /></button>
      </div>

      <div className="ss-body">
      {/* The versus stage: one column per side, big portraits, name banners. */}
      <div className={`ss-stage ${groups.length > 2 ? 'many' : ''} ${seg.kind === 'match' ? '' : 'cast'}`}>
        {groups.map((members, si) => (
          <Fragment key={si}>
            {si > 0 && <span className="ss-vs" aria-hidden="true">{seg.kind === 'match' ? 'VS' : ''}</span>}
            <button className={`ss-side ${sideClass(si)} ${picking && side === si ? 'picking' : ''}`} onClick={() => { setSide(si); setPicking(true); }}
              aria-pressed={picking && side === si} aria-label={`${sideLabel(si)}${side === si ? ', picking' : ''}`}>
              {seg.kind !== 'match' && <span className="ss-side-label">{sideLabel(si)}</span>}
              <span className="ss-portraits">
                {members.map((wid) => world.wrestlers[wid]).filter(Boolean).map((w) => (
                  <span key={w.id} className={`ss-fighter ${worksFor(w, me.id) ? '' : 'gone'}`}>
                    <Avatar w={w} size={faceSize(members.length)} shape="portrait" belt={!!champOf(w.id)} />
                    <span className="ss-banner">{w.name}</span>
                    {!worksFor(w, me.id) && <span className="ss-gone">Not signed</span>}
                    {seg.kind === 'match' && isInjured(w, nightOf(ev)) && (
                      <span className={`ss-hurt ${isProtected(w.id) ? 'on' : ''}`} role="switch" tabIndex={0} aria-checked={isProtected(w.id)}
                        title={isProtected(w.id) ? 'Protected: short, safe spots. Less risk, the others carry the match.' : `Working hurt (${injurySeverity(w, nightOf(ev))} injury). Protect them to cut the risk.`}
                        onClick={(e) => { e.stopPropagation(); toggleProtect(w.id); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggleProtect(w.id); } }}>
                        {isProtected(w.id) ? 'Protected' : 'Hurt: protect?'}
                      </span>
                    )}
                    <span className="ss-drop" role="button" tabIndex={0} aria-label={`Remove ${w.name}`} title={`Remove ${w.name}`}
                      onClick={(e) => { e.stopPropagation(); remove(w.id); }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); remove(w.id); } }}>
                      <Icon name="close" size={14} />
                    </span>
                  </span>
                ))}
                {Array.from({ length: Math.max(0, (seg.kind === 'match' ? cap(si) : 1) - members.length) }, (_, k) => (
                  <span key={`e${k}`} className="ss-fighter empty"><span className="ss-unknown" style={{ width: faceSize(1), height: faceSize(1) * 1.25 }}>?</span>
                    <span className="ss-banner">{picking && side === si ? 'Choose' : 'Add wrestler'}</span></span>
                ))}
              </span>
              {seg.kind === 'match' && members.length >= 2 && !picking && <SideTeam world={world} ids={members} />}
              {seg.kind === 'match' && (
                <span className={`ss-win ${seg.winner === si && !seg.randomWinner ? 'on' : ''} ${seg.randomWinner ? 'odds' : ''}`} role="radio" aria-checked={seg.winner === si && !seg.randomWinner} tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); set({ winner: si, randomWinner: undefined }); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); set({ winner: si, randomWinner: undefined }); } }}>
                  {seg.randomWinner ? `${Math.round((odds[si] ?? 0) * 100)}% to win` : seg.winner === si ? 'Winner' : 'Set as winner'}
                </span>
              )}
            </button>
          </Fragment>
        ))}
        {seg.kind === 'match' && FORMATS[formatOf(seg)].variable && seg.sides.length < 30 && <button className="pill ghost" onClick={() => setSeg((s) => ({ ...(s as MatchSegment), sides: [...(s as MatchSegment).sides, []] }))}>Add entrant</button>}
      </div>

      {picking ? (
        <>
          <div className="ss-info" aria-live="polite">
            <button className="pill ghost ss-back" onClick={() => setPicking(false)}><Icon name="prev" size={16} />Back to the {noun}</button>
            {shown ? (
              <>
                <Avatar w={shown} size={36} />
                <strong>{shown.name}</strong>
                <span className={`small side-${shown.alignment}`}>{shown.alignment}</span>
                <span className="small muted">{shown.style}</span>
                <span className="small muted">{CARD_LABEL[shown.cardPosition]}</span>
                {inFeud.has(shown.id) && <span className="small gold">In a feud</span>}
                <span className="ss-info-stats">
                  <span className="small muted">Ring</span><Score value={inRingRating(shown.attrs)} />
                  <span className="small muted">Mic</span><Score value={promoRating(shown.attrs)} />
                  <span className="small muted">Pop</span><Score value={popularityIn(shown, ev.region)} />
                  <span className={`small ${shown.condition < 50 ? 'neg' : 'muted'}`}>{Math.round(shown.condition)}%</span>
                </span>
                {isInjured(shown, nightOf(ev)) && <span className="small neg">{INJURY_SEVERITY_LABEL[injurySeverity(shown, nightOf(ev))!]}, {shown.injuredUntil! - nightOf(ev)} days left</span>}
                {champOf(shown.id) && <span className="small gold">{champOf(shown.id)!.name}</span>}
                {shown.promise && owed(shown, shown.promise.kind) && <span className="small gold">Promised {promiseText(shown.promise)}</span>}
              </>
            ) : (
              <span className="small muted">
                Picking for {seg.kind === 'match' ? `side ${side + 1}` : side === 0 ? 'the lead' : side === 2 ? 'the save' : 'the other side'}. Point at a wrestler to see their ratings; click again to drop them.
              </span>
            )}
          </div>
          <FilterBar value={filter} onChange={setFilter} compact />

          {seg.kind === 'match' && perSide >= 2 && (
            <TeamPicks world={world} perSide={perSide} groups={groups} blocked={(ids) => ids.some((id) => blocked(id) || hurt(world.wrestlers[id]))}
              onPick={(ids) => setSeg((s) => {
                if (s.kind !== 'match') return s;
                const sides = s.sides.map((x) => x.filter((y) => !ids.includes(y)));
                sides[side] = ids.slice(0, slotsOf(s)[side] ?? 1);
                const next = sides.findIndex((x, i) => i !== side && x.length < (slotsOf(s)[i] ?? 1));
                if (next >= 0) setSide(next);
                // Every slot filled: back to the match.
                else if (sides.every((x, i) => x.length >= (slotsOf(s)[i] ?? 1))) setPicking(false);
                return { ...s, sides };
              })} />
          )}

          <div className="ss-grid" onPointerLeave={() => setPeek(null)}>
            {byTeam
              ? byTeam.map((g) => (
                <div key={g.name} className="ss-team-group" style={{ gridColumn: `span ${Math.min(g.members.length, 4)}` }}>
                  <span className="ss-team-head">{g.name}</span>
                  {g.members.map(tile)}
                </div>
              ))
              : roster.map(tile)}
            {roster.length === 0 && <p className="small muted ss-empty">No one on your roster matches these filters.</p>}
            <button className="ss-tile random" onClick={randomPick} aria-label="Random pick">
              <span className="ss-unknown">?</span><span className="ss-tile-name">Random</span>
            </button>
          </div>
        </>
      ) : (
        <div className="ss-plan">
          {seg.kind !== 'match' && <SegmentBoard world={world} ev={ev} seg={seg} onChange={setSeg} onPickSide={(i) => { setSide(i); setPicking(true); }} />}
          <div className="ss-plan-row">
              {seg.kind === 'match' ? (
                <MatchTypeField seg={seg} style={matchStyleOf(world, ev.promotionId)} onChange={(m) => {
                  const min = RULES[ruleOf(m)]?.minMinutes;
                  setSeg(min && m.minutes < min ? { ...m, minutes: RULES[ruleOf(m)].minutes } : m); setSide(0);
                }} />
              ) : (
                null
              )}
              <label className="ss-field ss-mins">Duration
                <span className="ss-mins-row">
                <input type="range" min={1} max={maxMinutes} step={1} list="minute-marks" value={Math.min(seg.minutes, maxMinutes)}
                  style={{ '--p': `${((Math.min(seg.minutes, maxMinutes) - 1) / (maxMinutes - 1)) * 100}%` } as CSSProperties}
                  onChange={(x) => set({ minutes: Number(x.target.value) })} />
                <datalist id="minute-marks">{(seg.kind === 'match' ? [5, 10, 15, 20, 30, 45] : [3, 5, 8, 10]).map((m) => <option key={m} value={m} />)}</datalist>
                <output className="ss-mins-val">{seg.minutes} min</output>
                </span>
              </label>
          </div>
          {seg.kind === 'match' && (
            <div className="ss-options ss-more">
            <label>Finish
              <select value={seg.finish} onChange={(e) => { const finish = e.target.value as Finish; const none = finish === 'no_contest' || finish === 'draw'; set({ finish, winner: none ? null : seg.winner ?? 0, ...(none ? { randomWinner: undefined } : {}) }); }}>
                {FINISHES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <button className={`pill ${seg.randomWinner ? 'primary' : 'ghost'} ss-random`} aria-pressed={!!seg.randomWinner} disabled={seg.finish === 'no_contest' || seg.finish === 'draw'}
              title="The winner is drawn when the show runs. Popularity, ability and momentum tilt the odds."
              onClick={() => set({ randomWinner: seg.randomWinner ? undefined : true, winner: seg.winner ?? 0 })}>
              {seg.randomWinner && <Icon name="check" size={16} />}Random winner
            </button>
            <label>Title
              <select value={seg.titleId ?? ''} onChange={(e) => set({ titleId: e.target.value || undefined })}>
                <option value="">Non-title</option>{titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <button className={`pill ${seg.dark ? 'primary' : 'ghost'}`} aria-pressed={!!seg.dark}
              title="Before the cameras roll: only the live crowd sees it. Good for trying out new talent; it doesn't count for the show rating or time."
              onClick={() => set({ dark: seg.dark ? undefined : true })}>
              {seg.dark && <Icon name="check" size={16} />}Dark match
            </button>
            </div>
          )}
          {seg.kind === 'match' && <HowField world={world} ev={ev} seg={seg} isMain={closes} onChange={(how) => set({ how })} />}
          {seg.kind === 'match' && (
            <div className="ss-aims" role="radiogroup" aria-label="Match aim">
              <span className="ss-field-label">Aim</span>
              <div className="ss-aim-list">
                {AIM_ORDER.map((a) => {
                  const fx = participantsOf(seg).length ? aimEffect(a, seg.sides.flat().map((id) => world.wrestlers[id]).filter(Boolean), matchStyleOf(world, ev.promotionId), seg.minutes, 25).value : 0;
                  const on = (seg.aim ?? 'balanced') === a;
                  return (
                    <button key={a} type="button" role="radio" aria-checked={on} className={`ss-aim ${on ? 'on' : ''}`} onClick={() => set({ aim: a === 'balanced' ? undefined : a })}>
                      <span className="ss-aim-name">{MATCH_AIMS[a].label}</span>
                      {a !== 'balanced' && participantsOf(seg).length > 0 && <span className={`ss-aim-fx ${fx >= 1 ? 'pos' : fx <= -1 ? 'neg' : 'muted'}`}>{fx > 0 ? '+' : ''}{fx.toFixed(1)}</span>}
                    </button>
                  );
                })}
              </div>
              <p className="small muted ss-aim-blurb">{MATCH_AIMS[seg.aim ?? 'balanced'].blurb}{MATCH_AIMS[seg.aim ?? 'balanced'].risk > 1 ? ' Higher injury risk.' : ''}</p>
            </div>
          )}
          {seg.kind === 'match' && !empty && (
            <div className="ss-options ss-more">
            <MatchFeud world={world} seg={seg} onMakeFeud={onMakeFeud} onBlowoff={(on) => set({ blowoff: on || undefined })} />
            <RunInsField world={world} seg={seg} onChange={(runIns) => set({ runIns: runIns.length ? runIns : undefined })} />
            <SharedFeuds world={world} seg={seg} />
            {(runInOptions(world, seg).length > 0 || seg.runIn) && (
              <label title="Faction members not in the match run in to help. Story-hungry crowds love it; purists hate it. If their side loses anyway, it backfires.">Run-in
                <select value={seg.runIn ?? ''} onChange={(e) => set({ runIn: e.target.value || undefined })}>
                  <option value="">Nobody</option>
                  {runInOptions(world, seg).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            )}
              {turnPicker}
            </div>
          )}
          {seg.kind === 'match' && !empty && <AfterMatchField world={world} ev={ev} seg={seg} rating={estimate?.rating ?? 50} onChange={(after) => set({ after })} />}
          {seg.kind === 'match' && <StakesField world={world} seg={seg} titles={titles} onChange={(patch) => set(patch)} />}
          {seg.kind !== 'match' && (
            <div className="ss-options board-extra">
            <label className="grow">Storyline
              <select value={seg.feudId ?? ''} onChange={(e) => set({ feudId: e.target.value || undefined })}>
                <option value="">{cast!.b.length ? 'None (one starts after the segment)' : 'None (general)'}</option>
                {feuds.filter((f) => seg.participants.length === 0 || seg.participants.some((p) => f.sideA.includes(p) || f.sideB.includes(p)))
                  .map((f) => <option key={f.id} value={f.id}>{f.sideA.map(name).join(' & ')} vs {f.sideB.map(name).join(' & ')}</option>)}
              </select>
            </label>
            {!seg.feudId && seg.participants.length > 0 && !cast!.b.length && !needsRival(seg.beats!) && (
              <div className="new-story" role="group" aria-label="Start a new storyline">
                <label>Start one against
                  <select value={rival} onChange={(e) => setRival(e.target.value)}>
                    <option value="">Pick a rival…</option>
                    {Object.values(world.wrestlers)
                      .filter((w) => worksFor(w, me.id) && !seg.participants.includes(w.id))
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </label>
                <label>Over
                  <select value={rivalTitle} onChange={(e) => setRivalTitle(e.target.value)}>
                    <option value="">Nothing (personal)</option>{titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <button className="pill" disabled={!rival} onClick={() => {
                  const id = onMakeFeud(seg.participants, [rival], rivalTitle || undefined);
                  set({ feudId: id });
                  setRival(''); setRivalTitle('');
                }}>Start storyline</button>
              </div>
            )}
              {!empty && turnPicker}
            </div>
          )}
        </div>
      )}

      </div>

      <div className="ss-bottom">
      {seg.kind === 'match' && seg.sides.flat().some((id) => world.wrestlers[id]?.farewell) && (
        <div className="ss-farewell">
          {seg.sides.flat().map((id) => world.wrestlers[id]).filter((x) => x?.farewell).map((x) => (
            <label key={x.id} className="check-row">
              <input type="checkbox" checked={seg.farewellOf === x.id} onChange={(e) => set({ farewellOf: e.target.checked ? x.id : undefined })} />
              <span>{x.name}'s farewell match. They retire right after it.</span>
            </label>
          ))}
        </div>
      )}
        <div className="ss-actions">
        <div className="ss-notes">
          {!empty && issues.map((x) => <span key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{issueMark(x.level)} <Linked text={x.text} /></span>)}
        </div>
        {estimate && (
          <span className="ss-estimate" title="Expected rating, with the usual range">
            <span className="small muted">Expected</span> <Score value={estimate.rating} />
            <span className="small muted ss-estimate-range">{Math.round(estimate.low)}-{Math.round(estimate.high)}</span>
          </span>
        )}
        <button className="pill ghost" onClick={onCancel}>Cancel</button>
        <button className="pill primary" disabled={empty} title={empty ? 'Pick at least one wrestler' : ''} onClick={() => onSave({ seg, index: draft.index })}>
          {isNew ? 'Add to the card' : 'Save changes'}
        </button>
        </div>
      </div>
    </dialog>
  );
}

/** Wrestlers not in the match who run in to help a side; heats any feud they have with the people they attack. */
function RunInsField({ world, seg, onChange }: { world: World; seg: MatchSegment; onChange: (r: NonNullable<MatchSegment['runIns']>) => void }) {
  const ready = seg.sides.length >= 2 && seg.sides.every((s) => s.length);
  if (!ready) return null;
  const me = world.promotions[world.playerPromotionId];
  const list = seg.runIns ?? [];
  const inMatch = new Set(seg.sides.flat());
  const pool = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, me.id) && !w.retired && !inMatch.has(w.id) && !list.some((r) => r.id === w.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const sideLabel = (i: number) => sideName(world, seg.sides[i]);
  return (
    <div className="runins" role="group" aria-label="Run-ins">
      <span className="ss-field-label">Run-ins</span>
      {list.map((r, i) => {
        const w = world.wrestlers[r.id];
        if (!w) return null;
        const feuds = runInFeuds(world, seg, r.id, r.side);
        return (
          <div key={r.id} className="runin-row">
            <strong>{w.name}</strong>
            <label className="small">helps
              <select value={r.side} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, side: Number(e.target.value) } : x)))}>
                {seg.sides.map((_, si) => <option key={si} value={si}>{sideLabel(si)}</option>)}
              </select>
            </label>
            <button className="pill ghost small" aria-label={`Remove ${w.name}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
            <span className="small runin-fx">
              {feuds.length
                ? <><span className="pos">{`Feud heat +${RUN_IN_HEAT.won} if their side wins, +${RUN_IN_HEAT.lost} if not`}</span> <span className="muted">{`(vs ${feuds.map((f) => sideName(world, f.sideA.includes(r.id) ? f.sideB : f.sideA)).join(', ')})`}</span></>
                : <span className="muted">No feud with the other side yet: this starts one.</span>}
            </span>
          </div>
        );
      })}
      <select value="" aria-label="Add a run-in" onChange={(e) => e.target.value && onChange([...list, { id: e.target.value, side: 0 }])}>
        <option value="">Add someone who runs in…</option>
        {pool.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
    </div>
  );
}

/** Other feuds whose rivals end up in this match. */
function SharedFeuds({ world, seg }: { world: World; seg: MatchSegment }) {
  // The match's own feud is already shown above.
  const own = seg.feudId ?? (seg.sides.length > 1 ? findFeud(world, seg.sides[0], seg.sides.slice(1).flat())?.id : undefined);
  const shared = feudsInMatch(world, { ...seg, feudId: own });
  if (!shared.length) return null;
  return (
    <ul className="shared-feuds small">
      {shared.map(({ f, partners }) => (
        <li key={f.id}>
          <span>{`${sideName(world, f.sideA)} and ${sideName(world, f.sideB)}`}</span>{' '}
          <span className="muted">{partners ? 'are feuding and have to team up: their feud heats up either way.' : 'are feuding and cross paths here: their feud heats up too.'}</span>
        </li>
      ))}
    </ul>
  );
}

function MatchFeud({ world, seg, onMakeFeud, onBlowoff }: {
  world: World; seg: MatchSegment; onMakeFeud: (a: string[], b: string[], titleId?: string) => string; onBlowoff: (on: boolean) => void;
}) {
  const ready = seg.sides.length >= 2 && seg.sides.every((s) => s.length);
  if (!ready) return null;
  const feud = findFeud(world, seg.sides[0], seg.sides.slice(1).flat());
  const stale = !feud && recentBlowoff(world, seg.sides[0], seg.sides.slice(1).flat());
  if (!feud) return (
    <span className="blowoff-box">
      <button className="pill ghost" onClick={() => onMakeFeud(seg.sides[0], seg.sides.slice(1).flat(), seg.titleId)}>Make it a feud</button>
      {stale && <span className="small warn">Their feud ended recently. A new one starts cold.</span>}
    </span>
  );
  return (
    <span className="blowoff-box">
      <span className="small muted">Feud heat {Math.round(feud.heat)}</span>
      <button className={`pill ${seg.blowoff ? 'primary' : 'ghost'}`} aria-pressed={!!seg.blowoff} onClick={() => onBlowoff(!seg.blowoff)}>
        {seg.blowoff && <Icon name="check" size={16} />}Blowoff match
      </button>
      <span className="small muted blowoff-hint">{seg.blowoff ? `Ends the feud. ${blowoffOutlook(feud.heat)}` : 'Make this the match that ends the feud.'}</span>
      {!seg.blowoff && (() => {
        const stale = rematchCheck(world, seg, feud.heat).stale;
        const decisive = !['dq', 'countout', 'no_contest', 'draw'].includes(seg.finish);
        return stale
          ? <span className="small warn">Same match too soon: it won't add any heat, and a bad one cools the feud.</span>
          : <span className="ss-heat small"><span>Heat</span><span className="pos"><b>+{Math.round(matchHeatDelta(70, decisive, false))}</b> <span>if great</span></span><span className="muted"><b>+{Math.round(matchHeatDelta(50, decisive, false))}</b> <span>if it's fine</span></span><span className="neg"><b>{Math.round(matchHeatDelta(25, decisive, false))}</b> <span>if it's bad</span></span></span>;
      })()}
    </span>
  );
}

/** How much fans want this match, and paying to sell it ahead of the show. */
function AdvertRow({ world, ev, seg, onAdvertise }: { world: World; ev: ScheduledEvent; seg: MatchSegment; onAdvertise: () => void }) {
  if (!seg.sides.every((s) => s.length) || nightOf(ev) < world.day) return null;
  const appeal = matchAppeal(world, ev, seg);
  const a = advertOf(ev, seg.id);
  const why = adProblem(world, ev, seg);
  const date = (d: number) => formatDate(world.startDate, d, false);
  const done = [a?.paid && `ads since ${date(a.paid.day)}`, a?.announced && `announced on ${a.announced.eventName}`].filter(Boolean);
  const days = nightOf(ev) - world.day;
  return (
    <div className="ad-row">
      <div>
        <div className="small"><strong>{appealLabel(appeal.value)}</strong> <span className="muted">({appeal.value}/100: {appeal.reasons.join(', ')})</span></div>
        {done.length > 0 && <div className="small pos">Promoted: {done.join(', ')}.</div>}
        {!a?.paid && !why && <div className="small muted">{days >= 14 ? 'Two weeks or more ahead gets the full effect.' : `The show is ${days} day${days === 1 ? '' : 's'} away; ads work best two weeks ahead.`} Bigger draws sell more tickets and pull more viewers.</div>}
      </div>
      {!(a?.paid) && nightOf(ev) > world.day && (
        <button className="pill small-pill" disabled={Boolean(why)} title={why ?? ''} onClick={onAdvertise}>Advertise for {formatMoney(adCost(world, ev))}</button>
      )}
    </div>
  );
}

/** Matches the fans were promised and that aren't on any card yet. */
function OwedMatches({ world, ev, card, onChange }: { world: World; ev: ScheduledEvent; card: Segment[]; onChange: () => void }) {
  const has = (c: Segment[] | undefined, ids: string[]) => (c ?? []).some((s) => s.kind === 'match' && ids.every((id) => s.sides.flat().includes(id)));
  const owed = (world.pendingMatches ?? []).filter((p) => p.promotionId === ev.promotionId && p.deadline !== undefined && !has(card, p.sides.flat()));
  if (!owed.length) return null;
  return (
    <Panel title="Matches you promised">
      {owed.map((p) => {
        const other = upcomingEvents(world, ev.promotionId, 90).find((e) => e.id !== ev.id && isOpen(e) && has(e.card, p.sides.flat()));
        const left = p.deadline! - world.day;
        return (
          <div key={p.id} className="owed-row">
            <span>
              <strong>{p.sides.map((s) => sideName(world, s)).join(' vs ')}</strong>
              <span className={`small ${!other && left <= 7 ? 'neg' : 'muted'}`}>{other ? `Booked on ${other.name}` : left <= 0 ? 'The fans are out of patience' : left === 1 ? 'The fans will wait 1 more day' : `The fans will wait ${left} more days`}</span>
            </span>
            {!other && <button className="pill" onClick={() => { bookPending(world, p.id, ev); onChange(); }}>Add to this card</button>}
          </div>
        );
      })}
    </Panel>
  );
}

/** Later matches this show can announce to its audience, for free. */
function AnnouncePanel({ world, ev, onChange, onOpen }: { world: World; ev: ScheduledEvent; onChange: () => void; onOpen: (eventId: string) => void }) {
  const list = upcomingMatches(world, ev);
  if (!list.length) return null;
  const onTv = televised(world, ev);
  return (
    <Panel title="Announce upcoming matches">
      <p className="small muted">{onTv ? 'Tell tonight\'s audience what\'s coming. It costs nothing and sells tickets for that show.' : 'No TV tonight, so only the people in the building hear it. TV shows spread the word much further.'}</p>
      {[...new Set(list.map((x) => x.ev))].map((e) => (
        <div key={e.id} className="announce-show">
          <button className="linkish small gold" onClick={() => onOpen(e.id)}>{e.name}, {formatDate(world.startDate, e.day, false)}</button>
          <ul className="announce-list">
            {list.filter((x) => x.ev === e)
              .map((x) => ({ ...x, appeal: matchAppeal(world, e, x.seg).value, main: e.card![e.card!.length - 1]?.id === x.seg.id }))
              .sort((a, b) => Number(b.main) - Number(a.main) || b.appeal - a.appeal)
              .map(({ seg, appeal, main }) => {
                const on = announces(ev, e.id, seg.id);
                const a = advertOf(e, seg.id);
                return (
                  <li key={seg.id}>
                    <label>
                      <input type="checkbox" checked={on} onChange={() => { toggleAnnounce(ev, e.id, seg.id); onChange(); }} />
                      <span>
                        <strong>{seg.sides.map((s) => sideName(world, s)).join(' vs ')}</strong>
                        <span className="small muted"> {main ? 'main event, ' : ''}{appealLabel(appeal).toLowerCase()}{a?.paid ? ', advertised' : ''}{a?.announced ? `, announced on ${a.announced.eventName}` : ''}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </Panel>
  );
}

/** Book a heel or face turn into this segment, with how likely the fans are to buy it. */
function TurnPicker({ world, seg, onChange }: { world: World; seg: Segment; onChange: (t: TurnPlan | undefined) => void }) {
  const ids = canTurnIn(seg);
  const t = seg.turn && ids.includes(seg.turn.wrestlerId) ? seg.turn : undefined;
  const w = t ? world.wrestlers[t.wrestlerId] : undefined;
  const targets: Alignment[] = (['heel', 'face', 'tweener'] as Alignment[]).filter((a) => a !== w?.alignment);
  const pick = (wid: string) => {
    const x = world.wrestlers[wid];
    onChange(x ? { wrestlerId: wid, to: x.alignment === 'heel' ? 'face' : 'heel' } : undefined);
  };
  const out = w && t ? turnOutlook(world, w, t.to, t.betrayId) : undefined;
  return (
    <div className="ss-turn" role="group" aria-label="Turn">
      <label>Turn
        <select value={t?.wrestlerId ?? ''} onChange={(e) => pick(e.target.value)}>
          <option value="">Nobody turns</option>
          {ids.map((id) => world.wrestlers[id]).filter(Boolean).map((x) => <option key={x.id} value={x.id}>{x.name} ({x.alignment})</option>)}
        </select>
      </label>
      {w && t && (
        <>
          <div className="segmented" role="radiogroup" aria-label="Turns into">
            {targets.map((a) => (
              <button key={a} type="button" role="radio" aria-checked={t.to === a} className={t.to === a ? 'on' : ''} onClick={() => onChange({ ...t, to: a })}>{a}</button>
            ))}
          </div>
          <label>On
            <select value={t.betrayId ?? ''} onChange={(e) => onChange({ ...t, betrayId: e.target.value || undefined })}>
              <option value="">Nobody in particular</option>
              {ids.filter((id) => id !== w.id).map((id) => world.wrestlers[id]).filter(Boolean).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          <span className="ss-turn-odds" title={out!.reasons.join('\n')}>
            <strong className={out!.score >= 50 ? 'pos' : out!.score >= 35 ? 'warn' : 'neg'}>{outlookLabel(out!.score)}</strong>
            <span className="small muted"> {out!.reasons.slice(0, 3).join(', ') || 'nothing for or against it'}</span>
          </span>
        </>
      )}
    </div>
  );
}

/** Shows airing against this one on overlapping networks. */
function HeadToHead({ world, ev, onChange }: { world: World; ev: ScheduledEvent; onChange: () => void }) {
  const [msg, setMsg] = useState('');
  if (ev.result || !televised(world, ev)) return null;
  const rivals = rivalsOn(world, ev);
  if (!rivals.length) return null;
  const cost = allOutCost(world, ev);
  return (
    <Panel title="Head to head">
      {rivals.map((r) => {
        const rp = world.promotions[r.ev.promotionId];
        const rec = warRecord(world, rp.id);
        return (
          <div key={r.ev.id} className="h2h-row">
            <div><b>{r.ev.name}</b> <span className="muted small"><PLink id={rp.id} /></span></div>
            <div className="small muted">
              {r.overlap >= 0.6 ? 'Same audience' : r.overlap >= 0.3 ? 'Much of the same audience' : 'Some of the same audience'}
              {rec.nights.length > 0 && <>, record {rec.wins}-{rec.losses}</>}
              {r.ev.allOut ? <span className="warn">, they are going all out</span> : null}
            </div>
          </div>
        );
      })}
      <p className="small muted">Viewers who watch both pick one. The bigger draw and the better recent shows keep more of them.</p>
      {ev.allOut
        ? <div className="small pos">Going all out: a bigger production and more promotion for this night.</div>
        : <button className="pill small-pill" onClick={() => { const e = goAllOut(world, ev); setMsg(e); if (!e) onChange(); }}>Go all out for {formatMoney(cost)}</button>}
      {msg && <div className="small neg">{msg}</div>}
    </Panel>
  );
}

/** "A vs B" when there is another side, otherwise everyone's names. */
function talkHeadline(world: World, seg: TalkSegment) {
  const n = (ids: string[]) => ids.map((id) => world.wrestlers[id]?.name).filter(Boolean).join(', ');
  const { a, b } = castOf(seg);
  return b.length ? `${n(a) || 'TBD'} vs ${n(b)}` : n(seg.participants);
}
