import type { MatchFormat, MatchSegment, MatchStake, MatchType, Wrestler } from './types';

/**
 * Match catalogue. A match has a format (who is in it: 1 vs 1, tag teams, a
 * four-way, a handicap...), rules (how it is won: ladder, cage, submission...)
 * and optional stakes (mask, hair, career...). Older saves store the format
 * inside matchType ('tag', 'six_man'...): those keys still mean standard rules.
 */

export interface FormatInfo { label: string; slots: number[]; group: 'Singles' | 'Teams' | 'Multi-way' | 'Handicap' | 'Crowd'; variable?: boolean }

export const FORMATS: Record<MatchFormat, FormatInfo> = {
  one_on_one: { label: 'One on one', slots: [1, 1], group: 'Singles' },
  tag: { label: 'Tag team', slots: [2, 2], group: 'Teams' },
  trios: { label: 'Six-man tag', slots: [3, 3], group: 'Teams' },
  eight_man: { label: 'Eight-man tag', slots: [4, 4], group: 'Teams' },
  ten_man: { label: 'Ten-man tag', slots: [5, 5], group: 'Teams' },
  triple_threat: { label: 'Triple threat', slots: [1, 1, 1], group: 'Multi-way' },
  four_way: { label: 'Four-way', slots: [1, 1, 1, 1], group: 'Multi-way' },
  five_way: { label: 'Five-way', slots: [1, 1, 1, 1, 1], group: 'Multi-way' },
  six_way: { label: 'Six-way', slots: [1, 1, 1, 1, 1, 1], group: 'Multi-way' },
  three_way_tag: { label: 'Three-way tag', slots: [2, 2, 2], group: 'Multi-way' },
  four_way_tag: { label: 'Four-way tag', slots: [2, 2, 2, 2], group: 'Multi-way' },
  handicap_2v1: { label: 'Handicap, 1 vs 2', slots: [1, 2], group: 'Handicap' },
  handicap_3v1: { label: 'Handicap, 1 vs 3', slots: [1, 3], group: 'Handicap' },
  handicap_3v2: { label: 'Handicap, 2 vs 3', slots: [2, 3], group: 'Handicap' },
  battle_royal: { label: 'Battle royal', slots: [1, 1, 1, 1, 1, 1, 1, 1], group: 'Crowd', variable: true },
};

export const FORMAT_ORDER = Object.keys(FORMATS) as MatchFormat[];

/** The format each old combined key stands for. */
const LEGACY_FORMAT: Partial<Record<MatchType, MatchFormat>> = {
  singles: 'one_on_one', tag: 'tag', six_man: 'trios', triple_threat: 'triple_threat', fatal_four_way: 'four_way',
  triple_threat_tag: 'three_way_tag', fatal_four_way_tag: 'four_way_tag', battle_royal: 'battle_royal',
};
/** Standard-rules key for a format, where one exists. */
const STANDARD_KEY: Partial<Record<MatchFormat, MatchType>> = Object.fromEntries(Object.entries(LEGACY_FORMAT).map(([k, v]) => [v, k]));

export type RuleGroup = 'Standard' | 'Rules' | 'Hardcore' | 'Weapons' | 'Cage' | 'Spectacle';
export const RULE_GROUPS: RuleGroup[] = ['Standard', 'Rules', 'Hardcore', 'Weapons', 'Cage', 'Spectacle'];
/** What the match leans on, for crowds that prefer one kind of match over another. */
export type RuleVibe = 'normal' | 'technical' | 'brawl' | 'hardcore' | 'spectacle' | 'gimmick';

type Attr = keyof Wrestler['attrs'];
export interface RuleInfo {
  label: string;
  group: RuleGroup;
  blurb: string;
  /** Formats it can be booked in; the first is the default. */
  formats: MatchFormat[];
  /** The attributes the match leans on, and how much (0-0.4). */
  skill: Attr[];
  weight: number;
  /** Performance bonus for the spectacle (can be negative). */
  riskBonus: number;
  /** Injury risk multiplier. */
  risk: number;
  /** Weapons, blood or cages: not for family-friendly TV. */
  hardcore?: boolean;
  vibe: RuleVibe;
  minutes: number;
  /** Below this it can't be done properly. */
  minMinutes?: number;
}

