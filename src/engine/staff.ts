// Backstage crew: road agents put matches together, referees call them. Each promotion keeps a
// few of each on salary; their skill adds to (or takes from) the matches they work.

import { activePromotions } from './deals';
import type { MatchSegment, PromotionSize, ScheduledEvent, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { realName } from './generate/names';
import { REGION_IDS } from './regions';
import { clamp, newId } from './util';
import { addInbox } from './inbox';

export type StaffRole = 'agent' | 'referee';
export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  /** 0-100. */
  skill: number;
  promotionId?: string;
  /** Weekly salary while employed. */
  salary: number;
  /** A retired wrestler working backstage. */
  formerWrestlerId?: string;
  hiredDay?: number;
}

export const ROLE_LABEL: Record<StaffRole, string> = { agent: 'Road agent', referee: 'Referee' };
/** How many of each a promotion of this size wants. */
export const STAFF_TARGET: Record<PromotionSize, number> = { local: 1, regional: 2, national: 3, global: 5 };
/** Matches one agent or referee can handle in a night. */
export const PER_NIGHT: Record<StaffRole, number> = { agent: 3, referee: 4 };
const PAY: Record<PromotionSize, number> = { local: 150, regional: 400, national: 1200, global: 3500 };

export function staffAsking(s: Pick<StaffMember, 'skill' | 'role'>, size: PromotionSize): number {
  return Math.max(100, Math.round((PAY[size] * (0.5 + s.skill / 80) * (s.role === 'agent' ? 1.2 : 1)) / 50) * 50);
}

export function staffOf(world: World, pid: string, role?: StaffRole): StaffMember[] {
  return Object.values(world.staff ?? {}).filter((s) => s.promotionId === pid && (!role || s.role === role)).sort((a, b) => b.skill - a.skill);
}
export function freeStaff(world: World, role?: StaffRole): StaffMember[] {
  return Object.values(world.staff ?? {}).filter((s) => !s.promotionId && (!role || s.role === role)).sort((a, b) => b.skill - a.skill);
}

function makeStaff(world: World, rng: Rng, role: StaffRole, skill: number): StaffMember {
  const region = rng.pick(REGION_IDS);
  const s: StaffMember = { id: newId(world, 's'), name: realName(rng, region, rng.chance(role === 'referee' ? 0.25 : 0.2) ? 'female' : 'male'), role, skill: Math.round(clamp(skill, 15, 95)), salary: 0 };
  world.staff![s.id] = s;
  return s;
}

export function hireStaff(world: World, s: StaffMember, pid: string, salary?: number) {
  const p = world.promotions[pid];
  s.promotionId = pid;
  s.salary = salary ?? staffAsking(s, p.size);
  s.hiredDay = world.day;
}
export function fireStaff(world: World, s: StaffMember): number {
  const cost = s.salary * 2;
  if (s.promotionId) world.promotions[s.promotionId].money -= cost;
  delete s.promotionId;
  s.salary = 0;
  return cost;
}

/** Everyone gets a crew that fits their size, plus a pool of free agents. */
export function ensureStaff(world: World) {
  if (world.staff) return;
  world.staff = {};
  const rng = new Rng(hashString(`${world.seed}:staff`));
  const base: Record<PromotionSize, number> = { local: 40, regional: 50, national: 60, global: 70 };
  for (const p of activePromotions(world)) {
    for (const role of ['agent', 'referee'] as StaffRole[]) {
      for (let i = 0; i < STAFF_TARGET[p.size]; i++) hireStaff(world, makeStaff(world, rng, role, base[p.size] + rng.int(-15, 15)), p.id);
    }
  }
  for (let i = 0; i < 24; i++) makeStaff(world, rng, i % 2 ? 'agent' : 'referee', 30 + rng.int(0, 50));
}

