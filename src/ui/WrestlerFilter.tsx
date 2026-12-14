import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CardPosition, World, Wrestler } from '../engine';
import { ageOf, summarize, teamsOf } from '../engine';
import { REGIONS } from '../engine/regions';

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
  /** Nationality (region id); empty for any. */
  nation?: string;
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
  if (f.nation && w.nationality !== f.nation) return false;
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

const BOUNDS: Record<RangeKey, [number, number]> = { age: [16, 60], ovr: [0, 100], inRing: [0, 100], promo: [0, 100], starPower: [0, 100], popularity: [0, 100], draw: [0, 100] };
const LONG: Record<RangeKey, string> = { age: 'Age', ovr: 'Overall', inRing: 'In-ring', promo: 'Mic', starPower: 'Star power', popularity: 'Popularity', draw: 'Drawing power' };

/** Short text for a range: "50+", "up to 25", "18-25". */
function rangeText(k: RangeKey, r: [number | null, number | null]) {
  if (r[0] !== null && r[1] !== null) return `${LONG[k]} ${r[0]}-${r[1]}`;
  if (r[0] !== null) return `${LONG[k]} ${r[0]}+`;
  return `${LONG[k]} up to ${r[1]}`;
}

/** Two-handle slider: min and max on one track. The ends mean "no limit". */
function DualSlider({ k, value, onChange }: { k: RangeKey; value: [number | null, number | null]; onChange: (v: [number | null, number | null]) => void }) {
  const [lo, hi] = BOUNDS[k];
  const a = value[0] ?? lo, b = value[1] ?? hi;
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const set = (x: number, y: number) => onChange([x <= lo ? null : x, y >= hi ? null : y]);
  return (
    <div className={`dual ${value[0] !== null || value[1] !== null ? 'on' : ''}`}>
      <div className="dual-track"><span style={{ left: `${pct(a)}%`, right: `${100 - pct(b)}%` }} /></div>
      <input type="range" min={lo} max={hi} value={a} aria-label={`${LONG[k]} minimum`} onChange={(e) => set(Math.min(Number(e.target.value), b), b)} />
      <input type="range" min={lo} max={hi} value={b} aria-label={`${LONG[k]} maximum`} onChange={(e) => set(a, Math.max(Number(e.target.value), a))} />
    </div>
  );
}

