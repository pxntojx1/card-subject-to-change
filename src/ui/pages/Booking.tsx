import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Avatar, Icon } from '../art';
import type { GameCtx } from '../App';
import {
  type Finish, type MatchSegment, type MatchType, type Segment, type TalkSegment, type World, type ScheduledEvent, type Wrestler,
  MATCH_TYPES, Rng, activeFeuds, autoBook, cardIssues, contractForTemplate, endFeud, estimateCard, findFeud,
  formatDate, inRingRating, newMatch, newTalk, participantsOf, popularityIn, promoRating, retypeMatch, startFeud,
} from '../../engine';
import { Bar, Panel, Score, Stars } from '../components';

const FINISHES: [Finish, string][] = [
  ['clean', 'Clean pin or submission'], ['cheating', 'Cheating'], ['interference', 'Interference'],
  ['dq', 'Disqualification'], ['countout', 'Count-out'], ['squash', 'Squash'], ['no_contest', 'No contest'],
];

/** A segment being created (index null) or edited (index into the card). */
type Draft = { seg: Segment; index: number | null };

const issueMark = (level: string) => (level === 'error' ? '✕' : '!');

export function BookingPage({ world, refresh, go, id, onRun }: GameCtx & { id: string; onRun: (id: string) => void }) {
  const ev = world.events[id];
  const me = world.promotions[world.playerPromotionId];
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [feudA, setFeudA] = useState('');
  const [feudB, setFeudB] = useState('');
  const [feudTitle, setFeudTitle] = useState('');
  const card: Segment[] = ev?.card ?? [];

  const est = useMemo(() => estimateCard(world, ev, card), [world, ev, card, world.nextId]);
  const issues = useMemo(() => cardIssues(world, ev, card), [world, ev, card, world.nextId]);

  if (!ev) return <p className="muted">Show not found.</p>;
  if (ev.result) return <p className="muted">This show already happened. <button onClick={() => go({ name: 'event', id })}>See the report</button></p>;

  const update = (fn: (c: Segment[]) => Segment[]) => { ev.card = fn(structuredClone(card)); refresh(); };
  const move = (from: number, to: number) => update((c) => { const [x] = c.splice(from, 1); c.splice(to, 0, x); return c; });
  const roster = Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === me.id);
  const titles = Object.values(world.titles).filter((t) => t.promotionId === me.id);
  const feuds = activeFeuds(world, me.id);
  const tv = contractForTemplate(world, ev.templateId);
  const isToday = ev.day === world.day;
  const errors = issues.filter((i) => i.level === 'error');
  const name = (wid: string) => world.wrestlers[wid]?.name ?? '?';
  const toggle = (segId: string) => setOpen((s) => { const n = new Set(s); if (n.has(segId)) n.delete(segId); else n.add(segId); return n; });

  const save = (d: Draft) => {
    update((c) => {
      if (d.index === null) return [...c, d.seg];
      c[d.index] = d.seg;
      return c;
    });
    setDraft(null);
  };

  return (
    <div className="booking">
      <div className="booking-head">
        <div>
          <h2>{ev.name}</h2>
          <div className="muted">
            {formatDate(world.startDate, ev.day)}, {ev.durationMinutes} minutes. {ev.flagship ? 'Flagship event' : ev.kind === 'special' ? 'Monthly special (PPV)' : tv ? `TV on ${world.networks[tv.networkId].name}` : 'Live event, no TV'}
          </div>
        </div>
        <div className="booking-estimate">
          <div className="muted small">Expected show rating</div>
          {est.show ? <div className="big"><Score value={est.show.rating} /> <Stars rating={est.show.rating} /></div> : <div className="muted">–</div>}
          <div className="time-bar" title={`${est.used} of ~${est.budget} minutes`}>
            <Bar value={est.used} max={est.budget} /><span className={`small ${est.used > est.budget * 1.1 ? 'neg' : ''}`}>{est.used}/{est.budget} min</span>
          </div>
        </div>
        <div className="row">
          <button onClick={() => { const rng = new Rng(world.rngState); ev.card = autoBook(world, ev, rng); world.rngState = rng.state; refresh(); }}>Assistant: book it for me</button>
          <button className="ghost" onClick={() => update(() => [])}>Clear card</button>
          {isToday && <button className="primary" disabled={errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={() => onRun(ev.id)}>Run the show</button>}
        </div>
      </div>

      <div className="booking-grid">
        <section>
          {card.length === 0 && <div className="panel muted">The card is empty. Add a match or a segment, or let the assistant book it and adjust.</div>}
          <ol className="seg-list">
            {card.map((seg, i) => (
              <SegmentPanel key={seg.id} world={world} ev={ev} seg={seg} index={i} count={card.length}
                estimate={est.segments[i] ?? undefined} issues={issues.filter((x) => x.segmentId === seg.id)}
                open={open.has(seg.id)} onToggle={() => toggle(seg.id)}
                onEdit={() => setDraft({ seg: structuredClone(seg), index: i })}
                onMove={(to) => move(i, to)} onRemove={() => update((c) => c.filter((s) => s.id !== seg.id))}
                onDropSegment={(from) => move(from, i)} />
            ))}
          </ol>
          <div className="add-row">
            <button className="pill primary" onClick={() => setDraft({ seg: newMatch(world), index: null })}><Icon name="plus" size={16} /> Add match</button>
            <button className="pill" onClick={() => setDraft({ seg: newTalk(world, 'promo'), index: null })}><Icon name="plus" size={16} /> Add segment</button>
          </div>
          {issues.filter((x) => !x.segmentId).map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{issueMark(x.level)} {x.text}</div>)}
          {est.show?.notes.map((n) => <div key={n} className="small warn">! {n}</div>)}
        </section>

        <aside>
          <Panel title="Storylines">
            {feuds.length === 0 && <p className="small muted">No active feuds. Feuds build heat with promos and matches, and pay off on specials.</p>}
            {feuds.map((f) => (
              <div key={f.id} className="feud">
                <div>{f.sideA.map(name).join(' & ')} <span className="muted">vs</span> {f.sideB.map(name).join(' & ')}{f.titleId && <div className="gold small">{world.titles[f.titleId].name}</div>}</div>
                <div className="feud-heat"><Bar value={f.heat} /><span className="small">heat {Math.round(f.heat)}</span><button className="ghost small" onClick={() => { endFeud(world, f.id); refresh(); }}>End</button></div>
              </div>
            ))}
            <h4>Start a feud</h4>
            <div className="feud-form">
              <select value={feudA} onChange={(e) => setFeudA(e.target.value)}><option value="">Wrestler…</option>{roster.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              <span className="muted small">vs</span>
              <select value={feudB} onChange={(e) => setFeudB(e.target.value)}><option value="">Wrestler…</option>{roster.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              <select value={feudTitle} onChange={(e) => setFeudTitle(e.target.value)}><option value="">No title</option>{titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              <button disabled={!feudA || !feudB || feudA === feudB} onClick={() => { startFeud(world, me.id, [feudA], [feudB], feudTitle || undefined); setFeudA(''); setFeudB(''); setFeudTitle(''); refresh(); }}>Start</button>
            </div>
          </Panel>
        </aside>
      </div>

      {draft && (
        <SegmentDialog world={world} ev={ev} card={card} draft={draft} titles={titles} feuds={feuds}
          onCancel={() => setDraft(null)} onSave={save}
          onMakeFeud={(a, b, titleId) => { startFeud(world, me.id, a, b, titleId); refresh(); }} />
      )}
    </div>
  );
}

// ---------- Collapsible card entry ----------

function SegmentPanel({ world, ev, seg, index, count, estimate, issues, open, onToggle, onEdit, onMove, onRemove, onDropSegment }: {
  world: World; ev: ScheduledEvent; seg: Segment; index: number; count: number;
  estimate?: { rating: number; low: number; high: number; notes: string[] }; issues: { level: string; text: string }[];
  open: boolean; onToggle: () => void; onEdit: () => void; onMove: (to: number) => void; onRemove: () => void; onDropSegment: (from: number) => void;
}) {
  const main = index === count - 1;
  const label = main ? 'Main event' : index === 0 ? 'Opener' : `Segment ${index + 1}`;
  const who = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const headline = seg.kind === 'match'
    ? (seg.sides.some((s) => s.length) ? seg.sides.map((s) => who(s).map((w) => w.name).join(' & ') || 'TBD').join(' vs ') : 'Nobody booked yet')
    : (seg.participants.length ? who(seg.participants).map((w) => w.name).join(', ') : 'Nobody booked yet');
  const kind = seg.kind === 'match' ? MATCH_TYPES[seg.matchType].label : seg.kind === 'promo' ? 'Promo' : 'Angle';
  const faces = who(participantsOf(seg)).slice(0, 4);
  const worst = issues.find((x) => x.level === 'error') ?? issues[0];
  const bodyId = `seg-body-${seg.id}`;

  return (
    <li className={`seg-panel ${main ? 'main-event' : ''} ${open ? 'open' : ''}`}
      draggable onDragStart={(d) => d.dataTransfer.setData('text/segment', String(index))}
      onDragOver={(d) => d.preventDefault()}
      onDrop={(d) => { const from = d.dataTransfer.getData('text/segment'); if (from !== '') { d.preventDefault(); onDropSegment(Number(from)); } }}>
      <button className="seg-summary" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}>
        <span className="seg-faces" aria-hidden="true">
          {faces.length ? faces.map((w) => <Avatar key={w.id} w={w} size={34} />) : <span className="vacant small">?</span>}
        </span>
        <span className="seg-title">
          <span className="seg-label">{label}, {kind.toLowerCase()}, {seg.minutes} min</span>
          <strong>{headline}</strong>
        </span>
        {worst && <span className={`seg-flag ${worst.level === 'error' ? 'neg' : 'warn'}`} title={worst.text}>{issueMark(worst.level)}</span>}
        {estimate && <span className="seg-est"><Score value={estimate.rating} />{seg.kind === 'match' && <Stars rating={estimate.rating} />}</span>}
        <span className="chev" aria-hidden="true"><Icon name="next" size={18} /></span>
      </button>
      <div className="seg-body" id={bodyId} inert={!open}>
        <div className="seg-body-inner"><div className="seg-body-pad">
          <SegmentDetails world={world} ev={ev} seg={seg} estimate={estimate} />
          {issues.map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{issueMark(x.level)} {x.text}</div>)}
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

function SegmentDetails({ world, ev, seg, estimate }: { world: World; ev: ScheduledEvent; seg: Segment; estimate?: { rating: number; low: number; high: number; notes: string[] } }) {
  const people = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const feudName = (fid?: string) => {
    const f = fid ? world.feuds[fid] : undefined;
    return f ? `${people(f.sideA).map((w) => w.name).join(' & ')} vs ${people(f.sideB).map((w) => w.name).join(' & ')}` : undefined;
  };
  return (
    <div className="seg-details">
      {seg.kind === 'match' ? (
        <div className="lineup">
          {seg.sides.map((side, si) => (
            <div key={si} className={`lineup-side ${seg.winner === si ? 'won' : ''}`}>
              {people(side).map((w) => (
                <span key={w.id} className="who"><Avatar w={w} size={30} /><span>{w.name}<span className="small muted"> pop {Math.round(popularityIn(w, ev.region))}</span></span></span>
              ))}
              {side.length === 0 && <span className="muted small">Empty</span>}
              {seg.winner === si && <span className="tag">Wins</span>}
            </div>
          ))}
        </div>
      ) : (
        <div className="lineup">
          <div className="lineup-side">{people(seg.participants).map((w) => <span key={w.id} className="who"><Avatar w={w} size={30} />{w.name}</span>)}</div>
        </div>
      )}
      <dl className="facts compact">
        {seg.kind === 'match' && <div><dt>Finish</dt><dd>{FINISHES.find(([k]) => k === seg.finish)?.[1]}</dd></div>}
        {seg.kind === 'match' && <div><dt>Title</dt><dd>{seg.titleId ? world.titles[seg.titleId]?.name : 'Non-title'}</dd></div>}
        {seg.kind !== 'match' && <div><dt>About</dt><dd>{feudName(seg.feudId) ?? 'No feud'}</dd></div>}
        {estimate && <div><dt>Likely range</dt><dd>{Math.round(estimate.low)} to {Math.round(estimate.high)}</dd></div>}
      </dl>
      {estimate?.notes.map((n) => <div key={n} className="small muted">• {n}</div>)}
    </div>
  );
}

// ---------- Create / edit dialog ----------

function SegmentDialog({ world, ev, card, draft, titles, feuds, onCancel, onSave, onMakeFeud }: {
  world: World; ev: ScheduledEvent; card: Segment[]; draft: Draft;
  titles: { id: string; name: string; holderIds: string[] }[];
  feuds: { id: string; sideA: string[]; sideB: string[] }[];
  onCancel: () => void; onSave: (d: Draft) => void; onMakeFeud: (a: string[], b: string[], titleId?: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [seg, setSeg] = useState<Segment>(draft.seg);
  const [side, setSide] = useState(0);
  const [filter, setFilter] = useState<'all' | 'male' | 'female'>('all');
  const [query, setQuery] = useState('');
  const me = world.promotions[world.playerPromotionId];

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  // The card as it would be after saving: drives the live estimate and warnings.
  const hypothetical = useMemo(() => {
    const c = card.slice();
    if (draft.index === null) c.push(seg); else c[draft.index] = seg;
    return c;
  }, [card, seg, draft.index]);
  const at = draft.index ?? hypothetical.length - 1;
  const est = useMemo(() => estimateCard(world, ev, hypothetical).segments[at], [world, ev, hypothetical, at]);
  const issues = useMemo(() => cardIssues(world, ev, hypothetical).filter((x) => x.segmentId === seg.id), [world, ev, hypothetical, seg.id]);

  const elsewhere = new Set(card.filter((s) => s.id !== seg.id).flatMap(participantsOf));
  const here = new Set(participantsOf(seg));
  const set = (patch: Partial<MatchSegment> | Partial<TalkSegment>) => setSeg((s) => ({ ...s, ...patch }) as Segment);

  const add = (wid: string, target = side) => setSeg((s) => {
    if (s.kind !== 'match') return s.participants.includes(wid) ? s : { ...s, participants: [...s.participants, wid] };
    const sides = s.sides.map((x) => x.filter((y) => y !== wid));
    sides[target] = [...sides[target], wid];
    // Move focus to the next side that still has room, so picking flows.
    const per = MATCH_TYPES[s.matchType].perSide;
    if (sides[target].length >= per) {
      const next = sides.findIndex((x, i) => i !== target && x.length < per);
      if (next >= 0) setSide(next);
    }
    return { ...s, sides };
  });
  const remove = (wid: string) => setSeg((s) => s.kind === 'match'
    ? { ...s, sides: s.sides.map((x) => x.filter((y) => y !== wid)) }
    : { ...s, participants: s.participants.filter((y) => y !== wid) });

  const onDrop = (e: DragEvent, target: number) => {
    const wid = e.dataTransfer.getData('text/wrestler');
    if (wid) { e.preventDefault(); add(wid, target); }
  };

  const visible = Object.values(world.wrestlers)
    .filter((w) => w.contract?.promotionId === me.id)
    .filter((w) => (filter === 'all' || w.gender === filter) && w.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => popularityIn(b, ev.region) - popularityIn(a, ev.region));

  const empty = participantsOf(seg).length === 0;
  const isNew = draft.index === null;
  const noun = seg.kind === 'match' ? 'match' : 'segment';
  const name = (wid: string) => world.wrestlers[wid]?.name ?? '?';

  return (
    <dialog ref={ref} className="seg-dialog" aria-labelledby="seg-dialog-title"
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      onClick={(e) => { if (e.target === ref.current) onCancel(); }}>
      <div className="dialog-grid">
        <div className="dialog-main">
          <div className="dialog-head">
            <h2 id="seg-dialog-title">{isNew ? `New ${noun}` : `Edit ${noun}`}</h2>
            <button className="rail-btn" aria-label="Close" onClick={onCancel}><span aria-hidden="true">✕</span></button>
          </div>

          <div className="dialog-controls">
            {seg.kind === 'match' ? (
              <label>Match type
                <select value={seg.matchType} onChange={(x) => { setSeg((s) => retypeMatch(s as MatchSegment, x.target.value as MatchType)); setSide(0); }}>
                  {Object.entries(MATCH_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
            ) : (
              <div className="segmented" role="radiogroup" aria-label="Segment type">
                {(['promo', 'angle'] as const).map((k) => (
                  <button key={k} role="radio" aria-checked={seg.kind === k} className={seg.kind === k ? 'on' : ''} onClick={() => set({ kind: k })}>
                    {k === 'promo' ? 'Promo' : 'Angle'}
                  </button>
                ))}
              </div>
            )}
            <label>Minutes
              <input type="number" min={1} max={60} value={seg.minutes} onChange={(x) => set({ minutes: Math.max(1, Math.min(60, Number(x.target.value) || 1)) })} />
            </label>
          </div>

          {seg.kind === 'match' ? (
            <div className="dialog-sides">
              {seg.sides.map((members, si) => (
                <div key={si} className="side-wrap">
                  {si > 0 && <span className="vs">vs</span>}
                  <div className={`side ${side === si ? 'focus' : ''} ${seg.winner === si ? 'winner' : ''}`} role="button" tabIndex={0}
                    aria-label={`Side ${si + 1}${side === si ? ', selected' : ''}`}
                    onClick={() => setSide(si)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSide(si); } }}
                    onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, si)}>
                    {members.length
                      ? members.map((wid) => <Chip key={wid} w={world.wrestlers[wid]} remove={() => remove(wid)} />)
                      : <span className="muted small">{side === si ? 'Pick from the list' : 'Empty'}</span>}
                    <label className="win small" onClick={(e) => e.stopPropagation()}>
                      <input type="radio" name="winner" checked={seg.winner === si} onChange={() => set({ winner: si })} /> wins
                    </label>
                  </div>
                </div>
              ))}
              {seg.matchType === 'battle_royal' && <button className="pill ghost" onClick={() => setSeg((s) => ({ ...(s as MatchSegment), sides: [...(s as MatchSegment).sides, []] }))}>Add entrant</button>}
            </div>
          ) : (
            <div className="side talk focus" onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, 0)}>
              {seg.participants.length ? seg.participants.map((wid) => <Chip key={wid} w={world.wrestlers[wid]} remove={() => remove(wid)} />) : <span className="muted small">Pick who's involved from the list</span>}
            </div>
          )}

          <div className="dialog-controls">
            {seg.kind === 'match' ? (
              <>
                <label>Finish
                  <select value={seg.finish} onChange={(e) => { const finish = e.target.value as Finish; set({ finish, winner: finish === 'no_contest' ? null : seg.winner ?? 0 }); }}>
                    {FINISHES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label>Title
                  <select value={seg.titleId ?? ''} onChange={(e) => set({ titleId: e.target.value || undefined })}>
                    <option value="">Non-title</option>{titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <MatchFeud world={world} seg={seg} onMakeFeud={onMakeFeud} />
              </>
            ) : (
              <label className="grow">About
                <select value={seg.feudId ?? ''} onChange={(e) => set({ feudId: e.target.value || undefined })}>
                  <option value="">No feud (general promo)</option>
                  {feuds.filter((f) => seg.participants.length === 0 || seg.participants.some((p) => f.sideA.includes(p) || f.sideB.includes(p)))
                    .map((f) => <option key={f.id} value={f.id}>{f.sideA.map(name).join(' & ')} vs {f.sideB.map(name).join(' & ')}</option>)}
                </select>
              </label>
            )}
          </div>
          {seg.kind !== 'match' && <p className="small muted">{seg.kind === 'promo' ? 'Promos lean on mic skills.' : 'Angles lean on acting.'} Tied to a feud, they build its heat.</p>}

          <div className="dialog-estimate">
            <span className="muted small">Expected rating</span>
            {est && !empty ? <><Score value={est.rating} />{seg.kind === 'match' && <Stars rating={est.rating} />}<span className="small muted">likely {Math.round(est.low)} to {Math.round(est.high)}</span></> : <span className="muted">–</span>}
          </div>
          {est?.notes.map((n) => <div key={n} className="small muted">• {n}</div>)}
          {!empty && issues.map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{issueMark(x.level)} {x.text}</div>)}

          <div className="dialog-foot">
            <button className="pill ghost" onClick={onCancel}>Cancel</button>
            <button className="pill primary" disabled={empty} title={empty ? 'Add at least one wrestler' : ''} onClick={() => onSave({ seg, index: draft.index })}>
              {isNew ? `Add ${noun} to the card` : 'Save changes'}
            </button>
          </div>
        </div>

        <div className="dialog-roster">
          <div className="row">
            <input placeholder="Search the roster" aria-label="Search the roster" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="segmented" role="radiogroup" aria-label="Filter">
            {(['all', 'male', 'female'] as const).map((f) => (
              <button key={f} role="radio" aria-checked={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : f === 'male' ? 'Men' : 'Women'}</button>
            ))}
          </div>
          <ul className="pick-list">
            {visible.map((w) => {
              const hurt = w.injuredUntil !== undefined && w.injuredUntil >= ev.day;
              const champ = titles.some((t) => t.holderIds.includes(w.id));
              const state = here.has(w.id) ? 'in' : elsewhere.has(w.id) ? 'booked' : '';
              return (
                <li key={w.id}>
                  <button className={`pick-row ${state}`} disabled={hurt} draggable={!hurt}
                    onDragStart={(d) => d.dataTransfer.setData('text/wrestler', w.id)}
                    onClick={() => (here.has(w.id) ? remove(w.id) : add(w.id))}
                    aria-pressed={here.has(w.id)}>
                    <Avatar w={w} size={32} />
                    <span className="pick-name">
                      <span><span className={`side-dot side-bg-${w.alignment}`} />{w.name}{champ && <span className="gold"> ★</span>}</span>
                      <span className="small muted">{hurt ? 'Injured' : state === 'booked' ? 'Already on the card' : state === 'in' ? 'In this ' + (seg.kind === 'match' ? 'match' : 'segment') : `${w.alignment}, ${Math.round(w.condition)}% condition`}</span>
                    </span>
                    <span className="pick-stats">
                      <span title="In-ring"><Score value={inRingRating(w.attrs)} /></span>
                      <span title="Mic"><Score value={promoRating(w.attrs)} /></span>
                      <span title="Popularity here"><Score value={popularityIn(w, ev.region)} /></span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="small muted">Ring, mic and popularity. Click to add to the selected side, or drag onto any side.</p>
        </div>
      </div>
    </dialog>
  );
}

function Chip({ w, remove }: { w?: Wrestler; remove: () => void }) {
  if (!w) return null;
  return (
    <span className="chip">
      <Avatar w={w} size={22} />{w.name}
      <button onClick={(e) => { e.stopPropagation(); remove(); }} aria-label={`Remove ${w.name}`}>×</button>
    </span>
  );
}

function MatchFeud({ world, seg, onMakeFeud }: { world: World; seg: MatchSegment; onMakeFeud: (a: string[], b: string[], titleId?: string) => void }) {
  const ready = seg.sides.length >= 2 && seg.sides.every((s) => s.length);
  if (!ready) return null;
  const feud = findFeud(world, seg.sides[0], seg.sides.slice(1).flat());
  return feud
    ? <span className="small muted">Feud heat {Math.round(feud.heat)}</span>
    : <button className="pill ghost" onClick={() => onMakeFeud(seg.sides[0], seg.sides.slice(1).flat(), seg.titleId)}>Make it a feud</button>;
}