/** Give each match of the night an agent and a referee: the best go to the top of the card. */
export function assignCrew(world: World, ev: ScheduledEvent) {
  const card = ev.card ?? [];
  const matches = card.map((s, i) => ({ s, i })).filter((x): x is { s: MatchSegment; i: number } => x.s.kind === 'match');
  matches.sort((a, b) => b.i - a.i);
  for (const role of ['agent', 'referee'] as StaffRole[]) {
    const crew = staffOf(world, ev.promotionId, role);
    const used: Record<string, number> = {};
    for (const s of card) {
      const id = s.kind === 'match' ? (role === 'agent' ? s.agentId : s.refereeId) : undefined;
      if (id) used[id] = (used[id] ?? 0) + 1;
    }
    for (const { s } of matches) {
      const cur = role === 'agent' ? s.agentId : s.refereeId;
      if (cur && world.staff?.[cur]?.promotionId === ev.promotionId) continue;
      const pick = crew.find((c) => (used[c.id] ?? 0) < PER_NIGHT[role]);
      if (!pick) continue;
      used[pick.id] = (used[pick.id] ?? 0) + 1;
      if (role === 'agent') s.agentId = pick.id; else s.refereeId = pick.id;
    }
  }
}

/** What the crew did for a match: rating change and notes. */
export function crewEffect(world: World, seg: MatchSegment, wrestlers: Wrestler[], rng: Rng): { agent: number; referee: number; notes: string[] } {
  const notes: string[] = [];
  const agent = seg.agentId ? world.staff?.[seg.agentId] : undefined;
  const ref = seg.refereeId ? world.staff?.[seg.refereeId] : undefined;
  // A good agent matters most to green wrestlers; veterans can lay out a match themselves.
  const green = wrestlers.length ? wrestlers.reduce((s, w) => s + Math.max(0, 70 - w.attrs.psychology), 0) / wrestlers.length / 40 : 0;
  let a = agent ? ((agent.skill - 50) / 25) * (0.6 + green) : -1;
  a = Math.round(clamp(a, -2, 2) * 10) / 10;
  let r = ref ? Math.round(clamp((ref.skill - 50) / 50, -1, 1) * 10) / 10 : -0.5;
  if (ref && ref.skill < 40 && rng.chance((40 - ref.skill) / 100)) { r -= 2; notes.push(`${ref.name} blew a count and the crowd let them know.`); }
  if (!agent) notes.push('No agent was free to put this match together.');
  return { agent: a, referee: r, notes };
}

/** AI promotions keep their crew at strength; retired wrestlers sometimes become agents. */
export function weeklyStaff(world: World) {
  ensureStaff(world);
  const rng = new Rng(hashString(`${world.seed}:staffweek:${world.day}`));
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId || p.closed) continue;
    for (const role of ['agent', 'referee'] as StaffRole[]) {
      if (staffOf(world, p.id, role).length >= STAFF_TARGET[p.size]) continue;
      const pick = freeStaff(world, role)[rng.int(0, 2)] ?? freeStaff(world, role)[0];
      if (pick) hireStaff(world, pick, p.id);
    }
  }
  // Keep the free pool from drying up.
  for (const role of ['agent', 'referee'] as StaffRole[]) if (freeStaff(world, role).length < 6) makeStaff(world, rng, role, 25 + rng.int(0, 45));
}

/** Called when a wrestler retires: the smart ones go backstage. */
export function retireToStaff(world: World, w: Wrestler) {
  ensureStaff(world);
  const rng = new Rng(hashString(`${world.seed}:agent:${w.id}`));
  if (!rng.chance(0.35 + (w.attrs.psychology - 60) / 100)) return;
  const s: StaffMember = { id: newId(world, 's'), name: w.name, role: 'agent', skill: Math.round(clamp(w.attrs.psychology * 0.7 + w.attrs.technical * 0.2 + 10, 20, 95)), salary: 0, formerWrestlerId: w.id };
  world.staff![s.id] = s;
  if (w.retiredFrom === world.playerPromotionId)
    addInbox(world, { category: 'roster', title: `${w.name} wants to work backstage`, body: `${w.name} is available as a road agent (skill ${s.skill}). Hire them from Company, Staff.` });
}
