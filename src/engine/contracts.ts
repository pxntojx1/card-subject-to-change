import { endReign } from './titles';
import type { Promotion, Wrestler, WrestlerContract, World } from './types';
import { Rng, hashString } from './rng';
import { askingSalary, formatMoney } from './economy';
import { addInbox } from './inbox';
import { formatDate } from './calendar';
import { personalityOf } from './people';
import { cardPositionFor } from './generate/wrestler';
import { updateCardPositions } from './cardpos';
import { clamp } from './util';

/**
 * CONTRACTS
 * ---------
 * Negotiation, renewals, rival offers, free agency. The AI promotions use the
 * same rules: they sign free agents to keep their rosters full and make offers
 * to the player's wrestlers whose deals are running out.
 */

export interface ContractOffer {
  type: WrestlerContract['type'];
  /** Per week (written) or per show (per appearance). */
  amount: number;
  weeks: number;
}

export type NegotiationResult =
  | { status: 'accepted'; message: string }
  | { status: 'counter'; message: string; counter: ContractOffer }
  | { status: 'rejected'; message: string }
  | { status: 'refused'; message: string };

export const CONTRACT_LENGTHS = [13, 26, 52, 104, 156];

/** In the last four weeks of a deal, other promotions may agree terms that start when it ends. */
export const POACH_DAYS = 28;

/** Whether a promotion can talk to a wrestler under contract elsewhere: only in the deal's last four weeks. */
export function canPoach(world: World, w: Wrestler, pid: string): boolean {
  const c = w.contract;
  return Boolean(c && c.promotionId !== pid && !w.retired && !w.preContract && c.endDay - world.day <= POACH_DAYS);
}

/** Wrestlers whose deals elsewhere end within four weeks, soonest first. */
export function expiringElsewhere(world: World, pid = world.playerPromotionId): Wrestler[] {
  return Object.values(world.wrestlers)
    .filter((w) => !w.retired && w.contract && w.contract.promotionId !== pid && (w.preContract?.promotionId === pid || canPoach(world, w, pid)))
    .sort((a, b) => a.contract!.endDay - b.contract!.endDay);
}

const roundMoney = (n: number) => Math.max(50, Math.round(n / 50) * 50);

/** How much a wrestler wants to work for a promotion, 0-100. */
export function interestIn(world: World, w: Wrestler, pid: string): number {
  const p = world.promotions[pid];
  const pers = personalityOf(w);
  // Bigger, more popular companies are more attractive; stars want a stage that fits them.
  const stage = p.popularity[p.homeRegion] - w.popularity[p.homeRegion];
  let v = 55 + stage * 0.35 + SIZE_APPEAL[p.size];
  const current = w.contract?.promotionId === pid;
  if (current) {
    v += (w.morale - 50) * 0.7 + (pers.loyalty - 50) * 0.3;
    if (w.brokenPromiseDay !== undefined && world.day - w.brokenPromiseDay < 120) v -= 15;
  } else if (w.contract) {
    // Happy wrestlers don't want to leave home.
    v -= (w.morale - 50) * 0.3 + (pers.loyalty - 50) * 0.2;
  }
  if (w.rivalOffer && w.rivalOffer.promotionId !== pid) v -= 8;
  if (pers.ambition >= 65 && p.size === 'local') v -= 12;
  return Math.round(clamp(v));
}

const SIZE_APPEAL: Record<Promotion['size'], number> = { local: -8, regional: 0, national: 8, global: 15 };

/** Length a wrestler would like: veterans want security, ambitious young talent wants to stay free. */
export function preferredWeeks(world: World, w: Wrestler): number {
  const age = (world.day - w.birthDay) / 365.25;
  const p = personalityOf(w);
  if (age >= 35) return 104;
  if (age <= 27 && p.ambition >= 60) return 52;
  return p.loyalty >= 65 ? 104 : 52;
}

/** What it takes to sign a wrestler: the terms they'd accept straight away. */
export function demands(world: World, w: Wrestler, pid: string, type: WrestlerContract['type'] = 'written', weeks?: number): ContractOffer & { interest: number } {
  const p = world.promotions[pid];
  const interest = interestIn(world, w, pid);
  let amount = askingSalary(w, p.size, p.homeRegion) * (1 + (60 - interest) / 110);
  if (w.rivalOffer && w.rivalOffer.promotionId !== pid) {
    const rival = w.rivalOffer.amount * (w.rivalOffer.type === type ? 1 : type === 'written' ? 1 / 0.6 : 0.6);
    amount = Math.max(amount, rival * (1.08 - (personalityOf(w).loyalty - 50) / 500));
  }
  if (type === 'per_appearance') amount *= 0.6;
  const want = preferredWeeks(world, w);
  const len = weeks ?? want;
  // Each half-year away from what they want costs 5%.
  amount *= 1 + Math.abs(len - want) / 26 * 0.05;
  return { type, amount: roundMoney(amount), weeks: len, interest };
}

