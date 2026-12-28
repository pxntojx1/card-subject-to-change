import { SegmentLabel } from './EventPage';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameCtx } from '../App';
import { STAKES, TALK_STYLES, episodesAt, nightOf, tapingOf, resultOf, matchLabel, formatDate, formatViewers, sideName, participantsOf, starsLabel, postsForSegment, postsAfterShow, styleOf, castOf, type ScheduledEvent, type Segment } from '../../engine';
import { Avatar } from '../art';
import { CountScore, Score } from '../components';
import { celebrate, useVersusEntrance } from '../motion';
import { PostCard } from '../PostCard';
import { BeatArt, MatchArt } from '../BeatPanel';
import { Linked } from '../links';

const FINISH_TEXT: Record<string, string> = {
  clean: 'clean', cheating: 'by cheating', interference: 'after interference', dq: 'by disqualification',
  countout: 'by count-out', squash: 'in a squash', no_contest: 'no contest', draw: 'draw',
};

/** Time each panel of a segment gets before the next one comes in: long enough to read its line. */
const BEAT_MS = 1700;

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Plays a finished show back one segment at a time. The show is already
 * simulated; this only controls what the player has seen so far.
 */
export function LiveShow({ world, go, id }: GameCtx & { id: string }) {
  const ev = world.events[id];
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  // Everything plays panel by panel.
  const [shown, setShown] = useState(1);
  const [after, setAfter] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  useVersusEntrance(stageRef, `${idx}:${after}`);
  // The winner's corner lifts when the result comes in.
  useEffect(() => { if (revealed) celebrate(stageRef.current?.querySelector('.live-side.won') ?? null); }, [revealed, idx]);
  const card = ev?.card ?? [];
  const res = ev && resultOf(ev);

  // Each segment "plays" briefly before its result comes in.
  useEffect(() => {
    setRevealed(false);
    setShown(1);
    const n = (res?.segments[idx]?.beats ?? res?.segments[idx]?.match)?.length ?? 0;
    if (reducedMotion()) { const t = setTimeout(() => setRevealed(true), 300); return () => clearTimeout(t); }
    const ts = Array.from({ length: Math.max(0, n - 1) }, (_, i) => setTimeout(() => setShown(i + 2), (i + 1) * BEAT_MS));
    ts.push(setTimeout(() => setRevealed(true), n ? n * BEAT_MS : 1500));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  // On a phone the last segment's result was further down the page: the next one starts back at its top.
  useEffect(() => {
    const el = stageRef.current;
    if (idx > 0 && el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [idx]);

  // Space moves the show along: reveal the result, then on to the next segment, then the after-show.
  useEffect(() => {
    if (after) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (!revealed) setRevealed(true);
      else if (idx < card.length - 1) setIdx((i) => i + 1);
      else setAfter(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, idx, after, card.length]);

  if (!ev || !res) return <p className="muted">Show not found.</p>;

  if (after) return <AfterShow world={world} go={go} id={id} label={(i) => (i === card.length - 1 ? 'Main event' : i === 0 ? 'Opener' : `Segment ${i + 1}`)} />;

  const seg = card[idx];
  const sr = res.segments[idx];
  const last = idx === card.length - 1;
  const label = (i: number) => (i === card.length - 1 ? 'Main event' : i === 0 ? 'Opener' : `Segment ${i + 1}`);
  const cast = seg.kind === 'match' ? undefined : castOf(seg);
  const twoSided = Boolean(cast?.b.length);
  const groups = seg.kind === 'match' ? seg.sides : twoSided ? [cast!.a, cast!.b] : [seg.participants];
  const strip: Panel[] | undefined = seg.kind === 'match'
    ? sr.match?.map((b) => ({ key: b.beat, text: b.text, score: b.score, art: <MatchArt world={world} b={b} belt={Boolean(seg.titleId)} /> }))
    : seg.beats && sr.beats?.length ? sr.beats.map((b) => ({ key: b.beat, text: b.text, score: b.score, art: <BeatArt world={world} seg={seg} beat={b.beat} /> })) : undefined;
  const posts = revealed ? postsForSegment(world, seg.id) : [];
  const waits = Boolean(ev.taped);
  // Matches have a winner. Segments don't: in a sneak attack the victims are marked instead.
  const winner = seg.kind === 'match' ? (seg.winner !== null ? seg.winner : -1) : -1;
  const attacked = seg.kind !== 'match' && twoSided && styleOf(seg) === 'attack' ? 1 : -1;
  // The notes worth stopping for; the full report has the rest.
  const GOOD = ['NEW', 'FEUD OVER', 'The blowoff delivered', 'A new rivalry', 'Weeks of build', 'After weeks', 'It sold tickets'];
  const BAD = ['The feud ended', 'The blowoff', 'Feud heat -'];
  const good = (n: string) => GOOD.some((g) => n.startsWith(g)) || n.startsWith('Feud heat +') || n.startsWith('The attack after') || n.endsWith('You choose where it happens.') || n.includes('wants to answer') || n.includes('instant classic');
  const special = sr.notes.filter((n) => good(n) || BAD.some((x) => n.startsWith(x)) || n.includes('injured'));

  return (
    <div className="live">
      <div className="live-head">
        <div>
          <span className="live-dot" aria-hidden="true" /> <span className="small">{ev.tapedAt ? 'Recording' : 'Live'}</span>
          <h2>{ev.name}</h2>
          <div className="muted small"><WhenLine world={world} ev={ev} /></div>
        </div>
        <ol className="live-progress" aria-label="Running order">
          {card.map((s, i) => (
            <li key={s.id} className={i < idx || (i === idx && revealed) ? 'done' : i === idx ? 'now' : ''} title={label(i)} />
          ))}
        </ol>
        <button className="pill ghost" onClick={() => go({ name: 'event', id })}>Skip to the report</button>
      </div>

      <div className="live-grid">
        <section className="live-stage" key={seg.id} ref={stageRef}>
          <div className="live-label">
            <span className={idx === card.length - 1 ? 'gold' : 'muted'}>{label(idx)}</span>
            <span className="muted">{kindText(seg)}, {seg.minutes} min</span>
            {seg.kind === 'match' && seg.blowoff && <span className="gold">Blowoff</span>}
            {seg.kind === 'match' && seg.randomWinner && <span className="muted">Winner left to chance</span>}
            {seg.kind === 'match' && seg.titleId && <span className="gold">{world.titles[seg.titleId]?.name}</span>}
          </div>

          {strip && <LiveStrip beats={strip} shown={revealed ? strip.length : shown} />}
          {strip && revealed && (
            <ul className="live-pops">
              {[...new Set([...participantsOf(seg), ...(sr.after ? [...sr.after.by, ...sr.after.save] : [])])].slice(0, 10).map((wid) => world.wrestlers[wid]).filter(Boolean).map((w) => (
                <li key={w.id}><Avatar w={w} size={28} /><span className="ss-name">{w.name}</span><PopChange d={sr.popularityChanges[w.id]} /></li>
              ))}
            </ul>
          )}
          {!strip && <div className="live-sides">
            {groups.map((g, gi) => (
              <div key={gi} className="live-side-wrap">
                {gi > 0 && <span className="ss-vs" aria-hidden="true">{seg.kind === 'match' || twoSided ? 'VS' : '&'}</span>}
                <div className={`live-side ${revealed && winner === gi ? 'won' : ''} ${revealed && winner >= 0 && winner !== gi ? 'lost' : ''} ${revealed && attacked === gi ? 'hit' : ''}`}>
                  {g.map((wid) => world.wrestlers[wid]).filter(Boolean).map((w) => (
                    <div key={w.id} className="ss-fighter">
                      <span className="live-av"><Avatar w={w} size={g.length > 2 ? 64 : 96} shape="portrait" />{revealed && attacked === gi && <span className="live-hit" aria-label="Attacked" />}</span>
                      <span className="ss-banner">{w.name}</span>
                      {revealed && <PopChange d={sr.popularityChanges[w.id]} />}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>}

          {!revealed ? (
            <div className="live-wait" role="status">
              {!strip && <><span className="live-bar" aria-hidden="true"><span /></span>
              <span className="muted">{seg.kind === 'match' ? 'The match is under way…' : 'The segment is on…'}</span></>}
              <button className="linkish" onClick={() => setRevealed(true)}>Show the result</button>
            </div>
          ) : (
            <div className="live-result" role="status">
              {seg.kind === 'match' && (
                <p className="live-call">
                  {winner >= 0
                    ? <>{sideName(world, seg.sides[winner])} win{seg.sides[winner].length === 1 ? 's' : ''} {FINISH_TEXT[seg.finish] ?? ''}</>
                    : seg.finish === 'draw' ? 'Draw' : 'No winner'}
                </p>
              )}
              {sr.story && sr.story.length > 0 && (
                <div className="live-story">{sr.story.map((line, i) => <p key={i} style={{ '--i': i } as CSSProperties}><Linked text={line} /></p>)}</div>
              )}
              <div className="live-rating">{seg.kind === 'match' && <span className="live-stars">{starsLabel(sr.rating)}</span>}<CountScore value={sr.rating} /></div>
              {special.map((n) => <p key={n} className={`live-note ${n.startsWith('Feud heat') || n.startsWith('The attack after') ? (n.includes('eat +') ? 'pos' : 'neg') : good(n) ? 'gold' : 'neg'}`}><Linked text={n} /></p>)}
            </div>
          )}

          <div className="live-actions">
            {revealed && (last
              ? <>
                <button className="pill primary" onClick={() => setAfter(true)}>After the show</button>
                <button className="pill ghost" onClick={() => go({ name: 'event', id })}>See the full report</button>
              </>
              : <button className="pill primary" onClick={() => setIdx((i) => i + 1)}>Next: {label(idx + 1).toLowerCase()}</button>)}
          </div>
        </section>

        <aside className="live-feed">
          <h3>Reactions</h3>
          {!revealed && <p className="small muted">Reactions will roll in after the bell.</p>}
          {revealed && waits && <p className="small muted">{`The fans at home see this on ${formatDate(world.startDate, ev.day, false)}. That's when they'll talk about it.`}</p>}
          {revealed && !waits && posts.length === 0 && <p className="small muted">Quiet on the timeline for this one.</p>}
          <div className="feed">
            {posts.map((p, i) => <PostCard key={p.id} world={world} post={p} onOpenWrestler={(wid) => go({ name: 'wrestler', id: wid })} style={{ '--i': i } as CSSProperties} />)}
          </div>
          {idx > 0 && (
            <>
              <h3 className="live-so-far">So far</h3>
              <ul className="live-past">
                {card.slice(0, idx).map((s, i) => (
                  <li key={s.id}><span className="small muted">{label(i)}</span><span className="live-past-name">{headline(world, s)}</span>{s.kind === 'match' ? <span className="stars small">{starsLabel(res.segments[i].rating)}</span> : <Score value={res.segments[i].rating} />}</li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function PopChange({ d }: { d: number | undefined }) {
  if (d === undefined) return null;
  return (
    <span className={`small ${d > 0 ? 'pos' : d < 0 ? 'neg' : 'muted'}`}>
      {Math.abs(d) < 0.05 ? 'No change in popularity' : `${d > 0 ? '+' : ''}${d.toFixed(1)} popularity`}
    </span>
  );
}

/** How the building sounded, from a beat's score. */
const crowdSound = (score: number) => (score >= 82 ? 'Deafening' : score >= 68 ? 'Loud' : score >= 50 ? 'Into it' : score >= 35 ? 'Quiet' : 'Dead silence');

interface Panel { key: string; text: string; score: number; art: ReactNode }

/** A comic strip that fills in panel by panel, with the noise the crowd made. */
function LiveStrip({ beats, shown }: { beats: Panel[]; shown: number }) {
  return (
    <div className={`board-strip live-strip n-${beats.length}`}>
      {beats.map((b, i) => (
        <div key={b.key} className={`beat-panel col-${i + 1} ${i < shown ? 'in' : 'wait'}`} aria-hidden={i >= shown}>
          {i < shown && <>
            {b.art}
            <span className="beat-text">
              <span className="beat-line"><Linked text={b.text} /></span>
              <span className="beat-crowd">
                <span className="beat-noise" aria-hidden="true">{[20, 35, 50, 68, 82].map((t) => <i key={t} className={b.score >= t ? 'on' : ''} />)}</span>
                <span>{crowdSound(b.score)}</span>
              </span>
            </span>
          </>}
        </div>
      ))}
    </div>
  );
}

function kindText(seg: Segment) {
  return seg.kind === 'match' ? matchLabel(seg) + (seg.stakes ? `, ${STAKES[seg.stakes].label.toLowerCase()}` : '') + (seg.dark ? ', dark match' : '') : TALK_STYLES[styleOf(seg)].label;
}

function headline(world: GameCtx['world'], seg: Segment) {
  return seg.kind === 'match'
    ? seg.sides.map((s) => sideName(world, s)).join(' vs ')
    : castOf(seg).b.length
      ? [castOf(seg).a, castOf(seg).b].map((ids) => ids.map((x) => world.wrestlers[x]?.name).join(', ')).join(' vs ')
      : participantsOf(seg).map((x) => world.wrestlers[x]?.name).join(', ');
}

/** The date of a show, and the episode's place in the night when it's recorded with others. */
function WhenLine({ world, ev }: { world: GameCtx['world']; ev: ScheduledEvent }) {
  const taping = tapingOf(world, ev);
  if (!taping) return <>{formatDate(world.startDate, ev.day)}</>;
  const eps = episodesAt(world, taping);
  return <>{`Episode ${eps.findIndex((e) => e.id === ev.id) + 1} of ${eps.length} at ${taping.name}, ${formatDate(world.startDate, nightOf(ev), false)}. Airs ${formatDate(world.startDate, ev.day)}.`}</>;
}

/** The show is off the air: the verdict and what everyone is saying. */
function AfterShow({ world, go, id, label }: Pick<GameCtx, 'world' | 'go'> & { id: string; label: (i: number) => string }) {
  const ev = world.events[id];
  const res = resultOf(ev)!;
  const card = ev.card ?? [];
  const posts = postsAfterShow(world, id);
  const taping = tapingOf(world, ev);
  const eps = taping ? episodesAt(world, taping) : [];
  const next = eps[eps.findIndex((e) => e.id === id) + 1];
  return (
    <div className="live after">
      <div className="live-head">
        <div>
          <span className="small muted">{taping ? 'Recorded' : 'Final'}</span>
          <h2>{ev.name}</h2>
          <div className="muted small"><WhenLine world={world} ev={ev} /></div>
        </div>
      </div>
      <div className="live-grid">
        <section className="live-stage after-stage">
          <div className="after-score">
            <span className="live-stars">{starsLabel(res.rating)}</span>
            <Score value={res.rating} />
          </div>
          <ul className="live-past">
            {card.map((s, i) => (
              <li key={s.id}><span className="small muted">{label(i)}</span><span className="live-past-name"><SegmentLabel s={s} /></span>{s.kind === 'match' ? <span className="stars small">{starsLabel(res.segments[i].rating)}</span> : <Score value={res.segments[i].rating} />}</li>
            ))}
          </ul>
          <p className="small muted">{res.attendance.toLocaleString('en-US')} in attendance{res.viewers ? `, ${formatViewers(res.viewers)} watching on TV` : ''}.</p>
          <div className="live-actions">
            {taping ? <>
              {next && <button className="pill primary" onClick={() => go({ name: 'live', id: next.id })}>Next episode</button>}
              <button className={`pill ${next ? 'ghost' : 'primary'}`} onClick={() => go({ name: 'event', id: taping.id })}>Report of the night</button>
              <button className="pill ghost" onClick={() => go({ name: 'event', id })}>Report of this episode</button>
            </> : <>
              <button className="pill primary" onClick={() => go({ name: 'event', id })}>See the full report</button>
              <button className="pill ghost" onClick={() => go({ name: 'social' })}>Open the feed</button>
            </>}
          </div>
        </section>
        <aside className="live-feed">
          <h3>After the show</h3>
          {ev.taped && <p className="small muted">{`The fans at home see this on ${formatDate(world.startDate, ev.day, false)}. That's when they'll talk about it.`}</p>}
          {!ev.taped && posts.length === 0 && <p className="small muted">The timeline is quiet tonight.</p>}
          <div className="feed">
            {posts.map((p, i) => <PostCard key={p.id} world={world} post={p} onOpenWrestler={(wid) => go({ name: 'wrestler', id: wid })} style={{ '--i': i } as CSSProperties} />)}
          </div>
        </aside>
      </div>
    </div>
  );
}