const SOLO: MatchFormat[] = ['one_on_one', 'triple_threat', 'four_way'];
const ANY: MatchFormat[] = ['one_on_one', 'tag', 'triple_threat', 'four_way', 'trios', 'three_way_tag', 'four_way_tag', 'handicap_2v1', 'handicap_3v1', 'handicap_3v2'];
const MULTI: MatchFormat[] = ['one_on_one', 'triple_threat', 'four_way', 'five_way', 'six_way', 'tag', 'three_way_tag', 'four_way_tag'];

/** Rules beyond the standard match. Standard rules use the old combined keys. */
export const RULES: Record<string, RuleInfo> = {
  standard: { label: 'Standard', group: 'Standard', blurb: 'Pinfall or submission, disqualifications and count-outs apply.', formats: FORMAT_ORDER, skill: [], weight: 0, riskBonus: 0, risk: 1, vibe: 'normal', minutes: 10 },
  // Rules variants
  two_out_of_three: { label: '2 out of 3 falls', group: 'Rules', blurb: 'The first to win two falls wins. Rewards stamina and pacing.', formats: ['one_on_one', 'tag'], skill: ['stamina', 'psychology', 'technical'], weight: 0.3, riskBonus: 1, risk: 1.1, vibe: 'technical', minutes: 20, minMinutes: 12 },
  elimination: { label: 'Elimination', group: 'Rules', blurb: 'Everyone has to be pinned or tapped out; the last one standing wins.', formats: ['triple_threat', 'four_way', 'five_way', 'six_way', 'tag', 'trios', 'eight_man', 'ten_man'], skill: ['stamina', 'psychology'], weight: 0.2, riskBonus: 2, risk: 1.1, vibe: 'normal', minutes: 18, minMinutes: 10 },
  gauntlet: { label: 'Gauntlet', group: 'Rules', blurb: 'One worker faces a line of opponents, one after another.', formats: ['handicap_3v1', 'handicap_2v1'], skill: ['stamina', 'toughness', 'selling'], weight: 0.3, riskBonus: 1, risk: 1.2, vibe: 'normal', minutes: 20, minMinutes: 12 },
  iron_man: { label: 'Iron man', group: 'Rules', blurb: 'Most falls in the time limit wins. Long, demanding, for real workers.', formats: ['one_on_one', 'tag'], skill: ['stamina', 'psychology', 'technical'], weight: 0.35, riskBonus: 0, risk: 1.3, vibe: 'technical', minutes: 30, minMinutes: 20 },
  lumberjack: { label: 'Lumberjack', group: 'Rules', blurb: 'The roster surrounds the ring and throws anyone who leaves back in.', formats: ['one_on_one', 'tag'], skill: ['brawling', 'charisma'], weight: 0.15, riskBonus: 2, risk: 1.1, vibe: 'brawl', minutes: 10 },
  no_dq: { label: 'No disqualification', group: 'Rules', blurb: 'No disqualifications or count-outs. Anything goes in the ring.', formats: ANY, skill: ['brawling', 'toughness'], weight: 0.25, riskBonus: 2, risk: 1.6, hardcore: true, vibe: 'hardcore', minutes: 12 },
  rumble: { label: 'Timed-entry rumble', group: 'Rules', blurb: 'Two start, another enters every couple of minutes, over the top rope to eliminate.', formats: ['battle_royal'], skill: ['charisma', 'stamina', 'brawling'], weight: 0.15, riskBonus: 3, risk: 1, vibe: 'gimmick', minutes: 40, minMinutes: 20 },
  submission: { label: 'Submission', group: 'Rules', blurb: 'Only a tap-out wins. Technicians shine, brawlers struggle.', formats: SOLO, skill: ['technical', 'selling'], weight: 0.3, riskBonus: 0, risk: 1, vibe: 'technical', minutes: 12 },
  team_elimination: { label: 'Team elimination', group: 'Rules', blurb: 'Two teams of four or five; eliminated workers leave until one team is left.', formats: ['eight_man', 'ten_man'], skill: ['stamina', 'psychology', 'charisma'], weight: 0.15, riskBonus: 2, risk: 1.1, vibe: 'normal', minutes: 25, minMinutes: 15 },
  tornado: { label: 'Tornado tag', group: 'Rules', blurb: 'No tags: everyone is legal at once. Fast and chaotic.', formats: ['tag', 'three_way_tag', 'four_way_tag', 'trios'], skill: ['agility', 'brawling'], weight: 0.2, riskBonus: 3, risk: 1.3, vibe: 'spectacle', minutes: 10 },
  // Hardcore
  street_fight: { label: 'Street fight', group: 'Hardcore', blurb: 'Weapons, brawling through the crowd, falls count anywhere.', formats: ANY, skill: ['brawling', 'toughness', 'charisma'], weight: 0.25, riskBonus: 2, risk: 1.6, hardcore: true, vibe: 'hardcore', minutes: 14 },
  extreme_rules: { label: 'Extreme rules', group: 'Hardcore', blurb: 'No holds barred: no disqualifications, weapons allowed, pinfall in the ring.', formats: ANY, skill: ['brawling', 'toughness'], weight: 0.25, riskBonus: 3, risk: 1.7, hardcore: true, vibe: 'hardcore', minutes: 14 },
  falls_count_anywhere: { label: 'Falls count anywhere', group: 'Hardcore', blurb: 'A pin counts anywhere in the building, or outside it.', formats: ANY, skill: ['brawling', 'charisma'], weight: 0.25, riskBonus: 2, risk: 1.5, hardcore: true, vibe: 'hardcore', minutes: 14 },
  backstage_brawl: { label: 'Backstage brawl', group: 'Hardcore', blurb: 'Fought in the corridors, the catering area and the parking lot.', formats: ['one_on_one', 'tag'], skill: ['brawling', 'charisma', 'acting'], weight: 0.3, riskBonus: 2, risk: 1.5, hardcore: true, vibe: 'brawl', minutes: 8 },
  barbed_wire: { label: 'Barbed wire', group: 'Hardcore', blurb: 'Ropes wrapped in barbed wire. Bloody and brutal.', formats: ['one_on_one', 'tag'], skill: ['toughness', 'brawling', 'selling'], weight: 0.35, riskBonus: 4, risk: 2.2, hardcore: true, vibe: 'hardcore', minutes: 14 },
  deathmatch: { label: 'Deathmatch', group: 'Hardcore', blurb: 'Light tubes, thumbtacks and glass. Hardcore crowds love it, everyone else winces.', formats: ['one_on_one', 'tag', 'triple_threat'], skill: ['toughness', 'selling', 'brawling'], weight: 0.4, riskBonus: 5, risk: 2.6, hardcore: true, vibe: 'hardcore', minutes: 14 },
  first_blood: { label: 'First blood', group: 'Hardcore', blurb: 'The first to bleed loses.', formats: ['one_on_one'], skill: ['brawling', 'selling', 'psychology'], weight: 0.3, riskBonus: 2, risk: 1.5, hardcore: true, vibe: 'brawl', minutes: 12 },
  i_quit: { label: '"I quit"', group: 'Hardcore', blurb: 'Only saying "I quit" into the microphone ends it.', formats: ['one_on_one'], skill: ['selling', 'psychology', 'charisma'], weight: 0.3, riskBonus: 2, risk: 1.5, hardcore: true, vibe: 'brawl', minutes: 16, minMinutes: 10 },
  last_man_standing: { label: 'Last man standing', group: 'Hardcore', blurb: 'Win by keeping your opponent down for a ten count.', formats: ['one_on_one', 'triple_threat'], skill: ['toughness', 'selling', 'psychology'], weight: 0.3, riskBonus: 3, risk: 1.7, hardcore: true, vibe: 'brawl', minutes: 18, minMinutes: 10 },
  arena_brawl: { label: 'Whole-arena brawl', group: 'Hardcore', blurb: 'Teams fight all over the venue, with pre-planned set pieces. A big-show spectacle.', formats: ['tag', 'trios', 'eight_man', 'ten_man'], skill: ['brawling', 'charisma', 'acting'], weight: 0.25, riskBonus: 4, risk: 1.6, hardcore: true, vibe: 'spectacle', minutes: 20, minMinutes: 12 },
  // Weapons
  weapons: { label: 'Weapons match', group: 'Weapons', blurb: 'Chairs, kendo sticks or another chosen weapon are legal.', formats: ANY, skill: ['brawling', 'strength'], weight: 0.2, riskBonus: 2, risk: 1.5, hardcore: true, vibe: 'hardcore', minutes: 12 },
  pole: { label: 'Object on a pole', group: 'Weapons', blurb: 'An object hangs on a pole in the corner; whoever grabs it can use it.', formats: ['one_on_one', 'triple_threat', 'four_way'], skill: ['agility', 'brawling'], weight: 0.15, riskBonus: 1, risk: 1.2, vibe: 'gimmick', minutes: 10 },
  king_of_mountain: { label: 'King of the mountain', group: 'Weapons', blurb: 'A reverse ladder match: hang the belt after scoring a pinfall.', formats: ['four_way', 'five_way', 'six_way'], skill: ['aerial', 'agility', 'toughness'], weight: 0.3, riskBonus: 4, risk: 1.7, hardcore: true, vibe: 'spectacle', minutes: 18, minMinutes: 12 },
  ladder: { label: 'Ladder', group: 'Weapons', blurb: 'Climb a ladder and grab what hangs above the ring.', formats: MULTI, skill: ['aerial', 'toughness', 'agility'], weight: 0.3, riskBonus: 4, risk: 1.6, hardcore: true, vibe: 'spectacle', minutes: 16 },
  strap: { label: 'Strap match', group: 'Weapons', blurb: 'Tied together by a leather strap; touch all four corners in a row to win.', formats: ['one_on_one'], skill: ['brawling', 'toughness', 'psychology'], weight: 0.3, riskBonus: 2, risk: 1.4, hardcore: true, vibe: 'brawl', minutes: 14 },
  tables: { label: 'Tables', group: 'Weapons', blurb: 'Put your opponent through a table to win.', formats: ANY, skill: ['brawling', 'strength', 'toughness'], weight: 0.2, riskBonus: 3, risk: 1.5, hardcore: true, vibe: 'hardcore', minutes: 12 },
  tlc: { label: 'Tables, ladders & chairs', group: 'Weapons', blurb: 'A ladder match where tables and chairs are legal too.', formats: MULTI, skill: ['aerial', 'toughness', 'agility'], weight: 0.35, riskBonus: 5, risk: 2, hardcore: true, vibe: 'spectacle', minutes: 18, minMinutes: 12 },
  // Cage
  cage: { label: 'Steel cage', group: 'Cage', blurb: 'Win by pinfall, submission or escaping over the top or through the door.', formats: ['one_on_one', 'tag', 'triple_threat', 'handicap_2v1'], skill: ['brawling', 'psychology'], weight: 0.2, riskBonus: 3, risk: 1.6, hardcore: true, vibe: 'brawl', minutes: 15 },
  cell: { label: 'Roofed cell', group: 'Cage', blurb: 'A roofed cage around the ring and the floor. Weapons legal. Feud enders.', formats: ['one_on_one', 'tag', 'triple_threat'], skill: ['brawling', 'toughness', 'psychology'], weight: 0.35, riskBonus: 5, risk: 2.1, hardcore: true, vibe: 'hardcore', minutes: 20, minMinutes: 12 },
  chamber: { label: 'Elimination pod', group: 'Cage', blurb: 'Six workers, four locked in pods that open one by one. Eliminations until one remains.', formats: ['six_way'], skill: ['toughness', 'stamina', 'agility'], weight: 0.3, riskBonus: 5, risk: 1.9, hardcore: true, vibe: 'spectacle', minutes: 30, minMinutes: 20 },
  war_cage: { label: 'Double-ring war cage', group: 'Cage', blurb: 'Two rings in one cage; one fighter enters at a time until everyone is in.', formats: ['eight_man', 'ten_man', 'trios'], skill: ['brawling', 'toughness', 'stamina'], weight: 0.3, riskBonus: 5, risk: 1.9, hardcore: true, vibe: 'hardcore', minutes: 30, minMinutes: 20 },
  bamboo_prison: { label: 'Bamboo prison', group: 'Cage', blurb: 'Two bamboo cages around the ring; escape both to win.', formats: ['one_on_one'], skill: ['brawling', 'aerial'], weight: 0.2, riskBonus: 1, risk: 1.6, hardcore: true, vibe: 'gimmick', minutes: 20, minMinutes: 14 },
  escape_cage: { label: 'Escape dome', group: 'Cage', blurb: 'A domed cage: climb out through the top to win. Built for flyers.', formats: ['four_way', 'five_way', 'six_way', 'tag'], skill: ['aerial', 'agility'], weight: 0.3, riskBonus: 4, risk: 1.7, hardcore: true, vibe: 'spectacle', minutes: 15 },
  // Spectacle and gimmicks
  ambulance: { label: 'Ambulance match', group: 'Spectacle', blurb: 'Win by loading your opponent into an ambulance and closing the doors.', formats: ['one_on_one', 'tag'], skill: ['brawling', 'selling', 'acting'], weight: 0.25, riskBonus: 2, risk: 1.6, hardcore: true, vibe: 'brawl', minutes: 14 },
  stretcher: { label: 'Stretcher match', group: 'Spectacle', blurb: 'Strap your opponent to a stretcher and wheel them past a line.', formats: ['one_on_one'], skill: ['brawling', 'selling'], weight: 0.25, riskBonus: 2, risk: 1.5, hardcore: true, vibe: 'brawl', minutes: 14 },
  casket: { label: 'Casket match', group: 'Spectacle', blurb: 'Roll your opponent into a casket and close the lid.', formats: ['one_on_one', 'tag', 'handicap_2v1'], skill: ['charisma', 'acting', 'brawling'], weight: 0.25, riskBonus: 2, risk: 1.3, vibe: 'gimmick', minutes: 14 },
  buried_alive: { label: 'Buried alive', group: 'Spectacle', blurb: 'Bury your opponent in a mound of dirt by the stage.', formats: ['one_on_one'], skill: ['charisma', 'acting', 'brawling'], weight: 0.3, riskBonus: 2, risk: 1.4, hardcore: true, vibe: 'gimmick', minutes: 15 },
  inferno: { label: 'Ring of fire', group: 'Spectacle', blurb: 'Flames surround the ring; set your opponent alight to win. A carefully staged spectacle.', formats: ['one_on_one'], skill: ['charisma', 'acting', 'psychology'], weight: 0.3, riskBonus: 3, risk: 1.6, hardcore: true, vibe: 'gimmick', minutes: 12 },
  blindfold: { label: 'Blindfold', group: 'Spectacle', blurb: 'Both work blindfolded, guided by the crowd. Hard to make look good.', formats: ['one_on_one'], skill: ['psychology', 'charisma', 'selling'], weight: 0.35, riskBonus: -3, risk: 1.2, vibe: 'gimmick', minutes: 8 },
  flag: { label: 'Flag match', group: 'Spectacle', blurb: 'Grab your flag from the top of a pole. National pride on the line.', formats: ['one_on_one', 'tag'], skill: ['agility', 'charisma'], weight: 0.15, riskBonus: 1, risk: 1.2, vibe: 'gimmick', minutes: 10 },
  mud_pit: { label: 'Mud pit', group: 'Spectacle', blurb: 'Fought in a pool of mud. Comedy more than wrestling.', formats: ['one_on_one', 'tag'], skill: ['charisma', 'acting'], weight: 0.3, riskBonus: -4, risk: 1, vibe: 'gimmick', minutes: 6 },
  scaffold: { label: 'Scaffold', group: 'Spectacle', blurb: 'Fought on a scaffold high above the ring; knock your opponent off. Very dangerous.', formats: ['one_on_one', 'tag'], skill: ['toughness', 'agility'], weight: 0.25, riskBonus: 3, risk: 2.4, hardcore: true, vibe: 'spectacle', minutes: 10 },
  x_ropes: { label: 'X-ropes', group: 'Spectacle', blurb: 'Cables cross high above the ring; climb and grab the X in the middle.', formats: ['triple_threat', 'four_way', 'five_way', 'six_way', 'tag'], skill: ['aerial', 'agility'], weight: 0.35, riskBonus: 4, risk: 1.7, vibe: 'spectacle', minutes: 12 },
  scramble: { label: 'Scramble', group: 'Spectacle', blurb: 'Five workers, staggered entries; whoever scores the last fall wins.', formats: ['five_way', 'four_way'], skill: ['agility', 'stamina'], weight: 0.2, riskBonus: 3, risk: 1.3, vibe: 'spectacle', minutes: 20, minMinutes: 12 },
  reverse_royal: { label: 'Reverse battle royal', group: 'Spectacle', blurb: 'Everyone starts on the floor and fights their way in; the last ones in the ring face off.', formats: ['battle_royal'], skill: ['brawling', 'charisma'], weight: 0.1, riskBonus: 1, risk: 1, vibe: 'gimmick', minutes: 15 },
  lottery_royal: { label: 'Lottery battle royal', group: 'Spectacle', blurb: 'Entrants draw cards: each suit enters at a different time.', formats: ['battle_royal'], skill: ['charisma', 'brawling'], weight: 0.1, riskBonus: 2, risk: 1, vibe: 'gimmick', minutes: 20 },
  underground: { label: 'Underground fight', group: 'Spectacle', blurb: 'No ropes, a circle of the roster around them, won by knockout or tap-out.', formats: ['one_on_one'], skill: ['brawling', 'technical', 'toughness'], weight: 0.35, riskBonus: 2, risk: 1.5, vibe: 'brawl', minutes: 8 },
  cinematic: { label: 'Cinematic match', group: 'Spectacle', blurb: 'Filmed away from the arena with edits and effects. Lives on character work.', formats: ['one_on_one', 'tag'], skill: ['charisma', 'acting', 'starQuality'], weight: 0.4, riskBonus: 0, risk: 0.7, vibe: 'gimmick', minutes: 12 },
};

