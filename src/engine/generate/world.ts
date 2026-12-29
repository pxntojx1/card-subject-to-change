import { generateTeams } from '../teams';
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
import { worksFor } from '../deals';
import { mergeDeals } from '../tv';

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
  { id: 'net_axis', name: 'Axis TV', type: 'cable', reach: { usa: 35, canada: 15 }, prestige: 45 },
  { id: 'net_soltv', name: 'Sol TV', type: 'cable', reach: { mexico: 60, latam: 15, usa: 8 }, prestige: 60 },
];

export interface PromotionDef {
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
  /** Women's promotion: every wrestler on the roster is a woman. */
  women?: boolean;
}

export const DEFAULT_PROMOTIONS: PromotionDef[] = [
  {
    id: 'p_wes', style: 'entertainment', name: 'World Entertainment Spectacle', abbr: 'WES', size: 'global', home: 'usa', homePop: 85,
    money: 70_000_000, ticketPrice: 70, rosterSize: 60, talentLevel: 63,
    tv: [['WES Monday Mayhem', 1, 180, 'net_liberty', 1_400_000], ['WES Friday Fury', 5, 120, 'net_starcable', 700_000]],
    specials: { name: 'WES Spectacle', dow: 0, minutes: 210, venue: 'big_arena' },
    flagship: { name: 'WES Legacy', month: 3, venue: 'stadium' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_abw', style: 'workrate', name: 'All Best Wrestlers', abbr: 'ABW', size: 'national', home: 'usa', homePop: 58,
    money: 15_000_000, ticketPrice: 50, rosterSize: 48, talentLevel: 62,
    tv: [['ABW Detonation', 3, 120, 'net_starcable', 400_000], ['ABW Collision Course', 6, 120, 'net_starcable', 150_000]],
    specials: { name: 'ABW Showdown', dow: 0, minutes: 210, venue: 'arena' },
    flagship: { name: 'ABW All Out War', month: 8, venue: 'big_arena' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_action', style: 'entertainment', name: 'ACTION!', abbr: 'ACTION!', size: 'national', home: 'usa', homePop: 38,
    money: 4_000_000, ticketPrice: 35, rosterSize: 30, talentLevel: 54,
    tv: [['ACTION! Thursday Thrill', 4, 120, 'net_axis', 140_000]],
    specials: { name: 'ACTION! Overdrive', dow: 6, minutes: 180, venue: 'arena' },
    flagship: { name: 'ACTION! Hall of Glory', month: 9, venue: 'arena' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_ror', style: 'technical', name: 'Respect of the Ring', abbr: 'ROR', size: 'regional', home: 'usa', homePop: 30,
    money: 900_000, ticketPrice: 30, rosterSize: 26, talentLevel: 56,
    tv: [['ROR Honorbound', 4, 60, 'net_ringside', 20_000]],
    specials: { name: 'ROR Code of Honor', dow: 5, minutes: 180, venue: 'hall' },
    flagship: { name: 'ROR Last Stand', month: 11, venue: 'arena' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_anw', style: 'old_school', name: 'Alliance of National Wrestling', abbr: 'ANW', size: 'regional', home: 'usa', homePop: 22,
    money: 400_000, ticketPrice: 20, rosterSize: 24, talentLevel: 44,
    tv: [['ANW Powerhour', 2, 60, 'net_dixie', 8_000]],
    specials: { name: 'ANW Territory Wars', dow: 0, minutes: 150, venue: 'hall' },
    flagship: { name: 'ANW Crown Night', month: 7, venue: 'hall' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_eow', style: 'hardcore', name: 'Extreme Outlaw Wrestling', abbr: 'EOW', size: 'local', home: 'usa', homePop: 25,
    money: 120_000, ticketPrice: 25, rosterSize: 16, talentLevel: 42,
    tv: [['EOW Bloodbath Saturday', 6, 60, null, 0]],
    specials: { name: 'EOW Spring Carnage', dow: 0, minutes: 150, venue: 'hall' },
    weeklyVenue: 'bar',
  },
  {
    id: 'p_lll', style: 'lucha', name: 'Lucha Libre Latina', abbr: 'LLL', size: 'national', home: 'mexico', homePop: 65,
    money: 6_000_000, ticketPrice: 25, rosterSize: 40, talentLevel: 54,
    tv: [['LLL Lucha Total', 6, 120, 'net_estrella', 150_000]],
    specials: { name: 'Noche de Lucha Latina', dow: 0, minutes: 180, venue: 'arena' },
    flagship: { name: 'Gran Fiesta Latina', month: 7, venue: 'stadium' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_ehll', style: 'lucha', name: 'Empresa Histórica de Lucha Libre', abbr: 'EHLL', size: 'national', home: 'mexico', homePop: 72,
    money: 8_000_000, ticketPrice: 20, rosterSize: 44, talentLevel: 55,
    tv: [['Viernes Históricos', 5, 120, 'net_soltv', 90_000]],
    specials: { name: 'Domingo Histórico', dow: 0, minutes: 180, venue: 'arena' },
    flagship: { name: 'Aniversario Histórico', month: 8, venue: 'big_arena' },
    weeklyVenue: 'arena',
  },
  {
    id: 'p_nnw', style: 'strong_style', name: 'New Nippon Wrestling', abbr: 'NNW', size: 'national', home: 'japan', homePop: 70,
    money: 10_000_000, ticketPrice: 50, rosterSize: 40, talentLevel: 60,
    tv: [['NNW Fighting Spirit', 6, 60, 'net_hoshi', 220_000]],
    specials: { name: 'NNW Big Fight Series', dow: 0, minutes: 210, venue: 'arena' },
    flagship: { name: 'NNW Dome Dawn', month: 0, venue: 'stadium' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_wonder', style: 'workrate', name: "Wonderful Women's Wrestling", abbr: 'WONDER', size: 'national', home: 'japan', homePop: 52,
    money: 3_000_000, ticketPrice: 40, rosterSize: 26, talentLevel: 55, women: true,
    tv: [['WONDER Starlight', 6, 60, 'net_samurai', 110_000]],
    specials: { name: 'WONDER Galaxy', dow: 0, minutes: 180, venue: 'hall' },
    flagship: { name: 'WONDER Dream Queen', month: 11, venue: 'arena' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_prww', style: 'hardcore', name: "Punk-Rock Women's Wrestling", abbr: 'PRWW', size: 'local', home: 'uk', homePop: 20,
    money: 60_000, ticketPrice: 15, rosterSize: 14, talentLevel: 40, women: true,
    tv: [['PRWW Riot Night', 5, 60, null, 0]],
    specials: { name: 'PRWW Anarchy', dow: 6, minutes: 120, venue: 'hall' },
    weeklyVenue: 'bar',
  },
  {
    id: 'p_pwr', style: 'strong_style', name: 'Pro Wrestling Revolt', abbr: 'PWR', size: 'regional', home: 'uk', homePop: 40,
    money: 800_000, ticketPrice: 30, rosterSize: 24, talentLevel: 52,
    tv: [['PWR Revolt Live', 4, 60, 'net_eurosport', 25_000]],
    specials: { name: 'PWR Overthrow', dow: 0, minutes: 180, venue: 'hall' },
    weeklyVenue: 'hall',
  },
  {
    id: 'p_reborn', style: 'spotfest', name: 'REBORN Wrestling', abbr: 'REBORN', size: 'regional', home: 'uk', homePop: 35,
    money: 600_000, ticketPrice: 28, rosterSize: 22, talentLevel: 48,
    tv: [['REBORN Chapter Night', 0, 60, 'net_albion', 30_000]],
    specials: { name: 'REBORN Phoenix Rising', dow: 6, minutes: 180, venue: 'hall' },
    weeklyVenue: 'hall',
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
    matchStyle: def.style, ...(def.women ? { womenOnly: true } : {}),
  };
  world.promotions[p.id] = p;

  def.tv.forEach(([, , , networkId, fee], i) => {
    if (!networkId) return;
    const c: TvContract & { showTemplateId: string } = {
      id: `tv_${def.id}_${i}`, promotionId: def.id, networkId, covers: 'tv', shows: 1, showTemplateId: `${def.id}_tv${i}`,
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
    .filter((w) => worksFor(w, p.id))
    .sort((a, b) => drawRating(b, p.homeRegion) - drawRating(a, p.homeRegion));
  const defs: [Title['division'], string, (w: Wrestler) => boolean, number][] = p.womenOnly ? [
    ['world', `${p.abbr} World Championship`, () => true, 0],
    ['secondary', `${p.abbr} ${p.abbr === 'WONDER' ? 'White Star' : 'Rebel'} Championship`, () => true, 3],
  ] : [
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
      history: [{ holderIds: [holder.id], holderNames: [holder.name], wonDay: -60, defenses: 0 }],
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
      const w = uniqueWrestler(world, rng, { id: `w${world.nextId++}`, nationality, level, homePopularity, ...(def.women ? { gender: 'female' as const } : {}) });
      signWrestler(w, p, 0, rng);
      world.wrestlers[w.id] = w;
    }
    createTitles(world, p);
  }

  generateTeams(world);

  for (let i = 0; i < (opts.freeAgents ?? 80); i++) {
    const w = uniqueWrestler(world, rng, { id: `w${world.nextId++}` });
    world.wrestlers[w.id] = w;
  }

  world.playerPromotionId = opts.playerPromotionId ?? 'p_anw';
  if (opts.matchStyleAll) for (const p of Object.values(world.promotions)) p.matchStyle = opts.matchStyleAll;
  if (opts.matchStyle) world.promotions[world.playerPromotionId].matchStyle = opts.matchStyle;
  world.settings = { matchStyle: world.promotions[world.playerPromotionId].matchStyle ?? 'workrate', stylesVersion: 2 };
  world.promotions[world.playerPromotionId].aiControlled = false;
  // The roster is fixed; the luck of this save comes from its own seed.
  world.rngState = new Rng(seed).state;
  mergeDeals(world);
  return world;
}
