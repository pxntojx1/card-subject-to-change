/**
 * AI promotions set the production of each of their shows like a real company would:
 * as big as their fans expect, a step up for specials and the flagship, a step down for
 * house shows; cheaper when money is tight, a little grander when the bank is full.
 * They review it once a month and move at most one level at a time.
 */
import { activePromotions } from './deals';
import type { Promotion, ShowTemplate, World } from './types';
import { contractForTemplate } from './tv';
import { PRODUCTION, expectedProduction, productionOf, showCosts, type ProductionLevel } from './economy';
import { weekday } from './calendar';

const clampLevel = (n: number) => Math.max(1, Math.min(5, Math.round(n))) as ProductionLevel;

/** How many times a show runs in four weeks. */
const perMonth = (t: ShowTemplate) => (t.kind === 'taping' || t.frequency === 'once' ? 0 : t.frequency === 'weekly' ? 4 : t.frequency === 'monthly' ? 1 : 1 / 12);

function televised(world: World, p: Promotion, t: ShowTemplate) {
  return Boolean(contractForTemplate(world, t.id)) || (t.kind === 'special' && p.size !== 'local');
}

/** Four weeks of show costs if every show ran at the given levels. */
function monthlyCost(world: World, p: Promotion, levels: Map<string, ProductionLevel>) {
  return p.shows.reduce((sum, t) => {
    const c = showCosts(p, { ...t, production: levels.get(t.id) ?? productionOf(p, t) }, televised(world, p, t));
    return sum + (c.venue + c.crew + c.tv) * perMonth(t);
  }, 0);
}

/** The level a company aims for on a show, before money. */
export function idealProduction(p: Promotion, t: ShowTemplate): number {
  const bump = t.flagship ? 1 : t.kind === 'special' ? 0.5 : t.kind === 'house_show' ? -1 : 0;
  return expectedProduction(p) + bump;
}

/** Monthly review of every AI promotion's production. */
export function aiProduction(world: World) {
  if (weekday(world.startDate, world.day) !== 6 || Math.floor(world.day / 7) % 4 !== 0) return;
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId || !p.shows.length) continue;
    const now = new Map(p.shows.map((t) => [t.id, productionOf(p, t)]));
    const target = new Map(p.shows.map((t) => [t.id, clampLevel(idealProduction(p, t))]));
    const cost = monthlyCost(world, p, target);
    const up = new Map([...target].map(([id, l]) => [id, clampLevel(l + 1)]));
    // Short of three months' running costs: cut back a level. Rich: spend a level more.
    let goal = target;
    if (p.money < cost * 3) goal = new Map([...target].map(([id, l]) => [id, clampLevel(l - 1)]));
    else if (p.money > monthlyCost(world, p, up) * 40) goal = up;
    for (const t of p.shows) {
      const from = now.get(t.id)!;
      const to = goal.get(t.id)!;
      if (to !== from) t.production = clampLevel(from + Math.sign(to - from));
    }
  }
}

export const productionLabel = (p: Promotion, t: ShowTemplate) => PRODUCTION[productionOf(p, t)].label;
