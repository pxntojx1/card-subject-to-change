// Recruitment & development: the player's own pipeline of new talent.
// A recruitment structure decides who walks in the door (and how often);
// a development structure decides what they get better at while they train.
// Trainees live in the promotion's academy, outside the main roster, until
// they are promoted (signed) or released.

import type { Attributes, DevelopStructure, Promotion, Prospect, RecruitStructure, Trainee, World, Wrestler } from './types';
import { overallRating } from './ratings/wrestler';
import { Rng, hashString } from './rng';
import { generateWrestler } from './generate/wrestler';
import { addInbox } from './inbox';
import { ageOf, attributeCeiling, grow, youth } from './people';
import { formatMoney } from './economy';
import { REGION_IDS } from './regions';
import { clamp, mean, newId, round1 } from './util';

export const MAX_TRAINEES = 8;
/** Recruits on the list at once, and how long each waits for an answer. */
export const MAX_PROSPECTS = 12;
export const PROSPECT_DAYS = 42;
const INTAKE_EVERY = 56;
const SCALE: Record<Promotion['size'], number> = { local: 1, regional: 3, national: 10, global: 30 };

export interface RecruitDef { id: RecruitStructure; name: string; blurb: string; weekly: number; intake: [number, number] }
export interface DevelopDef { id: DevelopStructure; name: string; blurb: string; weekly: number }

export const RECRUIT: Record<RecruitStructure, RecruitDef> = {
  school_basic: { id: 'school_basic', name: 'Wrestling school: open enrolment', blurb: 'Cheap. Two raw beginners every eight weeks. Most will never make it.', weekly: 250, intake: [2, 2] },
  school_mid: { id: 'school_mid', name: 'Wrestling school: tryouts', blurb: 'Two prospects every eight weeks, picked from tryouts. Some already know the basics.', weekly: 600, intake: [2, 2] },
  school_adv: { id: 'school_adv', name: 'Wrestling school: elite camp', blurb: 'Three hand-picked prospects every eight weeks with real upside.', weekly: 1200, intake: [3, 3] },
  indie: { id: 'indie', name: 'Indie scouting', blurb: 'Scouts on the independent circuit. One or two workers who already know how to wrestle and need little training.', weekly: 2000, intake: [1, 2] },
  athlete: { id: 'athlete', name: 'Athlete scouting', blurb: 'Former football players, wrestlers and fighters. One elite athlete every eight weeks: big, fast and with star potential, but green.', weekly: 4500, intake: [1, 1] },
};

export const DEVELOP: Record<DevelopStructure, DevelopDef> = {
  school: { id: 'school', name: 'Wrestling school', blurb: 'Teaches the basics. Trainees get safe and solid, but rarely more than that.', weekly: 300 },
  dojo: { id: 'dojo', name: 'Dojo', blurb: 'Strict, specialised in-ring training. Trainees improve quickly and can become great workers.', weekly: 1000 },
  pc: { id: 'pc', name: 'Performance center', blurb: 'Promos, character work and storytelling. Slower in the ring, but graduates know how to connect with a crowd.', weekly: 1800 },
};

export const recruitCost = (p: Promotion, r: RecruitStructure) => RECRUIT[r].weekly * SCALE[p.size];
export const developCost = (p: Promotion, d: DevelopStructure) => DEVELOP[d].weekly * SCALE[p.size];
export function academyCost(p: Promotion) {
  const a = p.academy;
  if (!a) return 0;
  return (a.recruit ? recruitCost(p, a.recruit) : 0) + (a.develop ? developCost(p, a.develop) : 0);
}

const me = (world: World) => world.promotions[world.playerPromotionId];
export const academyOf = (p: Promotion) => (p.academy ??= { trainees: [], graduated: 0 });

export function setRecruit(world: World, r: RecruitStructure | undefined) {
  const a = academyOf(me(world));
  if (a.recruit === r) return;
  a.recruit = r;
  // First class arrives two weeks after you start recruiting; switching keeps a class already due later.
  if (r) a.lastIntakeDay = Math.max(a.lastIntakeDay ?? -999, world.day - INTAKE_EVERY + 14);
}

export function setDevelop(world: World, d: DevelopStructure | undefined) {
  academyOf(me(world)).develop = d;
}

// ---------------------------------------------------------------- intake

const IN_RING: (keyof Attributes)[] = ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety'];
const PHYS: (keyof Attributes)[] = ['stamina', 'strength', 'agility', 'toughness'];
const TALK: (keyof Attributes)[] = ['charisma', 'mic', 'acting'];

