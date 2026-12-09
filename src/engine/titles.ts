// Champions who get hurt: wait for them, crown an interim champion, or vacate.
//
// Short injuries (under 2 weeks) are waited out and long ones (over 6 weeks) vacate the
// title automatically. In between, the player chooses. An interim title is a separate
// championship; when the real champion is back, a match between the two champions
// unifies them and the interim belt is retired.

import { addInbox } from './inbox';
import type { MatchSegment, Title, World, Wrestler } from './types';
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

/** Strip the title from whoever holds it. */
export function vacateTitle(world: World, t: Title) {
  const reign = t.history[t.history.length - 1];
  if (reign && reign.lostDay === undefined && t.holderIds.length) reign.lostDay = world.day;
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
      vacateTitle(world, t);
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
  const reign = interim.history[interim.history.length - 1];
  if (reign && reign.lostDay === undefined) reign.lostDay = world.day;
  interim.holderIds = [];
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
      vacateTitle(world, t);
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
export function unifyAfterMatch(world: World, seg: MatchSegment): string | undefined {
  const played = seg.titleId ? world.titles[seg.titleId] : undefined;
  // Titles don't change hands on a DQ or count-out, so neither do unifications.
  if (!played || seg.winner === null || seg.finish === 'dq' || seg.finish === 'countout' || seg.finish === 'no_contest') return undefined;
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
    const reign = parent.history[parent.history.length - 1];
    if (reign && reign.lostDay === undefined) reign.lostDay = world.day;
    parent.holderIds = [...winners];
    parent.history.push({ holderIds: [...winners], wonDay: world.day, defenses: 0 });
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
