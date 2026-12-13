// Total Extreme Wrestling databases (.mdb) -> this game's database format.
//
// The caller reads the .mdb (with mdb-reader) and hands over a table getter, so the engine
// has no file-format dependency. The player picks which companies come across and which one
// they run; everyone else who still wrestles becomes a free agent.

type Row = Record<string, unknown>;
export type TewTables = (name: string) => Row[];

export interface TewCompany {
  uid: number;
  abbr: string;
  name: string;
  prestige: number;
  region: string;
  active: boolean;
  /** Wrestlers under contract. */
  roster: number;
  womenOnly: boolean;
}

export interface TewOptions {
  /** Company UIDs to bring across. */
  companies: number[];
  /** The one the player runs. */
  player: number;
}

const REGIONS = ['usa', 'canada', 'mexico', 'latam', 'uk', 'europe', 'japan', 'oceania'] as const;
type Region = (typeof REGIONS)[number];
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);
const yes = (v: unknown) => v === true || v === 1 || v === '1';
const str = (v: unknown) => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));

/** TEW's 57 areas -> this game's regions (India and Saudi Arabia have none). */
export function tewAreaRegion(area: number): Region | undefined {
  if (area === 10) return 'latam'; // Puerto Rico
  if (area <= 0) return undefined;
  if (area <= 11) return 'usa';
  if (area <= 18) return 'canada';
  if (area <= 24) return 'mexico';
  if (area <= 30) return 'uk';
  if (area <= 38) return 'japan';
  if (area <= 46) return 'europe';
  if (area <= 53) return 'oceania';
  return undefined;
}

const NATIONALITY: Record<number, Region> = {
  1: 'usa', 2: 'japan', 3: 'canada', 4: 'mexico', 5: 'uk', 6: 'uk', 7: 'uk', 8: 'uk', 10: 'oceania', 11: 'oceania', 17: 'latam', 19: 'europe', 22: 'europe',
};
const STYLE: Record<number, string> = {
  1: 'allrounder', 2: 'entertainer', 3: 'entertainer', 4: 'powerhouse', 5: 'allrounder', 7: 'brawler', 8: 'hardcore', 10: 'highflyer',
  11: 'highflyer', 12: 'technician', 13: 'allrounder', 14: 'technician', 16: 'technician', 17: 'technician',
};

/** A date, or undefined for TEW's "no date" placeholders. Accepts Date objects or mm/dd/yy text. */
function toDate(v: unknown): Date | undefined {
  if (v instanceof Date) return Number.isNaN(v.getTime()) || v.getUTCFullYear() < 1800 ? undefined : v;
  const s = str(v);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
  if (!m || m[2] === '00') return undefined;
  let y = Number(m[3]);
  if (y < 100) y += y > 30 ? 1900 : 2000;
  return new Date(Date.UTC(y, Number(m[1]) - 1, Number(m[2])));
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addMonths = (d: Date, n: number) => {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), Math.min(d.getUTCDate(), last)));
};
/** Week of the month for a date: 1-4, or -1 for the last one. */
const weekOfMonth = (d: Date) => (new Date(d.getTime() + 7 * 86400000).getUTCMonth() !== d.getUTCMonth() ? -1 : Math.floor((d.getUTCDate() - 1) / 7) + 1);
const weekdayName = (d: Date) => DAYS[(d.getUTCDay() + 6) % 7];

function popularity(row: Row | undefined): Record<Region, number> {
  const by: Partial<Record<Region, number[]>> = {};
  for (let i = 1; i <= 57; i++) {
    const r = tewAreaRegion(i);
    if (r) (by[r] ??= []).push(num(row?.[`Over${i}`]));
  }
  const avg = (r: Region) => (by[r]?.length ? by[r]!.reduce((a, b) => a + b, 0) / by[r]!.length : 0);
  const out = {} as Record<Region, number>;
  for (const r of REGIONS) out[r] = clamp(avg(r));
  out.latam = Math.max(out.latam, clamp(out.mexico * 0.6));
  return out;
}

