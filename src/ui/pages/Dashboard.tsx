import { useState } from 'react';
import { WLinks, TLink, SideLink } from '../links';
import type { GameCtx, Page } from '../App';
import { confidenceLabel } from './Company';
import {
  type ScheduledEvent, type World, contractForTemplate, formatDate, upcomingEvents, popularityIn,
  overallRating, regionName, participantsOf, starsLabel, mean,
  promotionTitles, type Segment, type Wrestler,
} from '../../engine';
import { Score } from '../components';
import { Avatar, Icon, ShowTile, StatBlob } from '../art';
import { isOpen, nightOf, tapingOf, toDoList, worksFor, type ToDo } from '../../engine';

const VENUE: Record<string, string> = { bar: 'Bar', hall: 'Hall', arena: 'Arena', big_arena: 'Big arena', stadium: 'Stadium' };

function showKind(e: ScheduledEvent) {
  return e.flagship ? 'Flagship special' : e.kind === 'special' ? 'Special' : e.kind === 'weekly_tv' ? 'Weekly TV' : e.kind === 'taping' ? 'TV taping' : 'House show';
}

function broadcast(world: World, e: ScheduledEvent) {
  const tv = contractForTemplate(world, e.templateId);
  return tv ? world.networks[tv.networkId].name : e.kind === 'special' ? 'PPV and streaming' : 'Live crowd only';
}

function daysAway(world: World, day: number) {
  const d = day - world.day;
  return d === 0 ? 'Tonight' : d === 1 ? 'Tomorrow' : `In ${d} days`;
}

/** Small ring gauge, 0-100. */
function Ring({ value, label, display }: { value: number; label: string; display?: string }) {
  const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
  return (
    <div className="ring">
      <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
        <circle cx="34" cy="34" r={r} className="ring-track" />
        <circle cx="34" cy="34" r={r} className="ring-value" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 34 34)" />
      </svg>
      <strong>{display ?? Math.round(v)}</strong>
      <span className="small muted">{label}</span>
    </div>
  );
}

