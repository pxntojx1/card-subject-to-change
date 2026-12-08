import { useState } from 'react';
import type { GameCtx } from '../App';
import { type Post, isSaved, nextPlayerShow, segmentFromIdea, toggleSavedPost } from '../../engine';
import { PostCard } from '../PostCard';

type Filter = 'all' | 'us' | 'ideas' | 'saved' | 'positive' | 'negative' | 'wrestlers' | 'insiders';

export function SocialPage({ world, go, refresh, talk }: GameCtx) {
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(60);
  const me = world.playerPromotionId;
  const savedCount = world.saved?.length ?? 0;
  const FILTERS: [Filter, string][] = [
    ['all', 'Everything'], ['us', 'About us'], ['ideas', 'Fan ideas'], ['saved', `Saved${savedCount ? ` (${savedCount})` : ''}`],
    ['positive', 'Positive'], ['negative', 'Negative'], ['wrestlers', 'Wrestlers'], ['insiders', 'Dirt sheets'],
  ];
  const keep = (p: Post) =>
    filter === 'all' ? true
      : filter === 'us' ? p.promotionId === me
        : filter === 'ideas' ? Boolean(p.idea)
          : filter === 'positive' ? p.mood === 'positive' || p.mood === 'hype'
            : filter === 'negative' ? p.mood === 'negative'
              : filter === 'wrestlers' ? p.author.kind === 'wrestler'
                : p.author.kind === 'insider';
  const all = filter === 'saved' ? [...(world.saved ?? [])].reverse() : [...(world.feed ?? [])].reverse().filter(keep);
  const ours = (world.feed ?? []).filter((p) => p.promotionId === me && world.day - p.day <= 7);
  const pos = ours.filter((p) => p.mood === 'positive' || p.mood === 'hype').length;
  const neg = ours.filter((p) => p.mood === 'negative').length;
  const empty = filter === 'saved'
    ? 'Nothing saved yet. Fans post dream matches and title picks: save the ones you like from "Fan ideas".'
    : filter === 'ideas' ? 'No fan ideas yet. They show up as the weeks go by.'
      : 'Nobody is talking yet. Run a show and the timeline will fill up.';

  return (
    <div className="social">
      <div className="social-main">
        <div className="segmented social-filters" role="radiogroup" aria-label="Filter posts">
          {FILTERS.map(([k, label]) => (
            <button key={k} role="radio" aria-checked={filter === k} className={filter === k ? 'on' : ''} onClick={() => { setFilter(k); setLimit(60); }}>{label}</button>
          ))}
        </div>
        {all.length === 0 && <p className="muted">{empty}</p>}
        <div className="feed">
          {all.slice(0, limit).map((p) => (
            <PostCard key={p.id} world={world} post={p}
              onOpenEvent={(id) => go({ name: 'event', id })} onOpenWrestler={(wid) => go({ name: 'wrestler', id: wid })}
              onTalk={(wid, post) => talk(wid, { kind: post.report!.kind, source: post.author.name, text: post.text })}
              saved={isSaved(world, p.id)} onToggleSave={(post) => { toggleSavedPost(world, post); refresh(); }}
              onBook={(post) => {
                const ev = nextPlayerShow(world);
                if (ev && post.idea) go({ name: 'booking', id: ev.id, fromIdea: { seg: segmentFromIdea(world, post.idea), postId: post.id } });
              }} />
          ))}
        </div>
        {all.length > limit && <button className="pill" onClick={() => setLimit((l) => l + 60)}>Show older posts</button>}
      </div>
      <aside className="card-panel social-side">
        <h3>Last 7 days about you</h3>
        <dl className="facts">
          <div><dt>Posts</dt><dd>{ours.length}</dd></div>
          <div><dt>Positive</dt><dd className="pos">{pos}</dd></div>
          <div><dt>Negative</dt><dd className="neg">{neg}</dd></div>
          <div><dt>Saved ideas</dt><dd>{savedCount}</dd></div>
        </dl>
        <p className="small muted">Fans react to every show and fantasy-book between them: save the dream matches and title picks you like. When a dirt sheet reports on one of your wrestlers, you can call them in for a talk.</p>
      </aside>
    </div>
  );
}
