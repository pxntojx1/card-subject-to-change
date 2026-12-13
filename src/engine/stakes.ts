import type { MatchSegment, ScheduledEvent, Wrestler, World } from './types';
import { addInbox } from './inbox';
import { STAKES } from './matchrules';
import { retireWrestler } from './retirement';
import { leaveCompany } from './contracts';
import { clamp } from './util';
import { worksFor } from './deals';

/** Six months away after losing a loser-leaves-town match. */
export const BARRED_DAYS = 182;

export function isBarred(world: World, w: Wrestler, promotionId: string): boolean {
  return Boolean(w.barred && w.barred.promotionId === promotionId && w.barred.until > world.day);
}

function names(ws: Wrestler[]) {
  return ws.map((w) => w.name).join(' & ');
}

/**
 * Pay off what was on the line once the match is over. Only a clean decision
 * settles a bet: a disqualification, count-out or no contest leaves it standing.
 */
export function settleStakes(world: World, ev: ScheduledEvent, seg: MatchSegment, decisive: boolean, notes: string[]) {
  const stake = seg.stakes;
  if (!stake || seg.winner === null) return;
  const winners = seg.sides[seg.winner].map((id) => world.wrestlers[id]).filter(Boolean);
  const losers = seg.sides.filter((_, i) => i !== seg.winner).flat().map((id) => world.wrestlers[id]).filter(Boolean);
  if (!winners.length || !losers.length) return;
  if (!decisive && stake !== 'contender') {
    notes.push(`No clean winner: the ${STAKES[stake].label.toLowerCase()} stipulation is still standing.`);
    return;
  }
  const mine = ev.promotionId === world.playerPromotionId;
  const by = winners.map((w) => w.id);
  const tell = (title: string, body: string) => { if (mine) addInbox(world, { category: 'show', title, body }); };
  const boost = (ws: Wrestler[], momentum: number, pop: number) => {
    for (const w of ws) {
      w.momentum = clamp(w.momentum + momentum, -100, 100);
      for (const r of Object.keys(w.popularity) as (keyof Wrestler['popularity'])[]) w.popularity[r] = clamp(w.popularity[r] + pop * (w.popularity[r] > 5 ? 1 : 0.3));
    }
  };

  switch (stake) {
    case 'mask':
    case 'mask_hair': {
      const maskedLosers = losers.filter((w) => w.masked);
      for (const w of maskedLosers) { w.masked = false; w.unmasked = { day: world.day, by }; }
      const shaved = stake === 'mask_hair' ? losers.filter((w) => !maskedLosers.includes(w)) : [];
      for (const w of shaved) w.shaved = { day: world.day, by };
      // Taking a mask is the biggest win there is; losing it is a fresh start with less mystique.
      boost(winners, 15, 3 + 2 * maskedLosers.length);
      boost(maskedLosers, -10, -3);
      boost(shaved, -6, -1);
      if (maskedLosers.length) {
        notes.push(`${names(maskedLosers)} unmasked in the middle of the ring.`);
        tell(`${names(maskedLosers)} lost the mask`, `${names(winners)} won the mask at ${ev.name}. ${names(maskedLosers)} took it off in the ring, in front of everyone, and will work without it from now on.`);
      }
      if (shaved.length) notes.push(`${names(shaved)} had their head shaved.`);
      break;
    }
    case 'hair':
      for (const w of losers) w.shaved = { day: world.day, by };
      boost(winners, 10, 2);
      boost(losers, -6, -1);
      notes.push(`${names(losers)} had their head shaved in the ring.`);
      tell(`${names(losers)} lost their hair`, `${names(winners)} won the hair match at ${ev.name}. ${names(losers)} sat in the chair and had their head shaved.`);
      break;
    case 'career':
      boost(winners, 12, 2);
      notes.push(`${names(losers)} lost the career match and retired.`);
      tell(`${names(losers)} retired`, `${names(losers)} lost the career-versus-career match at ${ev.name} and retired from wrestling.`);
      for (const w of losers) retireWrestler(world, w, ev);
      break;
    case 'loser_leaves':
      boost(winners, 10, 2);
      notes.push(`${names(losers)} had to leave the company.`);
      for (const w of losers) {
        const pid = ev.promotionId;
        if (worksFor(w, ev.promotionId)) leaveCompany(world, w, ev.promotionId);
        w.barred = { promotionId: pid, until: world.day + BARRED_DAYS };
      }
      tell(`${names(losers)} left the company`, `${names(losers)} lost the loser-leaves-town match at ${ev.name}. Their contract is over and they can't come back for six months.`);
      break;
    case 'contender': {
      const t = Object.values(world.titles).find((x) => x.promotionId === ev.promotionId && !x.retired && x.id === (seg.contenderFor ?? ''))
        ?? Object.values(world.titles).find((x) => x.promotionId === ev.promotionId && !x.retired && !x.interimOf && x.holderIds.length && seg.sides[seg.winner!].length === x.holderIds.length && !x.holderIds.some((id) => seg.sides.flat().includes(id)));
      if (t) {
        t.contender = { ids: by, since: world.day };
        notes.push(`${names(winners)} earned a shot at the ${t.name}.`);
        tell(`${names(winners)} is the No. 1 contender`, `${names(winners)} won the No. 1 contender's match at ${ev.name} and is next in line for the ${t.name}.`);
      }
      boost(winners, 6, 1);
      break;
    }
    case 'humiliation':
      boost(winners, 6, 1);
      for (const w of losers) { w.momentum = clamp(w.momentum - 12, -100, 100); w.morale = clamp(w.morale - 8); }
      notes.push(`${names(losers)} had to kiss ${names(winners)}'s boot.`);
      break;
    case 'last_chance': {
      const t = seg.titleId ? world.titles[seg.titleId] : undefined;
      if (!t) break;
      const challengers = seg.sides.flat().filter((id) => !t.holderIds.includes(id));
      if (challengers.length && !challengers.some((id) => t.holderIds.includes(id)) && losers.some((w) => challengers.includes(w.id))) {
        (t.lastChance ??= []).push({ ids: losers.map((w) => w.id), holderIds: [...t.holderIds] });
        notes.push(`${names(losers)} used up their last chance at the ${t.name}.`);
      }
      break;
    }
  }
}

/** The No. 1 contender loses the spot once they get the match or it goes stale. */
export function clearContenders(world: World, seg: MatchSegment) {
  if (!seg.titleId) return;
  const t = world.titles[seg.titleId];
  if (t?.contender && t.contender.ids.some((id) => seg.sides.flat().includes(id))) delete t.contender;
}

function fnv(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Who wears a mask by default: Mexican and Latin American luchadores named El/La, and a third of their high flyers. */
export function wearsMaskByDefault(w: Wrestler): boolean {
  if (w.nationality !== 'mexico' && w.nationality !== 'latam') return false;
  return /^(El|La) /.test(w.name) || (w.style === 'highflyer' && fnv(w.id) % 3 === 0);
}

export function isMasked(w: Wrestler): boolean {
  return w.masked ?? (w.unmasked ? false : wearsMaskByDefault(w));
}

/** Give every wrestler an explicit mask flag, so a lost mask stays lost. */
export function ensureMasks(world: World) {
  if (world.masksAssigned) return;
  world.masksAssigned = true;
  for (const w of Object.values(world.wrestlers)) if (w.masked === undefined) w.masked = isMasked(w);
}
