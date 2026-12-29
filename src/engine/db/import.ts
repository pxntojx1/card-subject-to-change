import { GIMMICK_KINDS, type GimmickKind } from '../gimmicks';
import { z } from 'zod';
import type { Attributes, HiddenAttributes, Promotion, RegionId, ShowTemplate, Title, TvContract, TvNetwork, World } from '../types';
import { Rng } from '../rng';
import { personalityFor } from '../people';
import { REGION_IDS } from '../regions';
import { generateWrestler, cardPositionFor } from '../generate/wrestler';
import { createTitles, emptyWorld, signWrestler } from '../generate/world';
import { clamp } from '../util';
import { dayOf } from '../calendar';
import { dealOf, mergeDeals } from '../tv';
import { defaultDatabase } from './defaults';
import { contractsOf, worksFor } from '../deals';
import { setManager } from '../managers';
import { askingSalary } from '../economy';

/**
 * CUSTOM DATABASE FORMAT
 * ======================
 * A small, forgiving JSON format. Only `name` is required for most things;
 * whatever is missing is generated. See docs/custom-database.md.
 */

const region = z.enum(REGION_IDS as [RegionId, ...RegionId[]]);
const score = z.number().min(0).max(100);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');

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
  /** Exact birth date; wins over age. */
  birthDate: date.optional(),
  cardPosition: z.enum(['main', 'upper', 'mid', 'lower', 'opener', 'jobber']).optional(),
  /** Overall level used to roll any attribute not given. */
  level: score.optional(),
  /** One number (home region) or per-region values. */
  popularity: z.union([score, z.partialRecord(region, score)]).optional(),
  attrs: attrsSchema.optional(),
  /** Hidden traits, 0-100: potential is the ceiling the wrestler can grow to. */
  hidden: z.object({ potential: score, consistency: score, professionalism: score, ego: score, injuryProneness: score }).partial().optional(),
  morale: score.optional(),
  /** Picture link (https). */
  /** A link (https://...) or a small picture embedded as a data: URI. */
  photo: z.string().regex(/^(https?:\/\/\S+|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$/, 'use a full link starting with https://, or an embedded picture').optional(),
  momentum: z.number().min(-100).max(100).optional(),
  /** Personality, 0-100 each. wildness = off-screen risk (controversies, arrests, failed tests). */
  personality: z.object({ ambition: score, loyalty: score, temperament: score, wildness: score }).partial().optional(),
  /** Promotion id or abbreviation. Omit for a free agent. */
  promotion: z.string().optional(),
  salary: z.number().min(0).optional(),
  contract: z.object({
    type: z.enum(['written', 'per_appearance']),
    salary: z.number().min(0),
    start: date,
    ends: date,
    exclusive: z.boolean(),
    clauses: z.object({
      creative: z.boolean(), dates: z.number().int().min(0).max(12), ppvBonus: z.number().min(0), buyout: z.number().min(0), nameRights: z.boolean(), noCompete: z.number().int().min(0).max(104),
    }).partial(),
  }).partial().optional(),
  /** Other promotions they work for on non-exclusive deals: ids or abbreviations, or detailed deals. */
  sideDeals: z.array(z.union([z.string(), z.object({ promotion: z.string(), type: z.enum(['written', 'per_appearance']).optional(), salary: z.number().min(0).optional(), ends: date.optional() })])).optional(),
  /** Their manager: a wrestler id or name on the same roster. */
  manager: z.string().optional(),
  managerOnly: z.boolean().optional(),
  /** The character they play (see GIMMICKS); picked to suit them when empty. */
  gimmick: z.enum(GIMMICK_KINDS as [GimmickKind, ...GimmickKind[]]).optional(),
});

const showSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  kind: z.enum(['weekly_tv', 'special', 'house_show']).default('weekly_tv'),
  day: z.enum(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']),
  frequency: z.enum(['weekly', 'monthly', 'yearly']).optional(),
  month: z.number().int().min(1).max(12).optional(),
  /** Monthly shows: 1-4, or -1 for the last one of the month. */
  weekOfMonth: z.number().int().min(-1).max(4).optional(),
  minutes: z.number().int().min(30).max(360).optional(),
  venue: z.enum(['bar', 'hall', 'arena', 'big_arena', 'stadium']).optional(),
  flagship: z.boolean().optional(),
  /** Production budget 1-5 (bare bones to blockbuster). */
  production: z.number().int().min(1).max(5).optional(),
  network: z.string().optional(),
  feePerEpisode: z.number().min(0).optional(),
  contractStart: date.optional(),
  contractEnds: date.optional(),
});

const promotionSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  abbr: z.string().max(8),
  size: z.enum(['local', 'regional', 'national', 'global']).default('regional'),
  homeRegion: region.default('usa'),
  popularity: z.union([score, z.partialRecord(region, score)]).optional(),
  prestige: score.optional(),
  money: z.number().optional(),
  ticketPrice: z.number().min(0).optional(),
  /** Women's promotion: only women can sign. */
  womenOnly: z.boolean().optional(),
  /** Who it signs: exclusive deals only, non-exclusive only, or both. */
  contractPolicy: z.enum(['exclusive', 'mixed', 'open']).optional(),
  /** Overrides the database's fillRosters for this promotion. */
  fillRoster: z.boolean().optional(),
  matchStyle: z.enum(['workrate', 'strong_style', 'lucha', 'entertainment', 'comedy', 'hardcore', 'technical', 'old_school', 'spotfest']).optional(),
  shows: z.array(showSchema).optional(),
  titles: z.array(z.object({
    id: z.string().optional(),
    name: z.string(),
    division: z.enum(['world', 'secondary', 'tag', 'women', 'cruiser', 'trios']).default('world'),
    /** Wrestler name or id; a list for tag and trios titles. */
    holder: z.union([z.string(), z.array(z.string())]).optional(),
    /** Day the current reign started. */
    since: date.optional(),
    prestige: score.optional(),
    /** Who can hold it: men, women or anyone. */
    gender: z.enum(['male', 'female', 'any']).optional(),
    retired: z.boolean().optional(),
    /** The lineage, oldest first. The last reign without "lost" is the current one if it matches "holder". */
    history: z.array(z.object({
      holder: z.union([z.string(), z.array(z.string())]),
      won: date,
      lost: date.optional(),
      defenses: z.number().int().min(0).default(0),
      wonAt: z.string().optional(),
      beat: z.array(z.string()).optional(),
      endedBy: z.enum(['match', 'vacated', 'injury', 'released', 'left', 'retired', 'unified']).optional(),
      lostAt: z.string().optional(),
    })).optional(),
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
  /** "default": start from the game's own world and change it (a mod). */
  extends: z.literal('default').optional(),
  /** With extends: ids or names to take out of the default world. */
  remove: z.object({
    networks: z.array(z.string()), promotions: z.array(z.string()), wrestlers: z.array(z.string()), teams: z.array(z.string()),
  }).partial().optional(),
  startDate: date.optional(),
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
  /** Tag teams and factions. Leave out to have the game form some; [] for none. */
  teams: z.array(z.object({
    id: z.string().optional(),
    name: z.string(),
    /** Promotion abbreviation, name or id. */
    promotion: z.string(),
    kind: z.enum(['tag', 'stable']).default('tag'),
    /** Wrestler names or ids. */
    members: z.array(z.string()).min(2),
    /** Factions: the leader's name or id (defaults to the first member). */
    leader: z.string().optional(),
    chemistry: score.optional(),
    formed: date.optional(),
    wins: z.number().int().min(0).default(0),
    losses: z.number().int().min(0).default(0),
  })).optional(),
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

type Db = z.infer<typeof databaseSchema>;
type Item = Record<string, unknown>;

const isObj = (v: unknown): v is Item => typeof v === 'object' && v !== null && !Array.isArray(v);
const refKeys = (o: Item, extra: string[]) =>
  [o.id, ...extra.map((k) => o[k])].filter((v): v is string => typeof v === 'string').map((v) => v.toLowerCase());

/** Lay a list of changes over a base list: same id (or name/abbr) = edit, new = add. */
function mergeList(base: unknown[], changes: unknown[], remove: string[] | undefined, keys: string[]): unknown[] {
  const gone = new Set((remove ?? []).map((r) => r.toLowerCase()));
  const out = base.filter((b) => !isObj(b) || !refKeys(b, keys).some((k) => gone.has(k))).map((b) => structuredClone(b));
  for (const c of changes) {
    if (!isObj(c)) { out.push(c); continue; }
    const mine = refKeys(c, keys);
    const at = out.findIndex((b) => isObj(b) && refKeys(b, keys).some((k) => mine.includes(k)));
    if (at < 0) { out.push(c); continue; }
    const merged: Item = { ...(out[at] as Item) };
    // Nested groups (attrs, hidden, personality, popularity, contract) change field by field.
    for (const [k, v] of Object.entries(c)) merged[k] = isObj(v) && isObj(merged[k]) ? { ...(merged[k] as Item), ...v } : v;
    out[at] = merged;
  }
  return out;
}

/** A mod: the default world with the file's changes on top. */
function applyMod(mod: Item): Item {
  const base = defaultDatabase() as Item;
  const remove = isObj(mod.remove) ? (mod.remove as Record<string, string[]>) : {};
  const out: Item = { ...base };
  for (const [k, v] of Object.entries(mod)) if (!['networks', 'promotions', 'wrestlers', 'teams', 'extends', 'remove'].includes(k)) out[k] = v;
  out.networks = mergeList(base.networks as unknown[], (mod.networks as unknown[]) ?? [], remove.networks, ['name']);
  out.promotions = mergeList(base.promotions as unknown[], (mod.promotions as unknown[]) ?? [], remove.promotions, ['abbr', 'name']);
  out.wrestlers = mergeList(base.wrestlers as unknown[], (mod.wrestlers as unknown[]) ?? [], remove.wrestlers, ['name']);
  out.teams = mergeList((base.teams as unknown[]) ?? [], (mod.teams as unknown[]) ?? [], remove.teams, ['name']);
  return out;
}

export function importDatabase(json: unknown, seed = 12345): ImportResult {
  const source = isObj(json) && json.extends === 'default' ? applyMod(json) : json;
  const parsed = databaseSchema.safeParse(source);
  if (!parsed.success) {
    return { errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`), warnings: [] };
  }
  const db: Db = parsed.data;
  const warnings: string[] = [];
  const world = emptyWorld(seed, db.startDate ?? '2027-01-04');
  const start = world.startDate;
  const toDay = (d: string) => dayOf(start, new Date(`${d}T00:00:00Z`));
  const rng = new Rng(seed);

  // Explicit ids like "w12" reserve their number, so generated wrestlers never collide.
  for (const wd of db.wrestlers) {
    const m = /^w(\d+)$/.exec(wd.id ?? '');
    if (m) world.nextId = Math.max(world.nextId, Number(m[1]) + 1);
  }

  const networks: TvNetwork[] = db.networks.map((n) => ({ ...n, id: n.id ?? `net_${slug(n.name)}` }));
  if (db.includeDefaultNetworks && !db.extends) {
    for (const n of defaultDatabase().networks as TvNetwork[]) if (!networks.some((x) => x.id === n.id)) networks.push(n);
  }
  for (const n of networks) world.networks[n.id] = n;
  const findNetwork = (ref: string) => networks.find((n) => n.id === ref || n.name.toLowerCase() === ref.toLowerCase());

  const promoByRef = new Map<string, Promotion>();
  for (const pd of db.promotions) {
    const id = pd.id ?? `p_${slug(pd.abbr)}`;
    const spread = pd.size === 'global' ? 0.6 : pd.size === 'national' ? 0.25 : 0.08;
    const popularity = regionMap(pd.popularity, pd.homeRegion, 30, spread);
    const showDefs = pd.shows ?? [
      { name: `${pd.abbr} Weekly`, kind: 'weekly_tv', day: 'saturday' },
      { name: `${pd.abbr} Special`, kind: 'special', day: 'sunday', frequency: 'monthly' },
    ] as z.infer<typeof showSchema>[];
    const shows: ShowTemplate[] = showDefs.map((s, i) => {
      const frequency = s.frequency ?? (s.kind === 'special' ? 'monthly' : 'weekly');
      return {
        id: s.id ?? `${id}_show${i}`, name: s.name, kind: s.kind, dayOfWeek: DOW.indexOf(s.day), frequency,
        ...(frequency === 'weekly' ? {} : { weekOfMonth: s.weekOfMonth ?? -1 }),
        ...(s.month !== undefined ? { month: s.month - 1 } : {}),
        durationMinutes: s.minutes ?? (s.kind === 'special' ? 180 : 120),
        venueSize: s.venue ?? (s.kind === 'special' ? 'arena' : 'hall'),
        ...(s.flagship ? { flagship: true } : {}),
        ...(s.production ? { production: s.production as ShowTemplate['production'] } : {}),
      };
    });
    const p: Promotion = {
      id, name: pd.name, abbr: pd.abbr, size: pd.size, homeRegion: pd.homeRegion, popularity,
      prestige: pd.prestige ?? popularity[pd.homeRegion], money: pd.money ?? { local: 80_000, regional: 500_000, national: 8_000_000, global: 50_000_000 }[pd.size],
      ticketPrice: pd.ticketPrice ?? { local: 15, regional: 25, national: 40, global: 60 }[pd.size], shows, aiControlled: true,
      matchStyle: pd.matchStyle ?? 'workrate', ...(pd.womenOnly ? { womenOnly: true } : {}), ...(pd.contractPolicy ? { contractPolicy: pd.contractPolicy } : {}),
    };
    world.promotions[id] = p;
    promoByRef.set(id.toLowerCase(), p);
    promoByRef.set(pd.abbr.toLowerCase(), p);
    promoByRef.set(pd.name.toLowerCase(), p);

    showDefs.forEach((s, i) => {
      if (!s.network) return;
      const net = findNetwork(s.network);
      if (!net) { warnings.push(`${pd.name} / ${s.name}: unknown network "${s.network}", show will air without TV.`); return; }
      const cid = `tv_${id}_${i}`;
      let endDay = s.contractEnds ? toDay(s.contractEnds) : 180 + i * 60;
      if (endDay < 14) { warnings.push(`${pd.name} / ${s.name}: TV deal ends before the game starts, moved to ${4} weeks in.`); endDay = 28; }
      // One deal per show here: mergeDeals makes them the company's below.
      const deal: TvContract & { showTemplateId: string } = {
        id: cid, promotionId: id, networkId: net.id, covers: s.kind === 'special' ? 'specials' : 'tv', shows: 1, showTemplateId: shows[i].id,
        feePerEpisode: s.feePerEpisode ?? 10_000, startDay: s.contractStart ? toDay(s.contractStart) : -100,
        endDay, targetRating: 0, history: [],
      };
      world.tvContracts[cid] = deal;
    });
  }

  const several = Object.values(world.promotions).filter((p) => p.shows.some((s) => s.kind === 'weekly_tv')
    && new Set(Object.values(world.tvContracts).filter((c) => c.promotionId === p.id && c.covers === 'tv').map((c) => c.networkId)).size > 1);
  mergeDeals(world);
  for (const p of several) {
    const deal = dealOf(world, p.id, 'tv');
    if (deal) warnings.push(`${p.name}: its shows were on several networks. A company has one TV deal, so they all air on ${world.networks[deal.networkId].name}.`);
  }

  const lost = new Map<string, string[]>();
  const managerRefs = new Map<string, string>();
  for (const wd of db.wrestlers) {
    const id = wd.id ?? `w${world.nextId++}`;
    const promo = wd.promotion ? promoByRef.get(wd.promotion.toLowerCase()) : undefined;
    if (wd.promotion && !promo) lost.set(wd.promotion, [...(lost.get(wd.promotion) ?? []), wd.name]);
    const home = typeof wd.popularity === 'number' ? wd.popularity : undefined;
    const w = generateWrestler(rng, {
      id, name: wd.name, gender: wd.gender, nationality: wd.nationality, style: wd.style,
      level: wd.level, age: wd.age, homePopularity: home,
    });
    if (wd.attrs) Object.assign(w.attrs, wd.attrs as Partial<Attributes>);
    if (wd.hidden) Object.assign(w.hidden, wd.hidden as Partial<HiddenAttributes>);
    if (typeof wd.popularity === 'object') w.popularity = regionMap(wd.popularity, w.nationality, 0, 0);
    if (wd.birthDate) w.birthDay = toDay(wd.birthDate);
    if (wd.alignment) w.alignment = wd.alignment;
    if (wd.morale !== undefined) w.morale = wd.morale;
    if (wd.photo) w.photo = wd.photo;
    if (wd.momentum !== undefined) w.momentum = wd.momentum;
    if (wd.personality) w.personality = { ...personalityFor(w), ...wd.personality };
    w.cardPosition = wd.cardPosition ?? cardPositionFor(w.popularity[promo?.homeRegion ?? w.nationality]);
    if (promo) {
      signWrestler(w, promo, 0, rng);
      const c = w.contract!;
      const cd = wd.contract ?? {};
      if (cd.type) { c.type = cd.type; c.exclusive = cd.type === 'written'; }
      if (wd.salary !== undefined) c.amount = wd.salary;
      if (cd.salary !== undefined) c.amount = cd.salary;
      if (cd.start) c.startDay = toDay(cd.start);
      if (cd.ends) c.endDay = toDay(cd.ends);
      if (cd.exclusive !== undefined) c.exclusive = cd.exclusive;
      if (cd.clauses && Object.keys(cd.clauses).length) c.clauses = { ...cd.clauses };
      if (c.endDay < 14) { warnings.push(`${wd.name}: contract ends before the game starts, extended to 4 weeks in.`); c.endDay = 28; }
    }
    if (wd.managerOnly) w.managerOnly = true;
    if (wd.gimmick) w.gimmick = { kind: wd.gimmick, since: -52 * 7 };
    if (promo && wd.sideDeals?.length) {
      for (const sd of wd.sideDeals) {
        const ref = typeof sd === 'string' ? sd : sd.promotion;
        const other = promoByRef.get(ref.toLowerCase());
        if (!other) { warnings.push(`${wd.name}: unknown promotion "${ref}" in their side deals, left out.`); continue; }
        if (other.id === promo.id || w.sideDeals?.some((x) => x.promotionId === other.id)) continue;
        const type = (typeof sd === 'object' && sd.type) || 'per_appearance';
        const amount = (typeof sd === 'object' && sd.salary) || Math.round(askingSalary(w, other.size, other.homeRegion) * (type === 'written' ? 0.85 : 0.6) / 50) * 50;
        (w.sideDeals ??= []).push({ promotionId: other.id, type, amount, startDay: w.contract!.startDay, endDay: typeof sd === 'object' && sd.ends ? toDay(sd.ends) : w.contract!.endDay, exclusive: false });
      }
      if (w.sideDeals?.length) w.contract!.exclusive = false;
    }
    world.wrestlers[id] = w;
    if (wd.manager) managerRefs.set(id, wd.manager);
  }
  // Managers point at other wrestlers, so they're linked once everyone is in.
  const byName = new Map(Object.values(world.wrestlers).map((x) => [x.name.toLowerCase(), x.id]));
  for (const [cid, ref] of managerRefs) {
    const mid = world.wrestlers[ref] ? ref : byName.get(ref.toLowerCase());
    const cw = world.wrestlers[cid];
    if (!mid || mid === cid) { warnings.push(`${cw.name}: manager "${ref}" not found, left out.`); continue; }
    if (!contractsOf(cw).some((c) => worksFor(world.wrestlers[mid], c.promotionId))) { warnings.push(`${cw.name}: their manager ${world.wrestlers[mid].name} works elsewhere, left out.`); continue; }
    setManager(world, cw, mid);
  }

  for (const [ref, names] of lost) {
    warnings.push(names.length === 1
      ? `${names[0]}: unknown promotion "${ref}", added as free agent.`
      : `${names.length} wrestlers of unknown promotion "${ref}" (${names.slice(0, 3).join(', ')}...) are free agents.`);
  }

  for (let i = 0; i < db.generateFreeAgents; i++) {
    const w = generateWrestler(rng, { id: `w${world.nextId++}` });
    world.wrestlers[w.id] = w;
  }

  const findWrestler = (ref: string) =>
    world.wrestlers[ref] ?? Object.values(world.wrestlers).find((w) => w.name.toLowerCase() === ref.toLowerCase());
  for (const pd of db.promotions) {
    const p = promoByRef.get(pd.abbr.toLowerCase())!;
    for (const td of pd.titles ?? []) {
      const refs = td.holder === undefined ? [] : Array.isArray(td.holder) ? td.holder : [td.holder];
      const holders = refs.map(findWrestler);
      if (holders.some((h) => !h)) warnings.push(`${td.name}: holder "${refs.join(', ')}" not found, title starts vacant.`);
      const ids = holders.every((h) => h) ? holders.map((h) => h!.id) : [];
      const history: Title['history'] = (td.history ?? []).map((h) => {
        const hr = Array.isArray(h.holder) ? h.holder : [h.holder];
        const found = hr.map(findWrestler);
        const ref = (n: string) => findWrestler(n)?.id ?? n;
        return {
          holderIds: found.every((x) => x) ? found.map((x) => x!.id) : [], holderNames: found.map((x, i) => x?.name ?? hr[i]),
          wonDay: toDay(h.won), ...(h.lost ? { lostDay: toDay(h.lost) } : {}), defenses: h.defenses,
          ...(h.wonAt ? { wonAt: { eventId: '', eventName: h.wonAt, beat: (h.beat ?? []).map(ref) } } : {}),
          ...(h.endedBy ? { endedBy: h.endedBy } : {}),
          ...(h.lostAt ? { lostAt: { eventId: '', eventName: h.lostAt } } : {}),
        };
      });
      // The current reign: the last open one if it matches the holder, else a new one from "since".
      const open = history[history.length - 1];
      const same = open && open.lostDay === undefined && open.holderIds.length === ids.length && ids.every((id) => open.holderIds.includes(id));
      if (ids.length && !same) {
        if (open && open.lostDay === undefined) open.lostDay = td.since ? toDay(td.since) : -30;
        history.push({ holderIds: ids, holderNames: ids.map((id) => world.wrestlers[id].name), wonDay: td.since ? toDay(td.since) : -30, defenses: 0 });
      } else if (!ids.length && open && open.lostDay === undefined) {
        open.lostDay = 0;
      }
      const t: Title = {
        id: td.id ?? `t_${p.id}_${slug(td.name)}`, promotionId: p.id, name: td.name, division: td.division,
        prestige: td.prestige ?? Math.round(clamp(p.prestige)), holderIds: td.retired ? [] : ids, history,
        ...(td.gender ? { gender: td.gender } : {}),
        ...(td.retired ? { retired: true } : {}),
      };
      world.titles[t.id] = t;
    }
    let rosterCount = Object.values(world.wrestlers).filter((w) => worksFor(w, p.id)).length;
    const minimum = { local: 12, regional: 18, national: 30, global: 45 }[p.size];
    if ((pd.fillRoster ?? db.fillRosters) && rosterCount < minimum) {
      const level = { local: 40, regional: 46, national: 55, global: 62 }[p.size];
      for (; rosterCount < minimum; rosterCount++) {
        const w = generateWrestler(rng, {
          id: `w${world.nextId++}`, nationality: rng.chance(0.7) ? p.homeRegion : undefined, ...(p.womenOnly ? { gender: 'female' as const } : {}),
          level: clamp(rng.normal(level, 9), 20, 90), homePopularity: clamp(p.popularity[p.homeRegion] * rng.range(0.3, 1), 3, 95),
        });
        signWrestler(w, p, 0, rng);
        world.wrestlers[w.id] = w;
      }
    }
    // A promotion without a title list that was given a generated roster gets the usual belts.
    if (pd.fillRoster && !pd.titles) createTitles(world, p);
    if (rosterCount < 8) warnings.push(`${p.name} has only ${rosterCount} wrestlers; shows will be thin.`);
  }

  if (db.teams) {
    world.teams = {};
    const skipped: string[] = [];
    for (const td of db.teams) {
      const p = promoByRef.get(td.promotion.toLowerCase());
      const members = td.members.map(findWrestler);
      if (!p || members.some((m) => !m || !worksFor(m, p.id))) { skipped.push(td.name); continue; }
      const ids = members.map((m) => m!.id);
      const leader = td.leader ? findWrestler(td.leader)?.id : undefined;
      const formedDay = td.formed ? toDay(td.formed) : -60;
      const id = td.id ?? `g_${slug(td.name)}`;
      world.teams[id] = {
        id, promotionId: p.id, name: td.name, kind: td.kind, memberIds: ids,
        ...(td.kind === 'stable' ? { leaderId: leader && ids.includes(leader) ? leader : ids[0] } : {}),
        chemistry: td.chemistry ?? 40, formedDay, wins: td.wins, losses: td.losses,
        log: [{ day: formedDay, text: `Formed by ${members.map((m) => m!.name).join(' & ')}.` }],
      };
    }
    if (skipped.length) warnings.push(`Teams left out (a member or the promotion wasn't found, or a member works elsewhere): ${skipped.join(', ')}.`);
  }

  const player = db.playerPromotion ? promoByRef.get(db.playerPromotion.toLowerCase()) : Object.values(world.promotions)[0];
  if (!player) return { errors: [`playerPromotion "${db.playerPromotion}" not found`], warnings };
  world.playerPromotionId = player.id;
  player.aiControlled = false;
  world.settings = { matchStyle: player.matchStyle ?? 'workrate', stylesVersion: 2 };
  world.rngState = rng.state;
  return { world, errors: [], warnings };
}

export function exportWorld(world: World): string {
  return JSON.stringify(world);
}
