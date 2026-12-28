import { ComparePage } from './pages/Compare';
import { CompareTray } from './CompareTray';
import logoDark from './assets/logo-dark.png';
import logoLight from './assets/logo-light.png';
import { useTheme } from './theme';
import { getLang, keepNames } from './i18n';
import { worldNames } from './worldNames';
import { useMasonry, usePageEnter } from './motion';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Segment, duePress, quickPress, pressQuestions, delegatePress, unseenAlerts, dismissAlert,
  type World, type Post, needsAnswer, advanceDay, cardsTonight, episodesAt, tapingOf, createGame, formatDate, formatMoney, eventsOn, startWorld, migrateWorld,
  pendingToDecide,
} from '../engine';
import { type SaveMeta, deleteSave, exportSave, exportWorld, importSave, keepStorage, listSaves, loadWorld, newSlot, restoreBackup, saveWorld } from './storage';
import { CopyReport, ErrorBoundary } from './ErrorBoundary';
import { noteError, setReportPage } from './report';
import { TitleScreen } from './TitleScreen';
import { NewGame } from './NewGame';
import { Dashboard } from './pages/Dashboard';
import { CalendarPage, HistoryPage, ShowsPage } from './pages/Calendar';
import { RosterPage } from './pages/Roster';
import { TelevisionPage } from './pages/Television';
import { EventPage } from './pages/EventPage';
import { RatingsLab } from './pages/RatingsLab';
import { WorldPage } from './pages/WorldPage';
import { InboxPage } from './pages/Inbox';
import { BookingPage, cardState } from './pages/Booking';
import { LiveShow } from './pages/LiveShow';
import { SocialPage } from './pages/Social';
import { ProfilePage } from './pages/Profile';
import { CompanyPage } from './pages/Company';
import { TitlesPage } from './pages/Titles';
import { TeamsPage } from './pages/Teams';
import { LegendsPage } from './pages/Legends';
import { AcademyPage, RecruitmentPage } from './pages/Academy';
import { FeudsPage, MedicalPage, MoralePage } from './pages/RosterPages';
import { BoardPage, FinancesPage, PressPage } from './pages/Company';
import { StaffPage } from './pages/Staff';
import { BrandsPage } from './pages/Brands';
import { StorylinesPage } from './pages/Storylines';
import { EditorPage } from './pages/Editor';
import { NetworksPage } from './pages/Television';
import { SettingsPage } from './pages/Settings';
import { Icon } from './art';
import { PromotionPage } from './pages/PromotionPage';
import { AlertStack, TalkDialog, type TalkAbout } from './TalkDialog';
import { PendingMatchDialog } from './PendingMatchDialog';
import { GameOver } from './GameOver';
import { PressDialog } from './PressDialog';
import { Onboarding } from './Onboarding';
import { DayPassing, dayPosts, dayPace } from './DayTicker';
import { Linked, NavContext } from './links';

export type Page =
  | { name: 'dashboard' } | { name: 'inbox'; id?: string } | { name: 'calendar' } | { name: 'roster' } | { name: 'tv' }
  | { name: 'event'; id: string } | { name: 'booking'; id: string; fromIdea?: { seg: Segment; postId: string } } | { name: 'live'; id: string } | { name: 'lab' } | { name: 'world' } | { name: 'company' } | { name: 'titles' } | { name: 'teams' } | { name: 'legends' } | { name: 'academy' } | { name: 'social' } | { name: 'wrestler'; id: string; negotiate?: boolean } | { name: 'promotion'; id: string }
  | { name: 'freeagents' } | { name: 'feuds' } | { name: 'medical' } | { name: 'morale' } | { name: 'recruitment' }
  | { name: 'finances' } | { name: 'board' } | { name: 'press' } | { name: 'staff' } | { name: 'brands' } | { name: 'storylines' } | { name: 'editor' } | { name: 'networks' } | { name: 'settings' } | { name: 'shows' } | { name: 'history' } | { name: 'compare' };

export interface GameCtx {
  world: World;
  refresh: () => void;
  go: (p: Page) => void;
  /** Open a one-to-one talk with a wrestler, optionally about a report. */
  talk: (wrestlerId: string, about?: TalkAbout) => void;
}

