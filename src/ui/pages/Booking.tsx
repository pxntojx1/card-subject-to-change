import { useMemo, useState, type DragEvent } from 'react';
import { Avatar } from '../art';
import type { GameCtx } from '../App';
import {
  type Finish, type MatchSegment, type MatchType, type Segment, type TalkSegment, type Wrestler,
  MATCH_TYPES, Rng, activeFeuds, autoBook, cardIssues, contractForTemplate, endFeud, estimateCard, findFeud,
  formatDate, inRingRating, newMatch, newTalk, participantsOf, popularityIn, promoRating, retypeMatch, startFeud,
} from '../../engine';
import { Bar, Panel, Score, Stars } from '../components';

const FINISHES: [Finish, string][] = [
  ['clean', 'Clean pin / submission'], ['cheating', 'Cheating'], ['interference', 'Interference'],
  ['dq', 'Disqualification'], ['countout', 'Count-out'], ['squash', 'Squash'], ['no_contest', 'No contest'],
];

type Slot = { segId: string; side: number } | null;

export function BookingPage({ world, refresh, go, id, onRun }: GameCtx & { id: string; onRun: (id: string) => void }) {
  const ev = world.events[id];
  const me = world.promotions[world.playerPromotionId];
  const [slot, setSlot] = useState<Slot>(null);
  const [filter, setFilter] = useState<'all' | 'male' | 'female'>('all');
  const [query, setQuery] = useState('');
  const [feudA, setFeudA] = useState('');
  const [feudB, setFeudB] = useState('');
  const [feudTitle, setFeudTitle] = useState('');
  const card: Segment[] = ev?.card ?? [];

  const est = useMemo(() => estimateCard(world, ev, card), [world, ev, card, world.nextId]);
  const issues = useMemo(() => cardIssues(world, ev, card), [world, ev, card, world.nextId]);

  if (!ev) return <p className="muted">Show not found.</p>;
  if (ev.result) return <p className="muted">This show already happened. <button onClick={() => go({ name: 'event', id })}>See the report</button></p>;

  const update = (fn: (c: Segment[]) => Segment[]) => { ev.card = fn(structuredClone(card)); refresh(); };
  const updateSeg = (segId: string, fn: (s: Segment) => Segment) => update((c) => c.map((s) => (s.id === segId ? fn(s) : s)));
  const roster = Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === me.id);
  const onCard = new Set(card.flatMap(participantsOf));
  const titles = Object.values(world.titles).filter((t) => t.promotionId === me.id);
  const feuds = activeFeuds(world, me.id);
  const tv = contractForTemplate(world, ev.templateId);
  const isToday = ev.day === world.day;
  const errors = issues.filter((i) => i.level === 'error');
  const name = (wid: string) => world.wrestlers[wid]?.name ?? '?';

  const addTo = (segId: string, side: number, wid: string) => updateSeg(segId, (s) => {
    if (s.kind === 'match') {
      const sides = s.sides.map((x) => x.filter((y) => y !== wid));
      sides[side] = [...sides[side], wid];
      return { ...s, sides };
    }
    return s.participants.includes(wid) ? s : { ...s, participants: [...s.participants, wid] };
  });
  const removeFrom = (segId: string, wid: string) => updateSeg(segId, (s) => s.kind === 'match'
    ? { ...s, sides: s.sides.map((x) => x.filter((y) => y !== wid)) }
    : { ...s, participants: s.participants.filter((y) => y !== wid) });
  const move = (from: number, to: number) => update((c) => { const [x] = c.splice(from, 1); c.splice(to, 0, x); return c; });

  const onDropWrestler = (e: DragEvent, segId: string, side: number) => {
    const wid = e.dataTransfer.getData('text/wrestler');
    if (wid) { e.preventDefault(); e.stopPropagation(); addTo(segId, side, wid); }
  };
  const clickWrestler = (w: Wrestler) => { if (slot) addTo(slot.segId, slot.side, w.id); };

  const visible = roster
    .filter((w) => (filter === 'all' || w.gender === filter) && w.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => popularityIn(b, ev.region) - popularityIn(a, ev.region));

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
          {card.length === 0 && <div className="panel muted">Empty card. Add segments below, or let the assistant book it and adjust.</div>}
          {card.map((seg, i) => {
            const e = est.segments[i];
            const segIssues = issues.filter((x) => x.segmentId === seg.id);
            return (
              <div key={seg.id} className={`seg panel ${i === card.length - 1 ? 'main-event' : ''}`}
                draggable onDragStart={(d) => d.dataTransfer.setData('text/segment', String(i))}
                onDragOver={(d) => d.preventDefault()}
                onDrop={(d) => { const from = d.dataTransfer.getData('text/segment'); if (from !== '') { d.preventDefault(); move(Number(from), i); } }}>
                <div className="seg-head">
                  <span className="grip" title="Drag to reorder">⋮⋮</span>
                  <span className="seg-no">{i === card.length - 1 ? 'Main event' : i === 0 ? 'Opener' : `Segment ${i + 1}`}</span>
                  {seg.kind === 'match' ? (
                    <select value={seg.matchType} onChange={(x) => updateSeg(seg.id, (s) => retypeMatch(s as MatchSegment, x.target.value as MatchType))}>
                      {Object.entries(MATCH_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  ) : <span className="kind">{seg.kind.toUpperCase()}</span>}
                  <label className="mins">
                    <input type="number" min={1} max={60} value={seg.minutes} onChange={(x) => updateSeg(seg.id, (s) => ({ ...s, minutes: Math.max(1, Math.min(60, Number(x.target.value) || 1)) }))} /> min
                  </label>
                  <span className="spacer" />
                  {e && <span className="seg-est" title={`Likely range ${Math.round(e.low)}–${Math.round(e.high)} (hidden chemistry not included)`}><Score value={e.rating} /> {seg.kind === 'match' && <Stars rating={e.rating} />}</span>}
                  <button className="icon" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move up">↑</button>
                  <button className="icon" disabled={i === card.length - 1} onClick={() => move(i, i + 1)} aria-label="Move down">↓</button>
                  <button className="icon" onClick={() => update((c) => c.filter((s) => s.id !== seg.id))} aria-label="Remove segment">✕</button>
                </div>

                {seg.kind === 'match'
                  ? <MatchEditor seg={seg} slot={slot} setSlot={setSlot} name={name} onDrop={onDropWrestler} remove={(wid) => removeFrom(seg.id, wid)}
                      set={(patch) => updateSeg(seg.id, (s) => ({ ...s, ...patch }) as Segment)} titles={titles}
                      feud={findFeud(world, seg.sides[0] ?? [], seg.sides.slice(1).flat())}
                      makeFeud={() => { startFeud(world, me.id, seg.sides[0], seg.sides.slice(1).flat(), seg.titleId); refresh(); }} />
                  : <TalkEditor seg={seg} slot={slot} setSlot={setSlot} name={name} onDrop={onDropWrestler} remove={(wid) => removeFrom(seg.id, wid)}
                      set={(patch) => updateSeg(seg.id, (s) => ({ ...s, ...patch }) as Segment)} feuds={feuds} />}

                {e?.notes.map((n) => <div key={n} className="small muted">• {n}</div>)}
                {segIssues.map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{x.level === 'error' ? '✕' : '!'} {x.text}</div>)}
              </div>
            );
          })}
          <div className="row">
            <button onClick={() => update((c) => [...c, newMatch(world)])}>Add match</button>
            <button onClick={() => update((c) => [...c, newTalk(world, 'promo')])}>Add promo</button>
            <button onClick={() => update((c) => [...c, newTalk(world, 'angle')])}>Add angle</button>
          </div>
          {issues.filter((x) => !x.segmentId).map((x) => <div key={x.text} className={`small ${x.level === 'error' ? 'neg' : 'warn'}`}>{x.level === 'error' ? '✕' : '!'} {x.text}</div>)}
          {est.show?.notes.map((n) => <div key={n} className="small warn">! {n}</div>)}
        </section>

        <aside>
          <Panel title="Roster">
            <p className="small muted">{slot ? 'Click a name to add it to the highlighted slot, or drag it onto any slot.' : 'Drag a name onto a slot, or click a slot first and then click names.'}</p>
            <div className="row">
              <input placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
              {(['all', 'male', 'female'] as const).map((f) => <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : f === 'male' ? 'Men' : 'Women'}</button>)}
            </div>
            <table className="pick">
              <thead><tr><th>Name</th><th title="In-ring">RING</th><th title="Promo">MIC</th><th title="Popularity here">POP</th><th title="Condition">CND</th></tr></thead>
              <tbody>
                {visible.map((w) => {
                  const hurt = w.injuredUntil !== undefined && w.injuredUntil >= ev.day;
                  return (
                    <tr key={w.id} className={`${hurt ? 'hurt' : 'link'} ${onCard.has(w.id) ? 'booked' : ''}`} draggable={!hurt}
                      onDragStart={(d) => d.dataTransfer.setData('text/wrestler', w.id)} onClick={() => !hurt && clickWrestler(w)}>
                      <td><span className="who tight"><Avatar w={w} size={24} /><span title={w.alignment}><span className={`side-dot side-bg-${w.alignment}`} />{w.name}{titles.some((t) => t.holderIds.includes(w.id)) && <span className="gold"> ★</span>}{hurt && <span className="neg small"> injured</span>}</span></span></td>
                      <td><Score value={inRingRating(w.attrs)} /></td>
                      <td><Score value={promoRating(w.attrs)} /></td>
                      <td><Score value={popularityIn(w, ev.region)} /></td>
                      <td className={`small ${w.condition < 50 ? 'neg' : ''}`}>{Math.round(w.condition)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>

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
    </div>
  );
}

interface EditorProps<S> {
  seg: S;
  slot: Slot;
  setSlot: (s: Slot) => void;
  name: (id: string) => string;
  onDrop: (e: DragEvent, segId: string, side: number) => void;
  remove: (wid: string) => void;
  set: (patch: Partial<S>) => void;
}

function Chips({ ids, name, remove }: { ids: string[]; name: (id: string) => string; remove: (id: string) => void }) {
  return <>{ids.map((wid) => <span key={wid} className="chip">{name(wid)}<button onClick={(e) => { e.stopPropagation(); remove(wid); }} aria-label={`Remove ${name(wid)}`}>×</button></span>)}</>;
}

function MatchEditor({ seg, slot, setSlot, name, onDrop, remove, set, titles, feud, makeFeud }: EditorProps<MatchSegment> & {
  titles: { id: string; name: string; holderIds: string[] }[]; feud?: { heat: number }; makeFeud: () => void;
}) {
  const ready = seg.sides.length >= 2 && seg.sides.every((s) => s.length);
  return (
    <>
      <div className="sides">
        {seg.sides.map((side, si) => (
          <div key={si} className="side-wrap">
            {si > 0 && <span className="vs">vs</span>}
            <div className={`side ${slot?.segId === seg.id && slot.side === si ? 'focus' : ''} ${seg.winner === si ? 'winner' : ''}`}
              onClick={() => setSlot({ segId: seg.id, side: si })} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, seg.id, si)}>
              {side.length ? <Chips ids={side} name={name} remove={remove} /> : <span className="muted small">Drop wrestler{MATCH_TYPES[seg.matchType].perSide > 1 ? 's' : ''} here</span>}
              <label className="win small" onClick={(e) => e.stopPropagation()}><input type="radio" checked={seg.winner === si} onChange={() => set({ winner: si })} /> wins</label>
            </div>
          </div>
        ))}
        {seg.matchType === 'battle_royal' && <button className="ghost small" onClick={() => set({ sides: [...seg.sides, []] })}>Add entrant</button>}
      </div>
      <div className="row small">
        <label>Finish <select value={seg.finish} onChange={(e) => { const finish = e.target.value as Finish; set({ finish, winner: finish === 'no_contest' ? null : seg.winner ?? 0 }); }}>
          {FINISHES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
        <label>Title <select value={seg.titleId ?? ''} onChange={(e) => set({ titleId: e.target.value || undefined })}>
          <option value="">Non-title</option>{titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        {ready && (feud ? <span className="muted">Feud heat {Math.round(feud.heat)}</span> : <button className="ghost small" onClick={makeFeud}>Make it a feud</button>)}
      </div>
    </>
  );
}

function TalkEditor({ seg, slot, setSlot, name, onDrop, remove, set, feuds }: EditorProps<TalkSegment> & {
  feuds: { id: string; sideA: string[]; sideB: string[] }[];
}) {
  const relevant = feuds.filter((f) => seg.participants.length === 0 || seg.participants.some((p) => f.sideA.includes(p) || f.sideB.includes(p)));
  return (
    <>
      <div className={`side talk ${slot?.segId === seg.id ? 'focus' : ''}`} onClick={() => setSlot({ segId: seg.id, side: 0 })}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, seg.id, 0)}>
        {seg.participants.length ? <Chips ids={seg.participants} name={name} remove={remove} /> : <span className="muted small">Drop who's talking here</span>}
      </div>
      <div className="row small">
        <label>About <select value={seg.feudId ?? ''} onChange={(e) => set({ feudId: e.target.value || undefined })}>
          <option value="">No feud (general promo)</option>
          {relevant.map((f) => <option key={f.id} value={f.id}>{f.sideA.map(name).join(' & ')} vs {f.sideB.map(name).join(' & ')}</option>)}
        </select></label>
        <span className="muted">{seg.kind === 'promo' ? 'Promos lean on mic skills.' : 'Angles lean on acting.'} Tied to a feud, they build its heat.</span>
      </div>
    </>
  );
}