/** The main event as a fight poster: the wrestlers' portraits, facing off. */
function Billboard({ world, seg, fallback }: { world: World; seg?: Segment; fallback: Wrestler[] }) {
  const sides: string[][] = !seg
    ? fallback.map((w) => [w.id])
    : seg.kind === 'match' ? seg.sides.slice(0, 4) : [seg.participants.slice(0, 3)];
  const big = sides.length <= 2;
  const size = big ? 150 : sides.length > 2 ? 92 : 112;
  const title = seg?.kind === 'match' && seg.titleId ? world.titles[seg.titleId]?.name : undefined;
  const versus = !seg || seg.kind === 'match';
  return (
    <div className={`billboard ${seg ? '' : 'ghost'}`} aria-label={seg ? 'Main event' : 'Your top draws'}>
      <span className="bill-kicker">{title ?? (seg ? (seg.kind === 'match' ? 'Main event' : 'Closing segment') : 'Who headlines?')}</span>
      <div className="bill-faces">
        {sides.map((ids, i) => {
          const ws = ids.map((id) => world.wrestlers[id]).filter(Boolean);
          return (
            <div key={i} className="bill-side-wrap">
              {i > 0 && versus && <span className="bill-vs" aria-hidden="true">vs</span>}
              <div className="bill-side">
                <div className="bill-pics">{ws.slice(0, 1).map((w) => <Avatar key={w.id} w={w} size={size} shape="portrait" belt={Boolean(title)} />)}</div>
                <strong className="bill-name"><SideLink ids={ws.map((w) => w.id)} /></strong>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TODO_ICON: Record<ToDo['kind'], string> = { match: 'calendar', show: 'calendar', promise: 'handshake', contract: 'pen', reply: 'inbox', tv: 'tv', press: 'mic', owner: 'trophy' };
const TODO_SHOWN = 4;

/** What's waiting on the player, the most urgent first. */
function ToDoPanel({ world, go }: Pick<GameCtx, 'world' | 'go'>) {
  const [all, setAll] = useState(false);
  const list = toDoList(world);
  if (!list.length) return null;
  const open = (t: ToDo) => go((t.to.id ? { name: t.to.page, id: t.to.id } : { name: t.to.page }) as Page);
  return (
    <section className="card-panel todo">
      <div className="panel-head"><h3>To do</h3>{list.length > TODO_SHOWN && <button className="linkish" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${list.length}`}</button>}</div>
      <ul className="todo-list">
        {(all ? list : list.slice(0, TODO_SHOWN)).map((t) => {
          const left = t.day === undefined ? undefined : t.day - world.day;
          return (
            <li key={t.id}>
              <button className="todo-row" onClick={() => open(t)}>
                <Icon name={TODO_ICON[t.kind]} size={18} />
                <span>{t.text}</span>
                {left !== undefined && <span className={`small ${left <= 7 ? 'neg' : 'muted'}`}>{left <= 0 ? 'Today' : left === 1 ? 'Tomorrow' : `${left} days`}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Dashboard({ world, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  // Recorded episodes only have to air: there's nothing left to book on them.
  const upcoming = upcomingEvents(world, me.id, 35).filter((e) => isOpen(e)).sort((a, b) => nightOf(a) - nightOf(b) || a.day - b.day);
  const next = upcoming[0];
  const later = upcoming.slice(1, 5);
  const taping = next && tapingOf(world, next);
  const recent = Object.values(world.events).filter((e) => e.promotionId === me.id && e.result).sort((a, b) => b.day - a.day).slice(0, 4);
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, me.id) && !w.retired);
  const byPop = [...roster].sort((a, b) => popularityIn(b, me.homeRegion) - popularityIn(a, me.homeRegion));
  const titles = promotionTitles(world, me.id);
  const avgShow = recent.length ? mean(recent.map((e) => e.result!.rating)) : 0;
  const morale = roster.length ? mean(roster.map((w) => w.morale)) : 0;

  const mainSeg = next?.card?.length ? ([...next.card].reverse().find((sg) => sg.kind === 'match') ?? next.card[next.card.length - 1]) : undefined;
  const heroFaces = mainSeg ? participantsOf(mainSeg).map((id) => world.wrestlers[id]).filter(Boolean).slice(0, 4) : [];

  return (
    <div className="office">
      <section className="hero">
        <div className="hero-copy">
          <div className="pills">
            <span className="tag on-hero">{next ? showKind(next) : 'Nothing scheduled'}</span>
            {next && <span className="tag on-hero soft">{broadcast(world, next)}</span>}
          </div>
          <h2 className="hero-title">{next ? next.name : 'No shows on the calendar'}</h2>
          {next && (
            <p className="hero-meta">
              <span>{daysAway(world, nightOf(next))}, {formatDate(world.startDate, nightOf(next))}</span><br />
              {taping && <><span>Recorded at {taping.name}, airs {formatDate(world.startDate, next.day, false)}</span><br /></>}
              <span>{VENUE[(taping ?? next).venueSize] ?? next.venueSize} in {regionName(next.region)}, {next.durationMinutes} minutes</span>
            </p>
          )}
          {next && (
            <div className="hero-actions">
              <button className="pill primary" onClick={() => go({ name: 'booking', id: next.id })}>
                {next.card?.length ? 'Edit the card' : 'Book this show'}
              </button>
              <span className="hero-status">
                {next.card?.length
                  ? <>{next.card.length} segments booked{heroFaces.length > 0 && <>, main event: <WLinks ids={heroFaces.map((w) => w.id)} sep=" vs " /></>}</>
                  : 'The card is empty'}
              </span>
            </div>
          )}
        </div>
        {next && <Billboard world={world} seg={mainSeg} fallback={byPop.slice(0, 2)} />}
      </section>

      <div className="office-side">
      <ToDoPanel world={world} go={go} />
      <section className="card-panel upcoming">
        <div className="panel-head"><h3>Coming up</h3><button className="linkish" onClick={() => go({ name: 'calendar' })}>Calendar</button></div>
        {later.length === 0 && <p className="muted">Nothing else in the next five weeks.</p>}
        <ul className="show-list">
          {later.map((e) => (
            <li key={e.id}>
              <button className="show-row" onClick={() => go({ name: 'booking', id: e.id })}>
                <ShowTile abbr={me.abbr} kind={e.kind} flagship={e.flagship} size={46} />
                <span className="show-row-text">
                  <strong>{e.name}</strong>
                  <span className="small muted">{formatDate(world.startDate, e.day, false)}, {broadcast(world, e)}{e.night !== undefined && <>, <span>recorded {formatDate(world.startDate, e.night, false)}</span></>}</span>
                </span>
                <span className={`state ${e.card?.length ? 'ok' : 'todo'}`}>{e.card?.length ? 'Booked' : 'Book'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      </div>

      <section className="results">
        <div className="panel-head"><h3>Recent shows</h3></div>
        {recent.length === 0 && <p className="muted">Your first results will show up here after the opening show.</p>}
        <div className="result-row">
          {recent.map((e) => (
            <button key={e.id} className="result-card" onClick={() => go({ name: 'event', id: e.id })}>
              <span className="result-stars">{starsLabel(e.result!.rating)}</span>
              <strong>{e.name}</strong>
              <span className="small muted">{formatDate(world.startDate, e.day, false)}</span>
              <span className="small">
                {e.result!.tvRating !== undefined
                  ? `${e.result!.tvRating.toFixed(2)} TV rating`
                  : `${e.result!.attendance.toLocaleString('en-US')} fans`}
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="office-trio">
      <section className="card-panel stats">
        <div className="panel-head"><h3>Company</h3><span className="small muted">{me.size}, based in {regionName(me.homeRegion)}</span></div>
        <div className="stats-body">
          <StatBlob value={String(Math.round(me.popularity[me.homeRegion] ?? 0))} label="Popularity at home" size={200} />
          <div className="rings">
            <Ring value={me.prestige} label="Prestige" />
            <Ring value={avgShow} label="Show rating" display={recent.length ? String(Math.round(avgShow)) : "–"} />
            <Ring value={morale} label="Morale" />
          </div>
        </div>
        <dl className="facts">
          <div><dt>Roster</dt><dd>{roster.length}</dd></div>
          {world.board && <div><dt>Owner</dt><dd><button className="linkish" onClick={() => go({ name: 'board' })}>{confidenceLabel(world.board.confidence)} ({Math.round(world.board.confidence)})</button></dd></div>}
        </dl>
      </section>

      <section className="card-panel champions">
        <div className="panel-head"><h3>Champions</h3><button className="linkish" onClick={() => go({ name: 'titles' })}>Titles</button></div>
        <ul className="champ-list">
          {titles.slice(0, 5).map((t) => {
            const holders = t.holderIds.map((id) => world.wrestlers[id]).filter(Boolean);
            return (
              <li key={t.id}>
                <span className="champ-faces">
                  {holders.length ? holders.slice(0, 2).map((w) => <Avatar key={w.id} w={w} size={40} />) : <span className="vacant">?</span>}
                </span>
                <span className="show-row-text">
                  <strong>{holders.length ? holders.map((w, i) => <span key={w.id}>{i > 0 && ' & '}<button className="linkish name-link" onClick={() => go({ name: 'wrestler', id: w.id })}>{w.name}</button></span>) : 'Vacant'}</strong>
                  <span className="small muted"><TLink id={t.id} /></span>
                </span>
                <span className="small muted" title="Title prestige"><Score value={t.prestige} /></span>
              </li>
            );
          })}
        </ul>
        {titles.length > 5 && <button className="linkish small more-link" onClick={() => go({ name: 'titles' })}>All {titles.length} titles</button>}
      </section>

      <section className="card-panel stars-panel">
        <div className="panel-head"><h3>Top stars</h3><button className="linkish" onClick={() => go({ name: 'roster' })}>Roster</button></div>
        <ul className="champ-list">
          {byPop.slice(0, 5).map((w) => (
            <li key={w.id}>
              <Avatar w={w} size={40} />
              <span className="show-row-text">
                <strong><button className="linkish name-link" onClick={() => go({ name: 'wrestler', id: w.id })}>{w.name}</button></strong>
                <span className={`small side-${w.alignment}`}>{w.alignment === 'face' ? 'Face' : w.alignment === 'heel' ? 'Heel' : 'Tweener'}</span>
              </span>
              <span className="duo">
                <span className="small muted">Overall</span> <Score value={overallRating(w.attrs)} />
                <span className="small muted">Pop</span> <Score value={popularityIn(w, me.homeRegion)} />
              </span>
            </li>
          ))}
        </ul>
      </section>
      </div>
    </div>
  );
}
