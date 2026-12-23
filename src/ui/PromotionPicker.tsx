import { useState } from 'react';
import { DEBT_WEEKS, GLORY_MONEY, MATCH_STYLE_IDS, REGIONS, STYLE_PROFILES, formatMoney, ownPromotionProblem, regionName, type MatchStyle, type OwnPromotion, type PromotionSize, type RegionId } from '../engine';

export interface PickablePromotion {
  id: string; name: string; abbr: string; size: PromotionSize; homeRegion: RegionId;
  homePop: number; money: number; matchStyle: MatchStyle; roster?: number; womenOnly?: boolean;
  weekly?: { shows: number; minutes: number };
}

export const difficulty = (size: PromotionSize) =>
  size === 'global' ? 'Sandbox' : size === 'national' ? 'Easy' : size === 'regional' ? 'Normal' : 'Hard';

/** "One 60-minute show a week": how much there is to book. */
function weekWork({ shows, minutes }: { shows: number; minutes: number }): string {
  if (!shows) return 'No weekly show';
  return shows === 1 ? `One ${minutes}-minute show a week` : `${shows} shows a week, ${minutes} minutes in all`;
}

const SIZES: PromotionSize[] = ['local', 'regional', 'national', 'global'];

/** The promotion cards, with a last card for making your own. */
export function PromotionGrid({ promotions, chosen, onChoose, starter }: {
  promotions: PickablePromotion[]; chosen: string; onChoose: (id: string) => void;
  /** The one to point a first-time player at. */
  starter?: string;
}) {
  return (
    <div className="pick-grid">
      {promotions.map((p) => (
        <button key={p.id} className={`promo-card ${chosen === p.id ? 'selected' : ''}`} aria-pressed={chosen === p.id} onClick={() => onChoose(p.id)}>
          <div className="promo-abbr">{p.abbr}{p.id === starter && <span className="tag">Good first pick</span>}</div>
          <div className="promo-name">{p.name}</div>
          <div className="muted small">{p.size}{p.womenOnly ? ', women\'s' : ''}, {regionName(p.homeRegion)}</div>
          <div className="small">Popularity {p.homePop}, {formatMoney(p.money)}</div>
          {p.roster !== undefined && <div className="small muted">{`${p.roster} wrestlers`}</div>}
          {p.weekly && <div className="small muted">{weekWork(p.weekly)}</div>}
          <div className="small muted">{STYLE_PROFILES[p.matchStyle].label} crowd</div>
          <div className="small muted">Difficulty: {difficulty(p.size)}</div>
        </button>
      ))}
      <button className={`promo-card promo-new ${chosen === 'new' ? 'selected' : ''}`} onClick={() => onChoose('new')}>
        <div className="promo-abbr">New</div>
        <div className="promo-name">Create your own</div>
        <div className="muted small">Pick a name, size and home country.</div>
      </button>
    </div>
  );
}

/** Form for a promotion the player makes up. */
export function CreatePromotion({ taken, onCreate }: {
  taken: { name: string; abbr: string }[]; onCreate: (own: OwnPromotion) => void;
}) {
  const [own, setOwn] = useState<OwnPromotion>({
    name: '', abbr: '', size: 'regional', homeRegion: 'usa', matchStyle: 'workrate', womenOnly: false, roster: true,
  });
  const [problem, setProblem] = useState('');
  const set = <K extends keyof OwnPromotion>(k: K, v: OwnPromotion[K]) => { setOwn({ ...own, [k]: v }); setProblem(''); };
  const start = () => {
    const p = ownPromotionProblem(own, taken);
    if (p) setProblem(p); else onCreate(own);
  };
  return (
    <div className="create-promo">
      <div className="create-grid">
        <label>Name <input value={own.name} maxLength={60} placeholder="Atlantic Coast Wrestling" onChange={(e) => set('name', e.target.value)} /></label>
        <label>Abbreviation <input value={own.abbr} maxLength={8} placeholder="ACW" onChange={(e) => set('abbr', e.target.value.toUpperCase())} /></label>
        <label>Start <select value={own.glory ? 'glory' : 'funded'} onChange={(e) => set('glory', e.target.value === 'glory')}>
          <option value="funded">Funded</option>
          <option value="glory">Road to Glory</option>
        </select></label>
        {!own.glory && <label>Size <select value={own.size} onChange={(e) => set('size', e.target.value as PromotionSize)}>
          {SIZES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)} ({difficulty(s).toLowerCase()})</option>)}
        </select></label>}
        <label>Based in <select value={own.homeRegion} onChange={(e) => set('homeRegion', e.target.value as RegionId)}>
          {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select></label>
        <label>House style <select value={own.matchStyle} onChange={(e) => set('matchStyle', e.target.value as MatchStyle)}>
          {MATCH_STYLE_IDS.map((k) => <option key={k} value={k}>{STYLE_PROFILES[k].label}</option>)}
        </select></label>
        <label>Starting roster <select value={own.roster ? 'yes' : 'no'} onChange={(e) => set('roster', e.target.value === 'yes')}>
          <option value="yes">New wrestlers made for you</option>
          <option value="no">Empty, sign free agents</option>
        </select></label>
      </div>
      {own.glory && <p className="small muted">You start a local company out of your own pocket: a {formatMoney(GLORY_MONEY)} bank balance, no TV deal, a weekly show and a monthly special in a bar with bare-bones production. You own it, so nobody can fire you, but {DEBT_WEEKS} weeks in a row in debt and the bank closes it. Grow it show by show.</p>}
      <label className="check-row small"><input type="checkbox" checked={own.womenOnly} onChange={(e) => set('womenOnly', e.target.checked)} /> Women's promotion (only women can sign)</label>
      <div className="row">
        <button className="primary" onClick={start}>Start new game</button>
      </div>
      {problem && <div className="neg small">{problem}</div>}
    </div>
  );
}
