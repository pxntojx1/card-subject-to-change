import { Linked, SideLink, WLink } from '../links';
import { useState } from 'react';
import type { GameCtx } from '../App';
import {
  type Wrestler, formatDate, moraleLabel, outLabel, sideName, talkCooldown, teamTalk, teamTalkCooldown, TEAM_TALK_EVERY,
} from '../../engine';
import { Avatar } from '../art';
import { Bar, Panel, Stars } from '../components';
import { StorylinesPanel } from '../FeudDialog';
import { worksFor, lockerRoomLeaders, relationsOf } from '../../engine';

const rosterOf = (world: GameCtx['world']) =>
  Object.values(world.wrestlers).filter((w) => worksFor(w, world.playerPromotionId) && !w.retired);

function Who({ w, go, sub }: { w: Wrestler; go: GameCtx['go']; sub?: string }) {
  return (
    <button className="who-btn" onClick={() => go({ name: 'wrestler', id: w.id })}>
      <Avatar w={w} size={36} />
      <span className="show-row-text"><strong>{w.name}</strong>{sub && <span className="small muted">{sub}</span>}</span>
    </button>
  );
}

/** Running storylines, plus the ones that already ended and how. */
export function FeudsPage({ world, refresh, go }: GameCtx) {
  const ended = Object.values(world.feuds)
    .filter((f) => f.promotionId === world.playerPromotionId && f.endedDay !== undefined)
    .sort((a, b) => (b.endedDay ?? 0) - (a.endedDay ?? 0))
    .slice(0, 20);
  return (
    <div className="grid">
      <div className="wide"><StorylinesPanel world={world} refresh={refresh} go={go} /></div>
      <Panel title="Finished feuds" wide>
        {ended.length === 0 && <p className="muted small">None yet. Feuds end with a blowoff match, or when you call them off.</p>}
        <table className="plain-table">
          <thead><tr><th>Feud</th><th>Ran</th><th>Peak heat</th><th>How it ended</th></tr></thead>
          <tbody>
            {ended.map((f) => (
              <tr key={f.id}>
                <td><SideLink ids={f.sideA} /> <span className="muted">vs</span> <SideLink ids={f.sideB} /></td>
                <td className="small muted">{formatDate(world.startDate, f.startDay, false)} to {formatDate(world.startDate, f.endedDay!, false)}</td>
                <td className="small">{Math.round(f.peakHeat ?? f.heat)}</td>
                <td className="small">{f.blowoff
                  ? <button className="linkish" onClick={() => go({ name: 'event', id: f.blowoff!.eventId })}>{sideName(world, f.blowoff.winner)} won the blowoff <Stars rating={f.blowoff.rating} /></button>
                  : <span className="muted">Called off</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

/** Who is out, for how long and why; who is running on fumes. */
export function MedicalPage({ world, go }: GameCtx) {
  const roster = rosterOf(world);
  const out = roster.filter((w) => (w.injuredUntil ?? -1) > world.day).sort((a, b) => (b.injuredUntil ?? 0) - (a.injuredUntil ?? 0));
  const injured = out.filter((w) => (w.outReason ?? 'injury') === 'injury');
  const away = out.filter((w) => (w.outReason ?? 'injury') !== 'injury');
  const worn = roster.filter((w) => !out.includes(w) && ((w.wornDownUntil ?? -1) > world.day || w.condition < 70)).sort((a, b) => a.condition - b.condition);
  const fragile = roster.filter((w) => w.hidden.injuryProneness >= 70 && !out.includes(w));
  const weeks = (w: Wrestler) => Math.max(1, Math.ceil(((w.injuredUntil ?? world.day) - world.day) / 7));
  const history = roster
    .flatMap((w) => (w.incidents ?? []).filter((r) => r.kind.includes('injur')).map((r) => ({ w, r })))
    .sort((a, b) => b.r.day - a.r.day)
    .slice(0, 10);

  return (
    <div className="grid">
      <Panel title="Injured" actions={<span className="small muted">{injured.length} out</span>}>
        {injured.length === 0 && <p className="muted small">Nobody is hurt right now.</p>}
        <ul className="med-list">
          {injured.map((w) => (
            <li key={w.id}>
              <Who w={w} go={go} sub={`Back ${formatDate(world.startDate, w.injuredUntil!, false)}`} />
              <span className="neg small">{weeks(w)} wk</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Away for other reasons">
        {away.length === 0 && <p className="muted small">Everyone else is available.</p>}
        <ul className="med-list">
          {away.map((w) => (
            <li key={w.id}>
              <Who w={w} go={go} sub={`${outLabel(w)} until ${formatDate(world.startDate, w.injuredUntil!, false)}`} />
              <span className="muted small">{weeks(w)} wk</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Worn down" actions={<span className="small muted">Condition under 70</span>}>
        {worn.length === 0 && <p className="muted small">The roster is fresh.</p>}
        <ul className="med-list">
          {worn.map((w) => (
            <li key={w.id}>
              <Who w={w} go={go} sub={(w.wornDownUntil ?? -1) > world.day ? 'Working hurt: higher injury risk' : 'Tired'} />
              <span className="med-bar"><Bar value={w.condition} /><span className="small">{Math.round(w.condition)}</span></span>
            </li>
          ))}
        </ul>
        <p className="small muted">Rest them off a show or two. Long matches and hardcore ones wear people down fastest.</p>
      </Panel>
      <Panel title="Injury prone">
        {fragile.length === 0 && <p className="muted small">The doctors have no one on their watch list.</p>}
        <ul className="med-list">
          {fragile.map((w) => <li key={w.id}><Who w={w} go={go} sub="The doctors are keeping an eye on them" /></li>)}
        </ul>
      </Panel>
      {history.length > 0 && (
        <Panel title="Recent medical news" wide>
          <ul className="med-news">
            {history.map(({ w, r }, i) => <li key={i}><span className="small muted">{formatDate(world.startDate, r.day, false)}</span> <strong><WLink id={w.id} /></strong>: <Linked text={r.text} /></li>)}
          </ul>
        </Panel>
      )}
    </div>
  );
}

/** How happy the locker room is, why, and a way to talk to them. */
export function MoralePage({ world, refresh, go, talk }: GameCtx) {
  const [said, setSaid] = useState('');
  const roster = rosterOf(world).sort((a, b) => a.morale - b.morale);
  const avg = roster.length ? roster.reduce((s, w) => s + w.morale, 0) / roster.length : 0;
  const groups: [string, Wrestler[]][] = [
    ['Unhappy', roster.filter((w) => w.morale < 50)],
    ['Content', roster.filter((w) => w.morale >= 50 && w.morale < 65)],
    ['Happy', roster.filter((w) => w.morale >= 65)],
  ];
  const wait = teamTalkCooldown(world);

  return (
    <div className="morale-page">
      <section className="card-panel morale-head">
        <div className="confidence-num"><strong>{Math.round(avg)}</strong><span className="small muted">average morale</span></div>
        <div className="morale-head-body">
          <p><strong>{moraleLabel(avg)}</strong> locker room. {groups[0][1].length} unhappy, {groups[2][1].length} happy.</p>
          <div className="row">
            <button className="pill primary" disabled={wait > 0 || roster.length === 0}
              title={wait > 0 ? `They heard one ${TEAM_TALK_EVERY - wait} days ago. Try again in ${wait} days.` : 'Talk to the whole roster before the next show'}
              onClick={() => { const r = teamTalk(world); if (r) setSaid(`You gathered everyone in the locker room. ${r.reached} of ${roster.length} took something from it (average +${r.lift} morale).`); refresh(); }}>
              Locker room pep talk
            </button>
            {wait > 0 && <span className="small muted">Next one in {wait} days</span>}
          </div>
          {said && <p className="small pos">{said}</p>}
          <p className="small muted">The unhappy get the most out of it, big egos the least. For one person, use Talk: praise lifts them, a warning keeps them in line.</p>
        </div>
      </section>

      <LeadersPanel world={world} />

      <div className="grid">
        {groups.map(([label, ws]) => (
          <Panel key={label} title={label} actions={<span className="small muted">{ws.length}</span>}>
            {ws.length === 0 && <p className="muted small">Nobody.</p>}
            <ul className="morale-list">
              {ws.map((w) => {
                const why = w.happiness?.factors.slice(0, 2).map((f) => f.label).join(', ');
                const cd = talkCooldown(world, w, 'praise');
                return (
                  <li key={w.id}>
                    <Who w={w} go={go} sub={why || moraleLabel(w.morale)} />
                    <span className={`mood mood-${w.morale >= 65 ? 'good' : w.morale >= 45 ? 'ok' : 'bad'}`}>{Math.round(w.morale)}</span>
                    <button className="pill small-pill" title={cd ? `You talked ${7 - cd} days ago` : 'One-to-one talk'} onClick={() => talk(w.id)}>Talk</button>
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
      </div>
    </div>
  );
}

/** Who the locker room follows, and how they feel. */
function LeadersPanel({ world }: Pick<GameCtx, 'world'>) {
  const leaders = lockerRoomLeaders(world, world.playerPromotionId);
  return (
    <section className="card-panel leaders">
      <h3>Locker room leaders</h3>
      {leaders.length === 0 ? <p className="small muted">Nobody has the standing to lead the room. Veterans and respected stars become leaders.</p> : (
        <ul className="leader-list">
          {leaders.map((l) => {
            const close = relationsOf(world, l.id).filter((r) => r.value >= 40 && worksFor(r.other, world.playerPromotionId)).length;
            return (
              <li key={l.id}>
                <Avatar w={l} size={36} />
                <span><WLink id={l.id} /><br /><span className="small muted">{moraleLabel(l.morale)} ({Math.round(l.morale)}){close ? `, close to ${close} on the roster` : ''}</span></span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="small muted">When a leader is unhappy the whole room feels it; when they're happy, everyone works a little better.</p>
    </section>
  );
}
