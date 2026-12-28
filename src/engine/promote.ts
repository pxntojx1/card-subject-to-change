// Promoting matches ahead of time.
//
// A match booked on a future card can be advertised (paid ads) or announced on an earlier
// show (free, but only reaches that show's audience). Fans who were sold a match buy
// tickets and tune in for it; how many depends on how much they want to see it and how far
// ahead they heard. Change or drop an advertised match and the fans remember.
//
// Talk segments also open doors: a promo or angle that lands can lead straight to a match
// on the next show or the next special, and the player is asked whether to book it.

import { eventsOf, isOpen, nightOf } from './eventindex';
import { setsUpMatch } from './beats';
import { findFeud } from './booking';
import { formatDate } from './calendar';
import { participantsOf } from './card';
import { addInbox } from './inbox';
import { drawRating } from './ratings/wrestler';
import { sideName } from './teams';
import { contractForTemplate } from './tv';
import type { MatchAdvert, MatchSegment, Promotion, ScheduledEvent, SegmentResult, World } from './types';
import { clamp, newId, round1 } from './util';

/** What a week of ads costs, by promotion size. Specials cost half as much again. */
export const AD_COST: Record<Promotion['size'], number> = { local: 800, regional: 3_000, national: 15_000, global: 50_000 };

const sameSides = (a: string[][], b: string[][]) =>
  a.length === b.length && a.every((s, i) => s.length === b[i].length && s.every((id) => b[i].includes(id)));
const filled = (seg: MatchSegment) => seg.sides.length >= 2 && seg.sides.every((s) => s.length > 0);

export function adCost(world: World, ev: ScheduledEvent): number {
  return AD_COST[world.promotions[ev.promotionId].size] * (ev.kind === 'special' ? 1.5 : 1);
}

/** A show that goes out on TV (or PPV), so what it announces reaches people at home. */
export function televised(world: World, ev: ScheduledEvent): boolean {
  const p = world.promotions[ev.promotionId];
  return Boolean(contractForTemplate(world, ev.templateId)) || (ev.kind === 'special' && p.size !== 'local');
}

/** Whether a fan suggested this match. */
function fanIdea(world: World, ev: ScheduledEvent, seg: MatchSegment) {
  return [...(world.feed ?? []), ...(world.saved ?? [])].some((p) => p.bookedEventId === ev.id && p.bookedSegmentId === seg.id);
}

/**
 * How much fans want to see this match, 0-100: the drawing power of the two biggest names,
 * plus a title on the line, the heat of their feud, and whether fans asked for it.
 */
export function matchAppeal(world: World, ev: ScheduledEvent, seg: MatchSegment): { value: number; reasons: string[] } {
  const ws = participantsOf(seg).map((id) => world.wrestlers[id]).filter(Boolean);
  if (!ws.length) return { value: 0, reasons: [] };
  const draws = ws.map((w) => drawRating(w, ev.region)).sort((a, b) => b - a).slice(0, 2);
  let value = draws.reduce((a, b) => a + b, 0) / draws.length;
  const reasons = [`${ws.length > 2 ? 'The top names draw' : 'They draw'} ${Math.round(value)}`];
  const title = seg.titleId ? world.titles[seg.titleId] : undefined;
  if (title) { value += title.prestige * 0.15; reasons.push(`the ${title.name} is on the line`); }
  const feud = seg.feudId ? world.feuds[seg.feudId] : findFeud(world, seg.sides[0] ?? [], seg.sides.slice(1).flat());
  if (feud && feud.heat >= 20) { value += feud.heat * 0.12; reasons.push(`their feud is ${feud.heat >= 60 ? 'red hot' : 'heating up'}`); }
  if (fanIdea(world, ev, seg)) { value += 12; reasons.push('fans asked for it'); }
  const leaving = seg.farewellOf ? world.wrestlers[seg.farewellOf] : undefined;
  if (leaving) { value += 15; reasons.push(`it's ${leaving.name}'s farewell`); }
  return { value: Math.round(clamp(value)), reasons };
}

export function appealLabel(v: number): string {
  return v >= 70 ? 'Fans will flock to this' : v >= 50 ? 'A good draw' : v >= 35 ? 'Some interest' : "Fans won't care much";
}

