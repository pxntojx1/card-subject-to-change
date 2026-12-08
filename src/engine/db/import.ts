import { z } from 'zod';
import type { Attributes, Promotion, RegionId, ShowTemplate, Title, TvNetwork, World } from '../types';
import { Rng } from '../rng';
import { personalityFor } from '../people';
import { REGION_IDS } from '../regions';
import { generateWrestler, cardPositionFor } from '../generate/wrestler';
import { DEFAULT_NETWORKS, emptyWorld, signWrestler } from '../generate/world';
import { clamp } from '../util';

/**
 * CUSTOM DATABASE FORMAT
 * ======================
 * A small, forgiving JSON format. Only `name` is required for most things;
 * whatever is missing is generated. See docs/custom-database.md.
 */

const region = z.enum(REGION_IDS as [RegionId, ...RegionId[]]);
const score = z.number().min(0).max(100);

const attrsSchema = z.object({
  technical: score, brawling: score, aerial: score, psychology: score, selling: score, safety: score,
  stamina: score, strength: score, agility: score, toughness: score,
  charisma: score, mic: score, acting: score, starQuality: score,
}).partial();

const wrestlerSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  gender: z.enum(['male', 'female']).optional(),
  nationality: region.optional(),
  style: z.enum(['technician', 'brawler', 'highflyer', 'powerhouse', 'allrounder', 'entertainer', 'hardcore']).optional(),
  alignment: z.enum(['face', 'heel', 'tweener']).optional(),
  age: z.number().int().min(15).max(80).optional(),
  /** Overall level used to roll any attribute not given. */
  level: score.optional(),
  /** One number (home region) or per-region values. */
  popularity: z.union([score, z.partialRecord(region, score)]).optional(),
  attrs: attrsSchema.optional(),
  /** Personality, 0-100 each. wildness = off-screen risk (controversies, arrests, failed tests). */
  personality: z.object({ ambition: score, loyalty: score, temperament: score, wildness: score }).partial().optional(),
  /** Promotion id or abbreviation. Omit for a free agent. */
  promotion: z.string().optional(),
  salary: z.number().min(0).optional(),
});

const showSchema = z.object({
  name: z.string(),
  kind: z.enum(['weekly_tv', 'special', 'house_show']).default('weekly_tv'),
  day: z.enum(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']),
  frequency: z.enum(['weekly', 'monthly', 'yearly']).optional(),
  month: z.number().int().min(1).max(12).optional(),
  minutes: z.number().int().min(30).max(360).optional(),
  venue: z.enum(['bar', 'hall', 'arena', 'big_arena', 'stadium']).optional(),
  flagship: z.boolean().optional(),
  network: z.string().optional(),
  feePerEpisode: z.number().min(0).optional(),
});

const promotionSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  abbr: z.string().max(8),
  size: z.enum(['local', 'regional', 'national', 'global']).default('regional'),
  homeRegion: region.default('usa'),
  popularity: z.union([score, z.partialRecord(region, score)]).optional(),
  money: z.number().optional(),
  ticketPrice: z.number().min(0).optional(),
  matchStyle: z.enum(['workrate', 'strong_style', 'lucha', 'entertainment', 'comedy', 'hardcore', 'technical', 'old_school', 'spotfest']).optional(),
  shows: z.array(showSchema).optional(),
  titles: z.array(z.object({
    name: z.string(),
    division: z.enum(['world', 'secondary', 'tag', 'women', 'cruiser', 'trios']).default('world'),
    holder: z.string().optional(),
    prestige: score.optional(),
  })).optional(),
});

const networkSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  type: z.enum(['broadcast', 'cable', 'streaming', 'local', 'ppv']).default('cable'),
  reach: z.partialRecord(region, score),
  prestige: score.default(50),
});

