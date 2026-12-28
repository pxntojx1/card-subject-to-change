import { nightOf } from './eventindex';
import { factionRunInFeuds } from './feudheat';
// Tag teams and factions.
//
// A tag team is 2-3 wrestlers who team up; a faction is 3-6 under a leader. Teams build
// chemistry every time they work together, which makes their tag matches better than a
// makeshift pairing. Factions share the leader's popularity. Groups fall apart: a star
// outgrows a partner, or an unhappy member turns on the group.

import { addInbox } from './inbox';
import { relation } from './relationships';
import { isInjured } from './hurt';
import { tasteAt } from './product';
import type { ScheduledEvent } from './types';
import { personalityOf } from './people';
import { popularityIn } from './ratings/wrestler';
import { Rng, hashString } from './rng';
import type { Feud, MatchSegment, Team, Title, World, Wrestler } from './types';
import { clamp, newId, round1 } from './util';
import { worksFor, activePromotions } from './deals';

export const TAG_SIZE = { min: 2, max: 3 };
export const STABLE_SIZE = { min: 3, max: 6 };

const all = (world: World) => Object.values(world.teams ?? {});
const active = (t: Team) => t.disbandedDay === undefined;
const names = (world: World, ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** A promotion's active teams, of one kind or both. */
export function teamsIn(world: World, pid: string, kind?: Team['kind']): Team[] {
  return all(world).filter((t) => active(t) && t.promotionId === pid && (!kind || t.kind === kind));
}

/** The last day a group worked together; groups formed before the game count from its start. */
export const lastTeamed = (t: Team) => t.lastMatchDay ?? Math.max(0, t.formedDay);

/** The active groups a wrestler belongs to. */
export function teamsOf(world: World, wid: string): Team[] {
  return all(world).filter((t) => active(t) && t.memberIds.includes(wid));
}

export const tagTeamOf = (world: World, wid: string) => teamsOf(world, wid).find((t) => t.kind === 'tag');
export const stableOf = (world: World, wid: string) => teamsOf(world, wid).find((t) => t.kind === 'stable');

/** The team a side of a match is: an exact tag team, or members of one faction. */
export function teamForSide(world: World, ids: string[]): Team | undefined {
  if (ids.length < 2) return undefined;
  return all(world).find((t) => active(t) && t.kind === 'tag' && sameSet(t.memberIds, ids))
    ?? all(world).find((t) => active(t) && t.kind === 'stable' && ids.every((id) => t.memberIds.includes(id)));
}

/** How a side reads on a card: "The Iron Wolves" for a team, names otherwise. */
export function sideName(world: World, ids: string[]): string {
  const t = teamForSide(world, ids);
  return t?.kind === 'tag' ? t.name : names(world, ids) || 'TBD';
}

/**
 * Rating bonus for a side that works as a unit (0..+6), or a small penalty for a
 * pairing thrown together for the night.
 */
export function teamwork(world: World, ids: string[]): number {
  if (ids.length < 2) return 0;
  const t = teamForSide(world, ids);
  if (!t) return -1.5;
  return round1((t.chemistry / 100) * 6 * (t.kind === 'stable' ? 0.6 : 1));
}

/** Average teamwork of the multi-person sides of a match. */
export function sideTeamwork(world: World, sides: string[][]): number {
  const multi = sides.filter((s) => s.length >= 2);
  return multi.length ? round1(multi.reduce((t, s) => t + teamwork(world, s), 0) / multi.length) : 0;
}

/** Why these wrestlers can't form this group (undefined = they can). */
export function teamProblem(world: World, pid: string, kind: Team['kind'], memberIds: string[], ignore?: string): string | undefined {
  const size = kind === 'tag' ? TAG_SIZE : STABLE_SIZE;
  if (memberIds.length < size.min || memberIds.length > size.max)
    return kind === 'tag' ? 'A tag team has 2 or 3 members.' : 'A faction has 3 to 6 members.';
  for (const id of memberIds) {
    const w = world.wrestlers[id];
    if (!w || !worksFor(w, pid)) return `${w?.name ?? 'Someone'} isn't on your roster.`;
    const other = teamsOf(world, id).find((t) => t.kind === kind && t.id !== ignore);
    if (other) return `${w.name} is already in ${other.name}.`;
  }
  return undefined;
}

function log(world: World, t: Team, text: string) {
  t.log.push({ day: world.day, text });
}

export function createTeam(world: World, pid: string, o: { name: string; kind: Team['kind']; memberIds: string[]; leaderId?: string; chemistry?: number }): Team {
  const t: Team = {
    id: newId(world, 'g'), promotionId: pid, name: o.name.trim(), kind: o.kind, memberIds: [...o.memberIds],
    ...(o.kind === 'stable' ? { leaderId: o.leaderId && o.memberIds.includes(o.leaderId) ? o.leaderId : o.memberIds[0] } : {}),
    chemistry: o.chemistry ?? 20, formedDay: world.day, wins: 0, losses: 0, log: [],
  };
  log(world, t, `${o.kind === 'tag' ? 'Formed' : 'Founded'} by ${names(world, t.memberIds)}.`);
  (world.teams ??= {})[t.id] = t;
  return t;
}

export function renameTeam(t: Team, name: string) {
  if (name.trim()) t.name = name.trim();
}

export function disbandTeam(world: World, t: Team, why = 'Disbanded.') {
  if (!active(t)) return;
  t.disbandedDay = world.day;
  log(world, t, why);
}

export function addToTeam(world: World, t: Team, wid: string) {
  if (t.memberIds.includes(wid)) return;
  t.memberIds.push(wid);
  // A new face resets some of the group's rhythm.
  t.chemistry = round1(t.chemistry * 0.85);
  log(world, t, `${world.wrestlers[wid]?.name} joined.`);
}

export function removeFromTeam(world: World, t: Team, wid: string, why?: string) {
  if (!t.memberIds.includes(wid)) return;
  t.memberIds = t.memberIds.filter((id) => id !== wid);
  log(world, t, why ?? `${world.wrestlers[wid]?.name} left.`);
  if (t.leaderId === wid) t.leaderId = t.memberIds[0];
  const min = t.kind === 'tag' ? TAG_SIZE.min : STABLE_SIZE.min - 1;
  if (t.memberIds.length < min) disbandTeam(world, t, 'Broke up.');
}

export function setLeader(world: World, t: Team, wid: string) {
  if (t.kind !== 'stable' || !t.memberIds.includes(wid) || t.leaderId === wid) return;
  t.leaderId = wid;
  log(world, t, `${world.wrestlers[wid]?.name} took over as leader.`);
}

/**
 * A member turns on the group: they leave, switch sides, get a burst of momentum, and
 * start a heated feud with the leader (or their former partner).
 */
export function turnOnTeam(world: World, t: Team, wid: string): string {
  const w = world.wrestlers[wid];
  if (!w || !t.memberIds.includes(wid)) return '';
  const target = world.wrestlers[(t.kind === 'stable' && t.leaderId !== wid ? t.leaderId : undefined) ?? t.memberIds.find((id) => id !== wid)!];
  const groupSide = target?.alignment ?? 'face';
  const before = w.alignment;
  w.alignment = groupSide === 'heel' ? 'face' : 'heel';
  if (w.alignment !== before) (w.turns ??= []).push({ day: world.day, from: before, to: w.alignment, eventName: t.name, result: 'ok' });
  w.momentum = clamp(w.momentum + 15, -100, 100);
  const home = world.promotions[t.promotionId]?.homeRegion ?? w.nationality;
  w.popularity[home] = round1(clamp(w.popularity[home] + 2));
  removeFromTeam(world, t, wid, `${w.name} turned on ${t.name}.`);
  if (target) {
    const f: Feud = { id: newId(world, 'f'), promotionId: t.promotionId, sideA: [wid], sideB: [target.id], heat: 50, startDay: world.day, peakHeat: 50 };
    world.feuds[f.id] = f;
  }
  const turn = before === w.alignment ? '' : w.alignment === 'heel' ? ' and turned heel' : ' and turned face';
  return `${w.name} turned on ${t.name}${turn}.${target ? ` The feud with ${target.name} starts hot.` : ''}`;
}

/** After a match: teams that worked together grow closer, and their record updates. */
export function afterTeamMatch(world: World, seg: MatchSegment, rating: number, decisive: boolean) {
  seg.sides.forEach((ids, i) => {
    const t = teamForSide(world, ids);
    if (!t) return;
    t.chemistry = round1(clamp(t.chemistry + (t.kind === 'tag' ? 2 : 1) + (rating >= 60 ? 1 : 0)));
    t.lastMatchDay = world.day;
    if (decisive && seg.winner !== null) { if (seg.winner === i) t.wins++; else t.losses++; }
  });
}

/** Weekly: factions share the spotlight, idle teams drift apart, and groups fall out. */
export function weeklyTeams(world: World) {
  const rng = new Rng(hashString(`${world.seed}:teams:${world.day}`));
  for (const t of all(world).filter(active)) {
    // Members who left the promotion leave the group.
    for (const id of [...t.memberIds]) {
      const w = world.wrestlers[id];
      if (!w || !worksFor(w, t.promotionId) || w.retired) removeFromTeam(world, t, id, `${w?.name ?? 'A member'} left the promotion.`);
    }
    if (!active(t)) continue;
    if (world.day - lastTeamed(t) > 42) t.chemistry = round1(Math.max(0, t.chemistry - 0.5));

    const region = world.promotions[t.promotionId]?.homeRegion;
    if (t.kind === 'stable' && t.leaderId && region) {
      const leader = world.wrestlers[t.leaderId];
      for (const id of t.memberIds) {
        const w = world.wrestlers[id];
        if (!w || w === leader) continue;
        const gap = leader.popularity[region] - w.popularity[region];
        if (gap > 0) w.popularity[region] = round1(clamp(w.popularity[region] + Math.min(0.3, gap / 100)));
      }
    }
    fallingOut(world, t, rng);
    // A team nobody books drifts apart for good.
    if (active(t) && t.promotionId !== world.playerPromotionId && t.chemistry < 25 && world.day - lastTeamed(t) > 120 && rng.chance(0.1)) {
      disbandTeam(world, t, 'Went their separate ways.');
    }
  }
  aiNewTeams(world, rng);
}

/** A heel near the top of the card gathers two or three like-minded mid-carders. */
function newStable(world: World, pid: string, teamed: Set<string>, rng: Rng) {
  const p = world.promotions[pid];
  const roster = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, pid) && !w.retired && !teamed.has(w.id))
    .sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion));
  const leader = roster.find((w) => w.alignment === 'heel' && (w.cardPosition === 'upper' || w.cardPosition === 'main'));
  if (!leader) return;
  const crew = roster.filter((w) => w !== leader && w.alignment === 'heel' && w.gender === leader.gender && (w.cardPosition === 'mid' || w.cardPosition === 'lower')).slice(0, rng.int(2, 3));
  if (crew.length < 2) return;
  createTeam(world, pid, { name: teamName(world, rng, 'stable', pid), kind: 'stable', memberIds: [leader.id, ...crew.map((w) => w.id)], leaderId: leader.id, chemistry: rng.int(15, 35) });
}