/** Search box, drop-downs, a feud toggle and a popover of rating and age ranges. Active ranges show as removable chips. */
const PHONE = '(max-width: 860px)';
/** True on a phone-sized screen; follows rotation and resizing. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(PHONE).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia(PHONE);
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

export function FilterBar({ value, onChange, compact }: { value: WrestlerFilter; onChange: (f: WrestlerFilter) => void; compact?: boolean }) {
  const set = <K extends keyof WrestlerFilter>(k: K, v: WrestlerFilter[K]) => onChange({ ...value, [k]: v });
  const n = activeFilters(value);
  const ranged = rangeCount(value);
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const pop = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Inside a dialog the panel would be cut off by the scrolling area it sits in, so it is
  // drawn on the dialog itself, lined up under the button.
  const [host, setHost] = useState<{ el: HTMLElement; top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || phone) { setHost(null); return; }
    const dlg = pop.current?.closest('dialog');
    const btn = pop.current?.querySelector('button');
    if (!dlg || !btn) return;
    const d = dlg.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    setHost({ el: dlg, top: b.bottom - d.top + 8, right: d.right - b.right });
  }, [open, phone]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!pop.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node)) setOpen(false); };
    // Escape closes the panel only, not the dialog around it.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const setRange = (k: RangeKey, r: [number | null, number | null]) => {
    const ranges = { ...value.ranges, [k]: r };
    if (r[0] === null && r[1] === null) delete ranges[k];
    onChange({ ...value, ranges });
  };
  const sel = (on: boolean) => `fsel ${on ? 'on' : ''}`;
  const active = (Object.entries(value.ranges ?? {}) as [RangeKey, [number | null, number | null]][]).filter(([, r]) => r && (r[0] !== null || r[1] !== null));
  const controls = (
    <>
      <select className={sel(!!value.card)} aria-label="Card position" value={value.card} onChange={(e) => set('card', e.target.value as WrestlerFilter['card'])}>
        <option value="">Any spot on the card</option>
        <option value="top">Main and upper card</option>
        {CARDS.map((c) => <option key={c} value={c}>{CARD_LABEL[c]}</option>)}
      </select>
      <select className={sel(!!value.gender)} aria-label="Gender" value={value.gender} onChange={(e) => set('gender', e.target.value as WrestlerFilter['gender'])}>
        <option value="">Men and women</option><option value="male">Men</option><option value="female">Women</option>
      </select>
      {compact ? (
        <button className={`fchip ${value.team === 'tag' ? 'on' : ''}`} aria-pressed={value.team === 'tag'} onClick={() => set('team', value.team === 'tag' ? '' : 'tag')}>Tag teams</button>
      ) : (
        <select className={sel(!!value.team)} aria-label="Teams" value={value.team} onChange={(e) => set('team', e.target.value as WrestlerFilter['team'])}>
          <option value="">Any team status</option><option value="tag">In a tag team</option><option value="stable">In a faction</option><option value="none">Not in a group</option>
        </select>
      )}
      {!compact && (
        <>
          <select className={sel(!!value.style)} aria-label="Style" value={value.style} onChange={(e) => set('style', e.target.value)}>
            <option value="">Any style</option>
            {STYLES.map((st) => <option key={st} value={st}>{st.charAt(0).toUpperCase() + st.slice(1)}</option>)}
          </select>
          <select className={sel(!!value.nation)} aria-label="Nationality" value={value.nation ?? ''} onChange={(e) => set('nation', e.target.value)}>
            <option value="">Any nationality</option>
            {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select className={sel(!!value.side)} aria-label="Side" value={value.side} onChange={(e) => set('side', e.target.value)}>
            <option value="">Faces and heels</option><option value="face">Faces</option><option value="heel">Heels</option><option value="tweener">Tweeners</option>
          </select>
        </>
      )}
      <select className={sel(!!value.status)} aria-label="Health" value={value.status} onChange={(e) => set('status', e.target.value as WrestlerFilter['status'])}>
        <option value="">Healthy and injured</option><option value="healthy">Healthy</option><option value="injured">Injured</option>
      </select>
      <button className={`fchip ${value.feud ? 'on' : ''}`} aria-pressed={value.feud} onClick={() => set('feud', !value.feud)}>In a feud</button>
    </>
  );
  const rangePanel = (
    <div ref={panel} className={`frange-pop ${host ? 'hosted' : ''} ${phone ? 'sheet' : ''}`} style={host ? { top: host.top, right: host.right } : undefined} role="dialog" aria-label={phone ? 'Filters' : 'Filter by ratings and age'}>
      {phone && (
        <div className="fsheet-head">
          <strong>Filters</strong>
          <span className="spacer" />
          {n > 0 && <button className="linkish small" onClick={() => onChange(NO_FILTER)}>Clear all</button>}
          <button className="pill small-pill" onClick={() => setOpen(false)}>Done</button>
        </div>
      )}
      {phone && <div className="fsheet-controls">{controls}</div>}
      {RANGES.map(({ key }) => {
        const r = value.ranges?.[key] ?? [null, null];
        const [lo, hi] = BOUNDS[key];
        return (
          <div key={key} className="frange-row">
            <span className="frange-label">{LONG[key]}</span>
            <DualSlider k={key} value={r} onChange={(v) => setRange(key, v)} />
            <span className={`frange-val ${r[0] !== null || r[1] !== null ? 'on' : ''}`}>{r[0] ?? lo}-{r[1] ?? hi}</span>
          </div>
        );
      })}
      <div className="frange-foot">
        <span className="small muted">Drag both ends. Ratings as shown in the tables.</span>
        {ranged > 0 && <button className="linkish small" onClick={() => onChange({ ...value, ranges: {} })}>Reset</button>}
      </div>
    </div>
  );
  return (
    <div className={`filter-bar ${compact ? 'compact' : ''}`}>
      <input className="fsearch" type="search" placeholder="Search by name" aria-label="Search by name" value={value.q} onChange={(e) => set('q', e.target.value)} />
{!phone && controls}
      <div className="frange" ref={pop}>
        <button className={`fchip ${ranged || open ? 'on' : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
          {phone ? `Filters${n - (value.q ? 1 : 0) > 0 ? ` (${n - (value.q ? 1 : 0)})` : ''}` : `Filter${ranged ? ` · ${ranged}` : ''}`}
        </button>
        {open && (host ? createPortal(rangePanel, host.el) : phone ? createPortal(rangePanel, pop.current?.closest('dialog') ?? document.body) : rangePanel)}
      </div>
      {n > 0 && !phone && <button className="linkish small fclear" onClick={() => { onChange(NO_FILTER); setOpen(false); }}>Clear all</button>}
      {active.length > 0 && (
        <div className="fchips">
          {active.map(([k, r]) => (
            <button key={k} className="fpill" aria-label={`Remove ${rangeText(k, r)}`} onClick={() => setRange(k, [null, null])}>
              {rangeText(k, r)} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
