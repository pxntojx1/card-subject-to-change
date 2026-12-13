import type { GameCtx } from '../App';
import { Panel, Score } from '../components';
import { type StaffMember, type StaffRole, ROLE_LABEL, STAFF_TARGET, fireStaff, formatMoney, freeStaff, hireStaff, staffAsking, staffOf } from '../../engine';

const ROLES: [StaffRole, string][] = [
  ['agent', 'Road agents lay out the matches with the wrestlers. A good one lifts a match, most of all when the wrestlers are green. Each can produce 3 matches a night.'],
  ['referee', 'Referees call the matches. A poor one can blow a count in front of everyone. Each can work 4 matches a night.'],
];

/** The backstage crew: who you have, what they cost, and who is free to hire. */
export function StaffPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const name = (s: StaffMember) => s.formerWrestlerId && world.wrestlers[s.formerWrestlerId]
    ? <button className="linkish name-link" onClick={() => go({ name: 'wrestler', id: s.formerWrestlerId! })}>{s.name}</button> : s.name;
  return (
    <div className="grid company staff-page">
      {ROLES.map(([role, blurb]) => {
        const mine = staffOf(world, me.id, role);
        const free = freeStaff(world, role).slice(0, 8);
        return (
          <Panel key={role} title={`${ROLE_LABEL[role]}s`} actions={<span className="small muted">{mine.length} on staff, {STAFF_TARGET[me.size]} recommended</span>}>
            <p className="small muted">{blurb}</p>
            {mine.length === 0 ? <p className="small warn">Nobody. Every match will suffer for it.</p> : (
              <table className="plain-table staff-table">
                <thead><tr><th>Name</th><th>Skill</th><th>Salary</th><th /></tr></thead>
                <tbody>
                  {mine.map((s) => (
                    <tr key={s.id}>
                      <td>{name(s)}</td><td><Score value={s.skill} /></td><td className="small">{formatMoney(s.salary)}/wk</td>
                      <td><button className="pill ghost small" title={`Two weeks' pay: ${formatMoney(s.salary * 2)}`} onClick={() => { fireStaff(world, s); refresh(); }}>Let go</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <h4 className="small staff-free">Available</h4>
            <table className="plain-table staff-table">
              <tbody>
                {free.map((s) => (
                  <tr key={s.id}>
                    <td>{name(s)}{s.formerWrestlerId ? <span className="small muted"> (former wrestler)</span> : null}</td><td><Score value={s.skill} /></td><td className="small">{formatMoney(staffAsking(s, me.size))}/wk</td>
                    <td><button className="pill small" onClick={() => { hireStaff(world, s, me.id); refresh(); }}>Hire</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        );
      })}
    </div>
  );
}
