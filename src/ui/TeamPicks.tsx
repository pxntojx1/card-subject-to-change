import type { World } from '../engine';
import { teamForSide, teamsIn, teamwork } from '../engine';
import { Icon } from './art';

/** Under a side on the select screen: the team it is, and how well they work together. */
export function SideTeam({ world, ids }: { world: World; ids: string[] }) {
  const t = teamForSide(world, ids);
  const bonus = teamwork(world, ids);
  return (
    <span className="ss-team small">
      {t ? <><strong className="ss-team-name">{t.kind === 'tag' ? t.name : `From ${t.name}`}</strong><span className="muted">Chemistry {Math.round(t.chemistry)}, <span className={bonus < 0 ? 'neg' : 'pos'}>{bonus > 0 ? '+' : ''}{bonus}</span> to the rating</span></> : <span className="muted">Not a regular team, <span className="neg">{bonus}</span> to the rating</span>}
    </span>
  );
}

/** One-click teams for multi-person sides: fills the side being picked. */
export function TeamPicks({ world, perSide, groups, blocked, onPick }: {
  world: World; perSide: number; groups: string[][]; blocked: (ids: string[]) => boolean; onPick: (ids: string[]) => void;
}) {
  const teams = teamsIn(world, world.playerPromotionId)
    .filter((t) => t.memberIds.length >= perSide || t.kind === 'tag')
    .sort((a, b) => (a.kind === b.kind ? b.chemistry - a.chemistry : a.kind === 'tag' ? -1 : 1));
  if (!teams.length) return null;
  const idsOf = (t: (typeof teams)[number]) => (t.kind === 'tag' ? t.memberIds.slice(0, perSide) : [t.leaderId!, ...t.memberIds.filter((id) => id !== t.leaderId)].slice(0, perSide));
  const option = (t: (typeof teams)[number]) => {
    const ids = idsOf(t);
    const on = groups.some((g) => g.length === ids.length && ids.every((id) => g.includes(id)));
    return (
      <option key={t.id} value={t.id} disabled={!on && blocked(ids)}>
        {on && <Icon name="check" size={14} />}{t.name} ({ids.map((id) => world.wrestlers[id]?.name.split(' ').slice(-1)[0]).join(' & ')})
      </option>
    );
  };
  const tags = teams.filter((t) => t.kind === 'tag');
  const stables = teams.filter((t) => t.kind !== 'tag');
  return (
    <div className="ss-teams">
      <select className="fsel team-select" aria-label="Add a team to the highlighted side" value=""
        onChange={(e) => { const t = teams.find((x) => x.id === e.target.value); if (t) onPick(idsOf(t)); }}>
        <option value="">Add a team to this side…</option>
        {tags.length > 0 && <optgroup label="Tag teams">{tags.map(option)}</optgroup>}
        {stables.length > 0 && <optgroup label="Factions">{stables.map(option)}</optgroup>}
      </select>
      <span className="small muted">{tags.length} tag teams{stables.length ? `, ${stables.length} factions` : ''}. A check marks teams already in the match.</span>
    </div>
  );
}

