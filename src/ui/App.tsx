import logoDark from './assets/logo-dark.png';
import logoLight from './assets/logo-light.png';
import { setTheme, useTheme } from './theme';
import { useMasonry, usePageEnter } from './motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Segment, duePress, quickPress, pressQuestions, delegatePress, unseenAlerts, dismissAlert,
  type World, type Post, needsAnswer, cardIssues, advanceDay, createGame, formatDate, formatMoney, eventsOn, startWorld, migrateWorld,
} from '../engine';
import { type SaveMeta, deleteSave, exportSave, importSave, listSaves, loadWorld, newSlot, saveWorld } from './storage';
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
import { TitlesPage } from './pages/Titles';
import { TeamsPage } from './pages/Teams';
import { LegendsPage } from './pages/Legends';
import { AcademyPage } from './pages/Academy';
import { Icon } from './art';
import { PromotionPage } from './pages/PromotionPage';
import { AlertStack, TalkDialog, type TalkAbout } from './TalkDialog';
import { GameOver } from './GameOver';
import { PressDialog } from './PressDialog';
import { Onboarding } from './Onboarding';
import { DayPassing, dayPosts } from './DayTicker';

export type Page =
  | { name: 'dashboard' } | { name: 'inbox'; id?: string } | { name: 'calendar' } | { name: 'roster' } | { name: 'tv' }
  | { name: 'event'; id: string } | { name: 'booking'; id: string; fromIdea?: { seg: Segment; postId: string } } | { name: 'live'; id: string } | { name: 'lab' } | { name: 'world' } | { name: 'company' } | { name: 'titles' } | { name: 'teams' } | { name: 'legends' } | { name: 'academy' } | { name: 'social' } | { name: 'wrestler'; id: string; negotiate?: boolean } | { name: 'promotion'; id: string };

export interface GameCtx {
  world: World;
  refresh: () => void;
  go: (p: Page) => void;
  /** Open a one-to-one talk with a wrestler, optionally about a report. */
  talk: (wrestlerId: string, about?: TalkAbout) => void;
}

const NAV: [Page['name'], string, string][] = [
  ['dashboard', 'Office', 'home'], ['inbox', 'Inbox', 'inbox'], ['social', 'Social', 'chat'], ['calendar', 'Calendar', 'calendar'], ['roster', 'Roster', 'roster'], ['academy', 'Academy', 'school'], ['company', 'Company', 'trophy'], ['titles', 'Titles', 'belt'], ['teams', 'Teams', 'team'], ['tv', 'Television', 'tv'],
];
/** Pages used less often, behind the gear button so the rail fits any screen. */
const MORE: [Page['name'], string, string][] = [
  ['legends', 'Legends', 'star'], ['world', 'World', 'world'], ['lab', 'Ratings Lab', 'lab'],
];

const SUB_TITLES: Partial<Record<Page['name'], string>> = {
  booking: 'Booking', event: 'Show report', live: 'Live', wrestler: 'Wrestler', promotion: 'Promotion',
};
/** The page's own name for the header, so every screen says where you are. */
function pageTitle(name: Page['name']): string {
  return [...NAV, ...MORE].find(([n]) => n === name)?.[1] ?? SUB_TITLES[name] ?? 'Office';
}

