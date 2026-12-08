import type { CSSProperties } from 'react';
import { type Post, type World, formatDate, hashString } from '../engine';
import { Avatar, Icon, ShowTile } from './art';

const FAN_COLORS = ['#8e6cff', '#4fc3c7', '#f2b84b', '#ff6b57', '#6fdc9a', '#e0446a', '#7cc4ff'];

function compact(n: number): string {
  return n >= 10000 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

function AuthorPic({ world, post }: { world: World; post: Post }) {
  const a = post.author;
  if (a.kind === 'wrestler' && a.wrestlerId && world.wrestlers[a.wrestlerId]) return <Avatar w={world.wrestlers[a.wrestlerId]} size={42} />;
  if (a.kind === 'promotion' && a.promotionId) {
    const p = world.promotions[a.promotionId];
    return <ShowTile abbr={p.abbr} kind="special" size={42} />;
  }
  if (a.kind === 'insider') return <span className="post-pic insider" aria-hidden="true"><Icon name="mic" size={20} /></span>;
  const color = FAN_COLORS[hashString(a.handle) % FAN_COLORS.length];
  return <span className="post-pic" style={{ background: color } as CSSProperties} aria-hidden="true">{a.name.charAt(0)}</span>;
}

const KIND_LABEL: Record<Post['author']['kind'], string | undefined> = { wrestler: 'Wrestler', insider: 'Insider', promotion: 'Official', fan: undefined };

export function PostCard({ world, post, onOpenEvent, style }: { world: World; post: Post; onOpenEvent?: (id: string) => void; style?: CSSProperties }) {
  const ev = post.eventId ? world.events[post.eventId] : undefined;
  const label = KIND_LABEL[post.author.kind];
  return (
    <article className={`post mood-${post.mood}`} style={style}>
      <AuthorPic world={world} post={post} />
      <div className="post-body">
        <header className="post-head">
          <strong>{post.author.name}</strong>
          {label && <span className={`post-badge ${post.author.kind}`}>{label}</span>}
          <span className="small muted">{post.author.handle}</span>
          <span className="spacer" />
          <span className="small muted">{formatDate(world.startDate, post.day, false)}</span>
        </header>
        <p className="post-text">{post.text}</p>
        <footer className="post-foot small muted">
          <span title="Likes"><Icon name="heart" size={15} /> {compact(post.likes)}</span>
          <span title="Reposts"><Icon name="repost" size={15} /> {compact(post.reposts)}</span>
          {ev && onOpenEvent && ev.result && <button className="linkish" onClick={() => onOpenEvent(ev.id)}>{ev.name}</button>}
        </footer>
      </div>
    </article>
  );
}
