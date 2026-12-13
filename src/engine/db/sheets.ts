import { GIMMICK_KINDS } from '../gimmicks';
// The database as a spreadsheet: one tab per list, one row per item, one column per field.
// Nested groups (attributes, popularity per region, contract) become columns named with a
// dot, e.g. "attrs.mic" or "popularity.usa". Empty cells are left out, so the game
// generates them, exactly as with a JSON file.

import { REGION_IDS } from '../regions';
import { type Cell, type SheetIn, type SheetOut } from './xlsx';

type Kind = 's' | 'n' | 'b' | 'd' | 'list' | 'holder' | 'json';
interface Col { key: string; kind: Kind; values?: string[]; width?: number; note: string }

const REGIONS = REGION_IDS as string[];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const c = (key: string, kind: Kind, note: string, values?: string[], width?: number): Col => ({ key, kind, note, values, width });
const group = (prefix: string, keys: string[], note: string, kind: Kind = 'n'): Col[] => keys.map((k) => c(`${prefix}.${k}`, kind, note));

const ATTRS = ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety', 'stamina', 'strength', 'agility', 'toughness', 'charisma', 'mic', 'acting', 'starQuality'];

const NETWORK_COLS: Col[] = [
  c('id', 's', 'Unique id. Shows refer to networks by this id.'),
  c('name', 's', 'Required.', undefined, 26),
  c('type', 's', 'Kind of network.', ['broadcast', 'cable', 'streaming', 'local', 'ppv']),
  ...group('reach', REGIONS, 'Share of homes reached in that region, 0-100. Empty = none.'),
  c('prestige', 'n', '0-100.'),
];

const PROMOTION_COLS: Col[] = [
  c('id', 's', 'Unique id. Shows, titles, wrestlers and teams can also use the abbreviation.'),
  c('name', 's', 'Required.', undefined, 30),
  c('abbr', 's', 'Required, up to 8 letters.'),
  c('size', 's', 'How big it is.', ['local', 'regional', 'national', 'global']),
  c('homeRegion', 's', 'Where it is based.', REGIONS),
  c('matchStyle', 's', 'What its crowds like.', ['workrate', 'strong_style', 'lucha', 'entertainment', 'comedy', 'hardcore', 'technical', 'old_school', 'spotfest']),
  ...group('popularity', REGIONS, '0-100 in that region.'),
  c('prestige', 'n', '0-100.'),
  c('money', 'n', 'Money in the bank.'),
  c('ticketPrice', 'n', 'Average ticket price.'),
  c('womenOnly', 'b', 'TRUE for a women\'s promotion: only women can sign.'),
  c('contractPolicy', 's', 'Who it signs: exclusive deals only, non-exclusive only (open), or both (mixed). Empty = by size.', ['exclusive', 'mixed', 'open']),
];

const SHOW_COLS: Col[] = [
  c('promotion', 's', 'Required: the promotion id or abbreviation it belongs to.'),
  c('id', 's', 'Unique id.'),
  c('name', 's', 'Required.', undefined, 26),
  c('kind', 's', 'Weekly TV, special or house show.', ['weekly_tv', 'special', 'house_show']),
  c('day', 's', 'Required: night of the week.', DAYS),
  c('frequency', 's', 'How often it runs.', ['weekly', 'monthly', 'yearly']),
  c('month', 'n', 'Yearly shows: month 1-12.'),
  c('weekOfMonth', 'n', 'Monthly shows: 1-4, or -1 for the last of the month.'),
  c('minutes', 'n', 'Length, 30-360.'),
  c('venue', 's', 'Venue size.', ['bar', 'hall', 'arena', 'big_arena', 'stadium']),
  c('flagship', 'b', 'TRUE for the biggest show of the year.'),
  c('network', 's', 'Network id for its TV deal. Empty = no TV.'),
  c('feePerEpisode', 'n', 'What the network pays per episode.'),
  c('contractStart', 'd', 'TV deal start, YYYY-MM-DD.'),
  c('contractEnds', 'd', 'TV deal end, YYYY-MM-DD.'),
];

const TITLE_COLS: Col[] = [
  c('promotion', 's', 'Required: the promotion id or abbreviation it belongs to.'),
  c('id', 's', 'Unique id.'),
  c('name', 's', 'Required.', undefined, 30),
  c('division', 's', 'Division.', ['world', 'secondary', 'tag', 'women', 'cruiser', 'trios']),
  c('gender', 's', 'Who can hold it.', ['male', 'female', 'any']),
  c('holder', 'holder', 'Champion: wrestler id or name. Tag and trios: separate them with ";". Empty = vacant.', undefined, 18),
  c('since', 'd', 'Day the current reign started, YYYY-MM-DD.'),
  c('prestige', 'n', '0-100.'),
  c('retired', 'b', 'TRUE if the title is no longer used.'),
  c('history', 'json', 'The lineage, as written by the game. Leave it as is, or empty it to start fresh.', undefined, 30),
];