function prospect(world: World, rng: Rng, source: RecruitStructure): Wrestler {
  const p = me(world);
  const home = rng.chance(0.7) ? p.homeRegion : rng.pick(REGION_IDS);
  const spec = {
    school_basic: { level: [20, 30], age: [18, 24], pot: [5, 35] },
    school_mid: { level: [26, 36], age: [18, 24], pot: [12, 38] },
    school_adv: { level: [32, 42], age: [19, 24], pot: [18, 42] },
    indie: { level: [42, 54], age: [22, 28], pot: [4, 22] },
    athlete: { level: [24, 34], age: [21, 27], pot: [35, 55] },
  }[source];
  const level = rng.range(spec.level[0], spec.level[1]);
  const w = generateWrestler(rng, { id: newId(world, 'w'), nationality: home, level, ...(p.womenOnly ? { gender: 'female' as const } : {}), age: rng.int(spec.age[0], spec.age[1]), homePopularity: source === 'indie' ? rng.range(4, 12) : rng.range(1, 4) }, world.day);
  w.hidden.potential = Math.round(clamp(level + rng.range(spec.pot[0], spec.pot[1]), 30, 97));
  if (source === 'athlete') {
    for (const k of PHYS) w.attrs[k] = Math.round(clamp(rng.range(65, 86)));
    w.attrs.starQuality = Math.round(clamp(w.attrs.starQuality + rng.range(10, 25)));
    w.attrs.charisma = Math.round(clamp(w.attrs.charisma + rng.range(0, 12)));
    w.hidden.professionalism = Math.round(clamp(w.hidden.professionalism + 10));
  }
  w.cardPosition = 'jobber';
  w.morale = 70;
  w.condition = 100;
  delete w.contract;
  return w;
}

function intake(world: World, rng: Rng) {
  const p = me(world);
  const a = academyOf(p);
  if (!a.recruit) return;
  a.lastIntakeDay = world.day;
  a.waitingForRoom = false;
  const list = (a.prospects ??= []);
  const [lo, hi] = RECRUIT[a.recruit].intake;
  // Scouts bring a few more names than will ever make it: the player picks.
  const n = Math.min(MAX_PROSPECTS - list.length, rng.int(lo, hi) + 2);
  if (n <= 0) return;
  const fresh: Prospect[] = [];
  for (let i = 0; i < n; i++) fresh.push({ w: prospect(world, rng, a.recruit), joinedDay: world.day, source: a.recruit, expiresDay: world.day + PROSPECT_DAYS });
  list.push(...fresh);
  addInbox(world, {
    category: 'roster',
    title: n === 1 ? 'A new recruit is waiting' : `${n} new recruits are waiting`,
    body: `${RECRUIT[a.recruit].name}:\n${fresh.map((t) => `  ${t.w.name}, ${ageOf(t.w, world.day)}, ${t.w.style}`).join('\n')}\n\nOpen Academy, Recruitment to choose who goes into development. They wait ${PROSPECT_DAYS / 7} weeks.`,
  });
}

/** What the scouts think a recruit can become: a range of overall, wider with cheaper scouting. */
export function potentialRange(world: World, t: Trainee): [number, number] {
  const width = { school_basic: 14, school_mid: 11, school_adv: 8, indie: 9, athlete: 10 }[t.source];
  const off = (hashString(`${world.seed}:pr:${t.w.id}`) % (width + 1)) - width / 2;
  const mid = t.w.hidden.potential + off;
  return [Math.round(clamp(mid - width / 2, 20, 99)), Math.round(clamp(mid + width / 2, 20, 99))];
}

/** Take a recruit into development. Returns why not, or ''. */
export function enrollProspect(world: World, wrestlerId: string): string {
  const a = academyOf(me(world));
  const i = (a.prospects ?? []).findIndex((t) => t.w.id === wrestlerId);
  if (i < 0) return 'That recruit is gone.';
  if (a.trainees.length >= MAX_TRAINEES) return `The academy holds ${MAX_TRAINEES} trainees. Sign or release someone first.`;
  const [t] = a.prospects!.splice(i, 1);
  a.trainees.push({ w: t.w, joinedDay: world.day, source: t.source, ovrAtJoin: round1(overallRating(t.w.attrs)), readyAtJoin: readiness(t.w) });
  return '';
}

export function passProspect(world: World, wrestlerId: string) {
  const a = academyOf(me(world));
  a.prospects = (a.prospects ?? []).filter((t) => t.w.id !== wrestlerId);
}

