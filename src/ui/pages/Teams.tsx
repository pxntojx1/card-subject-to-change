import { Linked } from '../links';
import { useEffect, useRef, useState } from 'react';
import type { GameCtx } from '../App';
import {
  type Team, type World, addToTeam, createTeam, disbandTeam, formatDate, nextPlayerShow, popularityIn, removeFromTeam, renameTeam, setLeader,
  suggestTeamName, lastTeamed, teamMatchDraft, teamProblem, teamsIn, teamsOf, turnOnTeam, STABLE_SIZE, TAG_SIZE,
  activeStorylines, factionPower, storyName,
} from '../../engine';
import { Avatar, Icon } from '../art';
import { Bar } from '../components';
import { worksFor } from '../../engine';

const KIND = { tag: 'tag team', stable: 'faction' } as const;

/** Tag teams and factions: who's in them, how well they gel, and forming, changing or breaking them up. */
export function TeamsPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const [forming, setForming] = useState<Team['kind'] | null>(null);
  const [message, setMessage] = useState('');
  const tags = teamsIn(world, me.id, 'tag').sort((a, b) => b.chemistry - a.chemistry);
  const stables = teamsIn(world, me.id, 'stable').sort((a, b) => b.memberIds.length - a.memberIds.length);
  const gone = Object.values(world.teams ?? {}).filter((t) => t.promotionId === me.id && t.disbandedDay !== undefined)
    .sort((a, b) => b.disbandedDay! - a.disbandedDay!);
  const next = nextPlayerShow(world);
  const say = setMessage;

  const ctx = {
    world, canBook: Boolean(next), onChange: refresh, onOpen: (id: string) => go({ name: 'wrestler', id }), say,
    onBook: (t: Team) => next && go({ name: 'booking', id: next.id, fromIdea: { seg: teamMatchDraft(world, t), postId: '' } }),
  };

  return (
    <div className="teams-page">
      <div className="titles-head">
        <div>
          <h2>Teams and factions</h2>
          <p className="muted">Teams that work together often build chemistry, and their tag matches rate higher than a pairing thrown together for the night.</p>
        </div>
        <div className="teams-new">
          <button className="pill primary" onClick={() => setForming('tag')}><Icon name="plus" size={16} /> Form a tag team</button>
          <button className="pill ghost" onClick={() => setForming('stable')}><Icon name="plus" size={16} /> Form a faction</button>
        </div>
      </div>
      <p className="small team-status" role="status">{message}</p>

      <section>
        <h3 className="teams-section">Tag teams <span className="muted small">{tags.length}</span></h3>
        {tags.length ? <div className="title-grid">{tags.map((t) => <TeamCard key={t.id} t={t} {...ctx} />)}</div>
          : <p className="muted">No tag teams yet. Pair two or three wrestlers to start building one.</p>}
      </section>

      <section>
        <h3 className="teams-section">Factions <span className="muted small">{stables.length}</span></h3>
        {stables.length ? <div className="title-grid">{stables.map((t) => <TeamCard key={t.id} t={t} {...ctx} />)}</div>
          : <p className="muted">No factions yet. A faction is 3 to 6 wrestlers behind a leader, who shares some of their popularity with the rest. Members not in a match can run in to help.</p>}
      </section>

      {gone.length > 0 && (
        <section className="panel retired-titles">
          <div className="panel-head"><h3>Broken up</h3></div>
          <ul>
            {gone.slice(0, 12).map((t) => (
              <li key={t.id}>
                <strong>{t.name}</strong>
                <span className="small muted"> {t.wins}-{t.losses}, {formatDate(world.startDate, t.formedDay, false)} to {formatDate(world.startDate, t.disbandedDay!, false)}. {t.log[t.log.length - 1]?.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {forming && <FormTeamDialog world={world} kind={forming} onClose={() => setForming(null)}
        onDone={(text) => { setForming(null); say(text); refresh(); }} />}
    </div>
  );
}

function TeamCard({ world, t, canBook, onBook, onChange, onOpen, say }: {
  world: World; t: Team; canBook: boolean; onBook: (t: Team) => void; onChange: () => void; onOpen: (id: string) => void; say: (s: string) => void;
}) {
  const me = world.promotions[world.playerPromotionId];
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(t.name);
  const [mode, setMode] = useState<null | 'add' | 'turn' | 'disband'>(null);
  const [pick, setPick] = useState('');
  const members = t.memberIds.map((id) => world.wrestlers[id]).filter(Boolean);
  const belts = Object.values(world.titles).filter((x) => !x.retired && x.holderIds.length && x.holderIds.every((id) => t.memberIds.includes(id)) && (x.division === 'tag' || x.division === 'trios'));
  const size = t.kind === 'tag' ? TAG_SIZE : STABLE_SIZE;
  const candidates = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, me.id) && !w.retired && !t.memberIds.includes(w.id) && !teamsOf(world, w.id).some((o) => o.kind === t.kind))
    .sort((a, b) => popularityIn(b, me.homeRegion) - popularityIn(a, me.homeRegion));
  const idle = world.day - lastTeamed(t);
  const close = () => { setMode(null); setPick(''); };

  return (
    <section className="panel title-card team-card">
      <header className="title-card-head">
        {renaming ? (
          <form className="rename" onSubmit={(e) => { e.preventDefault(); renameTeam(t, name); setRenaming(false); onChange(); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Team name" autoFocus maxLength={40} />
            <button className="pill primary small-pill" type="submit" disabled={!name.trim()}>Save</button>
            <button className="pill ghost small-pill" type="button" onClick={() => { setName(t.name); setRenaming(false); }}>Cancel</button>
          </form>
        ) : <h3>{t.name}</h3>}
        <p className="small muted">
          {t.wins}-{t.losses} as a unit. Together since {formatDate(world.startDate, t.formedDay, false)}
          {t.lastMatchDay !== undefined ? `, last teamed ${idle === 0 ? 'today' : `${idle} day${idle === 1 ? '' : 's'} ago`}` : ''}.
        </p>
        {belts.map((b) => <p key={b.id} className="small gold">{b.name} champions</p>)}
      </header>

      <ul className="team-members">
        {members.map((w) => (
          <li key={w.id}>
            <button className="linkish" onClick={() => onOpen(w.id)} aria-label={`Open ${w.name}`}><Avatar w={w} size={44} belt={belts.length > 0} /></button>
            <div>
              <button className="linkish team-member-name" onClick={() => onOpen(w.id)}>{w.name}</button>
              <div className="small muted">
                {t.leaderId === w.id ? 'Leader, ' : ''}{w.alignment}{(w.injuredUntil ?? -1) > world.day ? ', injured' : ''}{w.morale < 30 ? ', unhappy' : ''}
              </div>
            </div>
            {t.kind === 'stable' && t.leaderId !== w.id && (
              <button className="pill ghost small-pill" onClick={() => { setLeader(world, t, w.id); onChange(); }}>Make leader</button>
            )}
            {members.length > size.min && (
              <button className="rail-btn small-x" aria-label={`Remove ${w.name}`} title={`Remove ${w.name}`}
                onClick={() => { removeFromTeam(world, t, w.id); say(`${w.name} left ${t.name}.`); onChange(); }}><Icon name="close" size={18} /></button>
            )}
          </li>
        ))}
      </ul>

      <div className="title-prestige">
        <span className="small muted">Chemistry</span><Bar value={t.chemistry} /><span className="small">{Math.round(t.chemistry)}</span>
      </div>
      {t.kind === 'stable' && (() => {
        const rivals = teamsIn(world, t.promotionId, 'stable').sort((a, b) => factionPower(world, b) - factionPower(world, a));
        const rank = rivals.indexOf(t) + 1;
        const war = activeStorylines(world, t.promotionId).find((s) => s.factions && Object.values(s.factions).includes(t.id));
        return (
          <>
            <div className="title-prestige" title="The leader's popularity, the members' average and their chemistry">
              <span className="small muted">Power</span><Bar value={factionPower(world, t)} /><span className="small">{Math.round(factionPower(world, t))}</span>
            </div>
            <p className="small muted">{rivals.length > 1 ? (rank === 1 ? 'The strongest faction here.' : `Number ${rank} of ${rivals.length} factions here.`) : 'The only faction here.'}
              {war ? ` At war: ${storyName(world, war)}.` : ''}</p>
          </>
        );
      })()}
      {idle > 42 && <p className="small muted">They haven't teamed in a while, so the chemistry is fading.</p>}

      {t.log.length > 1 && (
        <details className="reign-defenses">
          <summary className="small">History</summary>
          <ul>{[...t.log].reverse().slice(0, 10).map((l, i) => <li key={i} className="small"><span>{formatDate(world.startDate, l.day, false)}</span><span><Linked text={l.text} /></span></li>)}</ul>
        </details>
      )}

      <div className="title-actions">
        {mode === 'add' ? (
          <>
            <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Wrestler to add">
              <option value="">Choose a wrestler</option>
              {candidates.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <button className="pill primary small-pill" disabled={!pick} onClick={() => { addToTeam(world, t, pick); say(`${world.wrestlers[pick].name} joined ${t.name}.`); close(); onChange(); }}>Add</button>
            <button className="pill ghost small-pill" onClick={close}>Cancel</button>
          </>
        ) : mode === 'turn' ? (
          <>
            <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Who turns on the group">
              <option value="">Who turns?</option>
              {members.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <button className="pill primary small-pill" disabled={!pick} onClick={() => { say(turnOnTeam(world, t, pick)); close(); onChange(); }}>Turn on them</button>
            <button className="pill ghost small-pill" onClick={close}>Cancel</button>
          </>
        ) : mode === 'disband' ? (
          <>
            <span className="small">Break up {t.name}?</span>
            <button className="pill primary small-pill" onClick={() => { disbandTeam(world, t, 'Broken up by management.'); say(`${t.name} broke up.`); close(); onChange(); }}>Break them up</button>
            <button className="pill ghost small-pill" onClick={close}>Cancel</button>
          </>
        ) : (
          <>
            <button className="pill small-pill" disabled={!canBook} title={canBook ? '' : 'No show scheduled'} onClick={() => onBook(t)}>Book a tag match</button>
            {members.length < size.max && <button className="pill ghost small-pill" onClick={() => setMode('add')}>Add member</button>}
            <button className="pill ghost small-pill" onClick={() => setRenaming(true)}>Rename</button>
            <button className="pill ghost small-pill" onClick={() => setMode('turn')}>Someone turns</button>
            <button className="pill ghost small-pill" onClick={() => setMode('disband')}>Break up</button>
          </>
        )}
      </div>
    </section>
  );
}

function FormTeamDialog({ world, kind, onClose, onDone }: { world: World; kind: Team['kind']; onClose: () => void; onDone: (text: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const me = world.promotions[world.playerPromotionId];
  const [picked, setPicked] = useState<string[]>([]);
  const [leader, setLeaderId] = useState('');
  const [n, setN] = useState(0);
  const [touched, setTouched] = useState(false);
  const [query, setQuery] = useState('');
  const gender = picked.length && picked.every((id) => world.wrestlers[id]?.gender === 'female') ? 'female' : me.womenOnly ? 'female' : 'male';
  const suggested = suggestTeamName(world, kind, me.id, gender, n);
  const [name, setName] = useState('');
  const shown = touched ? name : suggested;
  const size = kind === 'tag' ? TAG_SIZE : STABLE_SIZE;
  const roster = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, me.id) && !w.retired && w.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => popularityIn(b, me.homeRegion) - popularityIn(a, me.homeRegion));
  const problem = picked.length >= size.min ? teamProblem(world, me.id, kind, picked) : undefined;
  const valid = picked.length >= size.min && picked.length <= size.max && !problem && shown.trim().length >= 3;

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const toggle = (id: string) => setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : p.length >= size.max ? p : [...p, id]);

  return (
    <dialog ref={ref} className="seg-dialog nego form-team" aria-labelledby="form-team-h"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <form className="new-title" onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const t = createTeam(world, me.id, { name: shown, kind, memberIds: picked, leaderId: leader || picked[0] });
        onDone(`${t.name} ${kind === 'tag' ? 'is a team' : 'is born'}. Book them together to build chemistry.`);
      }}>
        <h2 id="form-team-h">Form a {KIND[kind]}</h2>
        <p className="small muted">
          {kind === 'tag' ? 'Pick 2 or 3 wrestlers.' : 'Pick 3 to 6 wrestlers and a leader.'} New groups start with little chemistry; it grows every time they work together.
        </p>
        <label>Name
          <span className="name-row">
            <input value={shown} onChange={(e) => { setTouched(true); setName(e.target.value); }} maxLength={40} />
            <button type="button" className="pill ghost small-pill" onClick={() => { setTouched(false); setN(n + 1); }}>Suggest another</button>
          </span>
        </label>
        <label>Members <span className="small">{picked.length} of {size.max} picked</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your roster" />
        </label>
        <ul className="team-picker" role="listbox" aria-multiselectable="true" aria-label="Members">
          {roster.map((w) => {
            const on = picked.includes(w.id);
            const other = teamsOf(world, w.id).find((o) => o.kind === kind);
            return (
              <li key={w.id}>
                <button type="button" role="option" aria-selected={on} className={on ? 'on' : ''} disabled={Boolean(other) || (!on && picked.length >= size.max)}
                  onClick={() => toggle(w.id)}>
                  <Avatar w={w} size={32} />
                  <span>{w.name}<span className="small muted"> {w.alignment}{other ? `, in ${other.name}` : ''}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
        {kind === 'stable' && picked.length > 0 && (
          <label>Leader
            <select value={leader || picked[0]} onChange={(e) => setLeaderId(e.target.value)}>
              {picked.map((id) => <option key={id} value={id}>{world.wrestlers[id].name}</option>)}
            </select>
          </label>
        )}
        {problem && <p className="small neg">{problem}</p>}
        <div className="nego-actions">
          <button className="pill primary" type="submit" disabled={!valid}>Form {KIND[kind]}</button>
          <button className="pill ghost" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