const WRESTLER_COLS: Col[] = [
  c('id', 's', 'Unique id. Titles and teams can also use the name.'),
  c('name', 's', 'Required.', undefined, 28),
  c('gender', 's', 'Male or female.', ['male', 'female']),
  c('birthDate', 'd', 'YYYY-MM-DD. Wins over age.'),
  c('age', 'n', 'Instead of a birth date.'),
  c('level', 'n', '0-100: rolls any attribute you leave empty.'),
  c('nationality', 's', 'Home region.', REGIONS),
  c('style', 's', 'Ring style.', ['technician', 'brawler', 'highflyer', 'powerhouse', 'allrounder', 'entertainer', 'hardcore']),
  c('alignment', 's', 'Face, heel or tweener.', ['face', 'heel', 'tweener']),
  c('cardPosition', 's', 'Place on the card.', ['main', 'upper', 'mid', 'lower', 'opener', 'jobber']),
  c('promotion', 's', 'Promotion id or abbreviation. Empty = free agent.'),
  c('contract.type', 's', 'Written deal or paid per appearance.', ['written', 'per_appearance']),
  c('contract.salary', 'n', 'Yearly salary (or per appearance).'),
  c('contract.start', 'd', 'YYYY-MM-DD.'),
  c('contract.ends', 'd', 'YYYY-MM-DD.'),
  c('contract.exclusive', 'b', 'TRUE if they can only work for this promotion.'),
  c('contract.clauses.creative', 'b', 'Creative control: TRUE if they can refuse to lose clean or turn.'),
  c('contract.clauses.dates', 'n', 'Guaranteed appearances every 4 weeks.'),
  c('contract.clauses.ppvBonus', 'n', 'Bonus per special event worked.'),
  c('contract.clauses.buyout', 'n', 'Exit clause: fee to let them go (they can leave on 30 days\' notice).'),
  c('contract.clauses.nameRights', 'b', 'TRUE if the promotion owns the ring name.'),
  c('contract.clauses.noCompete', 'n', 'Weeks they can\'t work for a rival after leaving early.'),
  c('sideDeals', 'list', 'Other promotions they work for on non-exclusive deals, separated with ";". Their main contract becomes non-exclusive.', undefined, 24),
  c('manager', 's', 'Their manager or valet: a wrestler name or id on the same roster.'),
  c('managerOnly', 'b', 'TRUE if they only work as a manager and don\'t wrestle.'),
  c('gimmick', 's', 'The character they play. Empty = the one that suits them best.', GIMMICK_KINDS),
  ...group('popularity', REGIONS, '0-100 in that region.'),
  ...group('attrs', ATTRS, 'Attribute, 0-100.'),
  ...group('hidden', ['potential', 'consistency', 'professionalism', 'ego', 'injuryProneness'], 'Hidden trait, 0-100. Potential is the ceiling they can grow to.'),
  ...group('personality', ['ambition', 'loyalty', 'temperament', 'wildness'], 'Personality, 0-100. Wildness = risk of trouble outside the ring.'),
  c('morale', 'n', '0-100.'),
  c('momentum', 'n', '-100 to 100.'),
  c('photo', 's', 'Link to a picture (https://...) or an embedded data:image picture. Links to other sites do not load on claude.ai. Empty = grey silhouette.', undefined, 30),
];

const TEAM_COLS: Col[] = [
  c('id', 's', 'Unique id.'),
  c('name', 's', 'Required.', undefined, 26),
  c('promotion', 's', 'Required: promotion id or abbreviation.'),
  c('kind', 's', 'Tag team or stable (faction).', ['tag', 'stable']),
  c('members', 'list', 'Required: wrestler names or ids, separated with ";".', undefined, 50),
  c('leader', 's', 'Stables: the leader\'s name or id.', undefined, 22),
  c('chemistry', 'n', '0-100.'),
  c('formed', 'd', 'YYYY-MM-DD.'),
  c('wins', 'n', 'Record so far.'),
  c('losses', 'n', 'Record so far.'),
];

