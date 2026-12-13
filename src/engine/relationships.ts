// Backstage relationships: friends and enemies in the locker room, and the leaders everyone
// looks up to. Friends make a place nicer to work and easier to sign for; enemies sour the
// mood and get a little too real in the ring. An unhappy leader drags the whole room down.

import type { Wrestler, World } from './types';
import { Rng, hashString } from './rng';
import { rosterOf, worksFor, contractsOf, activePromotions } from './deals';
import { ageOf, personalityOf } from './people';
import { clamp } from './util';
import { addInbox } from './inbox';

export const FRIEND_AT = 40;
export const ENEMY_AT = -40;
const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function relation(world: World, a: string, b: string): number {
  return world.relations?.[key(a, b)] ?? 0;
}
export function setRelation(world: World, a: string, b: string, v: number) {
  if (a === b) return;
  const r = (world.relations ??= {});
  version++;
  const k = key(a, b);
  const val = Math.round(clamp(v, -100, 100));
  if (Math.abs(val) < 5) delete r[k]; else r[k] = val;
}
export function shiftRelation(world: World, a: string, b: string, d: number) {
  setRelation(world, a, b, relation(world, a, b) + d);
}

export function relationLabel(v: number): string {
  return v >= 75 ? 'Best friends' : v >= FRIEND_AT ? 'Friends' : v <= -75 ? 'Hate each other' : v <= ENEMY_AT ? "Don't get along" : 'Neutral';
}

/** Index of strong feelings by wrestler, rebuilt when the relations change. */
let version = 0;
let index: { src: Record<string, number> | undefined; size: number; day: number; version: number; by: Map<string, [string, number][]> } | undefined;
function strongIndex(world: World): Map<string, [string, number][]> {
  const rel = world.relations ?? {};
  const size = Object.keys(rel).length;
  if (index && index.src === rel && index.size === size && index.day === world.day && index.version === version) return index.by;
  const by = new Map<string, [string, number][]>();
  for (const [k, v] of Object.entries(rel)) {
    if (Math.abs(v) < FRIEND_AT) continue;
    const [a, b] = k.split('|');
    (by.get(a) ?? by.set(a, []).get(a)!).push([b, v]);
    (by.get(b) ?? by.set(b, []).get(b)!).push([a, v]);
  }
  index = { src: rel, size, day: world.day, version, by };
  return by;
}

/** Everyone they have a strong feeling about, strongest first. */
export function relationsOf(world: World, id: string): { other: Wrestler; value: number }[] {
  return (strongIndex(world).get(id) ?? [])
    .filter(([o]) => world.wrestlers[o])
    .map(([o]) => ({ other: world.wrestlers[o], value: relation(world, id, o) }))
    .filter((r) => Math.abs(r.value) >= FRIEND_AT)
    .sort((x, y) => Math.abs(y.value) - Math.abs(x.value));
}
export const friendsOf = (world: World, id: string) => relationsOf(world, id).filter((r) => r.value >= FRIEND_AT).map((r) => r.other);
export const enemiesOf = (world: World, id: string) => relationsOf(world, id).filter((r) => r.value <= ENEMY_AT).map((r) => r.other);

function sharesRoster(a: Wrestler, b: Wrestler): boolean {
  return contractsOf(a).some((c) => worksFor(b, c.promotionId));
}

/** Respect in the locker room: years in the business, professionalism and star power. */
export function leaderScore(world: World, w: Wrestler): number {
  const years = clamp(ageOf(w, world.day) - 20, 0, 25);
  return Math.round(years * 1.4 + w.hidden.professionalism * 0.35 + Math.max(...Object.values(w.popularity)) * 0.3);
}

/** The one or two people the room follows (not everyone has a leader). Cached for the day. */
let leaders: { world: World; day: number; by: Map<string, Wrestler[]> } | undefined;
export function lockerRoomLeaders(world: World, pid: string): Wrestler[] {
  if (!leaders || leaders.world !== world || leaders.day !== world.day) leaders = { world, day: world.day, by: new Map() };
  const hit = leaders.by.get(pid);
  if (hit) return hit;
  const out = rosterOf(world, pid).filter((w) => !w.retired && leaderScore(world, w) >= 62)
    .sort((a, b) => leaderScore(world, b) - leaderScore(world, a)).slice(0, 2);
  leaders.by.set(pid, out);
  return out;
}

/** Starting friendships and grudges, from teams, nationality, age and egos. */
export function ensureRelations(world: World) {
  if (world.relations) return;
  world.relations = {};
  const rng = new Rng(hashString(`${world.seed}:relations`));
  for (const t of Object.values(world.teams ?? {})) {
    if (t.disbandedDay !== undefined) continue;
    for (const a of t.memberIds) for (const b of t.memberIds) if (a < b) setRelation(world, a, b, 45 + rng.int(0, 30));
  }
  for (const p of activePromotions(world)) {
    const roster = rosterOf(world, p.id).filter((w) => !w.retired);
    for (const w of roster) {
      if (rng.chance(0.35)) {
        const pals = roster.filter((o) => o !== w && o.nationality === w.nationality && Math.abs(ageOf(o, world.day) - ageOf(w, world.day)) < 8);
        const o = pals.length ? rng.pick(pals) : undefined;
        if (o && relation(world, w.id, o.id) === 0) setRelation(world, w.id, o.id, 40 + rng.int(0, 35));
      }
      if (w.hidden.ego >= 65 && rng.chance(0.25)) {
        const rivals = roster.filter((o) => o !== w && o.hidden.ego >= 60 && o.gender === w.gender);
        const o = rivals.length ? rng.pick(rivals) : undefined;
        if (o && relation(world, w.id, o.id) === 0) setRelation(world, w.id, o.id, -(40 + rng.int(0, 35)));
      }
    }
  }
}