/** Tag teams each promotion likes to keep around, by size. */
const TAG_TEAMS_WANTED = { local: 3, regional: 4, national: 5, global: 6 } as const;
/** Factions each promotion likes to keep around, by size. */
const STABLES_WANTED = { local: 0, regional: 1, national: 2, global: 2 } as const;

/** Computer-run promotions pair up mid-carders when their tag division runs thin. */
function aiNewTeams(world: World, rng: Rng) {
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId || !rng.chance(0.2)) continue;
    const tags = teamsIn(world, p.id, 'tag');
    const teamed = new Set(teamsIn(world, p.id).flatMap((t) => t.memberIds));
    const champs = new Set(Object.values(world.titles).filter((t) => t.promotionId === p.id && t.division !== 'tag').flatMap((t) => t.holderIds));
    if (teamsIn(world, p.id, 'stable').length < STABLES_WANTED[p.size] && rng.chance(0.3)) { newStable(world, p.id, teamed, rng); continue; }
    if (tags.length >= TAG_TEAMS_WANTED[p.size]) continue;
    // Mostly men's teams; promotions past local size keep a women's team or two going.
    const women = tags.filter((t) => world.wrestlers[t.memberIds[0]]?.gender === 'female').length;
    const gender = p.womenOnly || (p.size !== 'local' && women < 2 && rng.chance(0.35)) ? 'female' : 'male';
    const pool = Object.values(world.wrestlers)
      .filter((w) => worksFor(w, p.id) && !w.retired && w.gender === gender && !teamed.has(w.id) && !champs.has(w.id)
        && (w.cardPosition === 'mid' || w.cardPosition === 'lower'))
      .sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion));
    const a = pool[rng.int(0, Math.min(3, pool.length - 1))];
    const b = a && (pool.find((w) => w !== a && w.alignment === a.alignment) ?? pool.find((w) => w !== a));
    if (!a || !b) continue;
    createTeam(world, p.id, { name: teamName(world, rng, 'tag', p.id, gender), kind: 'tag', memberIds: [a.id, b.id], chemistry: rng.int(15, 35) });
    ensureTagTitle(world, p.id);
  }
}