const SETTINGS: Col[] = [
  c('name', 's', 'Name of this database.'),
  c('startDate', 'd', 'First day of the game, YYYY-MM-DD.'),
  c('playerPromotion', 's', 'Promotion id or abbreviation you run by default.'),
  c('extends', 's', 'Write "default" to change the built-in world instead of replacing it: then only the rows you write are changed or added.'),
  c('includeDefaultNetworks', 'b', 'TRUE: keep the built-in TV networks as well as yours.'),
  c('fillRosters', 'b', 'TRUE: add generated wrestlers to thin rosters.'),
  c('generateFreeAgents', 'n', 'How many random free agents to add, 0-1000.'),
];

const TABS: { name: string; key: string; cols: Col[] }[] = [
  { name: 'Wrestlers', key: 'wrestlers', cols: WRESTLER_COLS },
  { name: 'Promotions', key: 'promotions', cols: PROMOTION_COLS },
  { name: 'Shows', key: 'shows', cols: SHOW_COLS },
  { name: 'Titles', key: 'titles', cols: TITLE_COLS },
  { name: 'Teams', key: 'teams', cols: TEAM_COLS },
  { name: 'Networks', key: 'networks', cols: NETWORK_COLS },
];

type Item = Record<string, unknown>;

function get(o: Item, path: string): unknown {
  let v: unknown = o;
  for (const k of path.split('.')) v = v && typeof v === 'object' ? (v as Item)[k] : undefined;
  return v;
}

function set(o: Item, path: string, value: unknown) {
  const keys = path.split('.');
  let t = o;
  for (const k of keys.slice(0, -1)) t = (t[k] ??= {}) as Item;
  t[keys[keys.length - 1]] = value;
}

function toCell(v: unknown, col: Col): Cell {
  if (v === undefined || v === null) return null;
  if (col.kind === 'json') return JSON.stringify(v);
  if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? String((x as Item).promotion ?? JSON.stringify(x)) : x)).join('; ');
  if (typeof v === 'object') return JSON.stringify(v);
  return v as Cell;
}

/** The database (the JSON format) as spreadsheet tabs. */
export function databaseToSheets(db: Item): SheetOut[] {
  const promotions = (db.promotions as Item[]) ?? [];
  const lists: Record<string, Item[]> = {
    wrestlers: (db.wrestlers as Item[]) ?? [],
    promotions,
    shows: promotions.flatMap((p) => ((p.shows as Item[]) ?? []).map((s) => ({ promotion: p.id ?? p.abbr, ...s }))),
    titles: promotions.flatMap((p) => ((p.titles as Item[]) ?? []).map((t) => ({ promotion: p.id ?? p.abbr, ...t }))),
    teams: (db.teams as Item[]) ?? [],
    networks: (db.networks as Item[]) ?? [],
  };
  const tabs: SheetOut[] = TABS.map((t) => ({
    name: t.name,
    header: true,
    rows: [t.cols.map((col) => col.key), ...lists[t.key].map((item) => t.cols.map((col) => {
      const v = get(item, col.key);
      // Popularity given as one number means "this much at home".
      if (col.key.startsWith('popularity.') && typeof item.popularity === 'number') return null;
      return toCell(v, col);
    }))],
    widths: t.cols.map((col) => col.width ?? Math.max(9, Math.min(18, col.key.length + 2))),
    lists: Object.fromEntries(t.cols.map((col, i) => [i, col.values]).filter(([, v]) => v)),
  }));
  const settings: SheetOut = {
    name: 'Settings', header: true, widths: [24, 24, 90],
    rows: [['setting', 'value', 'what it does'], ...SETTINGS.map((col) => [col.key, toCell(db[col.key], col), col.note])],
  };
  return [settings, ...tabs, helpSheet()];
}

function helpSheet(): SheetOut {
  const rows: Cell[][] = [
    ['How to use this spreadsheet'],
    ['Each tab is a list: one row per wrestler, promotion, show, title, team or TV network. The first row names the fields: do not rename it.'],
    ['Only "name" (and a few fields marked Required below) must be filled. Leave any other cell empty and the game makes it up when the database loads.'],
    ['Columns with a dot belong together: "attrs.mic" is the Mic attribute, "popularity.usa" is popularity in the USA. Most numbers go from 0 to 100.'],
    ['Dates are YYYY-MM-DD. Lists (team members, tag champions) are separated with ";".'],
    ['Shows and Titles say which promotion they belong to in their "promotion" column. A promotion with no rows there gets generated shows or titles.'],
    ['Delete a row to take something out. Add a row to add something: give it a new id, or leave the id empty.'],
    ['When you are done: in Google Sheets, File > Download > Microsoft Excel (.xlsx). Load that file from the New game screen, under "Or load a custom database".'],
    [''],
    ['Field', 'Tab', 'What it is', 'Allowed values'],
  ];
  for (const t of [{ name: 'Settings', cols: SETTINGS }, ...TABS]) for (const col of t.cols) rows.push([col.key, t.name, col.note, col.values?.join(', ') ?? '']);
  return { name: 'Help', rows, widths: [22, 12, 90, 60] };
}

