import { useCallback, useEffect, useState } from 'react';
import {
  type World, type ScheduledEvent, advanceDay, autoBook, createGame, formatDate, formatMoney, Rng, eventsOn, startWorld,
} from '../engine';
import { loadWorld, saveWorld } from './storage';
import { NewGame } from './NewGame';
import { Dashboard } from './pages/Dashboard';
import { CalendarPage } from './pages/Calendar';
import { RosterPage } from './pages/Roster';
import { TelevisionPage } from './pages/Television';
import { EventPage } from './pages/EventPage';
import { RatingsLab } from './pages/RatingsLab';
import { WorldPage } from './pages/WorldPage';
import { InboxPage } from './pages/Inbox';
import { BookingPreview } from './pages/BookingPreview';

export type Page =
  | { name: 'dashboard' } | { name: 'inbox' } | { name: 'calendar' } | { name: 'roster' } | { name: 'tv' }
  | { name: 'event'; id: string } | { name: 'lab' } | { name: 'world' };

export interface GameCtx {
  world: World;
  refresh: () => void;
  go: (p: Page) => void;
}

const NAV: [Page['name'], string][] = [
  ['dashboard', 'Office'], ['inbox', 'Inbox'], ['calendar', 'Calendar'], ['roster', 'Roster'],
  ['tv', 'Television'], ['world', 'World'], ['lab', 'Ratings Lab'],
];

export function App() {
  const [world, setWorld] = useState<World | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setVersion] = useState(0);
  const [page, setPage] = useState<Page>({ name: 'dashboard' });
  const [pendingBooking, setPendingBooking] = useState<ScheduledEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  useEffect(() => {
    loadWorld().then((w) => { if (w) setWorld(w); setLoading(false); });
  }, []);

  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
    if (world) void saveWorld(world);
  }, [world]);

  /** Advance until `days` have passed or a show of ours needs booking. */
  const advance = useCallback((days: number, untilOurShow = false) => {
    if (!world) return;
    setBusy(true);
    // Let the button repaint before a long simulation.
    setTimeout(() => {
      for (let i = 0; i < days; i++) {
        const res = advanceDay(world);
        if (res.status === 'needs_booking') {
          setPendingBooking(world.events[res.eventId]);
          break;
        }
        if (untilOurShow && res.simulated.some((id) => world.events[id].promotionId === world.playerPromotionId)) {
          const ours = res.simulated.find((id) => world.events[id].promotionId === world.playerPromotionId)!;
          setPage({ name: 'event', id: ours });
          break;
        }
      }
      setBusy(false);
      refresh();
    }, 10);
  }, [world, refresh]);

  if (loading) return <div className="splash">Loading…</div>;
  if (!world) {
    return (
      <NewGame
        onStart={(w) => { setWorld(w); setPage({ name: 'dashboard' }); void saveWorld(w); }}
        createDefault={(seed, promotionId) => createGame({ seed, playerPromotionId: promotionId })}
        startImported={startWorld}
      />
    );
  }

  const ctx: GameCtx = { world, refresh, go: setPage };
  const me = world.promotions[world.playerPromotionId];
  const unread = world.inbox.filter((m) => !m.read).length;
  const todayOurs = eventsOn(world, world.day).find((e) => e.promotionId === me.id && !e.result);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">{me.abbr}</span>
          <div>
            <div className="brand-name">{me.name}</div>
            <div className="muted small">Card Subject To Change</div>
          </div>
        </div>
        <div className="today">
          <div className="date">{formatDate(world.startDate, world.day)}</div>
          <div className="muted small">{todayOurs ? `Show day: ${todayOurs.name}` : 'No show today'}</div>
        </div>
        <div className={`money ${me.money < 0 ? 'neg' : ''}`}>{formatMoney(me.money)}</div>
        <div className="advance">
          <button disabled={busy} onClick={() => advance(1)}>Next day</button>
          <button disabled={busy} onClick={() => advance(7)}>+1 week</button>
          <button className="primary" disabled={busy} onClick={() => advance(60, true)}>Continue to our next show ▸</button>
        </div>
      </header>
      <nav className="tabs">
        {NAV.map(([name, label]) => (
          <button key={name} className={page.name === name ? 'active' : ''} onClick={() => setPage({ name } as Page)}>
            {label}{name === 'inbox' && unread > 0 && <span className="badge">{unread}</span>}
          </button>
        ))}
        <span className="spacer" />
        {confirmNew
          ? <><span className="small muted">Abandon this save?</span><button className="primary" onClick={() => { setConfirmNew(false); setWorld(null); }}>Yes, new game</button><button className="ghost" onClick={() => setConfirmNew(false)}>Cancel</button></>
          : <button className="ghost" onClick={() => setConfirmNew(true)}>New game</button>}
      </nav>
      <main>
        {page.name === 'dashboard' && <Dashboard {...ctx} />}
        {page.name === 'inbox' && <InboxPage {...ctx} />}
        {page.name === 'calendar' && <CalendarPage {...ctx} />}
        {page.name === 'roster' && <RosterPage {...ctx} />}
        {page.name === 'tv' && <TelevisionPage {...ctx} />}
        {page.name === 'event' && <EventPage {...ctx} id={page.id} />}
        {page.name === 'lab' && <RatingsLab {...ctx} />}
        {page.name === 'world' && <WorldPage {...ctx} />}
      </main>
      {pendingBooking && (
        <BookingPreview
          world={world}
          event={pendingBooking}
          onGenerate={() => {
            const rng = new Rng(world.rngState);
            pendingBooking.card = autoBook(world, pendingBooking, rng);
            world.rngState = rng.state;
            refresh();
          }}
          onRun={() => {
            const id = pendingBooking.id;
            setPendingBooking(null);
            advanceDay(world);
            setPage({ name: 'event', id });
            refresh();
          }}
          onClose={() => setPendingBooking(null)}
        />
      )}
    </div>
  );
}

export { formatMoney };
