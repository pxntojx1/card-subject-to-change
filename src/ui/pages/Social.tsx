import { useState } from 'react';
import type { GameCtx } from '../App';
import type { Post } from '../../engine';
import { PostCard } from '../PostCard';

type Filter = 'all' | 'us' | 'positive' | 'negative' | 'wrestlers' | 'insiders';

const FILTERS: [Filter, string][] = [
  ['all', 'Everything'], ['us', 'About us'], ['positive', 'Positive'], ['negative', 'Negative'],
  ['wrestlers', 'Wrestlers'], ['insiders', 'Insiders'],
];

export function SocialPage({ world, go }: GameCtx) {
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(60);
  const me = world.playerPromotionId;
  const keep = (p: Post) =>
    filter === 'all' ? true
      : filter === 'us' ? p.promotionId === me
        : filter === 'positive' ? p.mood === 'positive' || p.mood === 'hype'
          : filter === 'negative' ? p.mood === 'negative'
            : filter === 'wrestlers' ? p.author.kind === 'wrestler'
              : p.author.kind === 'insider';
  const all = [...(world.feed ?? [])].reverse().filter(keep);
  const ours = (world.feed ?? []).filter((p) => p.promotionId === me && world.day - p.day <= 7);
  const pos = ours.filter((p) => p.mood === 'positive' || p.mood === 'hype').length;
  const neg = ours.filter((p) => p.mood === 'negative').length;

  return (
    <div className="social">
      <div className="social-main">
        <div className="segmented social-filters" role="radiogroup" aria-label="Filter posts">
          {FILTERS.map(([k, label]) => (
            <button key={k} role="radio" aria-checked={filter === k} className={filter === k ? 'on' : ''} onClick={() => { setFilter(k); setLimit(60); }}>{label}</button>
          ))}
        </div>
        {all.length === 0 && <p className="muted">Nobody is talking yet. Run a show and the timeline will fill up.</p>}
        <div className="feed">
          {all.slice(0, limit).map((p) => <PostCard key={p.id} world={world} post={p} onOpenEvent={(id) => go({ name: 'event', id })} onOpenWrestler={(wid) => go({ name: 'wrestler', id: wid })} />)}
        </div>
        {all.length > limit && <button className="pill" onClick={() => setLimit((l) => l + 60)}>Show older posts</button>}
      </div>
      <aside className="card-panel social-side">
        <h3>Last 7 days about you</h3>
        <dl className="facts">
          <div><dt>Posts</dt><dd>{ours.length}</dd></div>
          <div><dt>Positive</dt><dd className="pos">{pos}</dd></div>
          <div><dt>Negative</dt><dd className="neg">{neg}</dd></div>
        </dl>
        <p className="small muted">Fans react to every show: great matches, bad finishes, upsets, new champions and injuries. Rivals in a feud trade shots online between shows.</p>
      </aside>
    </div>
  );
}
