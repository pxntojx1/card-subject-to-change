import type { GameCtx } from '../App';
import {
  type DevelopStructure, type RecruitStructure, type Wrestler, DEVELOP, MAX_TRAINEES, READY_AT, RECRUIT, academyCost, academyOf,
  ageOf, developCost, formatDate, formatMoney, mean, nextIntakeDay, promoteTrainee, readiness, recruitCost, releaseTrainee, rookieSalary,
  setDevelop, setRecruit, potentialEstimate, abilityStars, overallRating,
} from '../../engine';
import { Bar, Panel, Score, StarRating } from '../components';
import { Avatar } from '../art';

const SOURCE: Record<RecruitStructure, string> = {
  school_basic: 'Open enrolment', school_mid: 'Tryouts', school_adv: 'Elite camp', indie: 'Indie scene', athlete: 'Athlete',
};

const ring = (w: Wrestler) => mean([w.attrs.technical, w.attrs.brawling, w.attrs.aerial, w.attrs.psychology, w.attrs.selling, w.attrs.safety]);
const body = (w: Wrestler) => mean([w.attrs.stamina, w.attrs.strength, w.attrs.agility, w.attrs.toughness]);
const talk = (w: Wrestler) => mean([w.attrs.charisma, w.attrs.mic, w.attrs.acting]);

export function AcademyPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const a = academyOf(me);
  const cost = academyCost(me);

  return (
    <div className="grid academy">
      <Panel title="Recruitment" actions={<span className="small muted">Who walks in the door</span>}>
        <div className="choice-list" role="radiogroup" aria-label="Recruitment structure">
          {(Object.keys(RECRUIT) as RecruitStructure[]).map((id) => (
            <button key={id} role="radio" aria-checked={a.recruit === id} className={`choice ${a.recruit === id ? 'on' : ''}`}
              onClick={() => { setRecruit(world, a.recruit === id ? undefined : id); refresh(); }}>
              <span className="choice-head"><strong>{RECRUIT[id].name}</strong><span className="choice-cost">{formatMoney(recruitCost(me, id))}/wk</span></span>
              <span className="small muted">{RECRUIT[id].blurb}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="Development" actions={<span className="small muted">What they learn</span>}>
        <div className="choice-list" role="radiogroup" aria-label="Development structure">
          {(Object.keys(DEVELOP) as DevelopStructure[]).map((id) => (
            <button key={id} role="radio" aria-checked={a.develop === id} className={`choice ${a.develop === id ? 'on' : ''}`}
              onClick={() => { setDevelop(world, a.develop === id ? undefined : id); refresh(); }}>
              <span className="choice-head"><strong>{DEVELOP[id].name}</strong><span className="choice-cost">{formatMoney(developCost(me, id))}/wk</span></span>
              <span className="small muted">{DEVELOP[id].blurb}</span>
            </button>
          ))}
        </div>
        <p className="small muted">Without a development structure, trainees don't improve. Click a selected option to close it.</p>
        <dl className="facts">
          <div><dt>Weekly cost</dt><dd>{formatMoney(cost)}</dd></div>
          <div><dt>Trainees</dt><dd>{a.trainees.length} / {MAX_TRAINEES}</dd></div>
          <div><dt>Graduates</dt><dd>{a.graduated}</dd></div>
        </dl>
      </Panel>

      <Panel title="Trainees" wide>
        <p className="muted">{!a.recruit
          ? (a.trainees.length === 0 ? 'Pick a recruitment structure to start bringing in prospects.' : 'No recruitment structure: no new classes are coming.')
          : a.trainees.length >= MAX_TRAINEES
            ? 'The academy is full. The next class arrives the day after a spot opens.'
            : `The next class arrives ${formatDate(world.startDate, nextIntakeDay(world)!, false)}.`}</p>
        <ul className="trainees">
          {a.trainees.map((t) => {
            const w = t.w;
            const r = readiness(w);
            const weeks = Math.floor((world.day - t.joinedDay) / 7);
            return (
              <li key={w.id} className="trainee">
                <Avatar w={w} size={52} />
                <div className="trainee-main">
                  <div className="trainee-name">
                    <strong>{w.name}</strong>
                    <span className="small muted">{ageOf(w, world.day)}, {w.style}, {SOURCE[t.source]}, {weeks} week{weeks === 1 ? '' : 's'} in</span>
                  </div>
                  <div className="trainee-ready">
                    <span className="small muted">Readiness</span>
                    <Bar value={r} />
                    <span className={`small ${r >= READY_AT ? 'pos' : 'muted'}`}>{r >= READY_AT ? 'Ready' : Math.round(r)}</span>
                  </div>
                </div>
                <div className="trainee-stats">
                  <span><span className="small muted">Ring</span> <Score value={ring(w)} /></span>
                  <span><span className="small muted">Body</span> <Score value={body(w)} /></span>
                  <span><span className="small muted">Talk</span> <Score value={talk(w)} /></span>
                  {(() => { const e = potentialEstimate(world, w); return (
                    <span className="pot-cell" title={`${e.verdict}. Coaches' estimate: ${e.low}-${e.high} (${e.confidence.toLowerCase()})`}>
                      <span className="small muted">OVR</span> <Score value={overallRating(w.attrs)} />
                      <span className="small muted">POT</span> <StarRating stars={abilityStars(e.mid)} />
                    </span>
                  ); })()}
                </div>
                <div className="trainee-actions">
                  <button className="pill primary small-pill" title={`One-year deal, ${formatMoney(rookieSalary(me))} a week`}
                    onClick={() => { const g = promoteTrainee(world, w.id); refresh(); if (g) go({ name: 'wrestler', id: g.id }); }}>Sign</button>
                  <button className="pill ghost small-pill" onClick={() => { if (confirm(`Release ${w.name} from the academy?`)) { releaseTrainee(world, w.id); refresh(); } }}>Release</button>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