/** For the happiness report: friends around them, enemies down the hall, how the leader feels. */
export function relationFactors(world: World, w: Wrestler): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [];
  const here = relationsOf(world, w.id).filter((r) => sharesRoster(w, r.other) && !r.other.retired);
  const friends = here.filter((r) => r.value >= FRIEND_AT).length;
  const enemies = here.filter((r) => r.value <= ENEMY_AT).length;
  if (friends) out.push({ label: friends === 1 ? 'A friend on the roster' : 'Friends on the roster', value: Math.min(5, friends * 2.5) });
  if (enemies) out.push({ label: enemies === 1 ? 'Someone they can\'t stand here' : 'People they can\'t stand here', value: -Math.min(7, enemies * 3.5) });
  const pid = w.contract?.promotionId;
  if (pid) {
    const leader = lockerRoomLeaders(world, pid).find((l) => l.id !== w.id);
    if (leader && leader.morale < 38) out.push({ label: `${leader.name} is unhappy and the room feels it`, value: -3 - (relation(world, w.id, leader.id) >= FRIEND_AT ? 2 : 0) });
    else if (leader && leader.morale >= 72) out.push({ label: 'A good atmosphere in the locker room', value: 2 });
  }
  return out;
}

/** Wanting to work with friends (and avoid enemies) when deciding where to sign. */
export function signingPull(world: World, w: Wrestler, pid: string): number {
  const rel = relationsOf(world, w.id).filter((r) => worksFor(r.other, pid));
  return clamp(rel.reduce((s, r) => s + (r.value >= FRIEND_AT ? 4 : -5), 0), -12, 10);
}

/** In a match: friends work well as partners; enemies on opposite sides get stiff. */
export function relationInMatch(world: World, sides: Wrestler[][], rng: Rng): { rating: number; notes: string[]; stiff: string[] } {
  let rating = 0;
  const notes: string[] = [];
  const stiff: string[] = [];
  sides.forEach((side, i) => {
    for (const a of side) for (const b of side) if (a.id < b.id) {
      const v = relation(world, a.id, b.id);
      if (v >= FRIEND_AT) rating += 0.4;
      else if (v <= ENEMY_AT) { rating -= 1; notes.push(`${a.name} and ${b.name} could barely stand being partners.`); }
    }
    for (const other of sides.slice(i + 1)) for (const a of side) for (const b of other) {
      if (relation(world, a.id, b.id) <= ENEMY_AT && rng.chance(0.3)) {
        const bully = a.hidden.ego >= b.hidden.ego ? a : b;
        notes.push(`${a.name} and ${b.name} got a little too real out there.`);
        stiff.push(bully === a ? b.id : a.id);
        rating += 0.5;
      }
    }
  });
  return { rating: Math.round(clamp(rating, -2, 1.5) * 10) / 10, notes, stiff };
}

/** Weekly: partners grow closer, grudges fade slowly, the departed leave friends behind. */
export function weeklyRelations(world: World) {
  ensureRelations(world);
  for (const t of Object.values(world.teams ?? {})) {
    if (t.disbandedDay !== undefined) continue;
    for (const a of t.memberIds) for (const b of t.memberIds) if (a < b) shiftRelation(world, a, b, 1);
  }
  const rel = world.relations!;
  version++;
  for (const [k, v] of Object.entries(rel)) {
    const [a, b] = k.split('|');
    const wa = world.wrestlers[a], wb = world.wrestlers[b];
    if (!wa || !wb) { delete rel[k]; continue; }
    // Out of each other's lives, feelings cool.
    if (!sharesRoster(wa, wb) || wa.retired || wb.retired) rel[k] = v > 0 ? Math.max(0, v - 0.5) : Math.min(0, v + 0.5);
    else if (v < 0) rel[k] = Math.min(0, v + 0.25 * (personalityOf(wa).temperament < 50 && personalityOf(wb).temperament < 50 ? 2 : 1));
    if (Math.abs(rel[k]) < 5) delete rel[k];
  }
}

/** Someone left a promotion: their friends there are sorry to see them go. */
export function friendLeft(world: World, w: Wrestler, pid: string) {
  const sad = friendsOf(world, w.id).filter((f) => worksFor(f, pid) && !f.retired);
  for (const f of sad) f.morale = clamp(f.morale - 5);
  if (pid === world.playerPromotionId && sad.length)
    addInbox(world, { category: 'roster', title: `${w.name}'s friends are sorry to see them go`, body: `${sad.map((f) => f.name).join(', ')} ${sad.length === 1 ? 'was' : 'were'} close to ${w.name}. Morale dipped.`, ref: { type: 'wrestler', id: sad[0].id } });
}
