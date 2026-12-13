import { useState } from 'react';
import type { GameCtx } from '../App';
import { TalentCard } from '../TalentCard';
import {
  potentialRange, enrollProspect, passProspect, atCamp, FOCUS, attrTrend, trainingBill,
  type DevelopStructure, type RecruitStructure, type Wrestler, DEVELOP, MAX_TRAINEES, READY_AT, RECRUIT, academyCost, academyOf,
  ageOf, developCost, formatDate, formatMoney, mean, nextIntakeDay, promoteTrainee, readiness, recruitCost, releaseTrainee, rookieSalary,
  setDevelop, setRecruit, potentialEstimate, abilityStars, overallRating,
} from '../../engine';
import { Bar, Panel, Score, StarRating } from '../components';
import { Avatar } from '../art';
import { worksFor } from '../../engine';

const SOURCE: Record<RecruitStructure, string> = {
  school_basic: 'Open enrolment', school_mid: 'Tryouts', school_adv: 'Elite camp', indie: 'Indie scene', athlete: 'Athlete',
};

const ring = (w: Wrestler) => mean([w.attrs.technical, w.attrs.brawling, w.attrs.aerial, w.attrs.psychology, w.attrs.selling, w.attrs.safety]);
const body = (w: Wrestler) => mean([w.attrs.stamina, w.attrs.strength, w.attrs.agility, w.attrs.toughness]);
const talk = (w: Wrestler) => mean([w.attrs.charisma, w.attrs.mic, w.attrs.acting]);

const daysLeft = (n: number) => (n <= 1 ? 'today' : `${n} days`);