export function isRule(k: string): k is MatchType {
  return k in RULES;
}

/** The format of a match, whatever kind of save it came from. */
export function formatOf(seg: Pick<MatchSegment, 'matchType' | 'format' | 'sides'>): MatchFormat {
  if (seg.format) return seg.format;
  const legacy = LEGACY_FORMAT[seg.matchType];
  if (legacy) return legacy;
  const info = RULES[seg.matchType];
  return info?.formats[0] ?? 'one_on_one';
}

/** The rules of a match: 'standard' for the old combined keys. */
export function ruleOf(seg: Pick<MatchSegment, 'matchType'>): MatchType {
  return LEGACY_FORMAT[seg.matchType] ? 'standard' : seg.matchType;
}

export function ruleInfo(seg: Pick<MatchSegment, 'matchType'>): RuleInfo {
  return RULES[ruleOf(seg)] ?? RULES.standard;
}

/** How many wrestlers fit on each side. */
export function slotsOf(seg: Pick<MatchSegment, 'matchType' | 'format' | 'sides'>): number[] {
  const f = FORMATS[formatOf(seg)];
  return f.variable ? seg.sides.map(() => 1) : f.slots;
}

/** The key to store for these rules in this format. */
export function matchKey(rule: MatchType, format: MatchFormat): { matchType: MatchType; format?: MatchFormat } {
  if (rule === 'standard') {
    const k = STANDARD_KEY[format];
    return k ? { matchType: k } : { matchType: 'standard', format };
  }
  const info = RULES[rule];
  return info && info.formats[0] === format && !LEGACY_FORMAT[rule] ? { matchType: rule } : { matchType: rule, format };
}