function fallingOut(world: World, t: Team, rng: Rng) {
  const mine = t.promotionId === world.playerPromotionId;
  if (mine && world.inbox.some((m) => m.topic?.startsWith(`team:${t.id}:`) && !m.answered)) return;
  const region = world.promotions[t.promotionId]?.homeRegion;
  const ms = t.memberIds.map((id) => world.wrestlers[id]).filter(Boolean);
  if (t.kind === 'tag' && ms.length === 2) {
    // One of them has outgrown the team.
    const [a, b] = [...ms].sort((x, y) => popularityIn(y, region) - popularityIn(x, region));
    const gap = popularityIn(a, region) - popularityIn(b, region);
    if (gap < (mine ? 20 : 15) || personalityOf(a).ambition < (mine ? 65 : 55) || t.chemistry >= 70 || !rng.chance(0.04)) return;
    if (!mine) { disbandTeam(world, t, `${a.name} went solo.`); return; }
    addInbox(world, {
      category: 'roster', title: `${a.name} wants to go solo`,
      body: `${a.name} thinks they've outgrown ${t.name} and wants a singles run. ${b.name} isn't happy about it.`,
      ref: { type: 'wrestler', id: a.id }, topic: `team:${t.id}:solo:${a.id}`,
      actions: [{ id: 'team_split', label: 'Let them go solo' }, { id: 'team_betray', label: `Book it: ${a.name} turns on ${b.name}` }, { id: 'team_keep', label: 'Keep the team together' }],
    });
  } else if (t.kind === 'stable') {
    if (powerStruggle(world, t, ms, rng)) return;
    if (recruit(world, t, rng)) return;
    const unhappy = ms.find((w) => w.id !== t.leaderId && w.morale < 30 && personalityOf(w).ambition >= 60);
    if (!unhappy || !rng.chance(0.05)) return;
    const leader = t.leaderId ? world.wrestlers[t.leaderId] : undefined;
    if (!mine) { turnOnTeam(world, t, unhappy.id); return; }
    addInbox(world, {
      category: 'roster', title: `Trouble in ${t.name}`,
      body: `${unhappy.name} is tired of standing in ${leader?.name ?? 'the leader'}'s shadow. The locker room thinks they're ready to snap.`,
      ref: { type: 'wrestler', id: unhappy.id }, topic: `team:${t.id}:rebel:${unhappy.id}`,
      actions: [{ id: 'team_betray', label: `Book it: ${unhappy.name} turns on the group` }, { id: 'team_leave', label: 'Let them leave quietly' }, { id: 'team_keep', label: 'Talk them down' }],
    });
  }
}

