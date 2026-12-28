// Brands: one company, separate rosters. Each weekly show can belong to a brand, and so can a
// title. Wrestlers are split between brands in a draft; specials (and unbranded shows) use everyone.

import { nightOf } from './eventindex';
import type { ScheduledEvent, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { availableRoster } from './booking';
import { rosterOf, activePromotions } from './deals';
import { drawRating } from './ratings/wrestler';
import { newId } from './util';
import { addInbox } from './inbox';

export interface Brand { id: string; name: string }

export function brandsOf(world: World, pid: string): Brand[] {
  return world.promotions[pid]?.brands ?? [];
}

/** The brand a wrestler belongs to in this promotion, if any. */
export function brandOf(world: World, w: Wrestler, pid: string): Brand | undefined {
  return w.brandId ? brandsOf(world, pid).find((b) => b.id === w.brandId) : undefined;
}

/** The brand a show belongs to, if any (specials never do unless set). */
export function brandOfEvent(world: World, ev: Pick<ScheduledEvent, 'promotionId' | 'templateId'>): Brand | undefined {
  const p = world.promotions[ev.promotionId];
  const id = p?.shows.find((s) => s.id === ev.templateId)?.brandId;
  return id ? p.brands?.find((b) => b.id === id) : undefined;
}

/** Can they appear on this show without crossing brands? Unassigned wrestlers can go anywhere. */
export function onBrand(world: World, w: Wrestler, ev: Pick<ScheduledEvent, 'promotionId' | 'templateId'>): boolean {
  const b = brandOfEvent(world, ev);
  const mine = brandOf(world, w, ev.promotionId);
  return !b || !mine || mine.id === b.id;
}

/** Who the AI can book on this show: its brand plus the unassigned, or everyone if that's too few. */
export function rosterForEvent(world: World, ev: ScheduledEvent): Wrestler[] {
  const all = availableRoster(world, ev.promotionId, nightOf(ev));
  if (!brandOfEvent(world, ev)) return all;
  const mine = all.filter((w) => onBrand(world, w, ev));
  return mine.length >= 8 ? mine : all;
}

export function addBrand(world: World, pid: string, name: string): Brand {
  const p = world.promotions[pid];
  const b = { id: newId(world, 'b'), name: name.trim() || `Brand ${(p.brands?.length ?? 0) + 1}` };
  (p.brands ??= []).push(b);
  return b;
}

export function removeBrand(world: World, pid: string, id: string) {
  const p = world.promotions[pid];
  p.brands = (p.brands ?? []).filter((b) => b.id !== id);
  if (!p.brands.length) delete p.brands;
  for (const s of p.shows) if (s.brandId === id) delete s.brandId;
  for (const t of Object.values(world.titles)) if (t.promotionId === pid && t.brandId === id) delete t.brandId;
  for (const w of rosterOf(world, pid)) if (w.brandId === id) delete w.brandId;
}

/**
 * The draft: brands take turns picking the best wrestler left (a snake order, men and women
 * separately, so each brand gets both). Champions go with their title's brand.
 * With `everyone`, the whole roster is redrafted; otherwise only the unassigned.
 */
export function runDraft(world: World, pid: string, everyone = false): { wrestlerId: string; brandId: string }[] {
  const brands = brandsOf(world, pid);
  if (brands.length < 2) return [];
  const p = world.promotions[pid];
  const rng = new Rng(hashString(`${world.seed}:draft:${pid}:${world.day}`));
  const roster = rosterOf(world, pid).filter((w) => !w.retired);
  if (everyone) for (const w of roster) delete w.brandId;
  const count: Record<string, number> = Object.fromEntries(brands.map((b) => [b.id, 0]));
  for (const w of roster) if (w.brandId && count[w.brandId] !== undefined) count[w.brandId]++; else delete w.brandId;
  // Champions follow their belts.
  for (const t of Object.values(world.titles)) {
    if (t.promotionId !== pid || !t.brandId || count[t.brandId] === undefined) continue;
    for (const id of t.holderIds) { const w = world.wrestlers[id]; if (w && !w.brandId) { w.brandId = t.brandId; count[t.brandId]++; } }
  }
  const picks: { wrestlerId: string; brandId: string }[] = [];
  for (const gender of ['male', 'female'] as const) {
    const pool = roster.filter((w) => !w.brandId && w.gender === gender)
      .map((w) => ({ w, v: drawRating(w, p.homeRegion) + rng.normal(0, 4) })).sort((a, b) => b.v - a.v).map((x) => x.w);
    // The brand with fewer wrestlers picks first.
    let order = [...brands].sort((a, b) => count[a.id] - count[b.id]);
    let i = 0;
    for (const w of pool) {
      const b = order[i];
      w.brandId = b.id;
      count[b.id]++;
      picks.push({ wrestlerId: w.id, brandId: b.id });
      i++;
      if (i === order.length) { order = [...order].reverse(); i = 0; }
    }
  }
  if (pid === world.playerPromotionId || picks.length) {
    const top = picks.slice(0, 6).map((x) => `${world.wrestlers[x.wrestlerId].name} to ${brands.find((b) => b.id === x.brandId)!.name}`);
    if (pid === world.playerPromotionId)
      addInbox(world, { category: 'roster', title: `${p.name} draft`, body: `${picks.length} wrestlers drafted. First picks: ${top.join(', ')}.` });
  }
  return picks;
}

/**
 * Big AI companies with two or more weekly shows split into brands named after them.
 * Afterwards, new signings join the smaller brand.
 */
export function ensureBrands(world: World) {
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId || p.brandsChecked) continue;
    p.brandsChecked = true;
    const weekly = p.shows.filter((s) => s.kind === 'weekly_tv' && s.frequency === 'weekly');
    if (weekly.length < 2 || rosterOf(world, p.id).length < 24) continue;
    for (const s of weekly) {
      const name = s.name.replace(new RegExp(`^${p.abbr}\\s+`), '');
      s.brandId = addBrand(world, p.id, name).id;
    }
    // Titles alternate between brands; the top title of each division stays where its champion lands.
    const titles = Object.values(world.titles).filter((t) => t.promotionId === p.id && !t.retired);
    titles.forEach((t, i) => { if (t.division !== 'tag' || i % 2 === 0) t.brandId = p.brands![i % p.brands!.length].id; });
    runDraft(world, p.id, true);
  }
}

export function weeklyBrands(world: World) {
  ensureBrands(world);
  for (const p of activePromotions(world)) {
    if (!p.brands || p.brands.length < 2 || p.id === world.playerPromotionId) continue;
    if (rosterOf(world, p.id).some((w) => !w.brandId && !w.managerOnly)) runDraft(world, p.id);
  }
}