export const advertOf = (ev: ScheduledEvent, segId: string) => ev.adverts?.find((a) => a.segmentId === segId);

/** Why this match can't be advertised now (undefined = it can). */
export function adProblem(world: World, ev: ScheduledEvent, seg: MatchSegment): string | undefined {
  if (ev.result) return 'The show already happened.';
  if (ev.taped) return 'That episode is already recorded.';
  if (nightOf(ev) <= world.day) return 'Too late: the show is today.';
  if (!filled(seg)) return 'Book both sides first.';
  const a = advertOf(ev, seg.id);
  if (a?.paid && sameSides(a.sides, seg.sides)) return 'Already advertised.';
  if (world.promotions[ev.promotionId].money < adCost(world, ev)) return "You can't afford it.";
  return undefined;
}

function upsertAdvert(ev: ScheduledEvent, seg: MatchSegment, world: World): MatchAdvert {
  const list = (ev.adverts ??= []);
  let a = list.find((x) => x.segmentId === seg.id);
  // Re-promoting a changed match sells the new line-up; the old promise is dropped quietly.
  if (a && !sameSides(a.sides, seg.sides)) { list.splice(list.indexOf(a), 1); a = undefined; }
  if (!a) {
    a = { segmentId: seg.id, sides: seg.sides.map((s) => [...s]), label: seg.sides.map((s) => sideName(world, s)).join(' vs ') };
    list.push(a);
  }
  return a;
}

/** Pay to advertise a match on a future card. */
export function advertiseMatch(world: World, ev: ScheduledEvent, seg: MatchSegment): string {
  const why = adProblem(world, ev, seg);
  if (why) return why;
  const cost = adCost(world, ev);
  world.promotions[ev.promotionId].money -= cost;
  upsertAdvert(ev, seg, world).paid = { day: world.day, cost };
  return '';
}

/** Matches on the player's later cards that this show could announce. */
export function upcomingMatches(world: World, show: ScheduledEvent, withinDays = 42): { ev: ScheduledEvent; seg: MatchSegment }[] {
  return [...eventsOf(world, show.promotionId)]
    .filter((e) => isOpen(e) && e.day > show.day && e.day <= show.day + withinDays)
    .sort((a, b) => a.day - b.day)
    .flatMap((e) => (e.card ?? []).filter((s): s is MatchSegment => s.kind === 'match' && filled(s)).map((seg) => ({ ev: e, seg })));
}

export const announces = (show: ScheduledEvent, evId: string, segId: string) =>
  Boolean(show.announces?.some((a) => a.eventId === evId && a.segmentId === segId));

/** Announce (or stop announcing) a later match on this show. */
export function toggleAnnounce(show: ScheduledEvent, evId: string, segId: string) {
  const list = (show.announces ??= []);
  const i = list.findIndex((a) => a.eventId === evId && a.segmentId === segId);
  if (i >= 0) list.splice(i, 1); else list.push({ eventId: evId, segmentId: segId });
}

/** After a show runs: the matches it announced are now promoted. */
export function deliverAnnouncements(world: World, show: ScheduledEvent) {
  for (const a of show.announces ?? []) {
    const ev = world.events[a.eventId];
    const seg = ev?.card?.find((s): s is MatchSegment => s.id === a.segmentId && s.kind === 'match');
    if (!ev || ev.result || !seg || !filled(seg)) continue;
    upsertAdvert(ev, seg, world).announced = { day: world.day, eventId: show.id, eventName: show.name, tv: televised(world, show) };
  }
}

/** A segment that sells a match on a later card: an announcement, better or worse than a plain one. */
export function hypeMatch(world: World, show: ScheduledEvent, ev: ScheduledEvent, seg: MatchSegment, rating: number) {
  if (ev.result || !filled(seg)) return;
  const sold = Math.round(clamp(rating / 60, 0.7, 1.6) * 100) / 100;
  const a = upsertAdvert(ev, seg, world);
  if (a.announced && (a.announced.sold ?? 1) >= sold) return;
  // Keep the earliest day: the word has been out since then.
  a.announced = { day: Math.min(a.announced?.day ?? world.day, world.day), eventId: show.id, eventName: show.name, tv: televised(world, show), sold };
}

/** How far ahead fans heard about it: a few days does little, two weeks or more is the full effect. */
const lead = (ev: ScheduledEvent, day: number) => clamp((ev.day - day) / 14, 0.25, 1);

