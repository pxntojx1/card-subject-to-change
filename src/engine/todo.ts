import { upcomingEvents } from './schedule';
import { isOpen, nightOf } from './eventindex';
import { nextPlayerShow } from './card';
import { episodesAt, tapingOf } from './tapings';
import { needsAnswer, promiseProgress, promiseText } from './people';
import { sideName } from './teams';
import type { ScheduledEvent, World } from './types';
import { worksFor } from './deals';
import { dealName } from './tv';

/** One thing waiting on the player. `day` is when it runs out, when there is a date. */
export interface ToDo {
  id: string;
  kind: 'match' | 'promise' | 'contract' | 'reply' | 'tv' | 'show' | 'press' | 'owner';
  text: string;
  day?: number;
  /** Where dealing with it starts. */
  to: { page: 'booking' | 'wrestler' | 'inbox' | 'tv' | 'board' | 'press'; id?: string };
}

const CONTRACT_WARNING = 35;

/** Everything waiting on the player, the most urgent first. */
export function toDoList(world: World): ToDo[] {
  const me = world.playerPromotionId;
  const out: ToDo[] = [];
  const next: ScheduledEvent | undefined = nextPlayerShow(world);
  if (next && nightOf(next) - world.day <= 2) {
    const taping = tapingOf(world, next);
    const empty = (taping ? episodesAt(world, taping) : [next]).filter((e) => !e.card?.length);
    if (empty.length) out.push({
      id: `show:${empty[0].id}`, kind: 'show', day: nightOf(next), to: { page: 'booking', id: empty[0].id },
      text: taping && empty.length > 1 ? `${empty.length} episodes at ${taping.name} have an empty card.` : `${empty[0].name} has an empty card.`,
    });
  }
  for (const p of world.pendingMatches ?? []) {
    if (p.promotionId !== me || p.deadline === undefined) continue;
    const vs = `${sideName(world, p.sides[0])} vs ${sideName(world, p.sides[1])}`;
    // Already on a card: nothing left to do but run it.
    const ids = p.sides.flat();
    if (upcomingEvents(world, me, 60).some((e) => isOpen(e) && e.card?.some((s) => s.kind === 'match' && ids.every((id) => s.sides.flat().includes(id))))) continue;
    out.push({ id: p.id, kind: 'match', text: `You promised the fans ${vs}.`, day: p.deadline, to: next ? { page: 'booking', id: next.id } : { page: 'inbox' } });
  }
  const waiting = world.inbox.filter(needsAnswer);
  if (waiting.length) out.push({ id: 'reply', kind: 'reply', text: waiting.length === 1 ? '1 message is waiting for your answer.' : `${waiting.length} messages are waiting for your answer.`, to: { page: 'inbox', id: waiting[0].id } });
  for (const w of Object.values(world.wrestlers)) {
    if (w.retired || !worksFor(w, me)) continue;
    const pr = promiseProgress(w);
    if (pr && w.promise && pr.done < pr.needed && pr.dueDay - world.day <= 21) out.push({ id: `promise:${w.id}`, kind: 'promise', text: `You promised ${w.name} ${promiseText(w.promise)}.`, day: pr.dueDay, to: { page: 'wrestler', id: w.id } });
    const c = w.contract;
    if (c?.promotionId === me && !w.preContract && c.endDay - world.day <= CONTRACT_WARNING) {
      out.push({ id: `contract:${w.id}`, kind: 'contract', text: `${w.name}'s contract is running out.`, day: c.endDay, to: { page: 'wrestler', id: w.id } });
    }
  }
  for (const c of Object.values(world.tvContracts)) {
    if (c.promotionId !== me || c.cancelledDay !== undefined || c.endDay < world.day || c.endDay - world.day > 56) continue;
    if (Object.values(world.tvContracts).some((x) => x !== c && x.promotionId === me && x.covers === c.covers && x.endDay > c.endDay)) continue;
    out.push({ id: `tv:${c.id}`, kind: 'tv', text: `The ${dealName(c.covers)} with ${world.networks[c.networkId]?.name ?? 'the network'} is running out.`, day: c.endDay, to: { page: 'tv' } });
  }
  for (const m of world.mediaPromises ?? []) {
    if (m.status === 'open') out.push({ id: `press:${m.id}`, kind: 'press', text: `You told the press: ${m.text}`, day: m.dueDay, to: { page: 'press' } });
  }
  for (const o of world.board?.objectives ?? []) {
    if (o.status === 'active' && o.dueDay - world.day <= 28) out.push({ id: `goal:${o.id}`, kind: 'owner', text: `The owner wants: ${o.text}`, day: o.dueDay, to: { page: 'board' } });
  }
  // A reply has no date of its own, but people don't wait forever.
  const when = (t: ToDo) => t.day ?? world.day + 7;
  return out.sort((a, b) => when(a) - when(b));
}