// ---------------------------------------------------------------- development

/** Per-week growth by structure: [keys, rate, cap offset from ceiling (or absolute cap)]. */
const PLAN: Record<DevelopStructure, { keys: (keyof Attributes)[]; rate: number; cap?: number }[]> = {
  school: [
    { keys: ['technical', 'brawling', 'selling', 'safety', 'stamina'], rate: 0.7, cap: 58 },
    { keys: ['psychology', 'aerial'], rate: 0.25, cap: 50 },
    { keys: TALK, rate: 0.1, cap: 45 },
  ],
  dojo: [
    { keys: IN_RING, rate: 1.1 },
    { keys: PHYS, rate: 0.5 },
    { keys: TALK, rate: 0.12 },
  ],
  pc: [
    { keys: IN_RING.filter((k) => k !== 'psychology'), rate: 0.45 },
    { keys: ['psychology', ...TALK], rate: 1.0 },
    { keys: ['starQuality'], rate: 0.2 },
  ],
};

function train(world: World, t: Trainee, d: DevelopStructure) {
  const w = t.w;
  const f = youth(ageOf(w, world.day)) * (0.7 + w.hidden.professionalism / 200);
  for (const step of PLAN[d]) {
    for (const k of step.keys) {
      const ceil = Math.min(attributeCeiling(w, k), step.cap ?? 99);
      const room = clamp((ceil - w.attrs[k]) / 15, 0, 1);
      if (room > 0) grow(w, k, step.rate * f * room);
    }
  }
}

/** 0-100: how ready a trainee is for TV. */
export function readiness(w: Wrestler) {
  const ring = mean(['technical', 'brawling', 'psychology', 'selling', 'safety', 'stamina'].map((k) => w.attrs[k as keyof Attributes]));
  const show = mean(TALK.map((k) => w.attrs[k]));
  return round1(ring * 0.75 + show * 0.25);
}
export const READY_AT = 48;

export function weeklyAcademy(world: World) {
  const p = me(world);
  const a = p.academy;
  if (!a) return;
  const cost = academyCost(p);
  if (cost > 0) p.money -= cost;
  if (a.develop) for (const t of a.trainees) {
    const before = readiness(t.w) >= READY_AT;
    train(world, t, a.develop);
    if (!before && readiness(t.w) >= READY_AT)
      addInbox(world, { category: 'roster', title: `${t.w.name} is ready`, body: `Coaches at the ${DEVELOP[a.develop].name.toLowerCase()} say ${t.w.name} is ready for the main roster.` });
  }
}

/** The morning the next class shows up: it signs in at the end of its due day. */
export function nextIntakeDay(world: World): number | undefined {
  const a = me(world).academy;
  if (!a?.recruit) return undefined;
  return Math.max(world.day + 1, (a.lastIntakeDay ?? world.day) + INTAKE_EVERY + 1);
}

/** Classes arrive on the day they are due, not on the next weekly tick. */
export function dailyAcademy(world: World) {
  const a = me(world).academy;
  if (a?.prospects?.length) a.prospects = a.prospects.filter((t) => t.expiresDay > world.day);
  if (a?.recruit && world.day - (a.lastIntakeDay ?? -999) >= INTAKE_EVERY)
    intake(world, new Rng(hashString(`${world.seed}:intake:${world.day}`)));
}

// ---------------------------------------------------------------- graduation

export function rookieSalary(p: Promotion) {
  return 150 * SCALE[p.size];
}

/** Sign a trainee to the main roster on a one-year rookie deal. */
export function promoteTrainee(world: World, wrestlerId: string): Wrestler | undefined {
  const p = me(world);
  const a = academyOf(p);
  const i = a.trainees.findIndex((t) => t.w.id === wrestlerId);
  if (i < 0) return;
  const [t] = a.trainees.splice(i, 1);
  const w = t.w;
  w.contract = { promotionId: p.id, type: 'written', amount: rookieSalary(p), startDay: world.day, endDay: world.day + 364, exclusive: true };
  w.morale = clamp(w.morale + 10);
  world.wrestlers[w.id] = w;
  a.graduated++;
  addInbox(world, { category: 'roster', title: `${w.name} joins the roster`, body: `Signed out of the academy on a one-year rookie deal (${formatMoney(rookieSalary(p))} a week).` });
  return w;
}

export function releaseTrainee(world: World, wrestlerId: string) {
  const a = academyOf(me(world));
  a.trainees = a.trainees.filter((t) => t.w.id !== wrestlerId);
}