/** The player's reply to a team message. */
export function answerTeam(world: World, topic: string, action: string): string {
  const [, teamId, kind, wid] = topic.split(':');
  const t = world.teams?.[teamId];
  const w = world.wrestlers[wid];
  if (kind === 'join') {
    if (!t || !w || !active(t) || t.memberIds.includes(wid) || !worksFor(w, t.promotionId)) return 'Too late: things already changed.';
    if (action === 'team_recruit') {
      if (t.memberIds.length >= STABLE_SIZE.max) return `${t.name} is full.`;
      addToTeam(world, t, wid); w.morale = clamp(w.morale + 6); return `${w.name} joined ${t.name}.`;
    }
    w.morale = clamp(w.morale - 3); return `${w.name} was told no.`;
  }
  if (kind === 'lead' && action === 'team_lead' && t && w && active(t) && t.memberIds.includes(wid)) {
    const old = t.leaderId ? world.wrestlers[t.leaderId] : undefined;
    setLeader(world, t, wid);
    w.morale = clamp(w.morale + 10);
    if (old) old.morale = clamp(old.morale - 10);
    return `${w.name} now leads ${t.name}.${old ? ` ${old.name} isn't happy about it.` : ''}`;
  }
  if (!t || !w || !active(t) || !t.memberIds.includes(wid)) return 'Too late: things already changed.';
  switch (action) {
    case 'team_split': disbandTeam(world, t, `${w.name} went solo.`); w.morale = clamp(w.morale + 8); return `${t.name} is done. ${w.name} gets a singles run.`;
    case 'team_leave': removeFromTeam(world, t, wid); w.morale = clamp(w.morale + 6); return `${w.name} left ${t.name} quietly.`;
    case 'team_betray': return turnOnTeam(world, t, wid);
    default: {
      const ok = personalityOf(w).loyalty >= 45 || w.hidden.professionalism >= 65;
      w.morale = clamp(w.morale + (ok ? 5 : -8));
      return ok ? `${w.name} will stick with ${t.name} for now.` : `${w.name} agreed, but isn't happy about it.`;
    }
  }
}