/** Make an offer. The wrestler accepts, counters, rejects, or won't talk. */
export function negotiate(world: World, wid: string, pid: string, offer: ContractOffer): NegotiationResult {
  const w = world.wrestlers[wid];
  const renewing = w.contract?.promotionId === pid;
  if (w.retired) return { status: 'refused', message: `${w.name} is retired.` };
  if (w.preContract?.promotionId === pid) return { status: 'refused', message: `${w.name} has already agreed to join ${world.promotions[pid].name}.` };
  const poaching = Boolean(w.contract && !renewing);
  if (poaching && !canPoach(world, w, pid)) {
    return { status: 'refused', message: `${w.name} is under contract with ${world.promotions[w.contract!.promotionId].name} until ${formatDate(world.startDate, w.contract!.endDay, false)}. You can talk to them in the last four weeks of the deal.` };
  }
  if (!canWorkFor(world.promotions[pid], w)) return { status: 'refused', message: `${world.promotions[pid].name} is a women's promotion.` };
  if (w.barred && w.barred.promotionId === pid && w.barred.until > world.day) return { status: 'refused', message: `${w.name} lost a loser-leaves-town match and can't come back until ${formatDate(world.startDate, w.barred.until, false)}.` };
  // Making an offer answers the inbox messages asking us to talk to them.
  if (pid === world.playerPromotionId) settleContractMessages(world, w.id, 'offered');
  const t = (w.talks ??= { rounds: 0, lastDay: world.day });
  if (world.day - t.lastDay > 14) t.rounds = 0;
  t.lastDay = world.day;
  if (t.walkedUntil !== undefined && t.walkedUntil > world.day) {
    return { status: 'refused', message: `${w.name} isn't taking your calls until ${formatDate(world.startDate, t.walkedUntil, false)}.` };
  }
  const want = demands(world, w, pid, offer.type, offer.weeks);
  if (want.interest < 15) {
    return { status: 'refused', message: renewing ? `${w.name} has made up their mind: they won't re-sign.` : `${w.name} has no interest in working for ${world.promotions[pid].name}.` };
  }
  const ratio = offer.amount / want.amount;
  // Their last counter-offer stands for the same kind of deal.
  const agreed = t.counter && t.counter.type === offer.type && t.counter.weeks === offer.weeks && offer.amount >= t.counter.amount;
  if ((ratio >= 0.995 || agreed) && poaching) {
    w.preContract = { promotionId: pid, type: offer.type, amount: offer.amount, weeks: offer.weeks, day: world.day };
    delete w.talks;
    if (pid === world.playerPromotionId) settleContractMessages(world, w.id, 'signed');
    return { status: 'accepted', message: `${w.name} agreed to ${termsText(offer)}. They join when their ${world.promotions[w.contract!.promotionId].abbr} deal ends on ${formatDate(world.startDate, w.contract!.endDay, false)}.` };
  }
  if (ratio >= 0.995 || agreed) {
    sign(world, w, pid, offer);
    return { status: 'accepted', message: renewing ? `${w.name} re-signed: ${termsText(offer)}.` : `${w.name} signed: ${termsText(offer)}.` };
  }
  t.rounds++;
  if (t.rounds >= 3 && ratio < 0.9) {
    t.walkedUntil = world.day + 14;
    t.rounds = 0;
    return { status: 'refused', message: `${w.name} walked away from the table. Try again in two weeks.` };
  }
  if (ratio >= 0.75) {
    // Meet partway: the closer the offer, the more they give.
    const counter = { ...offer, amount: roundMoney(want.amount - (want.amount - offer.amount) * 0.25) };
    t.counter = counter;
    return { status: 'counter', message: `${w.name} wants ${termsText(counter)}.`, counter };
  }
  return { status: 'rejected', message: ratio < 0.5 ? `${w.name} laughed at that offer.` : `${w.name} says that isn't close to what they're worth.` };
}

/** Mark the unanswered contract messages about a wrestler as dealt with. */
export function settleContractMessages(world: World, wid: string, answer: 'offered' | 'signed' | 'elsewhere' | 'pass') {
  for (const m of world.inbox) {
    if (m.answered || m.ref?.id !== wid) continue;
    if (m.topic === 'contract' || m.actions?.some((a) => a.id === 'open_contract')) m.answered = answer;
  }
}

