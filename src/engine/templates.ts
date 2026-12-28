import { nightOf } from './eventindex';
import type { MatchFormat, MatchSegment, MatchType, PostMatchAttack, ScheduledEvent, Segment, SegmentBeats, TalkSegment, TalkStyle, Wrestler, World } from './types';
import { rosterForEvent } from './brands';
import { FORMATS, formatOf, matchKey, ruleOf } from './matchrules';
import { DEFAULT_BEATS, beatWarnings, beatsForStyle, needsRival, withBeats } from './beats';
import { newMatch, newTalk, reformatMatch } from './card';
import { autoBook } from './booking';
import { drawRating } from './ratings/wrestler';
import type { Rng } from './rng';
import { newId } from './util';

/**
 * A card template is the shape of a show, without the people: which segments run,
 * in what order, how long, and which ones are title matches. The player fills it
 * in, or the assistant does.
 */
export interface TemplateSlot {
  kind: 'match' | 'promo' | 'angle';
  /** Matches: the rules and the format. */
  matchType?: MatchType;
  format?: MatchFormat;
  /** Variable formats (battle royals): how many entrants. */
  entrants?: number;
  /** Talk segments: the kind of segment. */
  style?: TalkStyle;
  beats?: SegmentBeats;
  minutes: number;
  /** A title is on the line; titleId pins a specific belt. */
  title?: boolean;
  titleId?: string;
  /** An attack after the match, by the side that wins or loses. */
  after?: Pick<PostMatchAttack, 'kind' | 'from'>;
}

export interface CardTemplate {
  id: string;
  name: string;
  slots: TemplateSlot[];
  /** Comes with the game; can't be deleted or renamed. */
  builtIn?: boolean;
}

const m = (minutes: number, extra: Partial<TemplateSlot> = {}): TemplateSlot => ({ kind: 'match', matchType: 'singles', minutes, ...extra });
const tag = (minutes: number, extra: Partial<TemplateSlot> = {}): TemplateSlot => ({ kind: 'match', matchType: 'tag', minutes, ...extra });
const promo = (minutes = 5): TemplateSlot => ({ kind: 'promo', style: 'promo', minutes });
const angle = (minutes = 5): TemplateSlot => ({ kind: 'angle', style: 'angle', minutes });

export const BUILT_IN_TEMPLATES: CardTemplate[] = [
  { id: 'tpl_tv_hour', name: 'One-hour TV', builtIn: true, slots: [m(8), promo(), tag(8), m(6), angle(4), m(12)] },
  { id: 'tpl_tv_two', name: 'Two-hour TV', builtIn: true, slots: [tag(10), promo(), m(8), m(6), angle(5), m(10, { title: true }), promo(4), m(15)] },
  { id: 'tpl_special', name: 'Monthly special', builtIn: true, slots: [tag(12), m(10), m(12, { title: true }), promo(5), tag(14, { title: true }), m(15), m(14, { title: true }), m(22, { title: true })] },
  { id: 'tpl_flagship', name: 'Flagship event', builtIn: true, slots: [m(10, { matchType: 'battle_royal', entrants: 12 }), tag(14, { title: true }), m(12), m(15, { title: true }), promo(6), m(18, { matchType: 'ladder' }), m(16, { title: true }), m(20), m(28, { title: true })] },
  { id: 'tpl_house', name: 'House show', builtIn: true, slots: [m(8), tag(10), m(8), m(10), m(14)] },
];

export function templatesFor(world: World): CardTemplate[] {
  return [...BUILT_IN_TEMPLATES, ...(world.promotions[world.playerPromotionId].cardTemplates ?? [])];
}

export function findTemplate(world: World, id: string | undefined): CardTemplate | undefined {
  return id ? templatesFor(world).find((t) => t.id === id) : undefined;
}

/** The shape of a booked card, ready to save as a template. */
export function templateFromCard(card: Segment[], name: string): Omit<CardTemplate, 'id'> {
  return {
    name: name.trim(),
    slots: card.map((s): TemplateSlot => s.kind === 'match'
      ? {
        kind: 'match', minutes: s.minutes, ...matchKey(ruleOf(s), formatOf(s)),
        ...(FORMATS[formatOf(s)].variable ? { entrants: s.sides.length } : {}),
        ...(s.titleId ? { title: true, titleId: s.titleId } : {}),
        ...(s.after && s.after.from !== 'pick' ? { after: { kind: s.after.kind, from: s.after.from } } : {}),
      }
      : { kind: s.kind, style: s.style ?? s.kind, minutes: s.minutes, ...(s.beats ? { beats: { ...s.beats } } : {}) }),
  };
}