/** The pull of one promoted match, 0..~1.2. */
export function advertStrength(world: World, ev: ScheduledEvent, seg: MatchSegment, a: MatchAdvert): number {
  const appeal = matchAppeal(world, ev, seg).value / 100;
  const paid = a.paid ? lead(ev, a.paid.day) : 0;
  const shown = a.announced ? 0.7 * lead(ev, a.announced.day) * (a.announced.tv ? 1 : 0.35) * (a.announced.sold ?? 1) : 0;
  return appeal * Math.min(1.2, paid + shown);
}

/**
 * At showtime: what the promoted matches add to the crowd, the TV audience and the match
 * ratings, and which promises were broken (the match changed or never happened).
 */
export function showBuzz(world: World, ev: ScheduledEvent) {
  const card = ev.card ?? [];
  let total = 0;
  const bonus: Record<string, number> = {};
  const broken: string[] = [];
  for (const a of ev.adverts ?? []) {
    const seg = card.find((s): s is MatchSegment => s.id === a.segmentId && s.kind === 'match');
    if (!seg || !sameSides(a.sides, seg.sides)) { broken.push(a.label); continue; }
    const s = advertStrength(world, ev, seg, a);
    total += s;
    // A crowd that came for this match is hot for it.
    bonus[seg.id] = Math.round(Math.min(3, s * 4));
  }
  const pull = 1 - Math.exp(-total); // diminishing returns: one big match does most of it
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return { attendance: r2(0.25 * pull), viewers: r2(0.15 * pull), ppv: r2(0.3 * pull), bonus, broken };
}

/** Fans sold a match that didn't happen take it out on the promotion. */
export function punishBroken(world: World, ev: ScheduledEvent, broken: string[]) {
  if (!broken.length) return;
  const p = world.promotions[ev.promotionId];
  p.popularity[ev.region] = round1(clamp(p.popularity[ev.region] - 0.6 * broken.length));
}

/** Card warnings: an advertised match that changed, or was taken off. */
export function advertIssues(_world: World, ev: ScheduledEvent, card: { id: string; kind: string; sides?: string[][] }[]) {
  const out: { segmentId?: string; level: 'warning'; text: string }[] = [];
  for (const a of ev.adverts ?? []) {
    const seg = card.find((s) => s.id === a.segmentId);
    if (!seg) out.push({ level: 'warning', text: `Fans were promised ${a.label}, and it's not on the card. They'll be upset.` });
    else if (!seg.sides || !sameSides(a.sides, seg.sides)) out.push({ segmentId: seg.id, level: 'warning', text: `Advertised as ${a.label}. Changing it will upset fans.` });
  }
  return out;
}

// ------------------------------------------------------------------ segments that lead to matches

/** The two sides a promo or angle sets up, if it sets up a match. */
export function sidesFromTalk(world: World, participants: string[], feudId?: string): string[][] | undefined {
  const s = talkSides(world, participants, feudId);
  // Singles or tag: what a match type can hold.
  return s && s[0].length === s[1].length && s[0].length <= 2 ? s : undefined;
}

function talkSides(world: World, participants: string[], feudId?: string): string[][] | undefined {
  const f = feudId ? world.feuds[feudId] : undefined;
  if (f && !f.endedDay) return [[...f.sideA], [...f.sideB]];
  const ws = participants.map((id) => world.wrestlers[id]).filter(Boolean);
  if (ws.length === 2) return [[ws[0].id], [ws[1].id]];
  const faces = ws.filter((w) => w.alignment !== 'heel').map((w) => w.id);
  const heels = ws.filter((w) => w.alignment === 'heel').map((w) => w.id);
  if (faces.length && faces.length === heels.length) return [faces, heels];
  return undefined;
}

/** Shows a follow-up match could go on: the next show, and the next special if it's different. */
export function followUpShows(world: World, after: ScheduledEvent): ScheduledEvent[] {
  const later = [...eventsOf(world, after.promotionId)]
    .filter((e) => isOpen(e) && e.day > after.day)
    .sort((a, b) => a.day - b.day);
  const next = later[0];
  const special = later.find((e) => e.kind === 'special' && e.day <= after.day + 42);
  return [next, special].filter((e, i, a): e is ScheduledEvent => Boolean(e) && a.indexOf(e) === i);
}