// ------------------------------------------------------------------ generation

const ADJ = ['Iron', 'Velvet', 'Crimson', 'Savage', 'Golden', 'Rebel', 'Neon', 'Thunder', 'Wild', 'Silent', 'Rusty', 'Atomic', 'Lucky', 'Electric', 'Stone', 'Midnight', 'Desert', 'Brutal', 'Scarlet', 'Copper'];
const TAG = ['Wolves', 'Kings', 'Outlaws', 'Hammers', 'Saints', 'Riders', 'Bandits', 'Vipers', 'Hounds', 'Crowns', 'Engines', 'Ghosts', 'Rockets', 'Jackals', 'Comets'];
const TAG_W = ['Sirens', 'Queens', 'Furies', 'Roses', 'Valkyries', 'Comets', 'Vipers', 'Crowns', 'Saints', 'Rebels', 'Starlets', 'Ghosts'];
const LAS = ['Reinas', 'Panteras', 'Gatas', 'Diablas', 'Sirenas', 'Guerreras', 'Fieras'];
const LAS_ADJ = ['Rojas', 'de Oro', 'del Norte', 'Salvajes', 'Negras', 'de Plata', 'Infernales'];
const STABLE = ['Order', 'Syndicate', 'Council', 'Union', 'Circle', 'Covenant', 'Regime', 'Cartel', 'Clan', 'Legion', 'Society', 'Assembly'];
const LOS = ['Lobos', 'Reyes', 'Bandidos', 'Toros', 'Diablos', 'Halcones', 'Hermanos', 'Fantasmas', 'Guerreros', 'Jaguares'];
const LOS_ADJ = ['Rojos', 'de Oro', 'del Norte', 'Salvajes', 'Negros', 'de Plata', 'Infernales', 'del Ring'];
const LA = ['Familia', 'Orden', 'Legión', 'Hermandad', 'Dinastía', 'Cofradía', 'Tribu'];
const LA_ADJ = ['Real', 'Negra', 'Salvaje', 'del Sur', 'Dorada', 'Eterna', 'Maldita'];

/** A team name nobody in the world is using yet, without repeating a word inside the promotion. */
export function teamName(world: World, rng: Rng, kind: Team['kind'], pid: string, gender: 'male' | 'female' = 'male'): string {
  const spanish = world.promotions[pid]?.homeRegion === 'mexico' || world.promotions[pid]?.homeRegion === 'latam';
  const taken = new Set(all(world).map((t) => t.name));
  const words = new Set(all(world).filter((t) => t.promotionId === pid).flatMap((t) => t.name.split(' ')));
  const fresh = (n: string) => !taken.has(n) && n.split(' ').filter((x) => !['The', 'Los', 'Las', 'La', 'de', 'del'].includes(x)).every((x) => !words.has(x));
  let n = '';
  for (let i = 0; i < 60; i++) {
    n = spanish
      ? kind === 'stable' ? `La ${rng.pick(LA)} ${rng.pick(LA_ADJ)}`
        : gender === 'female' ? `Las ${rng.pick(LAS)} ${rng.pick(LAS_ADJ)}` : `Los ${rng.pick(LOS)} ${rng.pick(LOS_ADJ)}`
      : `The ${rng.pick(ADJ)} ${rng.pick(kind === 'stable' ? STABLE : gender === 'female' ? TAG_W : TAG)}`;
    if (fresh(n)) return n;
  }
  return taken.has(n) ? `${kind === 'tag' ? 'Team' : 'Faction'} ${all(world).length + 1}` : n;
}