/** Who the scouts found: recruits as cards with the scouts' range for what they can become. */
export function RecruitmentPage({ world, refresh }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const a = academyOf(me);
  const [note, setNote] = useState('');
  const list = [...(a.prospects ?? [])].sort((x, y) => potentialRange(world, y)[1] - potentialRange(world, x)[1]);
  const next = nextIntakeDay(world);
  return (
    <div className="academy-page">
      <Panel title="Scouting" actions={<span className="small muted">Who the scouts bring in</span>}>
        <div className="choice-list cols" role="radiogroup" aria-label="Recruitment structure">
          {(Object.keys(RECRUIT) as RecruitStructure[]).map((id) => (
            <button key={id} role="radio" aria-checked={a.recruit === id} className={`choice ${a.recruit === id ? 'on' : ''}`}
              onClick={() => { setRecruit(world, a.recruit === id ? undefined : id); refresh(); }}>
              <span className="choice-head"><strong>{RECRUIT[id].name}</strong><span className="choice-cost">{formatMoney(recruitCost(me, id))}/wk</span></span>
              <span className="small muted">{RECRUIT[id].blurb}</span>
            </button>
          ))}
        </div>
        <p className="small muted">{a.recruit && next ? `The next group of recruits arrives ${formatDate(world.startDate, next, false)}.` : 'Pick a scouting structure to start finding recruits. Click a selected one to stop.'}</p>
      </Panel>

      <div className="panel-head recruits-head">
        <h3>Recruits</h3>
        <span className="small muted">{a.trainees.length} of {MAX_TRAINEES} development spots used. The number is the scouts' range for the overall they can reach.</span>
      </div>
      {note && <p className="small neg">{note}</p>}
      {list.length === 0 && <p className="muted">No recruits waiting.</p>}
      <ul className="talent-grid">
        {list.map((t) => {
          const [lo, hi] = potentialRange(world, t);
          return (
            <li key={t.w.id} className="recruit">
              <TalentCard w={t.w} onOpen={() => {}} corner={<span className="ovr-num range">{lo}-{hi}</span>}
                sub={`${ageOf(t.w, world.day)}, ${t.w.style}, ${SOURCE[t.source]}`} />
              <div className="recruit-stats small">
                <span>Ring <Score value={ring(t.w)} /></span><span>Body <Score value={body(t.w)} /></span><span>Talk <Score value={talk(t.w)} /></span>
              </div>
              <div className="recruit-actions">
                <button className="pill small-pill" disabled={a.trainees.length >= MAX_TRAINEES}
                  onClick={() => { setNote(enrollProspect(world, t.w.id)); refresh(); }}>Send to development</button>
                <button className="pill ghost small-pill" onClick={() => { passProspect(world, t.w.id); refresh(); }}>Pass</button>
              </div>
              <span className="small muted">Takes another offer in {daysLeft(t.expiresDay - world.day)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Everyone in training: academy trainees and roster wrestlers, with how far they have come. */
export function AcademyPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const a = academyOf(me);
  const cost = academyCost(me);
  const training = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, me.id) && !w.retired && (w.training || atCamp(world, w)))
    .sort((x, y) => x.name.localeCompare(y.name));

  return (
    <div className="grid academy">
      <Panel title="Development" actions={<span className="small muted">What trainees learn</span>}>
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
      </Panel>

      <Panel title="The academy">
        <dl className="facts">
          <div><dt>Weekly cost</dt><dd>{formatMoney(cost)}</dd></div>
          <div><dt>Trainees</dt><dd>{a.trainees.length} / {MAX_TRAINEES}</dd></div>
          <div><dt>Recruits waiting</dt><dd>{a.prospects?.length ?? 0}</dd></div>
          <div><dt>Graduates</dt><dd>{a.graduated}</dd></div>
        </dl>
        <p className="small muted">Trainees are ready for the main roster at {READY_AT} readiness. Signing them gives a one-year deal at {formatMoney(rookieSalary(me))} a week.</p>
      </Panel>

      <Panel title="Trainees" wide>
        {a.trainees.length === 0 && <p className="muted">Nobody in the academy. Send recruits here from Recruitment.</p>}
        {a.trainees.length > 0 && (
          <table className="plain-table dev-table">
            <thead><tr><th>Trainee</th><th>Weeks</th><th>Readiness</th><th>OVR</th><th>Ring</th><th>Body</th><th>Talk</th><th title="Scouts' range for the overall they can reach">Potential</th><th /></tr></thead>
            <tbody>
              {a.trainees.map((t) => {
                const w = t.w;
                const r = readiness(w);
                const ovr = overallRating(w.attrs);
                const gain = t.ovrAtJoin !== undefined ? ovr - t.ovrAtJoin : undefined;
                const [lo, hi] = potentialRange(world, t);
                return (
                  <tr key={w.id}>
                    <td><span className="who"><Avatar w={w} size={30} /><span className="show-row-text"><strong>{w.name}</strong><span className="small muted">{ageOf(w, world.day)}, {w.style}, {SOURCE[t.source]}</span></span></span></td>
                    <td className="small">{Math.floor((world.day - t.joinedDay) / 7)}</td>
                    <td><span className="dev-ready"><Bar value={(r / READY_AT) * 100} /><span className={`small ${r >= READY_AT ? 'pos' : 'muted'}`}>{r >= READY_AT ? 'Ready' : Math.round(r)}</span></span></td>
                    <td><span className="score-trend"><Score value={ovr} />{gain !== undefined && gain >= 0.5 && <span className="small pos">+{Math.round(gain)}</span>}</span></td>
                    <td><Score value={ring(w)} /></td><td><Score value={body(w)} /></td><td><Score value={talk(w)} /></td>
                    <td className="small">{lo}-{hi}</td>
                    <td><span className="row nowrap">
                      <button className="pill small-pill" title={`One-year deal, ${formatMoney(rookieSalary(me))} a week`}
                        onClick={() => { const g = promoteTrainee(world, w.id); refresh(); if (g) go({ name: 'wrestler', id: g.id }); }}>Sign</button>
                      <button className="pill ghost small-pill" onClick={() => { if (confirm(`Release ${w.name} from the academy?`)) { releaseTrainee(world, w.id); refresh(); } }}>Release</button>
                    </span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title="Roster in training" wide actions={<span className="small muted">{formatMoney(trainingBill(world))}/wk</span>}>
        {training.length === 0 && <p className="muted small">Nobody from the roster is training. Set a focus or send someone to camp from their profile.</p>}
        {training.length > 0 && (
          <table className="plain-table dev-table">
            <thead><tr><th>Wrestler</th><th>Focus</th><th>Since</th><th>OVR</th><th>Change</th><th>Potential</th></tr></thead>
            <tbody>
              {training.map((w) => {
                const camp = atCamp(world, w);
                const focus = camp ? w.camp?.focus : w.training?.focus;
                const since = camp ? w.camp?.startDay : w.training?.since;
                const t = attrTrend(world, w).ovr;
                const e = potentialEstimate(world, w);
                return (
                  <tr key={w.id} className="link" onClick={() => go({ name: 'wrestler', id: w.id })}>
                    <td><span className="who"><Avatar w={w} size={30} />{w.name}</span></td>
                    <td className="small">{focus ? FOCUS[focus].label : '–'}{camp ? `, at camp until ${formatDate(world.startDate, w.injuredUntil!, false)}` : ''}</td>
                    <td className="small muted">{since !== undefined ? formatDate(world.startDate, since, false) : ''}</td>
                    <td><Score value={overallRating(w.attrs)} /></td>
                    <td className={`small ${t > 0 ? 'pos' : t < 0 ? 'neg' : 'muted'}`}>{t > 0 ? '+' : ''}{t.toFixed(1)} this month</td>
                    <td><StarRating stars={abilityStars(e.mid)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