/** The rail's sections; a section with more than one page shows them as tabs under the title. */
interface Section { id: string; label: string; icon: string; pages: [Page['name'], string][] }
const SECTIONS: Section[] = [
  { id: 'office', label: 'Office', icon: 'home', pages: [['dashboard', 'Office']] },
  { id: 'inbox', label: 'Inbox', icon: 'inbox', pages: [['inbox', 'Inbox']] },
  { id: 'social', label: 'Social', icon: 'chat', pages: [['social', 'Social']] },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', pages: [['calendar', 'Calendar'], ['shows', 'Shows'], ['history', 'History']] },
  { id: 'roster', label: 'Roster', icon: 'roster', pages: [['roster', 'My roster'], ['freeagents', 'Free agents'], ['brands', 'Brand split'], ['feuds', 'Feuds'], ['storylines', 'Storylines'], ['medical', 'Medical'], ['morale', 'Morale'], ['titles', 'Titles'], ['teams', 'Teams']] },
  { id: 'academy', label: 'Academy', icon: 'school', pages: [['recruitment', 'Recruitment'], ['academy', 'Development']] },
  { id: 'company', label: 'Company', icon: 'trophy', pages: [['company', 'Profile'], ['finances', 'Finances'], ['board', 'Board'], ['staff', 'Staff'], ['press', 'Press']] },
  { id: 'tv', label: 'Television', icon: 'tv', pages: [['tv', 'My shows'], ['networks', 'Networks']] },
  { id: 'world', label: 'World', icon: 'world', pages: [['world', 'World'], ['legends', 'Legends']] },
  { id: 'settings', label: 'Settings', icon: 'gear', pages: [['settings', 'General'], ['editor', 'Editor'], ['lab', 'Ratings lab']] },
];
/** Pages reached from inside a section, lit up under that section. */
const PARENT: Partial<Record<Page['name'], string>> = { wrestler: 'roster', compare: 'roster', promotion: 'world', booking: 'calendar', event: 'calendar', live: 'calendar' };
/** Sections in the phone's bottom bar; the rest sit behind More. */
const PHONE_SECTIONS = ['office', 'inbox', 'calendar', 'roster', 'social'];
const sectionOf = (name: Page['name']) => SECTIONS.find((s) => s.pages.some(([n]) => n === name)) ?? SECTIONS.find((s) => s.id === PARENT[name]);

const SUB_TITLES: Partial<Record<Page['name'], string>> = {
  booking: 'Booking', event: 'Show report', compare: 'Compare wrestlers', live: 'Live', wrestler: 'Wrestler', promotion: 'Promotion',
};
/** The page's own name for the header, so every screen says where you are. */
function pageTitle(name: Page['name']): string {
  const sec = SECTIONS.find((s) => s.pages.some(([n]) => n === name));
  if (sec) return sec.label;
  return SUB_TITLES[name] ?? 'Office';
}