export function termsText(o: ContractOffer) {
  const len = o.weeks % 52 === 0 ? `${o.weeks / 52} year${o.weeks === 52 ? '' : 's'}` : `${o.weeks} weeks`;
  return `${formatMoney(o.amount)} ${o.type === 'written' ? 'a week' : 'per show'} for ${len}`;
}

/** Put a wrestler under contract. A renewal extends from the current end date. */
export function sign(world: World, w: Wrestler, pid: string, offer: ContractOffer) {
  const renewing = w.contract?.promotionId === pid;
  const from = renewing ? Math.max(w.contract!.endDay, world.day) : world.day;
  w.contract = {
    promotionId: pid, type: offer.type, amount: offer.amount,
    startDay: renewing ? w.contract!.startDay : world.day, endDay: from + offer.weeks * 7,
    exclusive: offer.type === 'written',
  };
  delete w.rivalOffer;
  delete w.preContract;
  delete w.talks;
  // Contract reminders and "open talks" messages about this wrestler are settled now.
  settleContractMessages(world, w.id, pid === world.playerPromotionId ? 'signed' : 'elsewhere');
  if (!renewing) {
    w.morale = clamp(Math.max(w.morale, 60) + 5);
    const p = world.promotions[pid];
    w.cardPosition = cardPositionFor(w.popularity[p.homeRegion]);
    updateCardPositions(world, pid);
  } else {
    w.morale = clamp(w.morale + 5);
  }
}

/** Leave the company with no payout (lost a loser-leaves-town match). */
export function leaveCompany(world: World, w: Wrestler) {
  const c = w.contract;
  if (!c) return;
  dropFromCards(world, w.id, c.promotionId);
  delete w.contract;
  delete w.promise;
  delete w.rivalOffer;
  delete w.preContract;
  for (const t of Object.values(world.titles)) if (t.holderIds.includes(w.id)) endReign(world, t, 'left');
  for (const f of Object.values(world.feuds)) if (!f.endedDay && (f.sideA.includes(w.id) || f.sideB.includes(w.id))) f.endedDay = world.day;
}

/** Let a wrestler go. Written deals pay out four weeks. */
export function release(world: World, wid: string) {
  const w = world.wrestlers[wid];
  const c = w.contract;
  if (!c) return;
  const p = world.promotions[c.promotionId];
  if (c.type === 'written') p.money -= c.amount * 4;
  dropFromCards(world, w.id, p.id);
  delete w.contract;
  delete w.promise;
  delete w.rivalOffer;
  for (const t of Object.values(world.titles)) if (t.holderIds.includes(w.id)) endReign(world, t, 'released');
  for (const f of Object.values(world.feuds)) if (!f.endedDay && (f.sideA.includes(w.id) || f.sideB.includes(w.id))) f.endedDay = world.day;
  w.morale = 50;
  // Released early: a deal they already agreed elsewhere starts now.
  if (w.preContract) joinPreContract(world, w);
}

