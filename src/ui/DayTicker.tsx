import { useEffect, useRef } from 'react';
import { type Post, type World, dateOf, formatDate } from '../engine';
import { PostCard } from './PostCard';

/** What people said on a day: one post about us, one about someone else, then anything left (up to three). */
export function dayPosts(world: World, day: number): Post[] {
  const mine = world.playerPromotionId;
  const today = (world.feed ?? []).filter((p) => p.day === day && p.author.kind !== 'promotion' && !(p.segmentId && p.promotionId === mine));
  const ours = today.filter((p) => p.promotionId === mine);
  const others = today.filter((p) => p.promotionId !== mine);
  return [ours[ours.length - 1], others[others.length - 1], ...today.slice().reverse()]
    .filter((p, i, a) => p && a.indexOf(p) === i)
    .slice(0, 3);
}

/** How the days go by: with their posts, with just the date, or without stopping. */
export type DayPace = 'posts' | 'date' | 'none';
const PACE = 'cstc-days';
export function dayPace(): DayPace {
  try {
    const v = localStorage.getItem(PACE);
    return v === 'date' || v === 'none' ? v : 'posts';
  } catch {
    return 'posts';
  }
}
export function setDayPace(p: DayPace) {
  try { localStorage.setItem(PACE, p); } catch { /* private mode: it stays as it was */ }
}

const INTRO = 700;
const MIN_TOTAL = 3000;
const OUT = 320;

/** Timings for the day card: each post gets its turn, the whole thing lasts at least three seconds. */
export function dayTimings(posts: number) {
  const each = posts ? Math.max(1100, (MIN_TOTAL - INTRO) / posts) : 0;
  const total = Math.max(MIN_TOTAL, INTRO + each * posts);
  return { each, total };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Full-screen pause between days: the app blurs, the new date appears, then the day's posts one by one. */
export function DayPassing({ world, day, posts, brief = false, onDone }: { world: World; day: number; posts: Post[]; brief?: boolean; onDone: () => void }) {
  const { each, total } = brief ? { each: 0, total: INTRO } : dayTimings(posts.length);
  const done = useRef(false);
  const finish = useRef(onDone);
  finish.current = onDone;
  const end = () => { if (!done.current) { done.current = true; finish.current(); } };

  useEffect(() => {
    const t = setTimeout(end, total + OUT);
    const key = (e: KeyboardEvent) => { if (['Escape', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); end(); } };
    window.addEventListener('keydown', key);
    return () => { clearTimeout(t); window.removeEventListener('keydown', key); };
  }, [total]);

  const date = dateOf(world.startDate, day);
  return (
    <div className="day-pass" role="dialog" aria-modal="true" aria-label={`A new day: ${formatDate(world.startDate, day)}`}
      onClick={end} style={{ animationDelay: `0ms, ${total}ms` }}>
      <div className="day-pass-date">
        <span className="day-pass-weekday">{WEEKDAYS[date.getUTCDay()]}</span>
        <span className="day-pass-full">{formatDate(world.startDate, day, false)}</span>
      </div>
      {!brief && <div className="day-pass-posts">
        {posts.map((p, i) => {
          const start = INTRO + i * each;
          const last = i === posts.length - 1;
          return (
            <div key={p.id} className={`day-pass-post ${last ? 'last' : ''}`}
              style={{ animationDelay: last ? `${start}ms` : `${start}ms, ${start + each - 260}ms` }}>
              <PostCard world={world} post={p} />
            </div>
          );
        })}
        {posts.length === 0 && <p className="day-pass-quiet">A quiet day in wrestling.</p>}
      </div>}
      {!brief && <span className="day-pass-skip">Click or press Space to skip</span>}
    </div>
  );
}
