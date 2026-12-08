import { type Post, type World, formatDate } from '../engine';

/** The day's chatter worth flashing: no play-by-play, one post about us and one about anyone else if possible. */
export function dayPosts(world: World, day: number): Post[] {
  const today = (world.feed ?? []).filter((p) => p.day === day && !p.segmentId && p.author.kind !== 'promotion');
  const ours = today.filter((p) => p.promotionId === world.playerPromotionId);
  const others = today.filter((p) => p.promotionId !== world.playerPromotionId);
  return [ours[ours.length - 1], others[others.length - 1]].filter(Boolean).concat(today).filter((p, i, a) => a.indexOf(p) === i).slice(0, 2);
}

/** A short card under the Advance button: the new date and a post or two, then it fades away. */
export function DayTicker({ world, day, posts, onDone, onOpen }: { world: World; day: number; posts: Post[]; onDone: () => void; onOpen: () => void }) {
  return (
    <button className="day-ticker" onClick={onOpen} onAnimationEnd={(e) => e.target === e.currentTarget && (e.animationName === 'ticker-out' || e.animationName === 'ticker-fade') && onDone()}
      aria-label={`New day: ${formatDate(world.startDate, day)}. Open the social feed`}>
      <span className="day-ticker-date">{formatDate(world.startDate, day)}</span>
      {posts.map((p, i) => (
        <span key={p.id} className="day-ticker-post" style={{ animationDelay: `${120 + i * 70}ms` }}>
          <strong>{p.author.name}</strong> <span className="muted">{p.author.handle}</span>
          <span className="day-ticker-text">{p.text}</span>
        </span>
      ))}
    </button>
  );
}
