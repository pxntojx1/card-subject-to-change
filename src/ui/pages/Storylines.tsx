import { useState } from 'react';
import type { GameCtx } from '../App';
import {
  MAX_STORYLINES, PHASE_PATIENCE, STORIES, STORY_KINDS, type StoryCast, type StoryKind, type Storyline,
  activeStorylines, bookBeat, currentAsk, daysLeft, dropStoryline, gradeWord, pastStorylines, phaseInfo, roleName,
  rosterOf, startStoryline, storyGrade, storyIdeas, storyName, storyProblem, teamsIn, titleOfChampion, upcomingEvents,
} from '../../engine';
import { Avatar } from '../art';
import { Bar, Panel } from '../components';
import { formatDate, isOpen } from '../../engine';

/** Scripted storylines: what is running, what to book next, and new ones to start. */
export function StorylinesPage({ world, refresh, go }: GameCtx) {
  const pid = world.playerPromotionId;
  const active = activeStorylines(world, pid);
  const past = pastStorylines(world, pid).slice(0, 20);
  return (
    <div className="grid">
      <Panel title="Running now" wide actions={<span className="small muted">{active.length} of {MAX_STORYLINES}</span>}>
        {active.length === 0 && <p className="small muted">No storylines running. Pick an idea below or write your own. Each one asks for one thing per show; book it and the story moves on.</p>}
        <div className="story-list">
          {active.map((s) => <StoryCard key={s.id} s={s} world={world} refresh={refresh} go={go} />)}
        </div>
      </Panel>
      <NewStory world={world} refresh={refresh} />
      <Panel title="Finished and dropped" wide>
        {past.length === 0 && <p className="small muted">Nothing yet.</p>}
        {past.length > 0 && (
          <table className="plain-table">
            <thead><tr><th>Storyline</th><th>Ran</th><th>Segments</th><th>How it went</th></tr></thead>
            <tbody>
              {past.map((s) => (
                <tr key={s.id}>
                  <td>{storyName(world, s)}</td>
                  <td className="small muted">{formatDate(world.startDate, s.startDay, false)} to {formatDate(world.startDate, s.endedDay!, false)}</td>
                  <td className="small">{s.beats.length ? Math.round(storyGrade(s)) : '–'}</td>
                  <td className="small">{s.outcome === 'finished' ? gradeWord(storyGrade(s)) : <span className="muted">{s.log[s.log.length - 1]?.text ?? 'Dropped'}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

function StoryCard({ s, world, refresh, go }: Pick<GameCtx, 'world' | 'refresh' | 'go'> & { s: Storyline }) {
  const shows = upcomingEvents(world, world.playerPromotionId, 35).filter((e) => isOpen(e) && e.kind !== 'house_show');
  const [showId, setShowId] = useState(shows[0]?.id ?? '');
  const [msg, setMsg] = useState<string>();
  const [logOpen, setLogOpen] = useState(false);
  const left = daysLeft(world, s);
  const faces = STORIES[s.kind].roles.map((r) => world.wrestlers[s.cast[r.id]]).filter(Boolean);
  const book = () => {
    const ev = world.events[showId];
    if (!ev) { setMsg('Pick a show.'); return; }
    const err = bookBeat(world, s, ev);
    if (err) { setMsg(err); return; }
    refresh();
    go({ name: 'booking', id: ev.id });
  };
  return (
    <article className="story-card">
      <header className="story-head">
        <span className="story-faces">{faces.map((w) => <Avatar key={w.id} w={w} size={40} />)}</span>
        <span className="story-title">
          <strong>{STORIES[s.kind].name}</strong>
          <span className="small muted">{STORIES[s.kind].roles.map((r, i) => <span key={r.id}>{i > 0 && ', '}<span>{r.label}</span>: {roleName(world, s, r.id)}</span>)}</span>
        </span>
        <span className="story-heat"><Bar value={s.heat} /><span className="small">Fan interest {Math.round(s.heat)}</span></span>
      </header>
      <ol className="story-phases" aria-label="Phases">
        {s.phases.map((id, i) => {
          const info = phaseInfo(id);
          const state = i < s.phase ? 'done' : i === s.phase ? 'now' : 'next';
          return (
            <li key={`${id}${i}`} className={`story-phase ${state}`} aria-current={state === 'now' ? 'step' : undefined}>
              <span className="story-dot" aria-hidden="true">{state === 'done' ? '✓' : i + 1}</span>
              <span className="small">{info.title}{info.twist && <span className="story-twist">Twist</span>}</span>
            </li>
          );
        })}
      </ol>
      <p className="story-ask"><strong>Next:</strong> {currentAsk(world, s)}</p>
      <p className={`small ${left < 0 ? 'neg' : 'muted'}`}>
        {left >= 0 ? `Fans will wait ${left} more day${left === 1 ? '' : 's'} before losing interest.` : `Fans are losing interest: nothing has happened for ${world.day - s.phaseDay - (s.idleDays ?? 0)} days.`}
      </p>
      <div className="row story-actions">
        {shows.length > 0 ? (
          <>
            <select className="fsel" value={showId} aria-label="Show" onChange={(e) => { setShowId(e.target.value); setMsg(undefined); }}>
              {shows.map((e) => <option key={e.id} value={e.id}>{e.name}, {formatDate(world.startDate, e.day, false)}</option>)}
            </select>
            <button className="pill primary small-pill" onClick={book}>Add to this show</button>
          </>
        ) : <span className="small muted">No shows in the next five weeks.</span>}
        <span className="spacer" />
        <button className="linkish small" onClick={() => setLogOpen(!logOpen)}>{logOpen ? 'Hide story so far' : 'Story so far'}</button>
        <button className="pill ghost small-pill" onClick={() => { dropStoryline(world, s, 'You dropped it.'); refresh(); }}>Drop</button>
      </div>
      {msg && <p className="small neg">{msg}</p>}
      {logOpen && (
        <ul className="story-log small">
          {s.log.map((l, i) => <li key={i}><span className="muted">{formatDate(world.startDate, l.day, false)}</span> {l.text}</li>)}
        </ul>
      )}
    </article>
  );
}

function NewStory({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const pid = world.playerPromotionId;
  const ideas = storyIdeas(world, pid);
  const [kind, setKind] = useState<StoryKind>('betrayal');
  const [cast, setCast] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string>();
  const roster = rosterOf(world, pid).filter((w) => !w.retired).sort((a, b) => a.name.localeCompare(b.name));
  const stables = teamsIn(world, pid, 'stable');
  const champions = roster.filter((w) => titleOfChampion(world, pid, w.id));
  const def = STORIES[kind];
  const spec: StoryCast = kind === 'faction_war'
    ? { kind, cast: {}, factions: { a: cast.a ?? '', b: cast.b ?? '' } }
    : { kind, cast, ...(kind === 'title_chase' && cast.champion ? { titleId: titleOfChampion(world, pid, cast.champion)?.id } : {}) };
  const problem = storyProblem(world, pid, spec);
  const start = (c: StoryCast) => {
    const r = startStoryline(world, pid, c);
    if (typeof r === 'string') { setMsg(r); return; }
    setMsg(undefined);
    setCast({});
    refresh();
  };
  return (
    <>
      <Panel title="Ideas for your roster">
        {ideas.length === 0 && <p className="small muted">No ideas right now. Tag teams, champions, factions and hot young talent all suggest stories.</p>}
        <ul className="story-ideas">
          {ideas.slice(0, 6).map((idea, i) => (
            <li key={i}>
              <span><strong>{STORIES[idea.kind].name}</strong><br /><span className="small muted">{idea.why}</span></span>
              <button className="pill small-pill" onClick={() => start(idea)}>Start</button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Write your own">
        <div className="story-kinds" role="radiogroup" aria-label="Kind of story">
          {STORY_KINDS.map((k) => (
            <button key={k} role="radio" aria-checked={k === kind} className={`story-kind${k === kind ? ' on' : ''}`} onClick={() => { setKind(k); setCast({}); setMsg(undefined); }}>
              <strong>{STORIES[k].name}</strong>
              <span className="small muted">{STORIES[k].blurb}</span>
            </button>
          ))}
        </div>
        <ol className="story-phases" aria-label="Phases">
          {def.phases.map((p, i) => <li key={p} className="story-phase next"><span className="story-dot" aria-hidden="true">{i + 1}</span><span className="small">{phaseInfo(p).title}{phaseInfo(p).twist && <span className="story-twist">Twist</span>}</span></li>)}
        </ol>
        <div className="god-grid">
          {def.roles.map((r) => (
            <label key={r.id} className="god-field"><span className="small muted">{r.label}</span>
              <select value={cast[r.id] ?? ''} onChange={(e) => { setCast({ ...cast, [r.id]: e.target.value }); setMsg(undefined); }}>
                <option value="">Pick…</option>
                {kind === 'faction_war'
                  ? stables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)
                  : (kind === 'title_chase' && r.id === 'champion' ? champions : roster).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </label>
          ))}
        </div>
        {kind === 'faction_war' && stables.length < 2 && <p className="small muted">You need two factions for this one.</p>}
        <div className="row">
          <button className="pill primary" disabled={Boolean(problem)} title={problem} onClick={() => start(spec)}>Start storyline</button>
          {problem && Object.keys(cast).length > 0 && <span className="small muted">{problem}</span>}
        </div>
        {msg && <p className="small neg">{msg}</p>}
        <p className="small muted">A phase left waiting more than {PHASE_PATIENCE} days cools the fans off. Twists change things for real: turns, new feuds, rematches.</p>
      </Panel>
    </>
  );
}