/** Full name: "Ladder, triple threat", "Six-man tag", "Steel cage". */
export function matchLabel(seg: Pick<MatchSegment, 'matchType' | 'format' | 'sides'>): string {
  const rule = ruleOf(seg);
  const f = formatOf(seg);
  if (rule === 'standard') return f === 'one_on_one' ? 'Singles' : FORMATS[f].label;
  const info = RULES[rule];
  return f === info.formats[0] || (f === 'one_on_one') ? info.label : `${info.label}, ${FORMATS[f].label.toLowerCase()}`;
}

// ---------- Stakes ----------

export interface StakeInfo {
  label: string;
  blurb: string;
  /** Crowd interest it adds before popularity and feud heat. */
  interest: number;
  /** Only one-on-one or two-sided matches can carry it. */
  twoSides: boolean;
}

export const STAKES: Record<MatchStake, StakeInfo> = {
  mask: { label: 'Mask vs mask', blurb: 'Both put their masks on the line. The loser unmasks in the ring, for good.', interest: 9, twoSides: true },
  hair: { label: 'Hair vs hair', blurb: 'The loser has their head shaved in the middle of the ring.', interest: 5, twoSides: true },
  mask_hair: { label: 'Mask vs hair', blurb: 'The masked worker bets the mask, the other bets their hair.', interest: 7, twoSides: true },
  career: { label: 'Career vs career', blurb: 'The loser retires from wrestling right after the match.', interest: 8, twoSides: true },
  loser_leaves: { label: 'Loser leaves town', blurb: 'The loser leaves the company and can\'t come back for six months.', interest: 6, twoSides: true },
  contender: { label: 'No. 1 contender', blurb: 'The winner earns the next shot at a title.', interest: 3, twoSides: false },
  humiliation: { label: 'Loser\'s humiliation', blurb: 'The loser has to bow down and kiss the winner\'s boot in front of everyone.', interest: 3, twoSides: true },
  last_chance: { label: 'Last chance', blurb: 'If the challenger loses, they never get another title shot while this champion holds it.', interest: 3, twoSides: true },
};

export const STAKE_ORDER = Object.keys(STAKES) as MatchStake[];

/** Why these stakes can't be put on this match, if they can't. */
export function stakeProblem(seg: MatchSegment, stake: MatchStake, wrestlers: Record<string, Wrestler>): string | undefined {
  const info = STAKES[stake];
  if (info.twoSides && seg.sides.length !== 2) return 'Only for matches with two sides.';
  if (stake === 'last_chance' && !seg.titleId) return 'Only in a title match.';
  const sideWs = seg.sides.map((s) => s.map((id) => wrestlers[id]).filter(Boolean));
  if (stake === 'mask' && sideWs.some((s) => s.length && s.some((w) => !w.masked))) return 'Everyone has to wear a mask.';
  if (stake === 'mask_hair') {
    const masks = sideWs.map((s) => s.length > 0 && s.every((w) => w.masked));
    if (sideWs.every((s) => s.length) && masks.filter(Boolean).length !== 1) return 'One side has to be masked and the other not.';
  }
  if (stake === 'hair' && sideWs.some((s) => s.some((w) => w.masked))) return 'A masked worker bets the mask, not the hair.';
  return undefined;
}