export function templateProblem(world: World, name: string, card: Segment[]): string {
  const n = name.trim();
  if (!n) return 'Give the template a name.';
  if (n.length > 40) return 'Keep the name to 40 characters or fewer.';
  if (!card.length) return 'The card is empty: add a few segments first.';
  if (templatesFor(world).some((t) => t.name.toLowerCase() === n.toLowerCase())) return 'You already have a template with that name.';
  return '';
}

export function saveTemplate(world: World, name: string, card: Segment[]): string {
  const why = templateProblem(world, name, card);
  if (why) return why;
  const p = world.promotions[world.playerPromotionId];
  p.cardTemplates = [...(p.cardTemplates ?? []), { id: newId(world, 'tpl'), ...templateFromCard(card, name) }];
  return '';
}

export function deleteTemplate(world: World, id: string) {
  const p = world.promotions[world.playerPromotionId];
  p.cardTemplates = (p.cardTemplates ?? []).filter((t) => t.id !== id);
  for (const s of p.shows) if (s.cardTemplateId === id) delete s.cardTemplateId;
}

/** A belt the slot can put on the line: the pinned one if it is still active, else none yet. */
function slotTitle(world: World, slot: TemplateSlot, promotionId: string): string | undefined {
  const t = slot.titleId ? world.titles[slot.titleId] : undefined;
  return t && t.promotionId === promotionId && !t.retired ? t.id : undefined;
}

/** The template as an empty card: the right segments in the right order, nobody in them yet. */
export function applyTemplate(world: World, ev: ScheduledEvent, t: CardTemplate): Segment[] {
  return t.slots.map((slot): Segment => {
    if (slot.kind !== 'match') return { ...newTalk(world, slot.kind, slot.style ?? slot.kind), minutes: slot.minutes, ...(slot.beats ? { beats: { ...slot.beats } } : {}) };
    let seg: MatchSegment = newMatch(world, slot.matchType ?? 'singles');
    const format = slot.format ?? formatOf(seg);
    seg = reformatMatch({ ...seg, ...matchKey(ruleOf(seg), format) }, format);
    if (FORMATS[format].variable && slot.entrants) seg.sides = Array.from({ length: slot.entrants }, () => []);
    const titleId = slotTitle(world, slot, ev.promotionId);
    return { ...seg, minutes: slot.minutes, ...(titleId ? { titleId } : {}), ...(slot.title && !titleId ? { wantsTitle: true } : {}), ...(slot.after ? { after: { ...slot.after } } : {}) };
  });
}

/** A slot nobody is in yet: what a template lays out. */
export const isEmptySegment = (s: Segment) => (s.kind === 'match' ? s.sides.flat() : s.participants).length === 0;

/**
 * The assistant fills a card. Without empty slots it books the whole show as usual.
 * With a template on the card, it keeps the shape: the matches and promos it would
 * have booked go into the empty slots of the same kind, the biggest ones at the top
 * of the card, and any slot left over gets the best workers still free.
 */
