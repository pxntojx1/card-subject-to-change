import { Linked, WLink } from '../links';
import type { GameCtx } from '../App';
import {
  type Wrestler, HOF_CLASS_SIZE, ageOf, careerLine, farewellDraft, formatDate, hofCandidates, hofClass, hofProblem, induct, legacyOf,
  nextPlayerShow,
} from '../../engine';
import { Avatar } from '../art';
import { Bar } from '../components';
import { worksFor } from '../../engine';

/** Farewell tours, the Hall of Fame, who can join it, and who retired lately. */
export function LegendsPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const year = new Date(Date.parse(`${world.startDate}T00:00:00Z`) + world.day * 86_400_000).getUTCFullYear();
  const touring = Object.values(world.wrestlers).filter((w) => w.farewell && worksFor(w, me.id));
  const hof = [...(world.hallOfFame ?? [])].reverse();
  const years = [...new Set(hof.map((h) => h.year))];
  const left = HOF_CLASS_SIZE - hofClass(world).length;
  const candidates = hofCandidates(world).slice(0, 12);
  const recent = Object.values(world.wrestlers)
    .filter((w) => w.retired && !w.legend && w.retiredDay !== undefined && world.day - w.retiredDay <= 365)
    .sort((a, b) => b.retiredDay! - a.retiredDay!);
  const open = (id: string) => go({ name: 'wrestler', id });
  const next = nextPlayerShow(world);

  const stageFor = (w: Wrestler) => Object.values(world.events)
    .filter((e) => e.promotionId === me.id && !e.result && e.kind === 'special' && e.day >= world.day && e.day <= w.farewell!.byDay)
    .sort((a, b) => a.day - b.day)[0] ?? next;

  return (
    <div className="legends-page">
      <div className="titles-head">
        <div>
          <h2>Legends</h2>
          <p className="muted">Farewells, retirements and the {me.abbr} Hall of Fame.</p>
        </div>
      </div>

      {touring.length > 0 && (
        <section className="panel">
          <div className="panel-head"><h3>Farewell tours</h3></div>
          <ul className="legend-rows">
            {touring.map((w) => {
              const stage = stageFor(w);
              return (
                <li key={w.id}>
                  <button className="linkish" onClick={() => open(w.id)} aria-label={`Open ${w.name}`}><Avatar w={w} size={44} /></button>
                  <div>
                    <strong><WLink id={w.id} /></strong>
                    <div className="small muted">Retires after their farewell match, or on {formatDate(world.startDate, w.farewell!.byDay, false)}</div>
                  </div>
                  {stage && <button className="pill primary small-pill" onClick={() => go({ name: 'booking', id: stage.id, fromIdea: { seg: farewellDraft(world, w), postId: '' } })}>Book it on {stage.name}</button>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h3 className="teams-section">Hall of Fame <span className="muted small">{hof.length} inducted</span></h3>
        {hof.length === 0 && <p className="muted">Nobody yet. Induct up to {HOF_CLASS_SIZE} retired wrestlers a year; fans love a night of nostalgia.</p>}
        {years.map((y) => (
          <div key={y} className="hof-class">
            <h4>Class of {y}</h4>
            <div className="hof-grid">
              {hof.filter((h) => h.year === y).map((h) => {
                const w = world.wrestlers[h.wrestlerId];
                return (
                  <button key={h.wrestlerId} className="hof-card" onClick={() => w && open(w.id)}>
                    {w && <Avatar w={w} size={96} shape="portrait" />}
                    <strong>{h.name}</strong>
                    <span className="small muted"><Linked text={h.summary} /></span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h3>Eligible for the class of {year}</h3>
          <span className="small muted">{left > 0 ? `${left} of ${HOF_CLASS_SIZE} spots left` : 'This year\'s class is full'}</span>
        </div>
        {candidates.length === 0 && <p className="small muted">No retired wrestler has the career for it yet.</p>}
        <ul className="legend-rows">
          {candidates.map(({ w, legacy }) => {
            const why = hofProblem(world, w);
            const parts = legacyOf(world, w).parts;
            return (
              <li key={w.id}>
                <button className="linkish" onClick={() => open(w.id)} aria-label={`Open ${w.name}`}><Avatar w={w} size={44} /></button>
                <div>
                  <button className="linkish legend-name" onClick={() => open(w.id)}>{w.name}</button>
                  <div className="small muted">{careerLine(world, w)}. Legacy points: {parts.filter(([, v]) => v > 0).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(', ')}</div>
                </div>
                <div className="legend-score"><Bar value={legacy} /><span className="small">{legacy}</span></div>
                <button className="pill small-pill" disabled={Boolean(why)} title={why ?? ''} onClick={() => { induct(world, w); refresh(); }}>Induct</button>
              </li>
            );
          })}
        </ul>
      </section>

      {recent.length > 0 && (
        <section className="panel retired-titles">
          <div className="panel-head"><h3>Retired this past year</h3></div>
          <ul>
            {recent.slice(0, 20).map((w) => (
              <li key={w.id}>
                <button className="linkish" onClick={() => open(w.id)}><strong>{w.name}</strong></button>
                <span className="small muted">, <Linked text={`retired at ${ageOf(w, w.retiredDay!)}${w.retiredFrom && world.promotions[w.retiredFrom] ? ` from ${world.promotions[w.retiredFrom].abbr}` : ''} on ${formatDate(world.startDate, w.retiredDay!, false)}. Legacy: ${legacyOf(world, w).score}.`} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
