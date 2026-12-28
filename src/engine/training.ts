// Extra training for the player's roster. Matches are still where wrestlers learn the most;
// training adds steady work on one area, and a camp sends someone away for weeks to come back better.
// Gains are scaled by age (the young learn fastest), professionalism and room left to their potential.

import { eventsBetween, nightOf } from './eventindex';
import type { Attributes, Promotion, TrainingFocus, World, Wrestler } from './types';
import { IN_RING, ageOf, learn } from './people';
import { overallRating } from './ratings/wrestler';
import { addInbox } from './inbox';
import { formatMoney } from './economy';
import { participantsOf } from './card';
import { clamp, round1 } from './util';
import { worksFor } from './deals';

export const FOCUS: Record<TrainingFocus, { label: string; blurb: string; keys: (keyof Attributes)[] }> = {
  in_ring: { label: 'In-ring', blurb: 'Technique, brawling, high-flying, psychology, selling and safety.', keys: ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety'] },
  mic: { label: 'Promos', blurb: 'Mic work, charisma and acting.', keys: ['mic', 'charisma', 'acting'] },
  physical: { label: 'Physical', blurb: 'Stamina, strength, agility and toughness.', keys: ['stamina', 'strength', 'agility', 'toughness'] },
  star: { label: 'Star presence', blurb: 'Star quality and charisma. Slow to build.', keys: ['starQuality', 'charisma'] },
};
export const FOCUS_IDS = Object.keys(FOCUS) as TrainingFocus[];

/** Weekly cost of training one wrestler; a camp costs three times as much. */
const WEEKLY: Record<Promotion['size'], number> = { local: 150, regional: 400, national: 1_200, global: 3_000 };
export const trainingCost = (p: Promotion) => WEEKLY[p.size];
export const campCost = (p: Promotion, weeks: number) => WEEKLY[p.size] * 3 * weeks;
export const CAMP_WEEKS = [4, 8, 12] as const;

/** Learning per week, compared with a match's 0.2 on in-ring skills. */
const TRAIN_RATE = 0.3;
const CAMP_RATE = 0.9;

const mine = (world: World, w: Wrestler) => worksFor(w, world.playerPromotionId) && !w.retired;
export const atCamp = (world: World, w: Wrestler) => w.outReason === 'training' && (w.injuredUntil ?? -1) > world.day;

export function setTraining(world: World, w: Wrestler, focus: TrainingFocus | null): string {
  if (!mine(world, w)) return 'Only your own wrestlers can train with you.';
  if (focus) w.training = { focus, since: w.training?.focus === focus ? w.training.since : world.day };
  else delete w.training;
  return '';
}

/** Why a wrestler can't go to camp now, or ''. */
export function campProblem(world: World, w: Wrestler): string {
  if (!mine(world, w)) return 'Only your own wrestlers can go to camp.';
  if (atCamp(world, w)) return 'Already at camp.';
  if ((w.injuredUntil ?? -1) > world.day) return 'They have to be available first.';
  if (Object.values(world.titles).some((t) => t.holderIds.includes(w.id))) return 'Champions stay with the promotion. Take the title off them first.';
  if (w.farewell) return 'They are on their farewell tour.';
  const p = world.promotions[world.playerPromotionId];
  if (p.money < campCost(p, CAMP_WEEKS[0])) return 'You can\'t afford a camp right now.';
  return '';
}

/** Send a wrestler away to train. They leave every card until they're back; the camp is paid up front. */
export function sendToCamp(world: World, w: Wrestler, weeks: number, focus: TrainingFocus): string {
  const why = campProblem(world, w);
  if (why) return why;
  const p = world.promotions[world.playerPromotionId];
  const cost = campCost(p, weeks);
  if (p.money < cost) return `A ${weeks}-week camp costs ${formatMoney(cost)}.`;
  p.money -= cost;
  const until = world.day + weeks * 7;
  w.injuredUntil = until;
  w.outReason = 'training';
  w.camp = { startDay: world.day, ovrBefore: round1(overallRating(w.attrs)), focus };
  for (const e of eventsBetween(world, world.day)) {
    if (e.result || e.taped || !e.card || nightOf(e) > until) continue;
    e.card = e.card.filter((s) => !participantsOf(s).includes(w.id));
  }
  // The young are glad of it; veterans would rather be on the shows.
  const age = ageOf(w, world.day);
  w.morale = clamp(w.morale + (age <= 25 ? 4 : age >= 31 ? -6 : 0));
  return '';
}

/** Back from camp: report what they gained. Called the day the camp ends. */
export function finishCamp(world: World, w: Wrestler) {
  const c = w.camp;
  if (!c) return;
  delete w.camp;
  const gain = round1(overallRating(w.attrs) - c.ovrBefore);
  if (mine(world, w)) addInbox(world, {
    category: 'roster', title: `${w.name} is back from training camp`,
    body: gain >= 1
      ? `${w.name} worked on ${FOCUS[c.focus].label.toLowerCase()} and came back ${gain} overall better. Available for booking again.`
      : `${w.name} is back and available, but didn't get much better. They may be close to their limit.`,
    ref: { type: 'wrestler', id: w.id },
  });
}

/** Weekly: pay for training and let it work. Camps were paid when they started. */
export function weeklyTraining(world: World) {
  const p = world.promotions[world.playerPromotionId];
  let bill = 0;
  for (const w of Object.values(world.wrestlers)) {
    if (w.camp && atCamp(world, w)) {
      learn(w, FOCUS[w.camp.focus].keys, CAMP_RATE, world.day);
      // Camp also keeps the basics sharp.
      learn(w, IN_RING, 0.1, world.day);
      continue;
    }
    if (!w.training) continue;
    if (!mine(world, w)) { delete w.training; continue; }
    bill += trainingCost(p);
    learn(w, FOCUS[w.training.focus].keys, TRAIN_RATE, world.day);
  }
  p.money -= bill;
}

export const trainingBill = (world: World) => {
  const p = world.promotions[world.playerPromotionId];
  return Object.values(world.wrestlers).filter((w) => w.training && mine(world, w) && !atCamp(world, w)).length * trainingCost(p);
};
