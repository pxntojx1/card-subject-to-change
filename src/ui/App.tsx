import { useCallback, useEffect, useState } from 'react';
import { type Segment, outLabel, duePress, quickPress, pressQuestions, delegatePress, unseenAlerts, dismissAlert,
  type World, advanceDay, createGame, formatDate, formatMoney, eventsOn, startWorld, migrateWorld, popularityIn,
} from '../engine';
import { type SaveMeta, deleteSave, listSaves, loadWorld, newSlot, saveWorld } from './storage';
import { TitleScreen } from './TitleScreen';
import { NewGame } from './NewGame';
import { Dashboard } from './pages/Dashboard';
import { CalendarPage } from './pages/Calendar';
import { RosterPage } from './pages/Roster';
import { TelevisionPage } from './pages/Television';
import { EventPage } from './pages/EventPage';
import { RatingsLab } from './pages/RatingsLab';
import { WorldPage } from './pages/WorldPage';
import { InboxPage } from './pages/Inbox';
import { BookingPage } from './pages/Booking';
import { LiveShow } from './pages/LiveShow';
import { SocialPage } from './pages/Social';
import { ProfilePage } from './pages/Profile';
import { CompanyPage } from './pages/Company';
import { AcademyPage } from './pages/Academy';
import { Avatar, Icon } from './art';
import { AlertStack, TalkDialog, type TalkAbout } from './TalkDialog';
import { GameOver } from './GameOver';
import { PressDialog } from './PressDialog';
import { Onboarding } from './Onboarding';

export type Page =
  | { name: 'dashboard' } | { name: 'inbox' } | { name: 'calendar' } | { name: 'roster' } | { name: 'tv' }
  | { name: 'event'; id: string } | { name: 'booking'; id: string; fromIdea?: { seg: Segment; postId: string } } | { name: 'live'; id: string } | { name: 'lab' } | { name: 'world' } | { name: 'company' } | { name: 'academy' } | { name: 'social' } | { name: 'wrestler'; id: string; negotiate?: boolean };

export interface GameCtx {
  world: World;
  refresh: () => void;
  go: (p: Page) => void;
  /** Open a one-to-one talk with a wrestler, optionally about a report. */
  talk: (wrestlerId: string, about?: TalkAbout) => void;
}

const NAV: [Page['name'], string, string][] = [
  ['dashboard', 'Office', 'home'], ['inbox', 'Inbox', 'inbox'], ['social', 'Social', 'chat'], ['calendar', 'Calendar', 'calendar'], ['roster', 'Roster', 'roster'], ['academy', 'Academy', 'school'], ['company', 'Company', 'trophy'],
  ['tv', 'Television', 'tv'], ['world', 'World', 'world'], ['lab', 'Ratings Lab', 'lab'],
];