/** Starting tag teams and factions for every promotion that has none, plus their tag titles. */
export function generateTeams(world: World) {
  world.teams ??= {};
  const rng = new Rng(hashString(`${world.rosterSeed ?? world.seed}:teams`));
  for (const p of activePromotions(world)) {
    if (teamsIn(world, p.id).length) continue;
    const region = p.homeRegion;
    const champs = new Set(Object.values(world.titles).filter((t) => t.promotionId === p.id).flatMap((t) => t.holderIds));
    const roster = Object.values(world.wrestlers)
      .filter((w) => worksFor(w, p.id) && !w.retired)
      .sort((a, b) => popularityIn(b, region) - popularityIn(a, region));
    const used = new Set<string>();
    const free = (w: Wrestler) => !used.has(w.id) && !champs.has(w.id);

    // Factions first: a top heel leads two or three others.
    const stables = { local: 0, regional: 1, national: 1, global: 2 }[p.size];
    for (let s = 0; s < stables; s++) {
      const leader = roster.find((w) => free(w) && w.alignment === 'heel' && w.cardPosition !== 'jobber');
      if (!leader) break;
      used.add(leader.id);
      const crew = roster.filter((w) => free(w) && w.alignment === leader.alignment && w.gender === leader.gender).slice(2, 5);
      if (crew.length < 2) break;
      crew.slice(0, rng.int(2, 3)).forEach((w) => used.add(w.id));
      const members = [leader.id, ...crew.filter((w) => used.has(w.id)).map((w) => w.id)];
      const t = createTeam(world, p.id, { name: teamName(world, rng, 'stable', p.id), kind: 'stable', memberIds: members, leaderId: leader.id, chemistry: rng.int(35, 70) });
      backstory(t, rng.int(60, 400), rng);
    }

    // Tag teams from the mid-card, mostly same alignment.
    const pairs = { local: 2, regional: 3, national: 4, global: 5 }[p.size];
    for (const gender of ['male', 'female'] as const) {
      const want = gender === 'female' ? (p.womenOnly ? pairs : p.size === 'local' ? 0 : 1) : (p.womenOnly ? 0 : pairs);
      const pool = roster.filter((w) => w.gender === gender && w.cardPosition !== 'main').slice(2);
      for (let n = 0; n < want; n++) {
        const a = pool.find(free);
        if (!a) break;
        used.add(a.id);
        const b = pool.find((w) => free(w) && w.alignment === a.alignment) ?? pool.find(free);
        if (!b) { used.delete(a.id); break; }
        used.add(b.id);
        const t = createTeam(world, p.id, { name: teamName(world, rng, 'tag', p.id, gender), kind: 'tag', memberIds: [a.id, b.id], chemistry: rng.int(30, 80) });
        backstory(t, rng.int(30, 500), rng);
      }
    }
    ensureTagTitle(world, p.id);
  }
}

/** A starting group has been around for a while: a formation date and a record to show for it. */
function backstory(t: Team, age: number, rng: Rng) {
  t.formedDay = -age;
  t.log[0].day = t.formedDay;
  const matches = Math.round(age / rng.int(12, 25));
  t.wins = Math.round(matches * (0.3 + (t.chemistry / 100) * 0.5));
  t.losses = matches - t.wins;
}

/** Promotions with at least two tag teams get tag titles, held by their best team. */
export function ensureTagTitle(world: World, pid: string) {
  const p = world.promotions[pid];
  if (Object.values(world.titles).some((t) => t.promotionId === pid && t.division === 'tag')) return;
  const teams = teamsIn(world, pid, 'tag').filter((t) => t.memberIds.length === 2);
  if (teams.length < 2) return;
  const region = p.homeRegion;
  const best = [...teams].sort((a, b) => b.memberIds.reduce((s, id) => s + popularityIn(world.wrestlers[id], region), 0) - a.memberIds.reduce((s, id) => s + popularityIn(world.wrestlers[id], region), 0))[0];
  const title: Title = {
    id: `t_${pid}_tag`, promotionId: pid, name: `${p.abbr} Tag Team Championship`, division: 'tag',
    prestige: Math.round(clamp(p.prestige * 0.7)), holderIds: [...best.memberIds],
    history: [{ holderIds: [...best.memberIds], holderNames: best.memberIds.map((id) => world.wrestlers[id].name), wonDay: -45, defenses: 0 }],
    ...(p.womenOnly ? { gender: 'female' as const } : {}),
  };
  world.titles[title.id] = title;
}

