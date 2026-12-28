// Champions who get hurt: wait for them, crown an interim champion, or vacate.
//
// Short injuries (under 2 weeks) are waited out and long ones (over 6 weeks) vacate the
// title automatically. In between, the player chooses. An interim title is a separate
// championship; when the real champion is back, a match between the two champions
// unifies them and the interim belt is retired.

import { addInbox } from './inbox';
import type { MatchSegment, ReignEnd, ScheduledEvent, Title, TitleReign, World, Wrestler } from './types';
import { newId } from './util';

/** Out for less than this: the champion keeps the title and nobody asks. */
export const WAIT_MAX_DAYS = 14;
/** Out for more than this: the title is vacated. */
export const VACATE_AFTER_DAYS = 42;

/** A promotion's titles that are still defended (unified interim belts are retired). */
export function promotionTitles(world: World, pid: string): Title[] {
  return Object.values(world.titles).filter((t) => t.promotionId === pid && !t.retired);
}

const names = (world: World, ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');
const weeks = (days: number) => Math.max(1, Math.round(days / 7));
const hurt = (world: World, w: Wrestler | undefined) =>
  Boolean(w && w.injuredUntil !== undefined && w.injuredUntil > world.day && (w.outReason ?? 'injury') === 'injury');

/** Close the current reign, saying how it ended. */
export function endReign(world: World, t: Title, how: ReignEnd, ev?: ScheduledEvent) {
  const reign = t.history[t.history.length - 1];
  if (reign && reign.lostDay === undefined) {
    reign.lostDay = world.day;
    reign.endedBy = how;
    if (ev) reign.lostAt = { eventId: ev.id, eventName: ev.name };
  }
  t.holderIds = [];
}

/** Start a new reign. */
export function startReign(world: World, t: Title, holderIds: string[], ev?: ScheduledEvent, beat: string[] = []): TitleReign {
  const reign: TitleReign = {
    holderIds: [...holderIds], holderNames: holderIds.map((id) => world.wrestlers[id]?.name ?? '?'),
    wonDay: world.day, defenses: 0,
    ...(ev ? { wonAt: { eventId: ev.id, eventName: ev.name, beat: [...beat] } } : {}),
  };
  t.holderIds = [...holderIds];
  t.history.push(reign);
  return reign;
}

/** Strip the title from whoever holds it. */
export function vacateTitle(world: World, t: Title, how: ReignEnd = 'vacated') {
  if (t.holderIds.length) endReign(world, t, how);
  t.holderIds = [];
  delete t.absence;
}

function createInterim(world: World, t: Title): Title {
  const interim: Title = {
    id: newId(world, 't'), promotionId: t.promotionId, name: `Interim ${t.name}`, division: t.division,
    prestige: Math.round(t.prestige * 0.6), holderIds: [], history: [], interimOf: t.id,
  };
  world.titles[interim.id] = interim;
  t.interimId = interim.id;
  return interim;
}

/** The interim belt for a title, if one is active. */
export function interimOf(world: World, t: Title): Title | undefined {
  const i = t.interimId ? world.titles[t.interimId] : undefined;
  return i && !i.retired ? i : undefined;
}

/** A blank title match the player can fill in. */
export function titleMatchDraft(world: World, titleId: string, sides: string[][] = [[], []]): MatchSegment {
  const t = world.titles[titleId];
  const tag = t.division === 'tag';
  return {
    kind: 'match', id: newId(world, 's'), matchType: tag ? 'tag' : 'singles', sides: sides.map((s) => [...s]),
    minutes: 15, winner: 0, finish: 'clean', titleId,
  };
}

/** The match that unifies a title with its interim belt, both champions in it. */
export function unificationDraft(world: World, t: Title): MatchSegment | undefined {
  const i = interimOf(world, t);
  if (!i || !t.holderIds.length || !i.holderIds.length) return undefined;
  return titleMatchDraft(world, t.id, [[...t.holderIds], [...i.holderIds]]);
}

/** Runs every day after injuries heal. */
export function dailyTitles(world: World) {
  const me = world.playerPromotionId;
  for (const t of Object.values(world.titles)) {
    if (t.retired || t.interimOf) continue;
    const mine = t.promotionId === me;
    const champ = t.holderIds.map((id) => world.wrestlers[id]).find((w) => hurt(world, w));

    // The absence is over: the champion is back, or no longer the champion.
    if (t.absence && (!champ || !t.holderIds.includes(t.absence.wrestlerId))) {
      const back = world.wrestlers[t.absence.wrestlerId];
      const stillChamp = t.holderIds.includes(t.absence.wrestlerId);
      for (const m of world.inbox) if (m.topic === `title:${t.id}` && !m.answered) m.answered = 'skip';
      const interim = interimOf(world, t);
      if (interim && !interim.holderIds.length) {
        // Nobody was ever crowned: the interim belt quietly goes away.
        interim.retired = true;
        delete t.interimId;
      } else if (interim && stillChamp && back && mine) {
        addInbox(world, {
          category: 'roster', title: `${back.name} is back: unify the ${t.name}`,
          body: `${back.name} is cleared to compete and still holds the ${t.name}. ${names(world, interim.holderIds)} holds the ${interim.name}.\n\nBook the two champions against each other to unify the titles. The winner is the undisputed champion and the interim belt is retired.`,
          ref: { type: 'wrestler', id: back.id }, topic: `unify:${t.id}`,
          actions: [{ id: 'book_unify', label: 'Book the unification match' }, { id: 'later', label: 'Later' }],
        });
      } else if (interim && !mine && stillChamp) {
        // The AI simply unifies on paper.
        retireInterim(world, t, interim);
      }
      delete t.absence;
      continue;
    }
    if (!champ || t.absence) continue;

    const days = champ.injuredUntil! - world.day;
    if (days < WAIT_MAX_DAYS) {
      t.absence = { wrestlerId: champ.id, choice: 'wait', since: world.day };
      if (mine) addInbox(world, {
        category: 'injury', title: `${champ.name} keeps the ${t.name}`,
        body: `${champ.name} should be back in about ${days} days, so the title stays with them. Don't book them until they're cleared.`,
        ref: { type: 'wrestler', id: champ.id },
      });
    } else if (days > VACATE_AFTER_DAYS) {
      vacateTitle(world, t, 'injury');
      if (mine) addInbox(world, {
        category: 'injury', title: `The ${t.name} is vacant`,
        body: `${champ.name} is out for about ${weeks(days)} weeks, too long to hold the title. The ${t.name} has been vacated.\n\nBook a match to crown a new champion.`,
        ref: { type: 'wrestler', id: champ.id }, topic: `vacant:${t.id}`,
        actions: [{ id: 'book_title', label: 'Book a match for the title' }, { id: 'later', label: 'Later' }],
      });
    } else if (mine) {
      t.absence = { wrestlerId: champ.id, choice: 'pending', since: world.day };
      addInbox(world, {
        category: 'injury', title: `${champ.name} is hurt: what happens to the ${t.name}?`,
        body: `${champ.name} is out for about ${weeks(days)} weeks.\n\n` +
          `Interim champion: crown a new, separate champion now and unify the titles when ${champ.name} returns.\n` +
          `Vacate: strip the title and crown a new champion.\n` +
          `Wait: the title stays with ${champ.name} and isn't defended until they're back.`,
        ref: { type: 'wrestler', id: champ.id }, topic: `title:${t.id}`,
        actions: [{ id: 'title_interim', label: 'Crown an interim champion' }, { id: 'title_vacate', label: 'Vacate the title' }, { id: 'title_wait', label: 'Wait for them' }],
      });
    } else {
      t.absence = { wrestlerId: champ.id, choice: 'wait', since: world.day };
    }
  }
}

function retireInterim(world: World, t: Title, interim: Title) {
  endReign(world, interim, 'unified');
  interim.retired = true;
  delete t.interimId;
}

/** Handle the player's reply to a title message. Returns what happened, for the inbox. */
export function answerTitle(world: World, topic: string, action: string): string {
  const [kind, id] = topic.split(':');
  const t = world.titles[id];
  if (!t) return '';
  if (kind === 'title') {
    const champ = t.absence ? world.wrestlers[t.absence.wrestlerId] : undefined;
    if (action === 'title_interim') {
      if (t.absence) t.absence.choice = 'interim';
      const i = interimOf(world, t) ?? createInterim(world, t);
      return `The ${i.name} is created. Book a match to crown its first champion.`;
    }
    if (action === 'title_vacate') {
      vacateTitle(world, t, 'injury');
      return `The ${t.name} is vacant. Book a match to crown a new champion.`;
    }
    if (t.absence) t.absence.choice = 'wait';
    return `The title stays with ${champ?.name ?? 'the champion'} until they're back.`;
  }
  return '';
}

/**
 * After a title match: if both the champion and the interim champion were in it and
 * someone won, the titles are unified. Returns a line for the show notes.
 */
export function unifyAfterMatch(world: World, seg: MatchSegment, eventId = ''): string | undefined {
  const played = seg.titleId ? world.titles[seg.titleId] : undefined;
  // Titles don't change hands on a DQ or count-out, so neither do unifications.
  if (!played || seg.winner === null || seg.finish === 'dq' || seg.finish === 'countout' || seg.finish === 'no_contest' || seg.finish === 'draw') return undefined;
  const parent = played.interimOf ? world.titles[played.interimOf] : played;
  const interim = parent && interimOf(world, parent);
  if (!parent || !interim) return undefined;
  const ids = seg.sides.flat();
  const champsIn = (t: Title) => t.holderIds.length > 0 && t.holderIds.some((id) => ids.includes(id));
  // The sim already moved the played belt to the winner, so check who was in the match before.
  const winners = seg.sides[seg.winner];
  if (!champsIn(parent) && !winners.some((id) => parent.holderIds.includes(id))) return undefined;
  if (!champsIn(interim) && !winners.some((id) => interim.holderIds.includes(id))) return undefined;
  if (!winners.every((id) => parent.holderIds.includes(id))) {
    const ev = world.events[eventId];
    const losers = seg.sides.flat().filter((id) => !winners.includes(id));
    endReign(world, parent, 'unified', ev);
    startReign(world, parent, winners, ev, losers);
  }
  retireInterim(world, parent, interim);
  for (const m of world.inbox) if (m.topic === `unify:${parent.id}` && !m.answered) m.answered = 'skip';
  return `UNIFIED: ${names(world, winners)} is the undisputed ${parent.name} champion.`;
}

/** After replying to a title message: the match to pre-fill on the booking screen, if any. */
export function titleBookingDraft(world: World, topic: string, action: string): MatchSegment | undefined {
  const t = world.titles[topic.split(':')[1]];
  if (!t) return undefined;
  if (action === 'book_unify') return unificationDraft(world, t);
  if (action === 'book_title' || action === 'title_vacate') return titleMatchDraft(world, t.id);
  if (action === 'title_interim') { const i = interimOf(world, t); return i && titleMatchDraft(world, i.id); }
  return undefined;
}

// ------------------------------------------------------------------ managing titles

export const DIVISION_LABEL: Record<Title['division'], string> = {
  world: 'World', secondary: 'Secondary', women: "Women's", tag: 'Tag team', cruiser: 'Cruiserweight', trios: 'Trios',
};

/** Who may hold a title: its own setting; otherwise women's titles and women's promotions are women only. */
export function titleGender(world: World, t: Title): 'male' | 'female' | 'any' {
  if (t.gender) return t.gender;
  if (t.division === 'women' || world.promotions[t.promotionId]?.womenOnly) return 'female';
  return 'any';
}

export function canHoldTitle(world: World, t: Title, w: Wrestler): boolean {
  const g = titleGender(world, t);
  return g === 'any' || w.gender === g;
}

/** Create a new, vacant championship. A new belt starts with less prestige than the old ones. */
export function createTitle(world: World, pid: string, opts: { name: string; division: Title['division']; gender: 'male' | 'female' | 'any' }): Title {
  const p = world.promotions[pid];
  const share = opts.division === 'world' ? 0.6 : 0.45;
  const t: Title = {
    id: newId(world, 't'), promotionId: pid, name: opts.name.trim(), division: opts.division,
    prestige: Math.round(Math.max(10, Math.min(90, p.prestige * share))), holderIds: [], history: [],
    gender: opts.gender, createdDay: world.day,
  };
  world.titles[t.id] = t;
  return t;
}

export function renameTitle(t: Title, name: string) {
  if (name.trim()) t.name = name.trim();
}

/** Retire a title for good: its champion loses it and no one fights for it again. */
export function retireTitle(world: World, t: Title) {
  vacateTitle(world, t, 'retired');
  const interim = interimOf(world, t);
  if (interim) { vacateTitle(world, interim, 'retired'); interim.retired = true; interim.retiredDay = world.day; }
  if (t.interimOf && world.titles[t.interimOf]?.interimId === t.id) delete world.titles[t.interimOf].interimId;
  delete t.interimId;
  t.retired = true;
  t.retiredDay = world.day;
  for (const f of Object.values(world.feuds)) if (f.titleId === t.id) delete f.titleId;
  // Matches still on upcoming cards become non-title matches.
  for (const e of Object.values(world.events)) if (!e.result && !e.taped) for (const s of e.card ?? []) if (s.kind === 'match' && s.titleId === t.id) delete s.titleId;
  // A belt that never had a champion and was never fought for leaves no trace.
  const used = Object.values(world.events).some((e) => e.card?.some((s) => s.kind === 'match' && s.titleId === t.id));
  if (!t.history.length && !used) delete world.titles[t.id];
}

/** A champion's reigns at a glance. */
export function titleRecords(world: World, t: Title) {
  const reigns = t.history.map((h) => ({ ...h, days: (h.lostDay ?? world.day) - Math.max(h.wonDay, t.createdDay ?? h.wonDay) }));
  const longest = [...reigns].sort((a, b) => b.days - a.days)[0];
  const mostDefenses = [...reigns].sort((a, b) => b.defenses - a.defenses)[0];
  const current = t.holderIds.length ? reigns[reigns.length - 1] : undefined;
  return { reigns, longest, mostDefenses, current };
}

// ------------------------------------------------------------------ lineage

export const REIGN_END_LABEL: Record<ReignEnd, string> = {
  match: 'Lost in a match', vacated: 'Vacated', injury: 'Vacated (injury)', released: 'Vacated (released)',
  left: 'Vacated (left the promotion)', retired: 'Title retired', unified: 'Unified',
};

/** The champions of a reign by name, even if they're no longer in the database. */
export function reignHolders(world: World, r: TitleReign): string {
  return r.holderIds.length
    ? r.holderIds.map((id, i) => world.wrestlers[id]?.name ?? r.holderNames?.[i] ?? '?').join(' & ')
    : (r.holderNames ?? []).join(' & ') || '?';
}

/** Every reign a wrestler has had, newest first. */
export function reignsOf(world: World, wid: string) {
  return Object.values(world.titles)
    .flatMap((t) => t.history.filter((h) => h.holderIds.includes(wid)).map((h) => ({ title: t, reign: h, days: (h.lostDay ?? world.day) - h.wonDay })))
    .sort((a, b) => b.reign.wonDay - a.reign.wonDay);
}