export function App() {
  const [world, setWorld] = useState<World | null>(null);
  const [loading, setLoading] = useState(true);
  const [slot, setSlot] = useState<string | null>(null);
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [creating, setCreating] = useState(false);
  const [, setVersion] = useState(0);
  const [page, setPage] = useState<Page>({ name: 'dashboard' });
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState<{ id: string; about?: TalkAbout } | null>(null);
  const [pressId, setPressId] = useState<string | null>(null);

  useEffect(() => {
    listSaves().then((s) => { setSaves(s); setLoading(false); });
  }, []);

  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
    if (world && slot) void saveWorld(world, slot);
  }, [world, slot]);

  const load = async (s: string) => {
    setLoading(true);
    const w = await loadWorld(s);
    if (w) { setWorld(migrateWorld(w)); setSlot(s); setPage({ name: 'dashboard' }); }
    setLoading(false);
  };
  const toMenu = async () => {
    if (world && slot) await saveWorld(world, slot);
    setWorld(null);
    setSlot(null);
    setCreating(false);
    setSaves(await listSaves());
  };

  /** Advance until `days` have passed or a show of ours needs booking. */
  const advance = useCallback((days: number, untilOurShow = false) => {
    if (!world) return;
    setBusy(true);
    // Let the button repaint before a long simulation.
    setTimeout(() => {
      for (let i = 0; i < days; i++) {
        const res = advanceDay(world);
        if (res.status === 'needs_booking') {
          setPage({ name: 'booking', id: res.eventId });
          break;
        }
        if (res.status === 'press') { setPressId(res.pressId); break; }
        if (untilOurShow && res.simulated.some((id) => world.events[id].promotionId === world.playerPromotionId)) {
          const ours = res.simulated.find((id) => world.events[id].promotionId === world.playerPromotionId)!;
          setPage({ name: 'live', id: ours });
          break;
        }
      }
      setBusy(false);
      refresh();
    }, 10);
  }, [world, refresh]);

  if (loading) return <div className="splash">Loading…</div>;
  if (!world && !creating) {
    return (
      <TitleScreen saves={saves} onLoad={(s) => void load(s)} onNew={() => setCreating(true)}
        onDelete={(s) => { void deleteSave(s).then(listSaves).then(setSaves); }} />
    );
  }
  if (!world) {
    return (
      <NewGame
        onBack={() => setCreating(false)}
        onStart={(w) => { const s = newSlot(); setWorld(w); setSlot(s); setCreating(false); setPage({ name: 'dashboard' }); void saveWorld(w, s); }}
        createDefault={(seed, promotionId, matchStyle) => createGame({ seed, playerPromotionId: promotionId, matchStyle })}
        startImported={startWorld}
      />
    );
  }

  const ctx: GameCtx = { world, refresh, go: setPage, talk: (id, about) => setTalking({ id, about }) };
  const alerts = unseenAlerts(world).filter((a) => a.day >= world.day - 14);
  const me = world.promotions[world.playerPromotionId];
  const unread = world.inbox.filter((m) => !m.read || (m.actions?.length && !m.answered)).length;
  const due = duePress(world);
  const quick = quickPress(world);
  const pressConf = pressId ? world.press?.queue.find((c) => c.id === pressId) : undefined;
  const todayOurs = eventsOn(world, world.day).find((e) => e.promotionId === me.id && !e.result);

  const roster = Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === me.id && !w.retired);
  const champs = new Set(Object.values(world.titles).filter((t) => t.promotionId === me.id).flatMap((t) => t.holderIds));
  const rail = [...roster].sort((a, b) => popularityIn(b, me.homeRegion) - popularityIn(a, me.homeRegion)).slice(0, 9);

  return (
    <div className="app">
      <nav className="rail" aria-label="Sections">
        <div className="rail-logo" title={me.name}>{me.abbr}</div>
        {NAV.map(([name, label, icon]) => (
          <button key={name} className={`rail-btn ${page.name === name ? 'active' : ''}`} onClick={() => setPage({ name } as Page)}
            aria-label={label} aria-current={page.name === name ? 'page' : undefined}>
            <Icon name={icon} size={21} />
            <span className="rail-tip">{label}</span>
            {name === 'inbox' && unread > 0 && <span className="rail-badge">{unread > 99 ? '99+' : unread}</span>}
          </button>
        ))}
        <span className="spacer" />
        <button className="rail-btn" aria-label="Save and go to main menu" onClick={() => void toMenu()}>
          <Icon name="exit" size={21} /><span className="rail-tip">Main menu</span>
        </button>
      </nav>

      <div className="stage">
        <header className="topbar">
          <div className="greeting">
            <h1 className="promo-title">{me.name}</h1>
            <div className="today-line">
              <span className="muted">{formatDate(world.startDate, world.day)}</span>
              {due && <button className="tag hot" onClick={() => setPressId(due.id)}><Icon name="mic" size={14} /> Press conference</button>}
              {todayOurs && <button className="tag hot" onClick={() => setPage({ name: 'booking', id: todayOurs.id })}>{todayOurs.name} is tonight</button>}
            </div>
          </div>
          <div className={`money-pill ${me.money < 0 ? 'neg' : ''}`} title="Bank balance">{formatMoney(me.money)}</div>
          <div className="advance">
            <button className="pill" disabled={busy || !!world.gameOver} onClick={() => advance(1)}>Next day</button>
            <button className="pill" disabled={busy || !!world.gameOver} onClick={() => advance(7)}>+1 week</button>
            <button className="pill primary" disabled={busy || !!world.gameOver} onClick={() => advance(60, true)}>
              {busy ? 'Simulating…' : 'Go to next show'} <Icon name="next" size={16} />
            </button>
          </div>
        </header>
        <main>
          {page.name === 'dashboard' && <Dashboard {...ctx} />}
          {page.name === 'inbox' && <InboxPage {...ctx} />}
          {page.name === 'calendar' && <CalendarPage {...ctx} />}
          {page.name === 'roster' && <RosterPage {...ctx} />}
          {page.name === 'tv' && <TelevisionPage {...ctx} />}
          {page.name === 'event' && <EventPage {...ctx} id={page.id} />}
          {page.name === 'booking' && <BookingPage {...ctx} id={page.id} fromIdea={page.fromIdea} key={page.id + (page.fromIdea?.postId ?? '')} onRun={(id) => { const r = advanceDay(world); if (r.status === 'press') { setPressId(r.pressId); refresh(); return; } setPage({ name: 'live', id }); refresh(); }} />}
          {page.name === 'live' && <LiveShow {...ctx} id={page.id} />}
          {page.name === 'social' && <SocialPage {...ctx} />}
          {page.name === 'wrestler' && <ProfilePage {...ctx} id={page.id} negotiate={page.negotiate} key={page.id + String(page.negotiate)} />}
          {page.name === 'lab' && <RatingsLab {...ctx} />}
          {page.name === 'world' && <WorldPage {...ctx} />}
          {page.name === 'company' && <CompanyPage {...ctx} />}
          {page.name === 'academy' && <AcademyPage {...ctx} />}
        </main>
      </div>

      <AlertStack world={world} alerts={alerts}
        onTalk={(a) => { dismissAlert(world, a.id); setTalking({ id: a.wrestlerIds[0], about: { kind: a.kind, source: a.source, text: a.text } }); refresh(); }}
        onDismiss={(a) => { dismissAlert(world, a.id); refresh(); }}
        onDismissAll={() => { for (const a of unseenAlerts(world)) dismissAlert(world, a.id); refresh(); }} />
      {quick.length > 0 && !pressConf && (
        <section className="quick-stack" aria-label="Quick questions">
          {quick.slice(0, 1).map((c) => {
            const q = pressQuestions(world, c)[0];
            if (!q) return null;
            return (
              <article key={c.id} className="alert-card quick-card">
                <header><span className="post-pic insider" aria-hidden="true"><Icon name="mic" size={16} /></span><strong>{q.reporter}, {q.outlet}</strong><span className="post-badge insider">Quick question</span></header>
                <p>{q.text}</p>
                <div className="row">
                  <button className="pill primary small-pill" onClick={() => setPressId(c.id)}>Answer</button>
                  <button className="pill ghost small-pill" onClick={() => { delegatePress(world, c.id); refresh(); }}>No comment</button>
                </div>
              </article>
            );
          })}
        </section>
      )}
      {pressConf && <PressDialog key={pressConf.id} world={world} conf={pressConf} onClose={() => setPressId(null)} onDone={refresh} />}
      {world.onboarded === false && <Onboarding world={world} onDone={refresh} />}
      {world.gameOver && <GameOver world={world} onMenu={() => void toMenu()} onStay={() => setPage({ name: 'company' })} />}
      {talking && world.wrestlers[talking.id] && (
        <TalkDialog world={world} w={world.wrestlers[talking.id]} about={talking.about} onClose={() => setTalking(null)} onDone={refresh} />
      )}

      <aside className="people" aria-label="Top stars">
        <button className="people-btn" aria-label="Inbox" onClick={() => setPage({ name: 'inbox' })}>
          <Icon name="bell" size={20} />{unread > 0 && <span className="dot-new" />}
        </button>
        <div className="people-list">
          {rail.map((w) => {
            const hurt = (w.injuredUntil ?? -1) > world.day;
            const status = hurt ? 'injured' : champs.has(w.id) ? 'champion' : 'available';
            return (
              <button key={w.id} className="person" onClick={() => setPage({ name: 'wrestler', id: w.id })}
                aria-label={`${w.name}, ${hurt ? outLabel(w).toLowerCase() : champs.has(w.id) ? 'champion' : 'available'}`}>
                <Avatar w={w} size={44} />
                <span className={`status status-${status}`} />
                <span className="rail-tip left">{w.name}{hurt ? ` (${outLabel(w).toLowerCase()})` : champs.has(w.id) ? ' (champion)' : ''}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export { formatMoney };