function joinPreContract(world: World, w: Wrestler) {
  const pc = w.preContract!;
  const to = world.promotions[pc.promotionId];
  const from = w.contract ? world.promotions[w.contract.promotionId] : undefined;
  if (w.contract) { leaveTitles(world, w); delete w.contract; delete w.promise; }
  sign(world, w, to.id, pc);
  if (to.id === world.playerPromotionId) {
    addInbox(world, { category: 'contract', title: `${w.name} has joined ${to.name}`, body: `${from ? `${w.name}'s deal with ${from.name} is over.` : `${w.name} was let go early.`} They are on your roster now: ${termsText(pc)}.`, ref: { type: 'wrestler', id: w.id } });
  }
}

/** Daily: deals end on the day they run out, not at the next weekly upkeep. */
export function dailyContracts(world: World) {
  let rng: Rng | undefined;
  for (const w of Object.values(world.wrestlers)) {
    if (!w.contract || w.retired || w.contract.endDay > world.day) continue;
    rng ??= new Rng(hashString(`${world.seed}:expiry:${world.day}`));
    expire(world, w, rng);
  }
}

const weeksLeft = (world: World, w: Wrestler) => Math.ceil(((w.contract?.endDay ?? world.day) - world.day) / 7);

/**
 * Weekly contract upkeep, run before payroll: expiring deals, rival offers,
 * AI signings. Replaces the old automatic renewal.
 */
export function weeklyContracts(world: World) {
  const rng = new Rng(hashString(`${world.seed}:contracts:${world.day}`));
  const me = world.playerPromotionId;
  for (const p of Object.values(world.promotions)) {
    p.rosterTarget ??= Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === p.id).length;
  }

  for (const w of Object.values(world.wrestlers)) {
    const c = w.contract;
    if (!c || w.retired) continue;
    const mine = c.promotionId === me;
    const left = weeksLeft(world, w);

    if (c.endDay <= world.day) {
      expire(world, w, rng);
      continue;
    }
    if (!mine) continue;

    // Reminders.
    if (left === 8 || left === 2) {
      addInbox(world, {
        category: 'contract', title: `${w.name}'s contract ends in ${left} weeks`,
        body: `${w.name} is on ${termsText({ type: c.type, amount: c.amount, weeks: 52 }).replace(/ for .*/, '')} until ${formatDate(world.startDate, c.endDay, false)}.${w.rivalOffer ? `\n${world.promotions[w.rivalOffer.promotionId].name} has offered ${termsText(w.rivalOffer)}.` : ''}\nIf the deal runs out, they become a free agent.`,
        ref: { type: 'wrestler', id: w.id }, actions: [{ id: 'open_contract', label: 'Negotiate' }, { id: 'pass', label: 'Not interested' }], topic: 'contract',
      });
    }

    // Rivals circle wrestlers whose deals are running out.
    if (!w.rivalOffer && left <= 12) {
      const pop = Math.max(...Object.values(w.popularity));
      if (pop >= 20 && rng.chance(0.05 + pop / 400)) {
        const rival = pickSuitor(world, w, rng);
        if (rival) {
          const ask = askingSalary(w, rival.size, rival.homeRegion);
          w.rivalOffer = { promotionId: rival.id, type: 'written', amount: roundMoney(ask * rng.range(0.95, 1.3)), weeks: rng.pick([52, 104]), day: world.day };
          addInbox(world, {
            category: 'contract', title: `${rival.name} made ${w.name} an offer`,
            body: `${rival.name} offered ${w.name} ${termsText(w.rivalOffer)}.\nTheir deal with you ends ${formatDate(world.startDate, c.endDay, false)}. Re-sign them before then, or they're gone.`,
            ref: { type: 'wrestler', id: w.id }, actions: [{ id: 'open_contract', label: 'Negotiate' }, { id: 'pass', label: 'Not interested' }], topic: 'contract',
          });
        }
      }
    }
  }

  aiSignings(world, rng);
}

/** A promotion that wants this wrestler and can afford them. */
function pickSuitor(world: World, w: Wrestler, rng: Rng): Promotion | undefined {
  const pop = Math.max(...Object.values(w.popularity));
  const options = Object.values(world.promotions).filter((p) => {
    if (p.id === world.playerPromotionId || p.id === w.contract?.promotionId || !canWorkFor(p, w)) return false;
    const ask = askingSalary(w, p.size, p.homeRegion);
    // They want people roughly at or above their level, and only spend what they have.
    return p.money > ask * 60 && pop >= p.popularity[p.homeRegion] * 0.4 && interestIn(world, w, p.id) >= 35;
  });
  if (!options.length) return undefined;
  return rng.weighted(options.map((p) => [p, 1 + p.popularity[p.homeRegion]] as [Promotion, number]));
}

function expire(world: World, w: Wrestler, rng: Rng) {
  const c = w.contract!;
  const p = world.promotions[c.promotionId];
  const mine = p.id === world.playerPromotionId;
  if (w.preContract) { joinPreContract(world, w); return; }
  const offer = w.rivalOffer;
  if (offer) {
    const rival = world.promotions[offer.promotionId];
    leaveTitles(world, w);
    delete w.contract;
    sign(world, w, rival.id, offer);
    if (mine) addInbox(world, { category: 'contract', title: `${w.name} has left for ${rival.name}`, body: `${w.name}'s contract ran out and they took ${rival.name}'s offer: ${termsText(offer)}.`, ref: { type: 'wrestler', id: w.id } });
    return;
  }
  if (!mine) {
    // AI promotions renew everyone who wants to stay.
    const pers = personalityOf(w);
    if (w.morale < 30 && pers.loyalty < 55) { leaveTitles(world, w); delete w.contract; return; }
    const ask = askingSalary(w, p.size, p.homeRegion) * (c.type === 'per_appearance' ? 0.6 : 1);
    c.amount = roundMoney(ask);
    c.startDay = world.day;
    c.endDay = world.day + rng.pick([52, 104]) * 7;
    return;
  }
  leaveTitles(world, w);
  delete w.contract;
  delete w.promise;
  addInbox(world, {
    category: 'contract', title: `${w.name} is now a free agent`,
    body: `${w.name}'s contract ran out. They're on the open market; you can still make them an offer, but so can everyone else.`,
    ref: { type: 'wrestler', id: w.id }, actions: [{ id: 'open_contract', label: 'Make an offer' }, { id: 'pass', label: 'Not interested' }], topic: 'contract',
  });
}

function leaveTitles(world: World, w: Wrestler) {
  if (w.contract) dropFromCards(world, w.id, w.contract.promotionId);
  for (const t of Object.values(world.titles)) {
    if (!t.holderIds.includes(w.id)) continue;
    endReign(world, t, 'left');
  }
  for (const f of Object.values(world.feuds)) if (!f.endedDay && (f.sideA.includes(w.id) || f.sideB.includes(w.id))) f.endedDay = world.day;
}

/** Women's promotions only sign women. */
export function canWorkFor(p: Promotion, w: Wrestler) {
  return !p.womenOnly || w.gender === 'female';
}

/** AI promotions sign free agents to stay at their usual roster size. */
function aiSignings(world: World, rng: Rng) {
  const free = Object.values(world.wrestlers).filter((w) => !w.contract && !w.retired);
  if (!free.length) return;
  for (const p of Object.values(world.promotions)) {
    if (p.id === world.playerPromotionId) continue;
    const size = Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === p.id).length;
    if (size >= (p.rosterTarget ?? size) || !rng.chance(0.5)) continue;
    const pick = free
      .filter((w) => !w.contract && canWorkFor(p, w) && !(w.barred && w.barred.promotionId === p.id && w.barred.until > world.day) && interestIn(world, w, p.id) >= 30 && askingSalary(w, p.size, p.homeRegion) * 40 < p.money)
      .sort((a, b) => b.popularity[p.homeRegion] - a.popularity[p.homeRegion])[0];
    if (!pick) continue;
    const talkedToUs = pick.talks && world.day - pick.talks.lastDay < 30;
    sign(world, pick, p.id, { type: p.size === 'local' ? 'per_appearance' : 'written', amount: demands(world, pick, p.id, p.size === 'local' ? 'per_appearance' : 'written').amount, weeks: 52 });
    if (talkedToUs) addInbox(world, { category: 'contract', title: `${pick.name} signed with ${p.name}`, body: `While you were talking, ${p.name} signed ${pick.name}.`, ref: { type: 'wrestler', id: pick.id } });
  }
}