/** Where a booking link leads: an episode for a taping, the show itself for the rest. */
function tapingTarget(world: World, id: string): string {
  const ev = world.events[id];
  if (ev?.kind !== 'taping' || ev.result) return id;
  const eps = episodesAt(world, ev);
  return (eps.find((e) => cardState(world, e) !== 'ready') ?? eps[0])?.id ?? id;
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
  const resetNav = useCallback(() => setNav({ stack: [{ name: 'dashboard' }], i: 0 }), []);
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
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState<{ id: string; about?: TalkAbout } | null>(null);
  const [pressId, setPressId] = useState<string | null>(null);
  const [dayFx, setDayFx] = useState<{ day: number; posts: Post[]; then?: Page } | null>(null);
  /** A message someone is waiting on that arrived while our show was on: opened on the next Advance. */
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);
  /** Whether the browser is really storing the save. */
  const [saving, setSaving] = useState(true);
  const [problem, setProblem] = useState<'load' | 'day' | null>(null);

  useEffect(() => {
    listSaves().then((s) => { setSaves(s); setLoading(false); });
  }, []);

  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
    if (world && slot) void saveWorld(world, slot).then(setSaving);
  }, [world, slot]);

  const load = async (s: string) => {
    setLoading(true);
    setProblem(null);
    try {
      const w = await loadWorld(s);
      if (w) { setWorld(migrateWorld(w)); setSlot(s); resetNav(); keepStorage(); }
    } catch (e) {
      noteError(e, 'loading a save');
      setProblem('load');
    }
    setLoading(false);
  };

  /**
   * A day that broke halfway leaves the world half changed: go back to the last save, taken before it.
   * New dice, so playing the day again doesn't have to break the same way.
   */
  const recover = useCallback(async (e: unknown) => {
    noteError(e, 'playing a day');
    setBusy(false);
    setDayFx(null);
    setProblem('day');
    const w = slot ? await loadWorld(slot) : undefined;
    if (!w) return;
    w.rngState = (w.rngState + 0x9e3779b9) >>> 0;
    setWorld(migrateWorld(w));
    resetNav();
  }, [slot, resetNav]);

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
      let res: ReturnType<typeof advanceDay>;
      try { res = advanceDay(world); } catch (e) { void recover(e); return; }
      if (res.status === 'needs_booking') setPage({ name: 'booking', id: res.eventId });
      else if (res.status === 'press') setPressId(res.pressId);
      else {
        const waiting = world.inbox.find((m) => !seen.has(m.id) && needsAnswer(m));
        // An episode recorded earlier was already watched on the night: it goes on the air without taking over the screen.
        const ours = res.simulated.find((id) => world.events[id].promotionId === world.playerPromotionId && !world.events[id].tapedAt && !world.events[id].records);
        if (ours && waiting) setPendingMsg(waiting.id);
        const then: Page | undefined = ours ? { name: 'live', id: ours } : waiting ? { name: 'inbox', id: waiting.id } : undefined;
        // The day passes first; where we land comes after.
        if (world.day > playedDay && dayPace() !== 'none') setDayFx({ day: world.day, posts: dayPosts(world, playedDay), then });
        else if (then) setPage(then);
      }
      setBusy(false);
      refresh();
    }, 10);
  }, [world, refresh, pendingMsg, recover]);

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
  useLayoutEffect(() => {
    // A new page (a wrestler's profile above all) always opens at its top.
    window.scrollTo(0, 0);
    mainRef.current?.scrollTo?.(0, 0);
    for (let el = mainRef.current?.parentElement; el; el = el.parentElement) if (el.scrollTop) el.scrollTop = 0;
  }, [nav.i, page.name, 'id' in page ? page.id : '', Boolean(world)]);
  useMasonry(mainRef, `${loading}:${Boolean(world)}`);
  const theme = useTheme();

  // Names can change any day (new talent, a renamed show); in Spanish the translator has to know them before the page is drawn.
  if (world && getLang() === 'es') keepNames(worldNames(world));
  setReportPage(world ? page.name : creating ? 'new save' : 'title screen');

  if (loading) return <div className="splash">Loading…</div>;
  if (!world && !creating) {
    return (
      <TitleScreen saves={saves} broken={problem === 'load'} onLoad={(s) => void load(s)} onNew={() => setCreating(true)}
        onRestore={async (s) => { const to = await restoreBackup(s); setSaves(await listSaves()); return Boolean(to); }}
        onDelete={(s) => { void deleteSave(s).then(listSaves).then(setSaves); }}
        onExport={(s) => void exportSave(s)}
        onImport={async (f) => { const err = await importSave(f); setSaves(await listSaves()); return err; }} />
    );
  }
  if (!world) {
    return (
      <NewGame
        onBack={() => setCreating(false)}
        onStart={(w) => { const s = newSlot(); setWorld(w); setSlot(s); setCreating(false); resetNav(); keepStorage(); void saveWorld(w, s).then(setSaving); }}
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
  // Tonight's cards: one show, or every episode of a taping.
  const tonight = cardsTonight(world);
  const todayOurs = tonight.length ? tapingOf(world, tonight[0]) ?? tonight[0] : undefined;
  // Its booking page has the button that runs the show, so the top one would lead nowhere.
  const onTonight = page.name === 'booking' && (page.id === todayOurs?.id || tonight.some((e) => e.id === page.id));
  const unready = tonight.find((e) => cardState(world, e) !== 'ready');
  const showReady = Boolean(todayOurs) && !unready;
  const bookTonight = () => setPage({ name: 'booking', id: (unready ?? tonight[0]).id });
  const airing = eventsOn(world, world.day).find((e) => e.promotionId === me.id && e.taped);
  // A taping has no card of its own: its page is the first episode that still needs work.
  const bookingId = page.name === 'booking' ? tapingTarget(world, page.id) : '';
  /** Play today with our show on it, then watch it live. */
  const runShow = (id: string) => {
    const seen = new Set(world.inbox.map((m) => m.id));
    let r: ReturnType<typeof advanceDay>;
    try { r = advanceDay(world); } catch (e) { void recover(e); return; }
    if (r.status === 'press') { setPressId(r.pressId); refresh(); return; }
    if (r.status === 'needs_booking') { setPage({ name: 'booking', id: r.eventId }); refresh(); return; }
    const waiting = world.inbox.find((m) => !seen.has(m.id) && needsAnswer(m));
    if (waiting) setPendingMsg(waiting.id);
    setPage({ name: 'live', id }); refresh();
  };


  return (
    <NavContext.Provider value={{ world, go: setPage }}>
    <div className="app">
      <nav className="rail" aria-label="Sections">
        <div className="rail-brand">
          <img className="rail-logo-img" src={theme === 'dark' ? logoLight : logoDark} alt="Card Subject To Change" width={44} height={48} />
          <span className="rail-company" title={me.name}><span className="rail-abbr">{me.abbr}</span><span className="rail-name">{me.name}</span></span>
        </div>
        {SECTIONS.map((sec) => {
          const on = sectionOf(page.name)?.id === sec.id;
          return (
            <button key={sec.id} className={`rail-btn ${on ? 'active' : ''} ${PHONE_SECTIONS.includes(sec.id) ? '' : 'rail-extra'}`} onClick={() => { setMore(false); setPage({ name: sec.pages[0][0] } as Page); }}
              aria-label={sec.label} aria-current={on ? 'page' : undefined}>
              <Icon name={sec.icon} size={21} />
              <span className="rail-label">{sec.label}</span>
              <span className="rail-tip">{sec.label}</span>
              {sec.id === 'inbox' && unread > 0 && <span className="rail-badge">{unread > 99 ? '99+' : unread}</span>}
            </button>
          );
        })}
        <button className={`rail-btn rail-more ${more || !PHONE_SECTIONS.includes(sectionOf(page.name)?.id ?? '') ? 'active' : ''}`} aria-label="More" aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <Icon name="more" size={21} /><span className="rail-label">More</span>
        </button>
        <span className="spacer" />
        <button className="rail-btn rail-extra" aria-label="Exit" onClick={() => void toMenu()} title="Save and go to the main menu">
          <Icon name="exit" size={21} /><span className="rail-label">Exit</span><span className="rail-tip">Exit</span>
        </button>
      </nav>

      {more && (
        <div className="more-sheet-wrap" onClick={(e) => { if (e.target === e.currentTarget) setMore(false); }}>
          <nav className="more-sheet" aria-label="More sections">
            {SECTIONS.filter((sec) => !PHONE_SECTIONS.includes(sec.id)).map((sec) => (
              <button key={sec.id} className={`more-item ${sectionOf(page.name)?.id === sec.id ? 'on' : ''}`} onClick={() => { setMore(false); setPage({ name: sec.pages[0][0] } as Page); }}>
                <Icon name={sec.icon} size={22} /><span>{sec.label}</span>
              </button>
            ))}
            <button className="more-item" onClick={() => { setMore(false); void toMenu(); }}><Icon name="exit" size={22} /><span>Exit</span></button>
          </nav>
        </div>
      )}

      <div className="stage">
        <header className="topbar">
          <div className="history-btns">
            <button className="icon-btn" aria-label="Back" title="Back (Alt+Left)" disabled={!canBack} onClick={back}><Icon name="prev" size={18} /></button>
            <button className="icon-btn" aria-label="Forward" title="Forward (Alt+Right)" disabled={!canForward} onClick={forward}><Icon name="next" size={18} /></button>
          </div>
          <div className="greeting">
            <h1 className="promo-title">{pageTitle(page.name)}</h1>
            <div className="today-line">
              {/* The show on screen was last night's: the calendar has already moved on. */}
              <span key={world.day} className="muted date-tick">{me.name}{page.name !== 'live' && `, ${formatDate(world.startDate, world.day)}`}</span>
              {due && <button className="tag hot" onClick={() => setPressId(due.id)}><Icon name="mic" size={14} /> Press conference</button>}
              {todayOurs && !onTonight && <button className="tag hot tonight" onClick={bookTonight}>{todayOurs.name} is tonight</button>}
              {airing && <button className="tag" title="Already recorded: there's nothing to book" onClick={() => setPage({ name: 'event', id: airing.id })}>{airing.name} airs tonight</button>}
            </div>
          </div>
          {page.name !== 'live' && !onTonight && <div className="advance">
            {todayOurs ? (
              // Show day: the calendar only moves once the show runs, and it only runs from its booking page,
              // so pressing Advance (or Space) can never start a show by accident.
              <button ref={nextBtn} className="pill primary" disabled={busy || !!dayFx || !!world.gameOver}
                title={showReady ? `${todayOurs.name} is tonight: review the card and run it` : 'Book the card first'}
                onClick={bookTonight}>
                {showReady ? 'Advance' : 'Book the show'} <Icon name="next" size={16} />
              </button>
            ) : (
              <button ref={nextBtn} className="pill primary" disabled={busy || !!dayFx || !!world.gameOver} onClick={advance}
                title="Advance one day (Space)">
                Advance <Icon name="next" size={16} />
              </button>
            )}
          </div>}
          {(() => { const sec = SECTIONS.find((x) => x.pages.some(([n]) => n === page.name)); return sec && sec.pages.length > 1 && (
              <div className="subnav" role="tablist" aria-label={sec.label}>
                {sec.pages.map(([n, label]) => (
                  <button key={n} role="tab" aria-selected={page.name === n} className={page.name === n ? 'on' : ''} onClick={() => setPage({ name: n } as Page)}>{label}</button>
                ))}
              </div>
            ); })()}
        </header>
        {!saving && (
          <div className="notice" role="status">
            <span>This browser isn't storing your save, so closing the page would lose it. Export it before you go.</span>
            <button className="pill small-pill" onClick={() => void exportWorld(world)}>Export save</button>
          </div>
        )}
        {problem === 'day' && (
          <div className="notice" role="alert">
            <span>Something broke while that day was being played, so the game went back to your last save. Try the day again.</span>
            <CopyReport world={world} />
            <button className="pill ghost small-pill" onClick={() => setProblem(null)}>Close</button>
          </div>
        )}
        <main ref={mainRef}>
          <ErrorBoundary world={world} resetKey={`${slot}:${nav.i}:${page.name}:${'id' in page ? page.id : ''}`} escape={page.name === 'dashboard' ? { label: 'Go to the main menu', run: () => void toMenu() } : { label: 'Go to the Office', run: () => setPage({ name: 'dashboard' }) }}>
          {page.name === 'dashboard' && <Dashboard {...ctx} />}
          {page.name === 'inbox' && <InboxPage {...ctx} openId={page.id} key={page.id ?? 'inbox'} />}
          {page.name === 'calendar' && <CalendarPage {...ctx} />}
          {page.name === 'shows' && <ShowsPage {...ctx} />}
          {page.name === 'history' && <HistoryPage {...ctx} />}
          {page.name === 'roster' && <RosterPage {...ctx} key="mine" />}
          {page.name === 'freeagents' && <RosterPage {...ctx} free key="free" />}
          {page.name === 'feuds' && <FeudsPage {...ctx} />}
          {page.name === 'medical' && <MedicalPage {...ctx} />}
          {page.name === 'morale' && <MoralePage {...ctx} />}
          {page.name === 'recruitment' && <RecruitmentPage {...ctx} />}
          {page.name === 'finances' && <FinancesPage {...ctx} />}
          {page.name === 'board' && <BoardPage {...ctx} />}
          {page.name === 'press' && <PressPage {...ctx} />}
          {page.name === 'staff' && <StaffPage {...ctx} />}
          {page.name === 'brands' && <BrandsPage {...ctx} />}
          {page.name === 'storylines' && <StorylinesPage {...ctx} />}
          {page.name === 'editor' && <EditorPage {...ctx} />}
          {page.name === 'networks' && <NetworksPage {...ctx} />}
          {page.name === 'settings' && <SettingsPage {...ctx} slot={slot} />}
          {page.name === 'tv' && <TelevisionPage {...ctx} />}
          {page.name === 'event' && <EventPage {...ctx} id={page.id} />}
          {page.name === 'booking' && <BookingPage {...ctx} id={bookingId} fromIdea={page.fromIdea} key={bookingId + (page.fromIdea?.postId ?? '')} onRun={runShow} />}
          {page.name === 'live' && <LiveShow {...ctx} id={page.id} key={page.id} />}
          {page.name === 'social' && <SocialPage {...ctx} />}
          {page.name === 'wrestler' && <ProfilePage {...ctx} id={page.id} negotiate={page.negotiate} key={page.id + String(page.negotiate)} />}
          {page.name === 'lab' && <RatingsLab {...ctx} />}
          {page.name === 'compare' && <ComparePage {...ctx} />}
          {page.name === 'world' && <WorldPage {...ctx} />}
          {page.name === 'company' && <CompanyPage {...ctx} />}
          {page.name === 'titles' && <TitlesPage {...ctx} />}
          {page.name === 'teams' && <TeamsPage {...ctx} />}
          {page.name === 'legends' && <LegendsPage {...ctx} />}
          {page.name === 'academy' && <AcademyPage {...ctx} />}
          {page.name === 'promotion' && <PromotionPage {...ctx} id={page.id} key={page.id} />}
          </ErrorBoundary>
        </main>
      </div>

      {page.name !== 'compare' && <CompareTray world={world} onOpen={() => setPage({ name: 'compare' })} />}
      {/* Nobody asks for your time while the show is on the air. */}
      {page.name !== 'live' && <AlertStack world={world} alerts={alerts}
        onTalk={(a) => { dismissAlert(world, a.id); setTalking({ id: a.wrestlerIds[0], about: { kind: a.kind, source: a.source, text: a.text } }); refresh(); }}
        onDismiss={(a) => { dismissAlert(world, a.id); refresh(); }}
        onDismissAll={() => { for (const a of unseenAlerts(world)) dismissAlert(world, a.id); refresh(); }} />}
      {quick.length > 0 && !pressConf && page.name !== 'live' && (
        <section className="quick-stack" aria-label="Quick questions">
          {quick.slice(0, 1).map((c) => {
            const q = pressQuestions(world, c)[0];
            if (!q) return null;
            return (
              <article key={c.id} className="alert-card quick-card">
                <header><span className="post-pic insider" aria-hidden="true"><Icon name="mic" size={16} /></span><strong>{q.reporter}, {q.outlet}</strong><span className="post-badge insider">Quick question</span></header>
                <p><Linked text={q.text} /></p>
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
      {dayFx && <DayPassing key={dayFx.day} world={world} day={dayFx.day} posts={dayFx.posts} brief={dayPace() === 'date'} onDone={() => { const t = dayFx.then; setDayFx(null); if (t) setPage(t); }} />}
      {world.onboarded === false && <Onboarding world={world} onDone={refresh} />}
      {world.gameOver && <GameOver world={world} onMenu={() => void toMenu()} onStay={() => setPage({ name: 'company' })} />}
      {!dayFx && !busy && page.name !== 'live' && world.onboarded !== false && !world.gameOver && !pressConf && pendingToDecide(world)[0] && (
        <PendingMatchDialog key={pendingToDecide(world)[0].id} world={world} p={pendingToDecide(world)[0]} onDone={refresh} />
      )}
      {talking && world.wrestlers[talking.id] && (
        <TalkDialog world={world} w={world.wrestlers[talking.id]} about={talking.about} onClose={() => setTalking(null)} onDone={refresh} />
      )}

    </div>
    </NavContext.Provider>
  );
}

export { formatMoney };
