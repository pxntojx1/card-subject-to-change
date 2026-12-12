import type { MatchStyle, Promotion, World } from './types';
import { STYLE_PROFILES } from './ratings/styles';
import { REGION_IDS } from './regions';
import { addInbox } from './inbox';
import { adjustConfidence } from './progression';
import { clamp, round1 } from './util';

/** Families of crowds. A change inside a family is mild; across families the fans push back. */
const FAMILY: Record<MatchStyle, string> = {
  workrate: 'wrestling', technical: 'wrestling', strong_style: 'wrestling',
  old_school: 'classic',
  entertainment: 'show', comedy: 'show',
  lucha: 'action', spotfest: 'action',
  hardcore: 'violence',
};

/** Families close enough that their fans overlap. */
const NEAR: [string, string][] = [
  ['wrestling', 'classic'], ['wrestling', 'action'], ['wrestling', 'violence'],
  ['classic', 'show'], ['show', 'action'], ['action', 'violence'],
];

/** Days between two changes of style: the owner won't let you flip-flop. */
export const STYLE_CHANGE_COOLDOWN = 180;

export type StyleChangeSeverity = 0 | 1 | 2 | 3;

interface Cost { days: number; popLoss: number; growth: number; attendance: number; confidence: number }

/** What each severity costs. popLoss is the share of fans lost at once; growth and attendance are multipliers at the start. */
const COST: Record<StyleChangeSeverity, Cost> = {
  0: { days: 0, popLoss: 0, growth: 1, attendance: 1, confidence: 0 },
  1: { days: 30, popLoss: 0, growth: 0.75, attendance: 0.97, confidence: 0 },
  2: { days: 75, popLoss: 0.05, growth: 0.5, attendance: 0.92, confidence: -3 },
  3: { days: 140, popLoss: 0.12, growth: 0.25, attendance: 0.85, confidence: -8 },
};

export const SEVERITY_LABEL: Record<StyleChangeSeverity, string> = {
  0: 'No change', 1: 'Small shift', 2: 'Big change', 3: 'Drastic change',
};

export function styleChangeSeverity(from: MatchStyle, to: MatchStyle): StyleChangeSeverity {
  if (from === to) return 0;
  const a = FAMILY[from];
  const b = FAMILY[to];
  if (a === b) return 1;
  return NEAR.some(([x, y]) => (x === a && y === b) || (x === b && y === a)) ? 2 : 3;
}

export interface StyleChangePreview {
  severity: StyleChangeSeverity;
  days: number;
  /** Home popularity points lost right away. */
  popLoss: number;
  /** Share of popularity growth kept at first (recovers over the period). */
  growth: number;
  /** Share of the crowd that still shows up at first. */
  attendance: number;
  confidence: number;
  /** Why the change can't be made now. */
  blocked?: string;
}

function currentStyle(p: Promotion, world: World): MatchStyle {
  return p.matchStyle ?? world.settings?.matchStyle ?? 'workrate';
}

export function styleChangePreview(world: World, to: MatchStyle): StyleChangePreview {
  const p = world.promotions[world.playerPromotionId];
  const severity = styleChangeSeverity(currentStyle(p, world), to);
  const c = COST[severity];
  const last = p.styleShift?.day;
  const wait = last !== undefined ? last + STYLE_CHANGE_COOLDOWN - world.day : 0;
  return {
    severity, days: c.days, popLoss: round1(p.popularity[p.homeRegion] * c.popLoss),
    growth: c.growth, attendance: c.attendance, confidence: c.confidence,
    ...(severity > 0 && wait > 0 ? { blocked: `You changed your style recently. The owner won't hear of another change for ${wait} more days.` } : {}),
  };
}

/** Change the player's crowd style. Returns false when it isn't allowed. */
export function changeMatchStyle(world: World, to: MatchStyle): boolean {
  const p = world.promotions[world.playerPromotionId];
  const from = currentStyle(p, world);
  const pre = styleChangePreview(world, to);
  if (pre.severity === 0 || pre.blocked) return false;
  const c = COST[pre.severity];
  for (const r of REGION_IDS) {
    const share = r === p.homeRegion ? c.popLoss : c.popLoss / 2;
    p.popularity[r] = round1(clamp(p.popularity[r] * (1 - share)));
  }
  p.matchStyle = to;
  if (world.settings) world.settings.matchStyle = to;
  p.styleShift = { from, to, day: world.day, until: world.day + c.days, severity: pre.severity as 1 | 2 | 3 };
  const fromL = STYLE_PROFILES[from].label;
  const toL = STYLE_PROFILES[to].label;
  if (c.confidence) adjustConfidence(world, c.confidence, `Changed the product from ${fromL} to ${toL}`);
  const body = pre.severity === 1
    ? `You moved the product from ${fromL} to ${toL}. It's close enough that most fans will follow, but it takes a month for the crowds to settle.`
    : `You moved the product from ${fromL} to ${toL}. ${pre.severity === 3 ? 'Longtime fans feel betrayed.' : 'Part of the audience is not happy.'} You lost ${pre.popLoss} popularity at home, fewer people buy tickets for a while, and the company grows more slowly for about ${Math.round(c.days / 30)} months while new fans find you.`;
  addInbox(world, { category: 'system', title: `The product is now ${toL}`, body });
  return true;
}

/** Multipliers while the crowd adjusts to a new style. They fade back to 1 by the end. */
export function styleShiftEffect(p: Promotion, day: number): { growth: number; attendance: number } {
  const s = p.styleShift;
  if (!s || day >= s.until) return { growth: 1, attendance: 1 };
  const c = COST[s.severity];
  const left = (s.until - day) / Math.max(1, s.until - s.day);
  return { growth: 1 - (1 - c.growth) * left, attendance: 1 - (1 - c.attendance) * left };
}