const isEmpty = (v: Cell | undefined) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

/** A date cell: text as written, or a spreadsheet date serial. */
function toDate(v: Cell): string | undefined {
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : s;
}

function fromCell(v: Cell, col: Col, where: string, errors: string[]): unknown {
  const s = typeof v === 'string' ? v.trim() : v;
  switch (col.kind) {
    case 'n': {
      const n = typeof s === 'number' ? s : Number(String(s).replace(/[$,\s]/g, ''));
      if (Number.isNaN(n)) { errors.push(`${where}: "${s}" is not a number.`); return undefined; }
      return n;
    }
    case 'b':
      if (typeof s === 'boolean') return s;
      if (/^(true|yes|1|x)$/i.test(String(s))) return true;
      if (/^(false|no|0)$/i.test(String(s))) return false;
      errors.push(`${where}: write TRUE or FALSE.`);
      return undefined;
    case 'd': return toDate(v);
    case 'list': return String(s).split(';').map((x) => x.trim()).filter(Boolean);
    case 'holder': {
      const parts = String(s).split(';').map((x) => x.trim()).filter(Boolean);
      return parts.length > 1 ? parts : parts[0];
    }
    case 'json':
      try { return JSON.parse(String(s)); } catch { errors.push(`${where}: not valid JSON, left out.`); return undefined; }
    default: return typeof s === 'number' ? String(s) : s;
  }
}

function readTab(sheet: SheetIn, cols: Col[], errors: string[]): Item[] {
  const [head = [], ...rows] = sheet.rows;
  const byKey = new Map(cols.map((col) => [col.key.toLowerCase(), col]));
  const map = head.map((h, i) => {
    const col = typeof h === 'string' ? byKey.get(h.trim().toLowerCase()) : undefined;
    if (!col && !isEmpty(h)) errors.push(`${sheet.name}: column "${h}" is not a known field, ignored.`);
    return { i, col };
  }).filter((x): x is { i: number; col: Col } => Boolean(x.col));
  const out: Item[] = [];
  rows.forEach((row, r) => {
    if (!row || row.every(isEmpty)) return;
    const item: Item = {};
    for (const { i, col } of map) {
      if (isEmpty(row[i])) continue;
      const v = fromCell(row[i], col, `${sheet.name} row ${r + 2}, ${col.key}`, errors);
      if (v !== undefined) set(item, col.key, v);
    }
    out.push(item);
  });
  return out;
}

/**
 * Spreadsheet tabs back to the database (the JSON format). Problems that don't stop the
 * load (an unknown column, a cell that isn't a number) come back as warnings.
 */
export function sheetsToDatabase(sheets: SheetIn[]): { db: Item; warnings: string[] } {
  const warnings: string[] = [];
  const tab = (name: string) => sheets.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
  const db: Item = {};
  const st = tab('Settings');
  if (st) {
    for (const row of st.rows.slice(1)) {
      const col = SETTINGS.find((x) => typeof row?.[0] === 'string' && x.key.toLowerCase() === (row[0] as string).trim().toLowerCase());
      if (col && !isEmpty(row[1])) {
        const v = fromCell(row[1], col, `Settings, ${col.key}`, warnings);
        if (v !== undefined) db[col.key] = v;
      }
    }
  }
  const lists: Record<string, Item[] | undefined> = {};
  for (const t of TABS) {
    const s = tab(t.name);
    if (s) lists[t.key] = readTab(s, t.cols, warnings);
  }
  const promotions = lists.promotions ?? [];
  const owner = (x: Item) => {
    const ref = String(x.promotion ?? '').toLowerCase();
    return promotions.find((p) => [p.id, p.abbr, p.name].some((k) => typeof k === 'string' && k.toLowerCase() === ref));
  };
  for (const [key, field] of [['shows', 'shows'], ['titles', 'titles']] as const) {
    for (const x of lists[key] ?? []) {
      const p = owner(x);
      if (!p) { warnings.push(`${key === 'shows' ? 'Shows' : 'Titles'}: "${x.name ?? '?'}" belongs to "${x.promotion ?? ''}", which is not on the Promotions tab. Left out.`); continue; }
      const { promotion: _, ...rest } = x;
      ((p[field] ??= []) as Item[]).push(rest);
    }
  }
  if (lists.promotions) db.promotions = promotions;
  for (const k of ['wrestlers', 'teams', 'networks'] as const) if (lists[k]) db[k] = lists[k];
  return { db, warnings };
}
