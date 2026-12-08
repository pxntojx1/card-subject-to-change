import type {
  MatchStyle,
  Promotion, PromotionSize, RegionId, ShowTemplate, Title, TvContract, TvNetwork, World, Wrestler,
} from '../types';
import { Rng } from '../rng';
import { clamp } from '../util';
import { REGION_IDS, regionAffinity } from '../regions';
import { askingSalary } from '../economy';
import { generateWrestler, type WrestlerSeed } from './wrestler';
import { ringName } from './names';
import { drawRating } from '../ratings/wrestler';

// ---------------------------------------------------------------------------
// Procedural world generator. The game itself starts from data/world/*.json
// (exported once from this generator with ROSTER_SEED); this is kept for
// calibration runs that need many different random rosters.
// ---------------------------------------------------------------------------

export const DEFAULT_NETWORKS: TvNetwork[] = [
  { id: 'net_liberty', name: 'Liberty Broadcasting', type: 'broadcast', reach: { usa: 95, canada: 40 }, prestige: 90 },
  { id: 'net_starcable', name: 'StarCable Sports', type: 'cable', reach: { usa: 65, canada: 50, mexico: 10 }, prestige: 70 },
  { id: 'net_ringside', name: 'Ringside+', type: 'streaming', reach: { usa: 20, canada: 20, mexico: 15, latam: 15, uk: 20, europe: 15, japan: 10, oceania: 20 }, prestige: 55 },
  { id: 'net_estrella', name: 'Canal Estrella', type: 'broadcast', reach: { mexico: 90, latam: 45, usa: 15 }, prestige: 80 },
  { id: 'net_condor', name: 'Cóndor TV', type: 'cable', reach: { latam: 60, mexico: 20 }, prestige: 55 },
  { id: 'net_albion', name: 'Albion One', type: 'broadcast', reach: { uk: 90, europe: 10 }, prestige: 80 },
  { id: 'net_eurosport', name: 'EuroArena', type: 'cable', reach: { europe: 55, uk: 30 }, prestige: 60 },
  { id: 'net_hoshi', name: 'Hoshi Television', type: 'broadcast', reach: { japan: 90 }, prestige: 85 },
  { id: 'net_samurai', name: 'Samurai Sports Channel', type: 'cable', reach: { japan: 45 }, prestige: 55 },
  { id: 'net_southern', name: 'Southern Cross Network', type: 'cable', reach: { oceania: 70 }, prestige: 55 },
  { id: 'net_dixie', name: 'Dixie Local 12', type: 'local', reach: { usa: 12 }, prestige: 30 },
  { id: 'net_maple', name: 'Maple Community TV', type: 'local', reach: { canada: 30 }, prestige: 30 },
];

interface PromotionDef {
  id: string;
  /** House style for match ratings. */
  style: MatchStyle;
  name: string;
  abbr: string;
  size: PromotionSize;
  home: RegionId;
  homePop: number;
  money: number;
  ticketPrice: number;
  rosterSize: number;
  talentLevel: number;
  /** [templateName, dow, minutes, networkId | null, feePerEpisode] */
  tv: [string, number, number, string | null, number][];
  specials: { name: string; dow: number; minutes: number; venue: ShowTemplate['venueSize'] };
  flagship?: { name: string; month: number; venue: ShowTemplate['venueSize'] };
  weeklyVenue: ShowTemplate['venueSize'];
}

