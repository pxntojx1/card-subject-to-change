import { ELink, SideLink, TLink } from './links';
import { useMemo, useState } from 'react';
import {
  MATCH_TYPES, TOURNAMENT_SIZES, cancelTournament, createTournament, drawRating, entrantName, forfeitMatch, formatDate, isBooked,
  nextPlayerShow, promotionTitles, roundName, teamsIn, tournamentSegment, tournamentsOf,
  type MatchType, type Tournament, type World,
} from '../engine';
import { Avatar } from './art';
import type { Page } from './App';
import { FilterBar, NO_FILTER, feuding, matchesFilter } from './WrestlerFilter';
import { worksFor } from '../engine';

const TYPES = (Object.keys(MATCH_TYPES) as MatchType[]).filter((k) => MATCH_TYPES[k].sides === 2);

function Bracket({ world, t, onChange, go }: { world: World; t: Tournament; onChange: () => void; go: (p: Page) => void }) {
  const next = nextPlayerShow(world);
  const [msg, setMsg] = useState('');
  return (
    <div className="bracket" style={{ gridTemplateColumns: `repeat(${t.rounds.length}, minmax(180px, 1fr))` }}>
      {t.rounds.map((round, r) => (
        <div key={r} className="bracket-round">
          <h4>{roundName(t, r)}</h4>
          <div className="bracket-col">
            {round.map((m, slot) => {
              const ready = m.sides[0] && m.sides[1] && m.winner === undefined;
              const booked = ready && isBooked(world, t, r, slot);
              return (
                <div key={slot} className={`bracket-match ${m.winner !== undefined ? 'done' : ''}`}>
                  {[0, 1].map((i) => {
                    const side = m.sides[i];
                    const w = side ? world.wrestlers[side[0]] : undefined;
                    return (
                      <div key={i} className={`bracket-side ${m.winner === i ? 'won' : m.winner !== undefined ? 'lost' : ''}`}>
                        {w ? <Avatar w={w} size={22} /> : <span className="bracket-blank" />}
                        <span className={side ? '' : 'muted'}>{side ? <SideLink ids={side} /> : entrantName(world, side)}</span>
                      </div>
                    );
                  })}
                  <div className="bracket-meta small muted">
                    {m.winner !== undefined
                      ? (m.forfeit ? 'Forfeit' : m.rating !== undefined ? <>Rated {m.rating}{m.eventId && world.events[m.eventId] ? <>, <ELink id={m.eventId} /></> : ''}</> : '')
                      : booked ? 'On the card' : ready ? (
                        <span className="bracket-actions">
                          {next && <button className="link-btn" onClick={() => go({ name: 'booking', id: next.id, fromIdea: { seg: tournamentSegment(world, t, r, slot), postId: '' } })}>Book on {next.name}</button>}
                          {([0, 1] as const).map((i) => (
                            <button key={i} className="link-btn" title="If they can't compete, the other side moves on without a match"
                              onClick={() => { const why = forfeitMatch(world, t.id, r, slot, i === 0 ? 1 : 0); setMsg(why); if (!why) onChange(); }}>
                              {entrantName(world, m.sides[i])} withdraws
                            </button>
                          ))}
                        </span>
                      ) : 'Waiting'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {msg && <p className="neg small">{msg}</p>}
    </div>
  );
}

function NewTournament({ world, onDone }: { world: World; onDone: () => void }) {
  const me = world.promotions[world.playerPromotionId];
  const [name, setName] = useState('');
  const [type, setType] = useState<MatchType>('singles');
  const [size, setSize] = useState<number>(8);
  const [picked, setPicked] = useState<string[]>([]);
  const [seeded, setSeeded] = useState(true);
  const [prize, setPrize] = useState('');
  const [filter, setFilter] = useState(NO_FILTER);
  const [problem, setProblem] = useState('');
  const perSide = MATCH_TYPES[type].perSide;
  const inFeud = useMemo(() => feuding(world), [world]);

  // Entrants: wrestlers for singles, tag teams for two-person types, factions for six-man.
  const pool = useMemo(() => {
    if (perSide === 1) {
      return Object.values(world.wrestlers)
        .filter((w) => worksFor(w, me.id) && !w.retired && matchesFilter(world, w, filter, inFeud))
        .sort((a, b) => drawRating(b, me.homeRegion) - drawRating(a, me.homeRegion))
        .map((w) => ({ key: w.id, ids: [w.id], label: w.name, lead: w.id }));
    }
    return teamsIn(world, me.id, perSide === 2 ? 'tag' : 'stable')
      .filter((t) => t.memberIds.length >= perSide)
      .map((t) => ({ key: t.id, ids: t.memberIds.slice(0, perSide), label: t.name, lead: t.memberIds[0] }));
  }, [world, me, perSide, filter, inFeud]);

  const toggle = (key: string) => setPicked(picked.includes(key) ? picked.filter((k) => k !== key) : picked.length < size ? [...picked, key] : picked);
  const fill = () => setPicked([...picked, ...pool.map((p) => p.key).filter((k) => !picked.includes(k))].slice(0, size));
  const titles = promotionTitles(world, me.id);
  const start = () => {
    const entrants = picked.map((k) => pool.find((p) => p.key === k)?.ids).filter((x): x is string[] => !!x);
    const res = createTournament(world, { name, matchType: type, entrants, seeded, prizeTitleId: prize || undefined });
    if (typeof res === 'string') setProblem(res); else onDone();
  };

  return (
    <div className="panel new-tournament">
      <h3>New tournament</h3>
      <div className="create-grid">
        <label>Name <input value={name} maxLength={40} placeholder={`${me.abbr} Grand Prix`} onChange={(e) => setName(e.target.value)} /></label>
        <label>Match type <select value={type} onChange={(e) => { setType(e.target.value as MatchType); setPicked([]); }}>
          {TYPES.map((k) => <option key={k} value={k}>{MATCH_TYPES[k].label}</option>)}
        </select></label>
        <label>Entrants <select value={size} onChange={(e) => { const n = Number(e.target.value); setSize(n); setPicked(picked.slice(0, n)); }}>
          {TOURNAMENT_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select></label>
        <label>Prize <select value={prize} onChange={(e) => setPrize(e.target.value)}>
          <option value="">The win and the momentum</option>
          {titles.map((t) => <option key={t.id} value={t.id}>A shot at the {t.name}</option>)}
        </select></label>
      </div>
      <label className="check-row small"><input type="checkbox" checked={seeded} onChange={(e) => setSeeded(e.target.checked)} /> Seed by drawing power, so the biggest names meet late (off: in the order you pick them)</label>
      {perSide === 1 && <FilterBar value={filter} onChange={setFilter} compact />}
      <div className="row">
        <span className="small">{picked.length} of {size} picked</span>
        <button className="pill ghost small-pill" onClick={fill} disabled={picked.length >= size}>Fill with the biggest names</button>
        {picked.length > 0 && <button className="pill ghost small-pill" onClick={() => setPicked([])}>Clear</button>}
      </div>
      {pool.length === 0 && <p className="small muted">{perSide === 1 ? 'No one matches these filters.' : `You need ${perSide === 2 ? 'tag teams' : 'factions of three or more'} for this match type.`}</p>}
      <div className="entrant-grid">
        {pool.map((p) => {
          const n = picked.indexOf(p.key);
          const w = world.wrestlers[p.lead];
          return (
            <button key={p.key} className={`entrant ${n >= 0 ? 'on' : ''}`} aria-pressed={n >= 0} onClick={() => toggle(p.key)}>
              {w && <Avatar w={w} size={28} />}<span>{p.label}</span>{n >= 0 && <span className="entrant-n">{n + 1}</span>}
            </button>
          );
        })}
      </div>
      <div className="row">
        <button className="primary" onClick={start} disabled={picked.length !== size}>Start the tournament</button>
        <button className="pill ghost" onClick={onDone}>Cancel</button>
      </div>
      {problem && <div className="neg small">{problem}</div>}
    </div>
  );
}

export function TournamentsSection({ world, refresh, go }: { world: World; refresh: () => void; go: (p: Page) => void }) {
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const list = tournamentsOf(world, world.playerPromotionId);
  return (
    <section className="tournaments">
      <div className="titles-head">
        <div>
          <h2>Tournaments</h2>
          <p className="muted">Brackets of 4, 8 or 16. Book each match on any show; winners move on by themselves.</p>
        </div>
        {!creating && <button className="pill primary" onClick={() => setCreating(true)}>New tournament</button>}
      </div>
      {creating && <NewTournament world={world} onDone={() => { setCreating(false); refresh(); }} />}
      {list.length === 0 && !creating && <p className="muted">No tournaments yet.</p>}
      {list.map((t) => (
        <div key={t.id} className="panel tournament">
          <div className="row">
            <h3>{t.name}</h3>
            <span className="small muted">{MATCH_TYPES[t.matchType].label}, started {formatDate(world.startDate, t.startDay, false)}{t.prize && world.titles[t.prize.titleId] ? <>, prize: a shot at the <TLink id={t.prize.titleId} /></> : ''}</span>
            <span className="spacer" />
            {t.winner ? <span className="gold small">Won by <SideLink ids={t.winner} /></span>
              : confirm === t.id ? (
                <>
                  <span className="small">Cancel this tournament?</span>
                  <button className="pill small-pill primary" onClick={() => { cancelTournament(world, t.id); setConfirm(null); refresh(); }}>Yes, cancel it</button>
                  <button className="pill small-pill ghost" onClick={() => setConfirm(null)}>Keep</button>
                </>
              ) : <button className="pill small-pill ghost" onClick={() => setConfirm(t.id)}>Cancel</button>}
          </div>
          <Bracket world={world} t={t} onChange={refresh} go={go} />
        </div>
      ))}
    </section>
  );
}