/** Free agents worth knowing about, best first. */
export function freeAgents(world: World) {
  const home = world.promotions[world.playerPromotionId].homeRegion;
  return Object.values(world.wrestlers).filter((w) => !w.contract && !w.retired).sort((a, b) => b.popularity[home] - a.popularity[home]);
}


/**
 * A wrestler who left a promotion comes off every card it has still to run. A match with a
 * side left empty is dropped; so is a promo with nobody left in it. The player hears about it.
 */
export function dropFromCards(world: World, wid: string, promotionId: string) {
  const name = world.wrestlers[wid]?.name ?? 'They';
  for (const ev of Object.values(world.events)) {
    if (ev.promotionId !== promotionId || ev.result || !ev.card?.length || ev.day < world.day) continue;
    let touched = false;
    const kept = ev.card.filter((seg) => {
      if (seg.turn && (seg.turn.wrestlerId === wid || seg.turn.betrayId === wid)) { delete seg.turn; touched = true; }
      if (seg.kind === 'match') {
        if (!seg.sides.some((s) => s.includes(wid))) return true;
        touched = true;
        seg.sides = seg.sides.map((s) => s.filter((id) => id !== wid));
        const emptied = seg.sides.findIndex((s) => s.length === 0);
        if (emptied >= 0) {
          if (seg.tournament) return true; // a bracket keeps its slot; the booker fills it
          if (seg.sides.length > 2) {
            seg.sides.splice(emptied, 1);
            if (seg.winner !== null) seg.winner = seg.winner === emptied ? null : seg.winner > emptied ? seg.winner - 1 : seg.winner;
            return true;
          }
          return false;
        }
        return true;
      }
      if (!seg.participants.includes(wid)) return true;
      touched = true;
      seg.participants = seg.participants.filter((id) => id !== wid);
      if (seg.targets) seg.targets = seg.targets.filter((id) => id !== wid);
      return seg.participants.length > 0;
    });
    if (!touched) continue;
    ev.card = kept;
    if (promotionId === world.playerPromotionId) {
      addInbox(world, { category: 'roster', title: `${name} is off the ${ev.name} card`, body: `${name} is no longer with us, so they were taken off ${ev.name} on ${formatDate(world.startDate, ev.day, false)}. Check the card before the show.`, ref: { type: 'event', id: ev.id } });
    }
  }
}
