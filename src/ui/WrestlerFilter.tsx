import { useState } from 'react';
import type { CardPosition, World, Wrestler } from '../engine';
import { ageOf, summarize, teamsOf } from '../engine';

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
  /** Minimum and maximum for numbers: age and ratings. Empty ends are open. */
  ranges?: Partial<Record<RangeKey, [number | null, number | null]>>;
}

export type RangeKey = 'age' | 'ovr' | 'inRing' | 'promo' | 'starPower' | 'popularity' | 'draw';
export const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'age', label: 'Age' }, { key: 'ovr', label: 'OVR' }, { key: 'inRing', label: 'Ring' }, { key: 'promo', label: 'Mic' },
  { key: 'starPower', label: 'Star' }, { key: 'popularity', label: 'Pop' }, { key: 'draw', label: 'Draw' },
];

export const NO_FILTER: WrestlerFilter = { q: '', gender: '', style: '', side: '', card: '', status: '', feud: false, team: '' };

const rangeCount = (f: WrestlerFilter) => Object.values(f.ranges ?? {}).filter((r) => r && (r[0] !== null || r[1] !== null)).length;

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
  if (rangeCount(f)) {
    // Ratings as the tables show them: rounded, for the player's home region.
    const s = summarize(w, world.promotions[world.playerPromotionId].homeRegion);
    const v: Record<RangeKey, number> = {
      age: ageOf(w, world.day), ovr: Math.round(s.ovr), inRing: Math.round(s.inRing), promo: Math.round(s.promo),
      starPower: Math.round(s.starPower), popularity: Math.round(s.popularity), draw: Math.round(s.draw),
    };
    for (const [k, r] of Object.entries(f.ranges!) as [RangeKey, [number | null, number | null]][]) {
      if (!r) continue;
      if (r[0] !== null && v[k] < r[0]) return false;
      if (r[1] !== null && v[k] > r[1]) return false;
    }
  }
  return true;
}

export const activeFilters = (f: WrestlerFilter) =>
  (Object.keys(NO_FILTER) as (keyof WrestlerFilter)[]).filter((k) => f[k] !== NO_FILTER[k]).length + rangeCount(f);

/** One row of search box and drop-downs. */
export function FilterBar({ value, onChange, compact }: { value: WrestlerFilter; onChange: (f: WrestlerFilter) => void; compact?: boolean }) {
  const set = <K extends keyof WrestlerFilter>(k: K, v: WrestlerFilter[K]) => onChange({ ...value, [k]: v });
  const n = activeFilters(value);
  const ranged = rangeCount(value);
  const [showRanges, setShowRanges] = useState(ranged > 0);
  const setRange = (k: RangeKey, end: 0 | 1, raw: string) => {
    const cur = value.ranges?.[k] ?? [null, null];
    const next: [number | null, number | null] = [...cur];
    next[end] = raw === '' ? null : Math.max(0, Math.min(99, Math.round(Number(raw))));
    const ranges = { ...value.ranges, [k]: next };
    if (next[0] === null && next[1] === null) delete ranges[k];
    onChange({ ...value, ranges });
  };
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
      <button className={`pill ghost small-pill ${showRanges ? 'on' : ''}`} aria-expanded={showRanges} onClick={() => setShowRanges(!showRanges)}>
        Min and max{ranged ? ` (${ranged})` : ''}
      </button>
      {n > 0 && <button className="pill ghost small-pill" onClick={() => { onChange(NO_FILTER); setShowRanges(false); }}>Clear {n === 1 ? 'filter' : `${n} filters`}</button>}
      {showRanges && (
        <div className="range-row">
          {RANGES.map(({ key, label }) => {
            const r = value.ranges?.[key] ?? [null, null];
            return (
              <span key={key} className="range-field">
                <span className="small">{label}</span>
                <input type="number" inputMode="numeric" min={0} max={99} placeholder="min" aria-label={`${label} minimum`}
                  value={r[0] ?? ''} onChange={(e) => setRange(key, 0, e.target.value)} />
                <span className="muted small" aria-hidden="true">to</span>
                <input type="number" inputMode="numeric" min={0} max={99} placeholder="max" aria-label={`${label} maximum`}
                  value={r[1] ?? ''} onChange={(e) => setRange(key, 1, e.target.value)} />
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
