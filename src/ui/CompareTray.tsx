import type { World } from '../engine';
import { Avatar } from './art';
import { setCompare, toggleCompare, useCompare } from './compare';

/** A small bar while wrestlers are picked for comparison. */
export function CompareTray({ world, onOpen }: { world: World; onOpen: () => void }) {
  const ids = useCompare().filter((id) => world.wrestlers[id]);
  if (!ids.length) return null;
  return (
    <aside className="compare-tray" aria-label="Wrestlers to compare">
      <div className="tray-faces">
        {ids.map((id) => (
          <button key={id} className="tray-face" title={`Remove ${world.wrestlers[id].name}`} aria-label={`Remove ${world.wrestlers[id].name}`} onClick={() => toggleCompare(id)}>
            <Avatar w={world.wrestlers[id]} size={32} />
          </button>
        ))}
      </div>
      <span className="small">{ids.length === 1 ? 'Pick one more to compare' : `${ids.length} to compare`}</span>
      <button className="pill primary small-pill" disabled={ids.length < 2} onClick={onOpen}>Compare</button>
      <button className="pill ghost small-pill" onClick={() => setCompare([])}>Clear</button>
    </aside>
  );
}