/** The crowd a company plays to, from the name of its product. */
function matchStyleOf(product: string, home: Region | undefined): string {
  const p = product.toLowerCase();
  if (/entertain|russo|cross the line/.test(p)) return /resu|ddt/.test(p) ? 'comedy' : 'entertainment';
  if (/comedy|ddt/.test(p)) return 'comedy';
  if (/deathmatch|hardcore|outlaw|junkyard|ultraviolent/.test(p)) return 'hardcore';
  if (/lucharesu|dragon ?gate|spot/.test(p)) return 'spotfest';
  if (/lucha/.test(p)) return 'lucha';
  if (/strong style|puro|king's road|shoot|uwf/.test(p)) return 'strong_style';
  if (/traditional|old school|classic/.test(p)) return 'old_school';
  if (/honor|technical|catch/.test(p)) return 'technical';
  if (home === 'mexico' || home === 'latam') return 'lucha';
  if (home === 'japan') return 'strong_style';
  return 'workrate';
}

/** Size from prestige, money and ticket prices on this game's scale. */
function business(prestige: number): { size: string; money: number; ticketPrice: number } {
  const lerp = (a: number, b: number, t: number) => Math.round((a + (b - a) * Math.max(0, Math.min(1, t))) / 10000) * 10000;
  if (prestige >= 95) return { size: 'global', money: 70_000_000, ticketPrice: 70 };
  if (prestige >= 55) return { size: 'national', money: lerp(3_000_000, 15_000_000, (prestige - 55) / 35), ticketPrice: 45 };
  if (prestige >= 30) return { size: 'regional', money: lerp(400_000, 1_000_000, (prestige - 30) / 25), ticketPrice: 28 };
  return { size: 'local', money: lerp(60_000, 150_000, prestige / 30), ticketPrice: 18 };
}

/** The companies in a TEW database, biggest first. */
export function tewCompanies(get: TewTables): TewCompany[] {
  const style = new Map(get('tblFedStyle').map((s) => [num(s.FedUID), s]));
  const roster = new Map<number, number>();
  for (const c of get('tblContract')) roster.set(num(c.FedUID), (roster.get(num(c.FedUID)) ?? 0) + 1);
  return get('tblFed')
    .map((f) => ({
      uid: num(f.UID), abbr: str(f.Initials) || str(f.Name), name: str(f.Name), prestige: num(f.Prestige),
      region: tewAreaRegion(num(f.Based_In)) ?? 'other', active: yes(f.Trading), roster: roster.get(num(f.UID)) ?? 0,
      womenOnly: [7, 8].includes(num(style.get(num(f.UID))?.CompanyGender)),
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || b.prestige - a.prestige);
}

/** The start date of a TEW database: the first Monday of its start month. */
function startDate(get: TewTables): Date {
  const info = get('tblInfo')[0] ?? {};
  const y = num(info.StartYear, 2026);
  const m = num(info.StartMonth, 1) - 1;
  const d = new Date(Date.UTC(y, m, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

export interface TewResult {
  db: Record<string, unknown>;
  summary: { signed: number; freeAgents: number; titles: number; teams: number; stables: number; networks: number };
}

/** Convert a TEW database: the chosen companies, their rosters, titles, shows and TV, and every other wrestler as a free agent. */
export function tewToDatabase(get: TewTables, opts: TewOptions): TewResult {
  const START = startDate(get);
  const fedRows = new Map(get('tblFed').map((f) => [num(f.UID), f]));
  const ours = new Map([...new Set(opts.companies)].filter((u) => fedRows.has(u)).map((u) => [u, fedRows.get(u)!]));
  if (!ours.size) throw new Error('Pick at least one company.');
  const styles = new Map(get('tblFedStyle').map((s) => [num(s.FedUID), s]));
  const fedOver = new Map(get('tblFedOver').map((o) => [num(o.FedUID), o]));
  const pidOf = (uid: number) => `tew_${uid}`;
  const prestigeOf = (uid: number) => num(ours.get(uid)?.Prestige);

  const belts = get('tblBelt').filter((b) => yes(b.Active) && ours.has(num(b.Fed)) && !yes(b.AnnualTitle));
  // Champions go to the company whose title they hold (the most prestigious, if several).
  const champFed = new Map<number, [number, number]>();
  for (const b of belts) for (const k of ['Holder1', 'Holder2', 'Holder3']) {
    const h = num(b[k]);
    if (h && (!champFed.has(h) || num(b.Prestige) > champFed.get(h)![1])) champFed.set(h, [num(b.Fed), num(b.Prestige)]);
  }

  const skills = new Map(get('tblWorkerSkill').map((s) => [num(s.WorkerUID), s]));
  const over = new Map(get('tblWorkerOver').map((o) => [num(o.WorkerUID), o]));
  const contracts = new Map<number, Row[]>();
  for (const c of get('tblContract')) {
    const w = num(c.WorkerUID);
    if (!contracts.has(w)) contracts.set(w, []);
    contracts.get(w)!.push(c);
  }

  // ---- wrestlers ----
  const wrestlers: Row[] = [];
  const idOf = new Map<number, string>();
  const fedOf = new Map<string, string>();
  for (const w of get('tblWorker')) {
    const uid = num(w.UID);
    if (!yes(w.Active) || yes(w.Dead) || yes(w.Retired) || yes(w.NonWrestler)) continue;
    if (!yes(w.Position_Wrestler) && !yes(w.Position_Occasional)) continue;
    const s = skills.get(uid);
    if (!s) continue;
    const champ = champFed.get(uid)?.[0];
    const mine = (contracts.get(uid) ?? []).filter((c) => ours.has(num(c.FedUID)))
      .sort((a, b) => Number(num(a.FedUID) !== champ) - Number(num(b.FedUID) !== champ) || prestigeOf(num(b.FedUID)) - prestigeOf(num(a.FedUID)));
    const c = mine[0];
    const female = num(w.CompetesAgainst) === 3 || (num(w.CompetesAgainst) !== 2 && [5, 6, 7].includes(num(w.Gender)));
    const nat = NATIONALITY[num(w.Nationality)] ?? tewAreaRegion(num(w.Based_In));
    const id = `tew${uid}`;
    const x: Row = { id, name: (c && str(c.Name)) || str(w.Name), gender: female ? 'female' : 'male' };
    const bd = toDate(w.Birthday);
    if (bd) x.birthDate = iso(bd);
    if (nat) x.nationality = nat;
    if (STYLE[num(w.Style)]) x.style = STYLE[num(w.Style)];
    if (c) {
      const pid = pidOf(num(c.FedUID));
      x.alignment = yes(c.Face) ? 'face' : 'heel';
      x.promotion = pid;
      const began = toDate(c.ContractBeganDate) ?? START;
      const months = num(c.Daysleft);
      x.contract = {
        type: yes(c.WrittenContract) ? 'written' : 'per_appearance',
        start: iso(began < START ? began : START),
        ends: iso(addMonths(START, months > 0 ? months : 12)),
        exclusive: yes(c.ExclusiveContract),
      };
      // Non-exclusive workers can hold deals with several promotions at once.
      if (!yes(c.ExclusiveContract)) {
        const extra = mine.slice(1).filter((o) => !yes(o.ExclusiveContract));
        if (extra.length) x.sideDeals = extra.map((o) => ({ promotion: pidOf(num(o.FedUID)), type: yes(o.WrittenContract) ? 'written' : 'per_appearance', ends: iso(addMonths(START, num(o.Daysleft) > 0 ? num(o.Daysleft) : 12)) }));
      }
      fedOf.set(id, pid);
    }
    x.popularity = popularity(over.get(uid));
    x.attrs = {
      technical: clamp(num(s.Technical)), brawling: clamp(num(s.Brawl)), aerial: clamp(num(s.Air)), psychology: clamp(num(s.Psych)),
      selling: clamp(num(s.Sell)), safety: clamp(num(s.Safety)), stamina: clamp(num(s.Stamina)), strength: clamp(num(s.Power)),
      agility: clamp(num(s.Athletic)), toughness: clamp(num(s.Tough)), charisma: clamp(num(s.Charisma)), mic: clamp(num(s.Mic)),
      acting: clamp(num(s.Act)), starQuality: clamp(num(s.Star)),
    };
    x.hidden = { consistency: clamp(num(s.Consistency)), injuryProneness: clamp(100 - num(s.Injury, 50)) };
    wrestlers.push(x);
    idOf.set(uid, id);
  }

  // ---- networks ----
  const broadcasters = new Map(get('tblBroadcaster').map((b) => [num(b.UID), b]));
  const slots = get('tblBroadcasterSlot');
  const networks = new Map<string, Row>();
  const networkFor = (b: Row) => {
    const id = `tewnet${num(b.UID)}`;
    if (!networks.has(id)) {
      const by: Partial<Record<Region, number[]>> = {};
      for (let i = 1; i <= 57; i++) {
        const r = tewAreaRegion(i);
        if (r) (by[r] ??= []).push(num(b[`Shown${i}`]));
      }
      const reach: Record<string, number> = {};
      for (const [r, v] of Object.entries(by)) {
        const total = v!.reduce((a, n) => a + n, 0);
        if (total) reach[r] = Math.min(95, Math.round((total / v!.length) * 18));
      }
      const t = num(b.BroadcastType);
      networks.set(id, {
        id, name: str(b.Name), type: [9, 10, 12].includes(t) ? 'streaming' : t === 2 ? 'broadcast' : 'cable',
        reach, prestige: clamp(20 + num(b.BroadcasterSize, 1) * 11),
      });
    }
    return id;
  };
  const bestFor = (list: Row[], area: number) =>
    list.sort((a, b) => num(b[`Shown${area}`]) - num(a[`Shown${area}`]) || num(b.BroadcasterSize) - num(a.BroadcasterSize))[0];

  // ---- promotions and shows ----
  const tv = get('tblTV');
  const cards = get('tblCard');
  const promotions: Row[] = [];
  for (const [uid, f] of [...ours].sort((a, b) => num(b[1].Prestige) - num(a[1].Prestige))) {
    const pid = pidOf(uid);
    const abbr = (str(f.Initials) || str(f.Name)).slice(0, 8);
    const home = tewAreaRegion(num(f.Based_In)) ?? 'usa';
    const prestige = clamp(num(f.Prestige));
    const biz = business(prestige);
    const st = styles.get(uid);
    const p: Row = {
      id: pid, name: str(f.Name), abbr, size: biz.size, homeRegion: home,
      matchStyle: matchStyleOf(`${str(st?.Style_Name)}`, home),
      popularity: popularity(fedOver.get(uid)), prestige, money: biz.money, ticketPrice: biz.ticketPrice,
    };
    if ([7, 8].includes(num(st?.CompanyGender))) p.womenOnly = true;
    const big = biz.size === 'global' || biz.size === 'national';
    const shows: Row[] = [];
    const tvDeal = (s: Row, b: Row | undefined) => {
      if (!b) return;
      s.network = networkFor(b);
      s.contractStart = iso(addMonths(START, -6));
      s.contractEnds = iso(addMonths(START, 12));
    };
    for (const t of tv) {
      if (num(t.Fed) !== uid || yes(t.Dormant) || yes(t.B_Show)) continue;
      const s: Row = {
        id: `${pid}_tv${num(t.UID)}`, name: str(t.Name), kind: 'weekly_tv', day: DAYS[(num(t.Showday, 1) - 1 + 7) % 7],
        frequency: 'weekly', minutes: Math.max(30, Math.min(360, num(t.Length, 4) * 30)), venue: big ? 'arena' : 'hall',
      };
      const cand = slots.filter((x) => num(x.TVShow) === num(t.UID)).map((x) => broadcasters.get(num(x.BroadcasterUID))).filter((b): b is Row => Boolean(b));
      tvDeal(s, bestFor(cand, num(f.Based_In)));
      shows.push(s);
    }
    if (!shows.length) {
      // A touring company with no weekly TV: a weekly show, streamed where its tours are.
      const cand = slots.filter((x) => num(x.FedUID) === uid && num(x.TVShow) <= 0).map((x) => broadcasters.get(num(x.BroadcasterUID))).filter((b): b is Row => Boolean(b));
      const b = bestFor(cand, num(f.Based_In));
      const s: Row = {
        id: `${pid}_weekly`, name: b ? `${abbr} on ${str(b.Name)}` : `${abbr} Weekly`, kind: 'weekly_tv',
        day: home === 'japan' ? 'saturday' : 'thursday', frequency: 'weekly', minutes: 120, venue: 'hall',
      };
      tvDeal(s, b);
      shows.push(s);
    }
    // Big events: the major cards, at most two a month and twelve a year; the most important is the flagship.
    const events = cards.filter((c) => num(c.Fed) === uid && !yes(c.Dormant) && num(c.ShowIntent) === 1)
      .sort((a, b) => num(b.Importance) - num(a.Importance));
    const perMonth = new Map<number, number>();
    const picked: { c: Row; d: Date; month: number }[] = [];
    for (const c of events) {
      const d = toDate(c.NextEventDate);
      const month = num(c.EventLockMonth) || (d ? d.getUTCMonth() + 1 : 0);
      if (!d || !month || (perMonth.get(month) ?? 0) >= 2 || picked.length >= 12) continue;
      perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
      picked.push({ c, d, month });
    }
    const topImportance = Math.max(0, ...picked.map((x) => num(x.c.Importance)));
    for (const { c, d, month } of picked.sort((a, b) => a.month - b.month)) {
      const imp = num(c.Importance);
      shows.push({
        id: `${pid}_ev${num(c.UID)}`, name: str(c.Name), kind: 'special', day: weekdayName(d), frequency: 'yearly', month,
        weekOfMonth: weekOfMonth(d), minutes: Math.max(60, Math.min(360, num(c.Length, 6) * 30)),
        venue: big ? (imp >= 90 ? 'stadium' : imp >= 50 ? 'big_arena' : 'arena') : imp >= 70 ? 'arena' : 'hall',
        ...(imp === topImportance && picked.length ? { flagship: true } : {}),
      });
    }
    p.shows = shows;
    // Signing policy from the deals it has: nearly all exclusive, nearly none, or a mix.
    const deals = get('tblContract').filter((c) => num(c.FedUID) === uid);
    if (deals.length >= 5) {
      const share = deals.filter((c) => yes(c.ExclusiveContract)).length / deals.length;
      p.contractPolicy = share >= 0.9 ? 'exclusive' : share <= 0.1 ? 'open' : 'mixed';
    }
    promotions.push(p);
  }
  const promoById = new Map(promotions.map((p) => [p.id as string, p]));

  // ---- titles ----
  const multi = (b: Row) => num(b.Holder2) > 0 || /tag|trios|6-man/i.test(str(b.Name));
  const topWomen = new Map<number, Row>();
  for (const b of belts) {
    if (num(b.BeltGender) !== 2 || multi(b)) continue;
    const cur = topWomen.get(num(b.Fed));
    if (!cur || num(b.Prestige) > num(cur.Prestige)) topWomen.set(num(b.Fed), b);
  }
  let titles = 0;
  for (const b of belts) {
    const p = promoById.get(pidOf(num(b.Fed)))!;
    const low = str(b.Name).toLowerCase();
    let gender = num(b.BeltGender) === 1 ? 'male' : num(b.BeltGender) === 2 ? 'female' : 'any';
    if (p.womenOnly) gender = 'female';
    const div = num(b.Holder3) > 0 || /trios|6-man/.test(low) ? 'trios'
      : multi(b) ? 'tag'
      : gender === 'female' ? (topWomen.get(num(b.Fed)) === b ? 'women' : 'secondary')
      : num(b.Function) === 3 ? 'cruiser'
      : num(b.BeltLevel) === 1 ? 'world' : 'secondary';
    const name = /championship|title|cup|trophy|belt/.test(low) ? str(b.Name) : `${str(b.Name)} Championship`;
    const t: Row = { id: `tewbelt${num(b.UID)}`, name, division: div, prestige: clamp(num(b.Prestige)), gender };
    const holders = ['Holder1', 'Holder2', 'Holder3'].map((k) => num(b[k])).filter((h) => h > 0);
    const ok = holders.map((h) => idOf.get(h)).filter((h): h is string => Boolean(h) && fedOf.get(h!) === p.id);
    if (holders.length && ok.length === holders.length) {
      t.holder = ok.length === 1 ? ok[0] : ok;
      const won = toDate(b.BeltCaptured);
      if (won && won <= START) t.since = iso(won);
    }
    ((p.titles ??= []) as Row[]).push(t);
    titles++;
  }
  for (const p of promotions) (p.titles as Row[] | undefined)?.sort((a, b) => num(b.prestige) - num(a.prestige));

  // ---- teams and stables ----
  const pairs = new Map<string, Row>();
  for (const t of get('tblTeam')) {
    const a = idOf.get(num(t.Worker1));
    const b = idOf.get(num(t.Worker2));
    if (!a || !b || !fedOf.get(a) || fedOf.get(a) !== fedOf.get(b)) continue;
    if (num(t.Fed) && !ours.has(num(t.Fed))) continue;
    const formed = toDate(t.Formed);
    const team: Row = {
      id: `tewteam${num(t.UID)}`, name: str(t.Name), promotion: fedOf.get(a), kind: 'tag', members: [a, b],
      chemistry: clamp(num(t.Experience, 50) * 0.8 + 10), ...(formed && formed <= START ? { formed: iso(formed) } : {}),
    };
    const key = [a, b].sort().join('|');
    const cur = pairs.get(key);
    if (!cur || str(team.formed || '9') < str(cur.formed || '9')) pairs.set(key, team);
  }
  const teams: Row[] = [...pairs.values()];
  let stables = 0;
  for (const s of get('tblStable')) {
    if (!yes(s.Active) || !ours.has(num(s.Fed))) continue;
    const pid = pidOf(num(s.Fed));
    const members = Array.from({ length: 18 }, (_, i) => idOf.get(num(s[`Member${i + 1}`]))).filter((m): m is string => Boolean(m) && fedOf.get(m!) === pid);
    if (members.length < 3) continue;
    const lead = idOf.get(num(s.FocalPoint));
    const formed = toDate(s.Formed);
    teams.push({
      id: `tewstable${num(s.UID)}`, name: str(s.Name), promotion: pid, kind: 'stable', members, chemistry: 60,
      ...(lead && members.includes(lead) ? { leader: lead } : {}), ...(formed && formed <= START ? { formed: iso(formed) } : {}),
    });
    stables++;
  }

  const info = get('tblInfo')[0] ?? {};
  const signed = wrestlers.filter((w) => w.promotion).length;
  return {
    db: {
      name: str(info.Title) || 'TEW database',
      startDate: iso(START),
      playerPromotion: pidOf(ours.has(opts.player) ? opts.player : [...ours.keys()][0]),
      includeDefaultNetworks: false,
      fillRosters: false,
      generateFreeAgents: 0,
      networks: [...networks.values()],
      promotions,
      wrestlers,
      teams,
    },
    summary: { signed, freeAgents: wrestlers.length - signed, titles, teams: teams.length - stables, stables, networks: networks.size },
  };
}