/** A name suggestion for the "form a team" form; changes with `n`. */
export function suggestTeamName(world: World, kind: Team['kind'], pid: string, gender: 'male' | 'female', n = 0): string {
  return teamName(world, new Rng(hashString(`${world.seed}:name:${world.day}:${kind}:${n}`)), kind, pid, gender);
}

/** A tag match for this team against the strongest other team on the roster (or TBD). */
export function teamMatchDraft(world: World, t: Team): MatchSegment {
  const region = world.promotions[t.promotionId]?.homeRegion;
  const busy = (ids: string[]) => ids.some((id) => (world.wrestlers[id]?.injuredUntil ?? -1) > world.day);
  const size = Math.min(t.memberIds.length, 3);
  const mine = t.kind === 'tag' ? [...t.memberIds] : [...t.memberIds].slice(0, size);
  const rivals = teamsIn(world, t.promotionId, 'tag')
    .filter((o) => o.id !== t.id && o.memberIds.length === mine.length && !o.memberIds.some((id) => mine.includes(id)) && !busy(o.memberIds))
    .sort((a, b) => b.memberIds.reduce((s, id) => s + popularityIn(world.wrestlers[id], region), 0) - a.memberIds.reduce((s, id) => s + popularityIn(world.wrestlers[id], region), 0));
  // Champions defend; anyone else gets the best team that isn't holding the belts.
  const tag = Object.values(world.titles).find((x) => x.promotionId === t.promotionId && x.division === 'tag' && !x.retired && !x.interimOf);
  const champs = Boolean(tag && sameSet(tag.holderIds, mine));
  const opp = champs ? rivals[0] : rivals.find((o) => !(tag && sameSet(tag.holderIds, o.memberIds)));
  return {
    kind: 'match', id: newId(world, 's'), matchType: 'tag',
    sides: [mine, opp ? [...opp.memberIds] : []], minutes: 12, winner: 0, finish: 'clean', ...(champs ? { titleId: tag!.id } : {}),
  };
}

// ------------------------------------------------------------------ factions

/** A member who has outgrown the leader wants the group. */
function powerStruggle(world: World, t: Team, ms: Wrestler[], rng: Rng): boolean {
  const region = world.promotions[t.promotionId]?.homeRegion;
  const leader = t.leaderId ? world.wrestlers[t.leaderId] : undefined;
  if (!leader) return false;
  const rival = ms.filter((w) => w.id !== leader.id && personalityOf(w).ambition >= 55 && popularityIn(w, region) >= popularityIn(leader, region) + 8)
    .sort((a, b) => popularityIn(b, region) - popularityIn(a, region))[0];
  if (!rival || !rng.chance(0.04)) return false;
  if (t.promotionId !== world.playerPromotionId) {
    if (rng.chance(0.5)) setLeader(world, t, rival.id);
    else turnOnTeam(world, t, rival.id);
    return true;
  }
  addInbox(world, {
    category: 'roster', title: `Power struggle in ${t.name}`,
    body: `${rival.name} is more popular than ${leader.name} now, and thinks they should be running ${t.name}.`,
    ref: { type: 'wrestler', id: rival.id }, topic: `team:${t.id}:lead:${rival.id}`,
    actions: [{ id: 'team_lead', label: `Make ${rival.name} the leader` }, { id: 'team_betray', label: `Book it: ${rival.name} splits from the group` }, { id: 'team_keep', label: `Keep ${leader.name} in charge` }],
  });
  return true;
}

