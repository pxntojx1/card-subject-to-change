import type { CardPosition, World, Wrestler } from '../engine';
import { teamsOf } from '../engine';

export interface WrestlerFilter {
  q: string;
  gender: '' | 'male' | 'female';
  style: string;
  side: string;
  card: '' | CardPosition | 'top';
  status: '' | 'healthy' | 'injured';
  /** In an ongoing feud. */
  feud: boolean;
  /** In an active tag team (or a faction, for 'stable'). */
  team: '' | 'tag' | 'stable' | 'none';
}

export const NO_FILTER: WrestlerFilter = { q: '', gender: '', style: '', side: '', card: '', status: '', feud: false, team: '' };

export const CARD_LABEL: Record<CardPosition, string> = {
  main: 'Main eventer', upper: 'Upper card', mid: 'Midcard', lower: 'Lower card', opener: 'Opener', jobber: 'Enhancement',
};
const CARDS: CardPosition[] = ['main', 'upper', 'mid', 'lower', 'opener', 'jobber'];
const STYLES = ['technician', 'brawler', 'highflyer', 'powerhouse', 'allrounder', 'entertainer', 'hardcore'];

/** Wrestlers in a feud that hasn't ended. */
export function feuding(world: World): Set<string> {
  const out = new Set<string>();
  for (const f of Object.values(world.feuds)) if (!f.endedDay) for (const id of [...f.sideA, ...f.sideB]) out.add(id);
  return out;
}

export function matchesFilter(world: World, w: Wrestler, f: WrestlerFilter, inFeud: Set<string>): boolean {
  if (f.q && !w.name.toLowerCase().includes(f.q.trim().toLowerCase())) return false;
  if (f.gender && w.gender !== f.gender) return false;
  if (f.style && w.style !== f.style) return false;
  if (f.side && w.alignment !== f.side) return false;
  if (f.card === 'top' ? w.cardPosition !== 'main' && w.cardPosition !== 'upper' : f.card && w.cardPosition !== f.card) return false;
  const hurt = (w.injuredUntil ?? -1) > world.day;
  if (f.status === 'healthy' && hurt) return false;
  if (f.status === 'injured' && !hurt) return false;
  if (f.feud && !inFeud.has(w.id)) return false;
  if (f.team) {
    const groups = teamsOf(world, w.id);
    if (f.team === 'none' ? groups.length > 0 : !groups.some((t) => t.kind === f.team)) return false;
  }
  return true;
}

export const activeFilters = (f: WrestlerFilter) =>
  (Object.keys(NO_FILTER) as (keyof WrestlerFilter)[]).filter((k) => f[k] !== NO_FILTER[k]).length;

/** One row of search box and drop-downs. */
export function FilterBar({ value, onChange, compact }: { value: WrestlerFilter; onChange: (f: WrestlerFilter) => void; compact?: boolean }) {
  const set = <K extends keyof WrestlerFilter>(k: K, v: WrestlerFilter[K]) => onChange({ ...value, [k]: v });
  const n = activeFilters(value);
  return (
    <div className={`filter-bar ${compact ? 'compact' : ''}`}>
      <input type="search" placeholder="Search by name" aria-label="Search by name" value={value.q} onChange={(e) => set('q', e.target.value)} />
      <select aria-label="Card position" value={value.card} onChange={(e) => set('card', e.target.value as WrestlerFilter['card'])}>
        <option value="">Any spot on the card</option>
        <option value="top">Main and upper card</option>
        {CARDS.map((c) => <option key={c} value={c}>{CARD_LABEL[c]}</option>)}
      </select>
      <select aria-label="Gender" value={value.gender} onChange={(e) => set('gender', e.target.value as WrestlerFilter['gender'])}>
        <option value="">Men and women</option><option value="male">Men</option><option value="female">Women</option>
      </select>
      <select aria-label="Teams" value={value.team} onChange={(e) => set('team', e.target.value as WrestlerFilter['team'])}>
        <option value="">Any team status</option><option value="tag">In a tag team</option><option value="stable">In a faction</option><option value="none">Not in a group</option>
      </select>
      {!compact && (
        <>
          <select aria-label="Style" value={value.style} onChange={(e) => set('style', e.target.value)}>
            <option value="">Any style</option>
            {STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Side" value={value.side} onChange={(e) => set('side', e.target.value)}>
            <option value="">Faces and heels</option><option value="face">Faces</option><option value="heel">Heels</option><option value="tweener">Tweeners</option>
          </select>
        </>
      )}
      <select aria-label="Health" value={value.status} onChange={(e) => set('status', e.target.value as WrestlerFilter['status'])}>
        <option value="">Healthy and injured</option><option value="healthy">Healthy</option><option value="injured">Injured</option>
      </select>
      <label className="check-row small"><input type="checkbox" checked={value.feud} onChange={(e) => set('feud', e.target.checked)} /> In a feud</label>
      {n > 0 && <button className="pill ghost small-pill" onClick={() => onChange(NO_FILTER)}>Clear {n === 1 ? 'filter' : `${n} filters`}</button>}
    </div>
  );
}
