import { useMemo, useState } from 'react';
import type { GameCtx } from '../App';
import {
  type Finish, type MatchType, type Wrestler, Rng, rateMatch, summarize, toStars, starsLabel, durationCap, goodLength,
  IN_RING_WEIGHTS, MATCH_STYLE_IDS, STYLE_PROFILES, atmosphereFor, CLASSIC_CHANCE, CLASSIC_BONUS, type MatchStyle, matchStyleOf,
} from '../../engine';
import { archetype, SCENARIOS } from '../../engine/archetypes';
import { mean } from '../../engine/util';
import { Panel, Score, Stars } from '../components';

const TYPES: MatchType[] = ['singles', 'no_dq', 'ladder', 'cage', 'submission'];
const FINISHES: Finish[] = ['clean', 'cheating', 'interference', 'dq', 'countout', 'no_contest', 'draw', 'squash'];

interface SideState { mode: 'roster' | 'custom'; id: string; level: number; pop: number; alignment: 'face' | 'heel' }

function useSide(initial: SideState) {
  return useState<SideState>(initial);
}

export function RatingsLab({ world }: GameCtx) {
  const all = useMemo(() => Object.values(world.wrestlers).sort((a, b) => a.name.localeCompare(b.name)), [world]);
  const [a, setA] = useSide({ mode: 'custom', id: all[0]?.id ?? '', level: 75, pop: 60, alignment: 'face' });
  const [b, setB] = useSide({ mode: 'custom', id: all[1]?.id ?? '', level: 70, pop: 55, alignment: 'heel' });
  const [type, setType] = useState<MatchType>('singles');
  const [minutes, setMinutes] = useState(15);
  const [finish, setFinish] = useState<Finish>('clean');
  const [heat, setHeat] = useState(30);
  const [title, setTitle] = useState(0);
  const [useChem, setUseChem] = useState(false);
  const [stage, setStage] = useState<'tv' | 'special' | 'flagship'>('tv');
  const [style, setStyle] = useState<MatchStyle>(matchStyleOf(world, world.playerPromotionId));
  const atmosphere = stage === 'tv' ? 0 : atmosphereFor('special', stage === 'flagship', true);

  const toWrestler = (s: SideState, tag: string): Wrestler =>
    s.mode === 'roster' && world.wrestlers[s.id] ? world.wrestlers[s.id] : archetype(tag, s.level, { pop: s.pop, alignment: s.alignment });
  const wa = toWrestler(a, 'Custom A');
  const wb = toWrestler(b, 'Custom B');

  const sim = useMemo(() => {
    const rng = new Rng(1234);
    const runs = Array.from({ length: 500 }, () =>
      rateMatch({ sides: [[wa], [wb]], matchType: type, minutes, finish, feudHeat: heat, titlePrestige: title, seed: String(world.rosterSeed ?? world.seed), atmosphere, style, ...(useChem ? {} : { chemistry: () => 0 }) }, rng));
    const ratings = runs.map((r) => r.rating).sort((x, y) => x - y);
    const keys = Object.keys(runs[0].breakdown) as (keyof typeof runs[0]['breakdown'])[];
    const avgBreakdown = Object.fromEntries(keys.map((k) => [k, mean(runs.map((r) => r.breakdown[k]))])) as Record<string, number>;
    const hist = new Map<number, number>();
    for (const r of ratings) hist.set(toStars(r), (hist.get(toStars(r)) ?? 0) + 1);
    const classics = runs.filter((r) => r.breakdown.classic > 0).length;
    return { avg: mean(ratings), p10: ratings[50], p90: ratings[449], avgBreakdown, notes: runs[0].notes.filter((n) => !n.startsWith('An instant')), hist, classics };
  }, [wa, wb, type, minutes, finish, heat, title, useChem, world.seed, atmosphere, style]);

  const side = (s: SideState, set: (s: SideState) => void, w: Wrestler, label: string) => {
    const sum = summarize(w);
    return (
      <div className="lab-side">
        <h4>{label}</h4>
        <div className="row">
          <button className={s.mode === 'custom' ? 'active' : ''} onClick={() => set({ ...s, mode: 'custom' })}>Custom</button>
          <button className={s.mode === 'roster' ? 'active' : ''} onClick={() => set({ ...s, mode: 'roster' })}>From the world</button>
        </div>
        {s.mode === 'roster' ? (
          <select value={s.id} onChange={(e) => set({ ...s, id: e.target.value })}>
            {all.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.contract ? world.promotions[w.contract.promotionId].abbr : 'FA'})</option>)}
          </select>
        ) : (
          <>
            <label>All attributes <input type="range" min={10} max={99} value={s.level} onChange={(e) => set({ ...s, level: +e.target.value })} /> {s.level}</label>
            <label>Popularity <input type="range" min={0} max={99} value={s.pop} onChange={(e) => set({ ...s, pop: +e.target.value })} /> {s.pop}</label>
            <label>Alignment <select value={s.alignment} onChange={(e) => set({ ...s, alignment: e.target.value as 'face' | 'heel' })}><option>face</option><option>heel</option></select></label>
          </>
        )}
        <div className="summary-row">
          <div>RING<br /><Score value={sum.inRing} /></div>
          <div>POP<br /><Score value={sum.popularity} /></div>
          <div>STAR<br /><Score value={sum.starPower} /></div>
          <div title="Minutes before the match starts to drag">GAS<br />{Math.round(goodLength(w))}m</div>
        </div>
      </div>
    );
  };

  const bd = sim.avgBreakdown;
  const maxHist = Math.max(...sim.hist.values());

  return (
    <div className="grid lab">
      <Panel title="Match setup">
        <div className="lab-sides">
          {side(a, setA, wa, 'Side A')}
          {side(b, setB, wb, 'Side B')}
        </div>
        <label>Match type <select value={type} onChange={(e) => setType(e.target.value as MatchType)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Minutes <input type="range" min={2} max={40} value={minutes} onChange={(e) => setMinutes(+e.target.value)} /> {minutes} (cap {Math.round(durationCap(minutes))})</label>
        <label>Finish <select value={finish} onChange={(e) => setFinish(e.target.value as Finish)}>{FINISHES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Feud heat <input type="range" min={0} max={100} value={heat} onChange={(e) => setHeat(+e.target.value)} /> {heat}</label>
        <label>Title prestige <input type="range" min={0} max={100} value={title} onChange={(e) => setTitle(+e.target.value)} /> {title || 'no title'}</label>
        <label>Stage <select value={stage} onChange={(e) => setStage(e.target.value as typeof stage)}>
          <option value="tv">Weekly TV</option><option value="special">Monthly special, main event</option><option value="flagship">Flagship event, main event</option>
        </select></label>
        <label>Rating style <select value={style} onChange={(e) => setStyle(e.target.value as MatchStyle)}>
          {MATCH_STYLE_IDS.map((k) => <option key={k} value={k}>{STYLE_PROFILES[k].label}</option>)}
        </select></label>
        <p className="muted small">{STYLE_PROFILES[style].blurb}</p>
        <label><input type="checkbox" checked={useChem} onChange={(e) => setUseChem(e.target.checked)} /> Include hidden chemistry (−8…+8)</label>
      </Panel>

      <Panel title="Result (500 simulations)">
        <div className="lab-result">
          <div className="big"><Score value={sim.avg} /> <Stars rating={sim.avg} /></div>
          <div className="muted">Typical range {sim.p10.toFixed(0)}–{sim.p90.toFixed(0)} ({starsLabel(sim.p10)} to {starsLabel(sim.p90)})</div>
        </div>
        <table className="breakdown">
          <tbody>
            <tr><td>Performance</td><td>{bd.performance.toFixed(1)}</td><td className="muted small">× {(1 - STYLE_PROFILES[style].crowdWeight).toFixed(2)} = {((1 - STYLE_PROFILES[style].crowdWeight) * bd.performance).toFixed(1)}</td></tr>
            <tr><td>Crowd</td><td>{bd.crowd.toFixed(1)}</td><td className="muted small">× {STYLE_PROFILES[style].crowdWeight.toFixed(2)} = {(STYLE_PROFILES[style].crowdWeight * bd.crowd).toFixed(1)}</td></tr>
            <tr><td>Chemistry</td><td>{bd.chemistry.toFixed(1)}</td><td /></tr>
            <tr><td>Crowd taste</td><td>{bd.styleFit.toFixed(1)}</td><td className="muted small">wrestler styles and match type this crowd likes</td></tr>
            <tr><td>Style clash</td><td>{bd.styleClash.toFixed(1)}</td><td /></tr>
            <tr><td>Finish</td><td>{bd.finish.toFixed(1)}</td><td /></tr>
            <tr><td>Luck (avg)</td><td>{bd.noise.toFixed(1)}</td><td /></tr>
            <tr><td>Instant classic</td><td>{sim.classics ? `${(sim.classics / 5).toFixed(0)}% of runs` : '–'}</td><td className="muted small">{sim.classics ? `+${CLASSIC_BONUS} when it happens` : 'needs a big stage, elite workers, heat 40+, 20+ min'}</td></tr>
            <tr className="total"><td>Raw</td><td>{bd.raw.toFixed(1)}</td><td className="muted small">Time cap {bd.cap.toFixed(1)} (soft)</td></tr>
          </tbody>
        </table>
        {sim.notes.map((n) => <div key={n} className="small">• {n}</div>)}
        <h4>Star distribution</h4>
        <div className="hist">
          {[...sim.hist.entries()].sort((x, y) => x[0] - y[0]).map(([s, n]) => (
            <div key={s} className="hist-row"><span>{starsLabel(s * 20)}</span><div className="bar"><div style={{ width: `${(n / maxHist) * 100}%` }} /></div><span className="small muted">{Math.round(n / 5)}%</span></div>
          ))}
        </div>
      </Panel>

      <Panel title="How it's calculated">
        <div className="formula small">
          <p><b>Wrestler In-Ring</b> = {IN_RING_WEIGHTS.skill * 100}% best skills (technical / brawling / aerial / power, the best one counts most) + {IN_RING_WEIGHTS.psychology * 100}% psychology + {IN_RING_WEIGHTS.selling * 100}% selling + {IN_RING_WEIGHTS.safety * 100}% safety + {IN_RING_WEIGHTS.conditioning * 100}% conditioning.</p>
          <p><b>Performance</b> = average worker + 30% of the gap to the best worker (the better one carries the match), minus a penalty if someone is below 45, plus psychology for long matches, minus 1.2 per minute past the workers' stamina.</p>
          <p><b>Crowd</b> = 45% popularity of the top two names + 15% star power + 20% feud heat + 10% face-vs-heel dynamic + 10% title prestige.</p>
          <p><b>Big stage</b>: special and flagship main events add atmosphere to the crowd and lift the performance. With elite workers (avg RING 72+, nobody under 60), feud heat 40+ and 20+ minutes there is a {Math.round(CLASSIC_CHANCE * 100)}% chance of an instant classic (+{CLASSIC_BONUS}).</p>
          <p><b>Match</b> = Performance × (1 − crowd share) + Crowd × crowd share + chemistry + style clash + finish + luck. Crowd share is 30% (workrate) or 40% (sports entertainment). Repeating a match within 3 weeks costs 5. The result bends softly toward a ceiling set by match length.</p>
          <p><b>Stars</b> = rating ÷ 20, rounded to ¼.</p>
        </div>
        <h4>Design targets</h4>
        <table className="small">
          <tbody>{SCENARIOS.map((s) => <tr key={s.name}><td>{s.name}</td><td className="muted">{s.description}</td><td className="nowrap">{s.expect[0]}–{s.expect[1]}</td></tr>)}</tbody>
        </table>
      </Panel>
    </div>
  );
}