/** Someone close to the leader wants in (the computer's factions just recruit). */
function recruit(world: World, t: Team, rng: Rng): boolean {
  if (t.memberIds.length >= (t.promotionId === world.playerPromotionId ? STABLE_SIZE.max : 4) || !rng.chance(t.promotionId === world.playerPromotionId ? 0.02 : 0.08)) return false;
  const leader = t.leaderId ? world.wrestlers[t.leaderId] : undefined;
  if (!leader) return false;
  const teamed = new Set(teamsIn(world, t.promotionId, 'stable').flatMap((x) => x.memberIds));
  const pool = Object.values(world.wrestlers).filter((w) => worksFor(w, t.promotionId) && !w.retired && !teamed.has(w.id) && w.gender === leader.gender
    && w.alignment === leader.alignment && w.cardPosition !== 'main' && !Object.values(world.titles).some((x) => x.holderIds.includes(w.id) && x.division !== 'tag'));
  const pick = pool.map((w) => ({ w, score: relation(world, w.id, leader.id) + (w.cardPosition === 'mid' ? 10 : 0) + rng.normal(0, 10) })).sort((a, b) => b.score - a.score)[0]?.w;
  if (!pick) return false;
  if (t.promotionId !== world.playerPromotionId) { addToTeam(world, t, pick.id); return true; }
  addInbox(world, {
    category: 'roster', title: `${pick.name} wants to join ${t.name}`,
    body: `${pick.name} has been hanging around ${leader.name} and wants in. A new member costs a little chemistry at first.`,
    ref: { type: 'wrestler', id: pick.id }, topic: `team:${t.id}:join:${pick.id}`,
    actions: [{ id: 'team_recruit', label: `Let ${pick.name} join` }, { id: 'team_decline', label: 'Turn them down' }],
  });
  return true;
}

/** Faction members who could run in on this match to help their side. */
export function runInHelpers(world: World, seg: MatchSegment, teamId: string, day: number): Wrestler[] {
  const t = world.teams?.[teamId];
  if (!t || t.disbandedDay !== undefined) return [];
  const inMatch = new Set(seg.sides.flat());
  return t.memberIds.filter((id) => !inMatch.has(id)).map((id) => world.wrestlers[id]).filter((w) => w && !isInjured(w, day)).slice(0, 3);
}

/** The faction that could run in for a side of this match, if any. */
export function runInOptions(world: World, seg: MatchSegment): Team[] {
  const out: Team[] = [];
  for (const side of seg.sides) for (const id of side) {
    const t = stableOf(world, id);
    if (t && !out.includes(t) && t.memberIds.some((m) => !seg.sides.flat().includes(m))) out.push(t);
  }
  return out;
}

/** What a faction's run-in does to the match rating. Changes nothing. */
export function factionRunInRating(world: World, ev: ScheduledEvent, seg: MatchSegment): number {
  const t = seg.runIn ? world.teams?.[seg.runIn] : undefined;
  const side = seg.sides.findIndex((s) => s.some((id) => t?.memberIds.includes(id)));
  if (!t || side < 0 || !runInHelpers(world, seg, t.id, nightOf(ev)).length) return 0;
  const story = tasteAt(world, ev).story;
  return round1(seg.winner === side ? (story - 50) / 25 - 0.5 : (story - 50) / 40);
}

/**
 * A faction runs in. If their side wins, it's a cheap win: story-hungry crowds eat it up,
 * purists hate it, and the feud boils. If their side loses anyway, it backfired.
 */
export function runInEffect(world: World, ev: ScheduledEvent, seg: MatchSegment): { bonus: number; heat: number; notes: string[] } {
  if (!seg.runIn) return { bonus: 0, heat: 0, notes: [] };
  const t = world.teams?.[seg.runIn];
  const helpers = runInHelpers(world, seg, seg.runIn, nightOf(ev));
  const side = seg.sides.findIndex((s) => s.some((id) => t?.memberIds.includes(id)));
  if (!t || !helpers.length || side < 0) return { bonus: 0, heat: 0, notes: [] };
  for (const w of helpers) w.lastAppearanceDay = world.day;
  const names = helpers.map((w) => w.name).join(' and ');
  const bonus = factionRunInRating(world, ev, seg);
  const extra = factionRunInFeuds(world, seg, helpers, side, seg.winner === side);
  if (seg.winner === side) {
    for (const id of seg.sides[side]) { const w = world.wrestlers[id]; if (w.alignment === 'heel') w.momentum = clamp(w.momentum + 3, -100, 100); }
    return { bonus, heat: 8, notes: [`${t.name} ran in: ${names} made sure of it.`, ...extra] };
  }
  for (const id of seg.sides.filter((_, i) => i !== side).flat()) { const w = world.wrestlers[id]; w.momentum = clamp(w.momentum + 4, -100, 100); }
  return { bonus, heat: 5, notes: [`${t.name} ran in, and it backfired.`, ...extra] };
}