export function fillCard(world: World, ev: ScheduledEvent, rng: Rng): Segment[] {
  const card = ev.card ?? [];
  if (!card.some(isEmptySegment)) return autoBook(world, ev, rng);
  const plan = autoBook(world, { ...ev, card: card.filter((s) => !isEmptySegment(s)) }, rng);
  const filled = new Set(card.filter((s) => !isEmptySegment(s)).map((s) => s.id));
  const fresh = plan.filter((s) => !filled.has(s.id));
  // Most important last on the card, so fill from the bottom up.
  const freshMatches = fresh.filter((s): s is MatchSegment => s.kind === 'match').reverse();
  const freshTalks = fresh.filter((s): s is TalkSegment => s.kind !== 'match');
  const used = new Set<string>(card.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)));
  const out = card.map((s) => structuredClone(s));

  for (let i = out.length - 1; i >= 0; i--) {
    const slot = out[i];
    if (!isEmptySegment(slot)) continue;
    if (slot.kind === 'match') {
      const want = formatOf(slot);
      const fits = (x: MatchSegment) => formatOf(x) === want && !x.sides.flat().some((id) => used.has(id)) && (!slot.titleId || x.titleId === slot.titleId);
      // A title slot takes a title match when there is one, any fitting match when not.
      let k = slot.wantsTitle ? freshMatches.findIndex((x) => fits(x) && Boolean(x.titleId)) : -1;
      if (k < 0) k = freshMatches.findIndex(fits);
      if (k >= 0) {
        const x = freshMatches.splice(k, 1)[0];
        x.sides.flat().forEach((id) => used.add(id));
        out[i] = { ...slot, sides: x.sides, winner: x.winner, finish: x.finish, feudId: x.feudId, titleId: slot.titleId ?? x.titleId, ...(x.aim ? { aim: x.aim } : {}) };
      } else {
        out[i] = greedyFill(world, ev, slot, used);
      }
      delete (out[i] as MatchSegment).wantsTitle;
    } else {
      const k = freshTalks.findIndex((x) => !x.participants.some((id) => used.has(id)));
      if (k >= 0) {
        const x = freshTalks.splice(k, 1)[0];
        x.participants.forEach((id) => used.add(id));
        const next: TalkSegment = { ...slot, participants: x.participants, targets: x.targets ?? [], ...(x.feudId ? { feudId: x.feudId } : {}) };
        // A slot with its own idea keeps it when these people can play it. A plain "promo" or
        // "angle" slot only says that somebody talks here: the assistant decides how.
        const own = slot.beats && !(['promo', 'angle'] as const).some((k2) => sameBeats(beatsForStyle(k2), slot.beats!)) ? slot.beats : undefined;
        const playable = own && own.end !== 'save' && !(needsRival(own) && !next.targets!.length) && !beatWarnings(world, next, ev.promotionId, nightOf(ev)).length;
        const shape = playable ? own : x.beats ?? slot.beats ?? DEFAULT_BEATS;
        out[i] = withBeats(world, next, shape, true);
      } else {
        const w = rosterForEvent(world, ev).filter((x) => !used.has(x.id)).sort((a, b) => b.attrs.mic - a.attrs.mic)[0];
        if (w) { used.add(w.id); out[i] = withBeats(world, { ...slot, participants: [w.id], targets: [] }, slot.beats && !needsRival(slot.beats) ? slot.beats : DEFAULT_BEATS, true); }
      }
    }
  }
  return out;
}

const sameBeats = (a: SegmentBeats, b: SegmentBeats) => a.open === b.open && a.about === b.about && a.end === b.end;

/** No booked match fits the slot: put the best free workers in it. */
function greedyFill(world: World, ev: ScheduledEvent, slot: MatchSegment, used: Set<string>): MatchSegment {
  const pool = rosterForEvent(world, ev).filter((w) => !used.has(w.id))
    .sort((a, b) => drawRating(b, ev.region) - drawRating(a, ev.region));
  const variable = FORMATS[formatOf(slot)].variable;
  // A battle royal takes whoever is left, as long as there are enough for a real one.
  const entrants = variable ? Math.min(slot.sides.length, pool.length) : 0;
  if (variable && entrants < 4) return slot;
  const sizes = variable ? Array.from({ length: entrants }, () => 1) : FORMATS[formatOf(slot)].slots;
  const sides: string[][] = sizes.map(() => []);
  if (pool.length < sizes.reduce((s, n) => s + n, 0)) return slot;
  // Deal the workers round the sides so they come out even.
  let k = 0;
  for (let round = 0; round < Math.max(...sizes); round++) {
    for (let s = 0; s < sizes.length; s++) if (round < sizes[s]) { sides[s].push(pool[k].id); used.add(pool[k].id); k++; }
  }
  const strength = (ids: string[]) => ids.reduce((t, id) => t + drawRating(world.wrestlers[id] as Wrestler, ev.region), 0);
  const winner = sides.reduce((best, s, i) => (strength(s) > strength(sides[best]) ? i : best), 0);
  return { ...slot, sides, winner, finish: 'clean' };
}
