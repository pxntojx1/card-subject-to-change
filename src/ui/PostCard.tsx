import type { CSSProperties, ReactNode } from 'react';
import { type Post, type World, formatDate, hashString, ideaBlocker, ideaBookedOn } from '../engine';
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

/** Wrestler names in the text become links to their profiles. Fans type in lowercase, so matching ignores case. */
function linkify(world: World, text: string, open: (id: string) => void): ReactNode[] {
  const lower = text.toLowerCase();
  const named = Object.values(world.wrestlers)
    .map((w) => ({ id: w.id, key: w.name.toLowerCase() }))
    .filter((w) => w.key.length > 2 && lower.includes(w.key))
    .sort((a, b) => b.key.length - a.key.length);
  if (!named.length) return [text];
  const out: ReactNode[] = [];
  let pos = 0;
  let key = 0;
  while (pos < text.length) {
    let hit: { at: number; w: (typeof named)[number] } | undefined;
    for (const w of named) {
      const at = lower.indexOf(w.key, pos);
      if (at >= 0 && (!hit || at < hit.at || (at === hit.at && w.key.length > hit.w.key.length))) hit = { at, w };
    }
    if (!hit) { out.push(text.slice(pos)); break; }
    if (hit.at > pos) out.push(text.slice(pos, hit.at));
    const id = hit.w.id;
    out.push(<button key={key++} className="linkish name-link" onClick={() => open(id)}>{text.slice(hit.at, hit.at + hit.w.key.length)}</button>);
    pos = hit.at + hit.w.key.length;
  }
  return out;
}

const BOOK_LABEL: Record<NonNullable<Post['idea']>['kind'], string> = { dream_match: 'Book this match', title: 'Book the title match', push: 'Give them a promo', turn: 'Book the turn' };

const IDEA_LABEL: Record<NonNullable<Post['idea']>['kind'], string> = { dream_match: 'Dream match', title: 'Title pick', push: 'Push', turn: 'Turn' };

export function PostCard({ world, post, onOpenEvent, onOpenWrestler, onTalk, saved, onToggleSave, onBook, style }: {
  world: World; post: Post; onOpenEvent?: (id: string) => void; onOpenWrestler?: (id: string) => void;
  /** Talk to someone named in a dirt-sheet report. */
  onTalk?: (wrestlerId: string, post: Post) => void;
  saved?: boolean; onToggleSave?: (post: Post) => void;
  /** Book a fan idea on the next show. */
  onBook?: (post: Post) => void; style?: CSSProperties;
}) {
  const blocker = post.idea && onBook ? ideaBlocker(world, post.idea) : undefined;
  const booked = ideaBookedOn(world, post);
  const ev = post.eventId ? world.events[post.eventId] : undefined;
  const label = KIND_LABEL[post.author.kind];
  const talkable = post.report && onTalk
    ? post.report.wrestlerIds.map((id) => world.wrestlers[id]).filter((w) => w && w.contract?.promotionId === world.playerPromotionId)
    : [];
  return (
    <article className={`post mood-${post.mood}`} style={style}>
      <AuthorPic world={world} post={post} />
      <div className="post-body">
        <header className="post-head">
          {post.author.wrestlerId && onOpenWrestler
            ? <button className="linkish author-link" onClick={() => onOpenWrestler(post.author.wrestlerId!)}>{post.author.name}</button>
            : <strong>{post.author.name}</strong>}
          {label && <span className={`post-badge ${post.author.kind}`}>{label}</span>}
          {post.idea && <span className="post-badge idea">{IDEA_LABEL[post.idea.kind]}</span>}
          <span className="small muted">{post.author.handle}</span>
          <span className="spacer" />
          <span className="small muted">{formatDate(world.startDate, post.day, false)}</span>
        </header>
        <p className="post-text">{onOpenWrestler ? linkify(world, post.text, onOpenWrestler) : post.text}</p>
        <footer className="post-foot small muted">
          <span title="Likes"><Icon name="heart" size={15} /> {compact(post.likes)}</span>
          <span title="Reposts"><Icon name="repost" size={15} /> {compact(post.reposts)}</span>
          {ev && onOpenEvent && ev.result && <button className="linkish" onClick={() => onOpenEvent(ev.id)}>{ev.name}</button>}
          {talkable.map((w) => <button key={w.id} className="linkish" onClick={() => onTalk!(w.id, post)}><Icon name="chat" size={15} /> Talk to {w.name}</button>)}
          {post.idea && onToggleSave && (
            <button className={`linkish save-btn ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={() => onToggleSave(post)}>
              <Icon name="bookmark" size={15} /> {saved ? 'Saved' : 'Save idea'}
            </button>
          )}
          {post.idea && onBook && (booked
            ? <span className="booked-note"><Icon name="calendar" size={15} /> Booked on {booked.name}</span>
            : <button className="linkish book-btn" disabled={Boolean(blocker)} title={blocker ?? 'Add this to your next show'} onClick={() => onBook(post)}>
                <Icon name="plus" size={15} /> {BOOK_LABEL[post.idea.kind]}
              </button>)}
        </footer>
      </div>
    </article>
  );
}