export function App() {
  const [world, setWorld] = useState<World | null>(null);
  const [loading, setLoading] = useState(true);
  const [slot, setSlot] = useState<string | null>(null);
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [creating, setCreating] = useState(false);
  const [, setVersion] = useState(0);
  // Page history for the back and forward buttons.
  const [nav, setNav] = useState<{ stack: Page[]; i: number }>({ stack: [{ name: 'dashboard' }], i: 0 });
  const page = nav.stack[nav.i];
  const setPage = useCallback((p: Page) => setNav((n) => {
    if (JSON.stringify(n.stack[n.i]) === JSON.stringify(p)) return n;
    const stack = [...n.stack.slice(0, n.i + 1), p].slice(-60);
    return { stack, i: stack.length - 1 };
  }), []);
  const resetNav = () => setNav({ stack: [{ name: 'dashboard' }], i: 0 });
  const canBack = nav.i > 0;
  const canForward = nav.i < nav.stack.length - 1;
  const back = useCallback(() => setNav((n) => (n.i > 0 ? { ...n, i: n.i - 1 } : n)), []);
  const forward = useCallback(() => setNav((n) => (n.i < n.stack.length - 1 ? { ...n, i: n.i + 1 } : n)), []);
  useEffect(() => {
    // Mouse side buttons and Alt+arrows, like a browser.
    const onMouse = (e: MouseEvent) => { if (e.button === 3) { e.preventDefault(); back(); } if (e.button === 4) { e.preventDefault(); forward(); } };
    const onKey = (e: KeyboardEvent) => { if (e.altKey && e.key === 'ArrowLeft') back(); if (e.altKey && e.key === 'ArrowRight') forward(); };
    window.addEventListener('mouseup', onMouse);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mouseup', onMouse); window.removeEventListener('keydown', onKey); };
  }, [back, forward]);
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState<{ id: string; about?: TalkAbout } | null>(null);
  const [pressId, setPressId] = useState<string | null>(null);
  const [dayFx, setDayFx] = useState<{ day: number; posts: Post[]; then?: Page } | null>(null);
  /** A message someone is waiting on that arrived while our show was on: opened on the next Advance. */
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);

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
    if (w) { setWorld(migrateWorld(w)); setSlot(s); resetNav(); }
    setLoading(false);
  };
  const toMenu = async () => {
    if (world && slot) await saveWorld(world, slot);
    setWorld(null);
    setSlot(null);
    setCreating(false);
    setSaves(await listSaves());
  };

  /**
   * Play out one day. Stops for a card to book or the press; otherwise shows
   * our show if it ran, or opens the inbox when someone is waiting on an answer.
   */
  const advance = useCallback(() => {
    if (!world) return;
    const pending = pendingMsg && world.inbox.find((m) => m.id === pendingMsg && needsAnswer(m));
    setPendingMsg(null);
    if (pending) { setPage({ name: 'inbox', id: pending.id }); return; }
    setBusy(true);
    // Let the button repaint before the simulation.
    setTimeout(() => {
      const seen = new Set(world.inbox.map((m) => m.id));
      const playedDay = world.day;
      const res = advanceDay(world);
      if (res.status === 'needs_booking') setPage({ name: 'booking', id: res.eventId });
      else if (res.status === 'press') setPressId(res.pressId);
      else {
        const waiting = world.inbox.find((m) => !seen.has(m.id) && needsAnswer(m));
        const ours = res.simulated.find((id) => world.events[id].promotionId === world.playerPromotionId);
        if (ours && waiting) setPendingMsg(waiting.id);
        const then: Page | undefined = ours ? { name: 'live', id: ours } : waiting ? { name: 'inbox', id: waiting.id } : undefined;
        // The day passes first; where we land comes after.
        if (world.day > playedDay) setDayFx({ day: world.day, posts: dayPosts(world, playedDay), then });
        else if (then) setPage(then);
      }
      setBusy(false);
      refresh();
    }, 10);
  }, [world, refresh, pendingMsg]);

  /** The top button (Advance, Book the show or Run show): Space presses it. */
  const nextBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Whether the focused control got there by mouse (Space then means Advance) or by keyboard.
    let byPointer = false;
    const onPointer = () => { byPointer = true; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') byPointer = false;
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // A button reached with the keyboard keeps Space for itself; one just clicked with the mouse doesn't.
      if (t?.closest('button, a, summary, [role="button"]') && !byPointer) return;
      if (!nextBtn.current || nextBtn.current.disabled) return;
      e.preventDefault();
      nextBtn.current.click();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onPointer, true); };
  }, []);

  const mainRef = useRef<HTMLElement>(null);
  usePageEnter(mainRef, page.name === 'live' ? 'live' : `${loading}:${page.name}:${'id' in page ? page.id : ''}`);
  useMasonry(mainRef, `${loading}:${Boolean(world)}`);
  const theme = useTheme();

  if (loading) return <div className="splash">Loading…</div>;
  if (!world && !creating) {
    return (
      <TitleScreen saves={saves} onLoad={(s) => void load(s)} onNew={() => setCreating(true)}
        onDelete={(s) => { void deleteSave(s).then(listSaves).then(setSaves); }}
        onExport={(s) => void exportSave(s)}
        onImport={async (f) => { const err = await importSave(f); setSaves(await listSaves()); return err; }} />
    );
  }
  if (!world) {
    return (
      <NewGame
        onBack={() => setCreating(false)}
        onStart={(w) => { const s = newSlot(); setWorld(w); setSlot(s); setCreating(false); resetNav(); void saveWorld(w, s); }}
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
  const showReady = Boolean(todayOurs?.card?.length) && !cardIssues(world, todayOurs!, todayOurs!.card!).some((i) => i.level === 'error');
  /** Play today with our show on it, then watch it live. */
  const runShow = (id: string) => {
    const seen = new Set(world.inbox.map((m) => m.id));
    const r = advanceDay(world);
    if (r.status === 'press') { setPressId(r.pressId); refresh(); return; }
    if (r.status === 'needs_booking') { setPage({ name: 'booking', id: r.eventId }); refresh(); return; }
    const waiting = world.inbox.find((m) => !seen.has(m.id) && needsAnswer(m));
    if (waiting) setPendingMsg(waiting.id);
    setPage({ name: 'live', id }); refresh();
  };


  return (
    <div className="app">
      <nav className="rail" aria-label="Sections">
        <div className="rail-brand">
          <img className="rail-logo-img" src={theme === 'dark' ? logoLight : logoDark} alt="Card Subject To Change" width={44} height={48} />
          <span className="rail-company" title={me.name}><span className="rail-abbr">{me.abbr}</span><span className="rail-name">{me.name}</span></span>
        </div>
        {NAV.map(([name, label, icon]) => (
          <button key={name} className={`rail-btn ${page.name === name ? 'active' : ''}`} onClick={() => setPage({ name } as Page)}
            aria-label={label} aria-current={page.name === name ? 'page' : undefined}>
            <Icon name={icon} size={21} />
            <span className="rail-label">{label}</span>
            <span className="rail-tip">{label}</span>
            {name === 'inbox' && unread > 0 && <span className="rail-badge">{unread > 99 ? '99+' : unread}</span>}
          </button>
        ))}
        <span className="spacer" />
        <MoreMenu current={page.name} onPick={(name) => setPage({ name } as Page)} onMenu={() => void toMenu()} />
      </nav>

      <div className="stage">
        <header className="topbar">
          <div className="history-btns">
            <button className="icon-btn" aria-label="Back" title="Back (Alt+Left)" disabled={!canBack} onClick={back}><Icon name="prev" size={18} /></button>
            <button className="icon-btn" aria-label="Forward" title="Forward (Alt+Right)" disabled={!canForward} onClick={forward}><Icon name="next" size={18} /></button>
          </div>
          <div className="greeting">
            <h1 className="promo-title">{pageTitle(page.name)}</h1>
            <div className="today-line">
              <span key={world.day} className="muted date-tick">{me.name}, {formatDate(world.startDate, world.day)}</span>
              {due && <button className="tag hot" onClick={() => setPressId(due.id)}><Icon name="mic" size={14} /> Press conference</button>}
              {todayOurs && <button className="tag hot" onClick={() => setPage({ name: 'booking', id: todayOurs.id })}>{todayOurs.name} is tonight</button>}
            </div>
          </div>
          {page.name !== 'live' && <div className="advance">
            {todayOurs ? (
              // Show day: the calendar only moves once the show runs, and it only runs from its booking page,
              // so pressing Advance (or Space) can never start a show by accident.
              <button ref={nextBtn} className="pill primary" disabled={busy || !!dayFx || !!world.gameOver}
                title={showReady ? `${todayOurs.name} is tonight: review the card and run it` : 'Book the card first'}
                onClick={() => setPage({ name: 'booking', id: todayOurs.id })}>
                {showReady ? 'Advance' : 'Book the show'} <Icon name="next" size={16} />
              </button>
            ) : (
              <button ref={nextBtn} className="pill primary" disabled={busy || !!dayFx || !!world.gameOver} onClick={advance}
                title="Advance one day (Space)">
                Advance <Icon name="next" size={16} />
              </button>
            )}
          </div>}
        </header>
        <main ref={mainRef}>
          {page.name === 'dashboard' && <Dashboard {...ctx} />}
          {page.name === 'inbox' && <InboxPage {...ctx} openId={page.id} key={page.id ?? 'inbox'} />}
          {page.name === 'calendar' && <CalendarPage {...ctx} />}
          {page.name === 'roster' && <RosterPage {...ctx} />}
          {page.name === 'tv' && <TelevisionPage {...ctx} />}
          {page.name === 'event' && <EventPage {...ctx} id={page.id} />}
          {page.name === 'booking' && <BookingPage {...ctx} id={page.id} fromIdea={page.fromIdea} key={page.id + (page.fromIdea?.postId ?? '')} onRun={runShow} />}
          {page.name === 'live' && <LiveShow {...ctx} id={page.id} />}
          {page.name === 'social' && <SocialPage {...ctx} />}
          {page.name === 'wrestler' && <ProfilePage {...ctx} id={page.id} negotiate={page.negotiate} key={page.id + String(page.negotiate)} />}
          {page.name === 'lab' && <RatingsLab {...ctx} />}
          {page.name === 'world' && <WorldPage {...ctx} />}
          {page.name === 'company' && <CompanyPage {...ctx} />}
          {page.name === 'titles' && <TitlesPage {...ctx} />}
          {page.name === 'teams' && <TeamsPage {...ctx} />}
          {page.name === 'legends' && <LegendsPage {...ctx} />}
          {page.name === 'academy' && <AcademyPage {...ctx} />}
          {page.name === 'promotion' && <PromotionPage {...ctx} id={page.id} key={page.id} />}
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
      {dayFx && <DayPassing key={dayFx.day} world={world} day={dayFx.day} posts={dayFx.posts} onDone={() => { const t = dayFx.then; setDayFx(null); if (t) setPage(t); }} />}
      {world.onboarded === false && <Onboarding world={world} onDone={refresh} />}
      {world.gameOver && <GameOver world={world} onMenu={() => void toMenu()} onStay={() => setPage({ name: 'company' })} />}
      {talking && world.wrestlers[talking.id] && (
        <TalkDialog world={world} w={world.wrestlers[talking.id]} about={talking.about} onClose={() => setTalking(null)} onDone={refresh} />
      )}

    </div>
  );
}

/** The gear button: less-used pages and the way back to the main menu. */
function MoreMenu({ current, onPick, onMenu }: { current: Page['name']; onPick: (name: Page['name']) => void; onMenu: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const inside = MORE.some(([n]) => n === current);
  const theme = useTheme();
  return (
    <div className="more-menu" ref={ref}>
      <button className={`rail-btn ${inside || open ? 'active' : ''}`} aria-label="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="gear" size={21} /><span className="rail-label">More</span>{!open && <span className="rail-tip">More</span>}
      </button>
      {open && (
        <div className="more-pop" role="menu">
          {MORE.map(([name, label, icon]) => (
            <button key={name} role="menuitem" className={current === name ? 'on' : ''} onClick={() => { setOpen(false); onPick(name); }}>
              <Icon name={icon} size={18} /> {label}
            </button>
          ))}
          <hr />
          <button role="menuitem" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /> {theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <button role="menuitem" onClick={() => { setOpen(false); onMenu(); }}><Icon name="exit" size={18} /> Save and go to main menu</button>
        </div>
      )}
    </div>
  );
}

export { formatMoney };