/** After the player's show: the best promo or angle that set up a match asks to be followed up. */
export function suggestFollowUp(world: World, ev: ScheduledEvent, results: SegmentResult[]) {
  if (ev.promotionId !== world.playerPromotionId) return;
  const shows = followUpShows(world, ev);
  if (!shows.length) return;
  // Questions about shows that have all gone by answer themselves.
  for (const m of world.inbox) {
    if (m.answered || !m.topic?.startsWith('followup:')) continue;
    const targets = (m.actions ?? []).filter((a) => a.id.startsWith('fu_book:')).map((a) => world.events[a.id.slice(8)]);
    if (targets.every((e) => !e || !isOpen(e))) m.answered = 'skip';
  }
  // One question at a time: an unanswered one stands until the player decides.
  if (world.inbox.some((m) => m.topic?.startsWith('followup:') && !m.answered)) return;
  const busy = (e: ScheduledEvent, ids: string[]) => (e.card ?? []).some((s) => s.kind === 'match' && ids.some((id) => participantsOf(s).includes(id)));
  const options = (ev.card ?? [])
    .map((seg) => ({ seg, r: results.find((x) => x.segmentId === seg.id)?.rating ?? 0 }))
    .filter(({ seg, r }) => seg.kind !== 'match' && r >= 42)
    .sort((a, b) => b.r - a.r);
  for (const { seg } of options) {
    if (seg.kind === 'match') continue;
    // Challenges and signings already asked where their match goes.
    if (seg.beats ? setsUpMatch(seg.beats) || seg.beats.about === 'respect' : seg.style === 'challenge' || seg.style === 'signing') continue;
    const sides = sidesFromTalk(world, seg.participants, seg.feudId);
    if (!sides) continue;
    const hurt = sides.flat().some((id) => (world.wrestlers[id]?.injuredUntil ?? -1) > (shows[0]?.day ?? world.day));
    const open = shows.filter((e) => !busy(e, sides.flat()));
    if (hurt || !open.length) continue;
    const label = sides.map((s) => sideName(world, s)).join(' vs ');
    addInbox(world, {
      category: 'show', title: `That ${seg.kind} could lead to a match`,
      body: `The crowd bought ${label} after tonight's ${seg.kind}. Want to book the match while it's hot?`,
      topic: `followup:${ev.id}:${seg.id}`,
      actions: [
        ...open.map((e) => ({ id: `fu_book:${e.id}`, label: `Book it for ${e.name} (${formatDate(world.startDate, e.day, false)})` })),
        { id: 'fu_skip', label: 'Not now' },
      ],
    });
    return;
  }
}

/** The player's answer: put the match on the chosen card. Returns the outcome text. */
export function answerFollowUp(world: World, topic: string, action: string): { text: string; eventId?: string; segmentId?: string } {
  if (!action.startsWith('fu_book:')) return { text: 'Maybe later.' };
  const [, fromId, segId] = topic.split(':');
  const from = world.events[fromId];
  const talk = from?.card?.find((s) => s.id === segId);
  const target = world.events[action.slice('fu_book:'.length)];
  if (!talk || talk.kind === 'match' || !target || !isOpen(target)) return { text: 'Too late: that show is gone.' };
  const sides = sidesFromTalk(world, talk.participants, talk.feudId);
  if (!sides) return { text: 'Things changed; there is no match to book.' };
  const seg: MatchSegment = {
    kind: 'match', id: newId(world, 's'), matchType: sides[0].length === 1 ? 'singles' : 'tag',
    sides, minutes: target.kind === 'special' ? 15 : 12, winner: 0, finish: 'clean',
    ...(talk.feudId && world.feuds[talk.feudId] && !world.feuds[talk.feudId].endedDay ? { feudId: talk.feudId } : {}),
  };
  const f = seg.feudId ? world.feuds[seg.feudId] : undefined;
  if (f?.titleId) seg.titleId = f.titleId;
  const card = (target.card ??= []);
  // It goes on just before the main event, unless the card is empty.
  card.splice(Math.max(0, card.length - 1), 0, seg);
  return { text: `Booked for ${target.name}. You can advertise it from that show's card.`, eventId: target.id, segmentId: seg.id };
}