export const DEFAULT_PROMOTIONS: PromotionDef[] = [
  {
    id: 'p_gcw', style: 'entertainment', name: 'Global Championship Wrestling', abbr: 'GCW', size: 'global', home: 'usa', homePop: 82,
    money: 60_000_000, ticketPrice: 65, rosterSize: 55, talentLevel: 62,
    tv: [['GCW Monday Mayhem', 1, 180, 'net_liberty', 1_400_000], ['GCW Friday Fury', 5, 120, 'net_starcable', 700_000]],
    specials: { name: 'GCW Supershow', dow: 0, minutes: 210, venue: 'big_arena' },
    flagship: { name: 'GCW Legacy', month: 3, venue: 'stadium' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_awf', style: 'entertainment', name: 'Apex Wrestling Federation', abbr: 'AWF', size: 'national', home: 'usa', homePop: 55,
    money: 12_000_000, ticketPrice: 45, rosterSize: 40, talentLevel: 56,
    tv: [['AWF Uprising', 3, 120, 'net_starcable', 300_000]],
    specials: { name: 'AWF Pinnacle', dow: 6, minutes: 180, venue: 'arena' },
    flagship: { name: 'AWF Summit', month: 8, venue: 'big_arena' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_lui', style: 'lucha', name: 'Lucha Imperial', abbr: 'LUI', size: 'national', home: 'mexico', homePop: 70,
    money: 6_000_000, ticketPrice: 25, rosterSize: 40, talentLevel: 55,
    tv: [['Imperial Viernes', 5, 120, 'net_estrella', 180_000]],
    specials: { name: 'Noche Imperial', dow: 0, minutes: 180, venue: 'arena' },
    flagship: { name: 'Aniversario Imperial', month: 8, venue: 'big_arena' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_rsp', style: 'strong_style', name: 'Rising Sun Pro Wrestling', abbr: 'RSP', size: 'national', home: 'japan', homePop: 68,
    money: 9_000_000, ticketPrice: 50, rosterSize: 38, talentLevel: 58,
    tv: [['RSP Fighting Spirit', 6, 60, 'net_hoshi', 220_000]],
    specials: { name: 'RSP Big Fight', dow: 0, minutes: 210, venue: 'arena' },
    flagship: { name: 'RSP Dawn Dome', month: 0, venue: 'stadium' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_bpw', style: 'workrate', name: 'British Premier Wrestling', abbr: 'BPW', size: 'regional', home: 'uk', homePop: 45,
    money: 900_000, ticketPrice: 30, rosterSize: 26, talentLevel: 50,
    tv: [['BPW Thunder', 4, 60, 'net_albion', 45_000]],
    specials: { name: 'BPW Rule Britannia', dow: 6, minutes: 180, venue: 'hall' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_ecu', style: 'technical', name: 'Euro Catch Union', abbr: 'ECU', size: 'regional', home: 'europe', homePop: 35,
    money: 600_000, ticketPrice: 28, rosterSize: 24, talentLevel: 48,
    tv: [['ECU Catch!', 2, 60, 'net_eurosport', 30_000]],
    specials: { name: 'ECU Grand Prix', dow: 6, minutes: 180, venue: 'hall' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_stw', style: 'old_school', name: 'Southern Territory Wrestling', abbr: 'STW', size: 'regional', home: 'usa', homePop: 22,
    money: 400_000, ticketPrice: 20, rosterSize: 24, talentLevel: 44,
    tv: [['STW Saturday Night Brawl', 6, 60, 'net_dixie', 8_000]],
    specials: { name: 'STW Hog Wild', dow: 0, minutes: 150, venue: 'hall' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_alc', style: 'lucha', name: 'Andes Lucha Libre', abbr: 'ALL', size: 'regional', home: 'latam', homePop: 38,
    money: 300_000, ticketPrice: 15, rosterSize: 22, talentLevel: 44,
    tv: [['Lucha de los Andes', 0, 60, 'net_condor', 12_000]],
    specials: { name: 'Cumbre de Lucha', dow: 6, minutes: 150, venue: 'hall' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_scw', style: 'hardcore', name: 'Southern Cross Wrestling', abbr: 'SCW', size: 'local', home: 'oceania', homePop: 30,
    money: 80_000, ticketPrice: 20, rosterSize: 14, talentLevel: 40,
    tv: [['SCW Down Under', 5, 60, null, 0]],
    specials: { name: 'SCW Boiling Point', dow: 6, minutes: 120, venue: 'hall' },
    weeklyVenue: 'bar',
  },
  {
    id: 'p_nlw', style: 'spotfest', name: 'Northern Lights Wrestling', abbr: 'NLW', size: 'local', home: 'canada', homePop: 25,
    money: 60_000, ticketPrice: 15, rosterSize: 14, talentLevel: 40,
    tv: [['NLW Frostbite', 4, 60, 'net_maple', 1_500]],
    specials: { name: 'NLW Aurora', dow: 6, minutes: 120, venue: 'hall' },
    weeklyVenue: 'bar',
  },
];

/** Every new save generates the same roster from this seed. */
export const ROSTER_SEED = 2027;

export interface NewWorldOptions {
  /** Seed of the save (luck during play). Random when omitted. */
  seed?: number;
  /** Seed for the roster. Defaults to ROSTER_SEED, so every save starts with the same wrestlers. */
  rosterSeed?: number;
  /** Match-rating style for the player's promotion (defaults to its house style). */
  matchStyle?: MatchStyle;
  /** Force every promotion to one style (calibration). */
  matchStyleAll?: MatchStyle;
  startDate?: string;
  playerPromotionId?: string;
  freeAgents?: number;
}

export function emptyWorld(seed: number, startDate: string): World {
  return {
    version: 1, seed, rngState: seed, startDate, day: 0, playerPromotionId: '',
    wrestlers: {}, promotions: {}, networks: {}, tvContracts: {}, tvOffers: {}, titles: {},
    feuds: {}, events: {}, inbox: [], nextId: 1,
  };
}

function regionPopularity(home: RegionId, pop: number, size: PromotionSize): Record<RegionId, number> {
  const spread = size === 'global' ? 0.75 : size === 'national' ? 0.35 : 0.12;
  return Object.fromEntries(
    REGION_IDS.map((r) => [r, Math.round(r === home ? pop : pop * spread * (regionAffinity(home, r) + 0.3))]),
  ) as Record<RegionId, number>;
}

export function buildPromotion(world: World, def: PromotionDef): Promotion {
  const shows: ShowTemplate[] = def.tv.map(([name, dow, minutes], i) => ({
    id: `${def.id}_tv${i}`, name, kind: 'weekly_tv', dayOfWeek: dow, frequency: 'weekly',
    durationMinutes: minutes, venueSize: def.weeklyVenue,
  }));
  shows.push({
    id: `${def.id}_special`, name: def.specials.name, kind: 'special', dayOfWeek: def.specials.dow,
    frequency: 'monthly', weekOfMonth: -1, durationMinutes: def.specials.minutes, venueSize: def.specials.venue,
  });
  if (def.flagship) {
    shows.push({
      id: `${def.id}_flagship`, name: def.flagship.name, kind: 'special', dayOfWeek: def.specials.dow,
      frequency: 'yearly', month: def.flagship.month, weekOfMonth: -1,
      durationMinutes: def.specials.minutes + 60, venueSize: def.flagship.venue, flagship: true,
    });
  }
  const p: Promotion = {
    id: def.id, name: def.name, abbr: def.abbr, size: def.size, homeRegion: def.home,
    popularity: regionPopularity(def.home, def.homePop, def.size),
    prestige: def.homePop, money: def.money, ticketPrice: def.ticketPrice, shows, aiControlled: true,
    matchStyle: def.style,
  };
  world.promotions[p.id] = p;

  def.tv.forEach(([, , , networkId, fee], i) => {
    if (!networkId) return;
    const c: TvContract = {
      id: `tv_${def.id}_${i}`, promotionId: def.id, networkId, showTemplateId: `${def.id}_tv${i}`,
      feePerEpisode: fee, startDay: -200, endDay: 60 + i * 90 + Object.keys(world.tvContracts).length * 30,
      targetRating: 0, history: [],
    };
    world.tvContracts[c.id] = c;
  });
  return p;
}

export function signWrestler(w: Wrestler, p: Promotion, today: number, rng: Rng) {
  const perAppearance = p.size === 'local' || p.size === 'regional';
  w.contract = {
    promotionId: p.id,
    type: perAppearance ? 'per_appearance' : 'written',
    amount: askingSalary(w, p.size, p.homeRegion) * (perAppearance ? 0.6 : 1),
    startDay: today,
    endDay: today + rng.int(120, 900),
    exclusive: !perAppearance,
  };
}

export function createTitles(world: World, p: Promotion) {
  const roster = Object.values(world.wrestlers)
    .filter((w) => w.contract?.promotionId === p.id)
    .sort((a, b) => drawRating(b, p.homeRegion) - drawRating(a, p.homeRegion));
  const defs: [Title['division'], string, (w: Wrestler) => boolean, number][] = [
    ['world', `${p.abbr} World Championship`, () => true, 0],
    ['secondary', `${p.abbr} Continental Championship`, (w) => w.gender === 'male', 4],
    ['women', `${p.abbr} Women's Championship`, (w) => w.gender === 'female', 0],
  ];
  const taken = new Set<string>();
  for (const [division, name, eligible, skip] of defs) {
    const candidates = roster.filter((w) => eligible(w) && !taken.has(w.id));
    const holder = candidates[Math.min(skip, candidates.length - 1)];
    if (!holder) continue;
    taken.add(holder.id);
    const t: Title = {
      id: `t_${p.id}_${division}`, promotionId: p.id, name, division,
      prestige: Math.round(clamp(p.prestige * (division === 'world' ? 1 : 0.75))),
      holderIds: [holder.id],
      history: [{ holderIds: [holder.id], wonDay: -60, defenses: 0 }],
    };
    world.titles[t.id] = t;
  }
}

/** Re-roll the name until no one else in the world has it. */
function uniqueWrestler(world: World, rng: Rng, seed: WrestlerSeed): Wrestler {
  const w = generateWrestler(rng, seed);
  const taken = new Set(Object.values(world.wrestlers).map((x) => x.name));
  for (let i = 0; i < 20 && taken.has(w.name); i++) w.name = ringName(rng, w.nationality, w.gender, w.style);
  if (taken.has(w.name)) w.name = `${w.name} II`;
  return w;
}

export function generateWorld(opts: NewWorldOptions = {}): World {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rosterSeed = opts.rosterSeed ?? ROSTER_SEED;
  const world = emptyWorld(seed, opts.startDate ?? '2027-01-04');
  world.rosterSeed = rosterSeed;
  const rng = new Rng(rosterSeed);

  for (const n of DEFAULT_NETWORKS) world.networks[n.id] = structuredClone(n);

  for (const def of DEFAULT_PROMOTIONS) {
    const p = buildPromotion(world, def);
    for (let i = 0; i < def.rosterSize; i++) {
      // Rosters lean local: 70% from the home region (global promotions recruit everywhere).
      const nationality = def.size !== 'global' && rng.chance(0.7) ? def.home : undefined;
      // Popularity tracks the promotion: stars of big companies are household names.
      const tier = 1 - i / def.rosterSize; // 1 = top of roster
      const level = clamp(rng.normal(def.talentLevel + (tier - 0.5) * 22, 8), 20, 95);
      const homePopularity = clamp(def.homePop * (0.35 + 0.85 * tier) + rng.normal(0, 7), 3, 97);
      const w = uniqueWrestler(world, rng, { id: `w${world.nextId++}`, nationality, level, homePopularity });
      signWrestler(w, p, 0, rng);
      world.wrestlers[w.id] = w;
    }
    createTitles(world, p);
  }

  for (let i = 0; i < (opts.freeAgents ?? 80); i++) {
    const w = uniqueWrestler(world, rng, { id: `w${world.nextId++}` });
    world.wrestlers[w.id] = w;
  }

  world.playerPromotionId = opts.playerPromotionId ?? 'p_stw';
  if (opts.matchStyleAll) for (const p of Object.values(world.promotions)) p.matchStyle = opts.matchStyleAll;
  if (opts.matchStyle) world.promotions[world.playerPromotionId].matchStyle = opts.matchStyle;
  world.settings = { matchStyle: world.promotions[world.playerPromotionId].matchStyle ?? 'workrate', stylesVersion: 2 };
  world.promotions[world.playerPromotionId].aiControlled = false;
  // The roster is fixed; the luck of this save comes from its own seed.
  world.rngState = new Rng(seed).state;
  return world;
}
