import { SegmentLabel } from './EventPage';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameCtx } from '../App';
import { STAKES, TALK_STYLES, matchLabel, formatDate, sideName, participantsOf, starsLabel, postsForSegment, postsAfterShow, styleOf, talkSides, type Segment } from '../../engine';
import { Avatar } from '../art';
import { CountScore, Score } from '../components';
import { celebrate, useVersusEntrance } from '../motion';
import { PostCard } from '../PostCard';

const FINISH_TEXT: Record<string, string> = {
  clean: 'clean', cheating: 'by cheating', interference: 'after interference', dq: 'by disqualification',
  countout: 'by count-out', squash: 'in a squash', no_contest: 'no contest', draw: 'draw',
};

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Plays a finished show back one segment at a time. The show is already
 * simulated; this only controls what the player has seen so far.
 */
export function LiveShow({ world, go, id }: GameCtx & { id: string }) {
  const ev = world.events[id];
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [after, setAfter] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  useVersusEntrance(stageRef, `${idx}:${after}`);
  // The winner's corner lifts when the result comes in.
  useEffect(() => { if (revealed) celebrate(stageRef.current?.querySelector('.live-side.won') ?? null); }, [revealed, idx]);
  const card = ev?.card ?? [];
  const res = ev?.result;

  // Each segment "plays" briefly before its result comes in.
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), reducedMotion() ? 300 : 1500);
    return () => clearTimeout(t);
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
  const twoSided = seg.kind !== 'match' && Boolean(TALK_STYLES[styleOf(seg)].twoSided) && talkSides(seg)[1].length > 0;
  const groups = seg.kind === 'match' ? seg.sides : twoSided ? talkSides(seg) : [seg.participants];
  const posts = revealed ? postsForSegment(world, seg.id) : [];
  // Matches have a winner. Segments don't: in a sneak attack the victims are marked instead.
  const winner = seg.kind === 'match' ? (seg.winner !== null ? seg.winner : -1) : -1;
  const attacked = seg.kind !== 'match' && twoSided && styleOf(seg) === 'attack' ? 1 : -1;
  const special = sr.notes.filter((n) => n.startsWith('NEW CHAMPION') || n.includes('injured') || n.includes('instant classic')
    || n.startsWith('Match made') || n.startsWith('A new rivalry') || n.startsWith('It broke down')
    || n.startsWith('FEUD OVER') || n.startsWith('The blowoff') || n.startsWith('The feud'));
  const good = (n: string) => n.startsWith('NEW') || n.startsWith('Match made') || n.startsWith('A new rivalry') || n.startsWith('FEUD OVER') || n.startsWith('The blowoff delivered');

  return (
    <div className="live">
      <div className="live-head">
        <div>
          <span className="live-dot" aria-hidden="true" /> <span className="small">Live</span>
          <h2>{ev.name}</h2>
          <div className="muted small">{formatDate(world.startDate, ev.day)}</div>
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

          <div className="live-sides">
            {groups.map((g, gi) => (
              <div key={gi} className="live-side-wrap">
                {gi > 0 && <span className="ss-vs" aria-hidden="true">{seg.kind === 'match' || twoSided ? 'VS' : '&'}</span>}
                <div className={`live-side ${revealed && winner === gi ? 'won' : ''} ${revealed && winner >= 0 && winner !== gi ? 'lost' : ''} ${revealed && attacked === gi ? 'hit' : ''}`}>
                  {g.map((wid) => world.wrestlers[wid]).filter(Boolean).map((w) => (
                    <div key={w.id} className="ss-fighter">
                      <span className="live-av"><Avatar w={w} size={g.length > 2 ? 64 : 96} shape="portrait" />{revealed && attacked === gi && <span className="live-hit" aria-label="Attacked" />}</span>
                      <span className="ss-banner">{w.name}</span>
                      {revealed && sr.popularityChanges[w.id] !== undefined && (
                        <span className={`small ${sr.popularityChanges[w.id] > 0 ? 'pos' : sr.popularityChanges[w.id] < 0 ? 'neg' : 'muted'}`}>
                          {Math.abs(sr.popularityChanges[w.id]) < 0.05 ? 'No change in popularity' : `${sr.popularityChanges[w.id] > 0 ? '+' : ''}${sr.popularityChanges[w.id].toFixed(1)} popularity`}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {!revealed ? (
            <div className="live-wait" role="status">
              <span className="live-bar" aria-hidden="true"><span /></span>
              <span className="muted">{seg.kind === 'match' ? 'The match is under way…' : 'The segment is on…'}</span>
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
                <div className="live-story">{sr.story.map((line, i) => <p key={i} style={{ '--i': i } as CSSProperties}>{line}</p>)}</div>
              )}
              <div className="live-rating">{seg.kind === 'match' && <span className="live-stars">{starsLabel(sr.rating)}</span>}<CountScore value={sr.rating} /></div>
              {special.map((n) => <p key={n} className={good(n) ? 'gold live-note' : 'neg live-note'}>{n}</p>)}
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
          {revealed && posts.length === 0 && <p className="small muted">Quiet on the timeline for this one.</p>}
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

function kindText(seg: Segment) {
  return seg.kind === 'match' ? matchLabel(seg) + (seg.stakes ? `, ${STAKES[seg.stakes].label.toLowerCase()}` : '') + (seg.dark ? ', dark match' : '') : TALK_STYLES[styleOf(seg)].label;
}

function headline(world: GameCtx['world'], seg: Segment) {
  return seg.kind === 'match'
    ? seg.sides.map((s) => sideName(world, s)).join(' vs ')
    : TALK_STYLES[styleOf(seg)].twoSided && talkSides(seg)[1].length
      ? talkSides(seg).map((ids) => ids.map((x) => world.wrestlers[x]?.name).join(', ')).join(' vs ')
      : participantsOf(seg).map((x) => world.wrestlers[x]?.name).join(', ');
}

/** The show is off the air: the verdict and what everyone is saying. */
function AfterShow({ world, go, id, label }: Pick<GameCtx, 'world' | 'go'> & { id: string; label: (i: number) => string }) {
  const ev = world.events[id];
  const res = ev.result!;
  const card = ev.card ?? [];
  const posts = postsAfterShow(world, id);
  return (
    <div className="live after">
      <div className="live-head">
        <div>
          <span className="small muted">Final</span>
          <h2>{ev.name}</h2>
          <div className="muted small">{formatDate(world.startDate, ev.day)}</div>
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
          <p className="small muted">{res.attendance.toLocaleString('en-US')} in attendance{res.viewers ? `, ${Math.round(res.viewers / 1000)}K watching on TV` : ''}.</p>
          <div className="live-actions">
            <button className="pill primary" onClick={() => go({ name: 'event', id })}>See the full report</button>
            <button className="pill ghost" onClick={() => go({ name: 'social' })}>Open the feed</button>
          </div>
        </section>
        <aside className="live-feed">
          <h3>After the show</h3>
          {posts.length === 0 && <p className="small muted">The timeline is quiet tonight.</p>}
          <div className="feed">
            {posts.map((p, i) => <PostCard key={p.id} world={world} post={p} onOpenWrestler={(wid) => go({ name: 'wrestler', id: wid })} style={{ '--i': i } as CSSProperties} />)}
          </div>
        </aside>
      </div>
    </div>
  );
}