export const databaseSchema = z.object({
  name: z.string().default('Custom database'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** Keep the default TV networks in addition to the ones listed. */
  includeDefaultNetworks: z.boolean().default(true),
  /** Top up thin rosters with generated wrestlers so every promotion can run shows. */
  fillRosters: z.boolean().default(true),
  /** Extra random free agents to generate. */
  generateFreeAgents: z.number().int().min(0).max(1000).default(40),
  playerPromotion: z.string().optional(),
  networks: z.array(networkSchema).default([]),
  promotions: z.array(promotionSchema).min(1),
  wrestlers: z.array(wrestlerSchema).default([]),
});

export type CustomDatabase = z.input<typeof databaseSchema>;

const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function regionMap(v: number | Partial<Record<RegionId, number>> | undefined, home: RegionId, fallback: number, spread: number) {
  const out = {} as Record<RegionId, number>;
  for (const r of REGION_IDS) {
    if (typeof v === 'object') out[r] = v[r] ?? 0;
    else {
      const homeValue = v ?? fallback;
      out[r] = r === home ? homeValue : Math.round(homeValue * spread);
    }
  }
  return out;
}

export interface ImportResult {
  world?: World;
  errors: string[];
  warnings: string[];
}

export function importDatabase(json: unknown, seed = 12345): ImportResult {
  const parsed = databaseSchema.safeParse(json);
  if (!parsed.success) {
    return { errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`), warnings: [] };
  }
  const db = parsed.data;
  const warnings: string[] = [];
  const world = emptyWorld(seed, db.startDate ?? '2027-01-04');
  const rng = new Rng(seed);

  const networks: TvNetwork[] = [
    ...(db.includeDefaultNetworks ? DEFAULT_NETWORKS.map((n) => structuredClone(n)) : []),
    ...db.networks.map((n) => ({ ...n, id: n.id ?? `net_${slug(n.name)}` })),
  ];
  for (const n of networks) world.networks[n.id] = n;
  const findNetwork = (ref: string) => networks.find((n) => n.id === ref || n.name.toLowerCase() === ref.toLowerCase());

  const promoByRef = new Map<string, Promotion>();
  for (const pd of db.promotions) {
    const id = pd.id ?? `p_${slug(pd.abbr)}`;
    const spread = pd.size === 'global' ? 0.6 : pd.size === 'national' ? 0.25 : 0.08;
    const popularity = regionMap(pd.popularity, pd.homeRegion, 30, spread);
    const shows: ShowTemplate[] = (pd.shows ?? [
      { name: `${pd.abbr} Weekly`, kind: 'weekly_tv', day: 'saturday' },
      { name: `${pd.abbr} Special`, kind: 'special', day: 'sunday', frequency: 'monthly' },
    ] as z.infer<typeof showSchema>[]).map((s, i) => ({
      id: `${id}_show${i}`, name: s.name, kind: s.kind, dayOfWeek: DOW.indexOf(s.day),
      frequency: s.frequency ?? (s.kind === 'special' ? 'monthly' : 'weekly'),
      weekOfMonth: -1, month: s.month !== undefined ? s.month - 1 : undefined,
      durationMinutes: s.minutes ?? (s.kind === 'special' ? 180 : 120),
      venueSize: s.venue ?? (s.kind === 'special' ? 'arena' : 'hall'), flagship: s.flagship,
    }));
    const p: Promotion = {
      id, name: pd.name, abbr: pd.abbr, size: pd.size, homeRegion: pd.homeRegion, popularity,
      prestige: popularity[pd.homeRegion], money: pd.money ?? { local: 80_000, regional: 500_000, national: 8_000_000, global: 50_000_000 }[pd.size],
      ticketPrice: pd.ticketPrice ?? { local: 15, regional: 25, national: 40, global: 60 }[pd.size], shows, aiControlled: true,
      matchStyle: pd.matchStyle ?? 'workrate',
    };
    world.promotions[id] = p;
    promoByRef.set(id.toLowerCase(), p);
    promoByRef.set(pd.abbr.toLowerCase(), p);
    promoByRef.set(pd.name.toLowerCase(), p);

    (pd.shows ?? []).forEach((s, i) => {
      if (!s.network) return;
      const net = findNetwork(s.network);
      if (!net) { warnings.push(`${pd.name} / ${s.name}: unknown network "${s.network}", show will air without TV.`); return; }
      const cid = `tv_${id}_${i}`;
      world.tvContracts[cid] = {
        id: cid, promotionId: id, networkId: net.id, showTemplateId: `${id}_show${i}`,
        feePerEpisode: s.feePerEpisode ?? 10_000, startDay: -100, endDay: 180 + i * 60, targetRating: 0, history: [],
      };
    });
  }

  for (const wd of db.wrestlers) {
    const id = wd.id ?? `w${world.nextId++}`;
    const promo = wd.promotion ? promoByRef.get(wd.promotion.toLowerCase()) : undefined;
    if (wd.promotion && !promo) warnings.push(`${wd.name}: unknown promotion "${wd.promotion}", added as free agent.`);
    const home = typeof wd.popularity === 'number' ? wd.popularity : undefined;
    const w = generateWrestler(rng, {
      id, name: wd.name, gender: wd.gender, nationality: wd.nationality, style: wd.style,
      level: wd.level, age: wd.age, homePopularity: home,
    });
    if (wd.attrs) Object.assign(w.attrs, wd.attrs as Partial<Attributes>);
    if (typeof wd.popularity === 'object') w.popularity = regionMap(wd.popularity, w.nationality, 0, 0);
    if (wd.alignment) w.alignment = wd.alignment;
    if (wd.personality) w.personality = { ...personalityFor(w), ...wd.personality };
    w.cardPosition = cardPositionFor(w.popularity[promo?.homeRegion ?? w.nationality]);
    if (promo) {
      signWrestler(w, promo, 0, rng);
      if (wd.salary !== undefined) w.contract!.amount = wd.salary;
    }
    world.wrestlers[id] = w;
  }

  for (let i = 0; i < db.generateFreeAgents; i++) {
    const w = generateWrestler(rng, { id: `w${world.nextId++}` });
    world.wrestlers[w.id] = w;
  }

  for (const pd of db.promotions) {
    const p = promoByRef.get(pd.abbr.toLowerCase())!;
    for (const td of pd.titles ?? []) {
      const holder = td.holder
        ? Object.values(world.wrestlers).find((w) => w.id === td.holder || w.name.toLowerCase() === td.holder!.toLowerCase())
        : undefined;
      if (td.holder && !holder) warnings.push(`${td.name}: holder "${td.holder}" not found, title starts vacant.`);
      const t: Title = {
        id: `t_${p.id}_${slug(td.name)}`, promotionId: p.id, name: td.name, division: td.division,
        prestige: td.prestige ?? Math.round(clamp(p.prestige)), holderIds: holder ? [holder.id] : [],
        history: holder ? [{ holderIds: [holder.id], wonDay: -30, defenses: 0 }] : [],
      };
      world.titles[t.id] = t;
    }
    let rosterCount = Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === p.id).length;
    const minimum = { local: 12, regional: 18, national: 30, global: 45 }[p.size];
    if (db.fillRosters && rosterCount < minimum) {
      const level = { local: 40, regional: 46, national: 55, global: 62 }[p.size];
      for (; rosterCount < minimum; rosterCount++) {
        const w = generateWrestler(rng, {
          id: `w${world.nextId++}`, nationality: rng.chance(0.7) ? p.homeRegion : undefined,
          level: clamp(rng.normal(level, 9), 20, 90), homePopularity: clamp(p.popularity[p.homeRegion] * rng.range(0.3, 1), 3, 95),
        });
        signWrestler(w, p, 0, rng);
        world.wrestlers[w.id] = w;
      }
    }
    if (rosterCount < 8) warnings.push(`${p.name} has only ${rosterCount} wrestlers; shows will be thin.`);
  }

  const player = db.playerPromotion ? promoByRef.get(db.playerPromotion.toLowerCase()) : Object.values(world.promotions)[0];
  if (!player) return { errors: [`playerPromotion "${db.playerPromotion}" not found`], warnings };
  world.playerPromotionId = player.id;
  player.aiControlled = false;
  world.rngState = rng.state;
  return { world, errors: [], warnings };
}

export function exportWorld(world: World): string {
  return JSON.stringify(world);
}
