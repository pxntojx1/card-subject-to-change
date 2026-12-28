import type { World } from '../engine';
import { REGION_TASTE, TASTE_KEYS, TASTE_LABELS, mixVerdict, recentProduct, regionName, tasteAt, tasteOf, tasteWord, wantedTalkShare } from '../engine';
import type { ScheduledEvent, Segment } from '../engine';
import { Panel } from './components';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** What a company's crowd wants from a show, and (for the player) what they've been getting. */
export function CrowdTastePanel({ world, pid }: { world: World; pid: string }) {
  const p = world.promotions[pid];
  const t = tasteOf(world, pid);
  const mine = pid === world.playerPromotionId;
  const seen = recentProduct(world, pid);
  const home = REGION_TASTE[p.homeRegion];
  return (
    <Panel title="What the crowd wants" actions={<span className="small muted">From the whole show</span>}>
      <ul className="taste-list">
        {TASTE_KEYS.map((k) => (
          <li key={k}>
            <span className="taste-name">{TASTE_LABELS[k].label}</span>
            <span className="taste-track" role="img" aria-label={`${TASTE_LABELS[k].label}: ${Math.round(t[k])} of 100${seen ? `, recent shows ${Math.round(seen[k])}` : ''}`}>
              <span className="taste-fill" style={{ width: `${t[k]}%` }} />
              {mine && seen && <span className="taste-seen" style={{ left: `${seen[k]}%` }} title={`Your recent shows: ${Math.round(seen[k])}`} />}
            </span>
            <span className="small taste-word">{tasteWord(t[k])}</span>
          </li>
        ))}
      </ul>
      <p className="small muted">{`They want about ${pct(wantedTalkShare(t))} of a TV show spent on talking and angles, and ${pct(wantedTalkShare(t, true))} of a special.`} Matches, promos and hardcore stipulations that suit this taste rate higher; ones that don't, rate lower.</p>
      {mine && seen && <p className="small muted">The marks show your last eight weeks. Crowds slowly come to want what you keep giving them.</p>}
      {home && Object.keys(home).length > 0 && <p className="small muted">Crowds in {regionName(p.homeRegion)} shape this taste; on tour, each region's fans bring their own.</p>}
    </Panel>
  );
}

/** One line for the booking screen: does this card's mix suit tonight's crowd? */
export function MixHint({ world, ev, card }: { world: World; ev: ScheduledEvent; card: Segment[] }) {
  const aired = card.filter((s) => !(s.kind === 'match' && s.dark));
  if (aired.length < 3) return null;
  const v = mixVerdict(tasteAt(world, ev), aired, ev.kind === 'special');
  return (
    <div className={`small ${v.bonus < 0 ? 'warn' : 'muted'}`} title="Share of segment time spent talking, against what this crowd wants">
      Talking {pct(v.share)}, crowd wants ~{pct(v.wanted)}
    </div>
  );
}
