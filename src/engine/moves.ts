import type { Attributes, HowItEnds, MatchSegment, MoveSet, ScheduledEvent, World, Wrestler } from './types';
import { formatOf, ruleOf } from './matchrules';
import { popularityIn } from './ratings/wrestler';
import { hashString } from './rng';
import { clamp, round1 } from './util';

/**
 * Finishers and signature moves. A finisher is worth what the crowd believes in it: every
 * match it ends makes them believe a little more, and every kick-out spends some of that.
 * A kick-out of a move nobody survives is one of the loudest moments there is, once.
 */

export type MoveKind = 'slam' | 'strike' | 'aerial' | 'hold';
export interface MoveDef {
  label: string;
  kind: MoveKind;
  /** The two skills it leans on. */
  needs: [keyof Attributes, keyof Attributes];
  /** Words its custom names end in. */
  nouns: string[];
}

export const MOVES: Record<string, MoveDef> = {
  powerbomb: { label: 'Powerbomb', kind: 'slam', needs: ['strength', 'brawling'], nouns: ['Bomb', 'Drop'] },
  sitout_powerbomb: { label: 'Sit-out powerbomb', kind: 'slam', needs: ['strength', 'agility'], nouns: ['Bomb', 'Driver'] },
  chokeslam: { label: 'Chokeslam', kind: 'slam', needs: ['strength', 'starQuality'], nouns: ['Slam', 'Drop'] },
  piledriver: { label: 'Piledriver', kind: 'slam', needs: ['strength', 'technical'], nouns: ['Driver', 'Spike'] },
  brainbuster: { label: 'Brainbuster', kind: 'slam', needs: ['strength', 'technical'], nouns: ['Buster', 'Drop'] },
  valley_driver: { label: 'Fireman\'s carry driver', kind: 'slam', needs: ['strength', 'brawling'], nouns: ['Driver', 'Valley'] },
  ddt: { label: 'DDT', kind: 'slam', needs: ['psychology', 'brawling'], nouns: ['DDT', 'Spike'] },
  tornado_ddt: { label: 'Tornado DDT', kind: 'slam', needs: ['agility', 'technical'], nouns: ['Twister', 'DDT'] },
  cutter: { label: 'Cutter', kind: 'slam', needs: ['agility', 'charisma'], nouns: ['Cutter', 'Snap'] },
  facebuster: { label: 'Facebuster', kind: 'slam', needs: ['strength', 'charisma'], nouns: ['Plant', 'Buster'] },
  neckbreaker: { label: 'Swinging neckbreaker', kind: 'slam', needs: ['technical', 'psychology'], nouns: ['Breaker', 'Swing'] },
  german: { label: 'German suplex', kind: 'slam', needs: ['technical', 'strength'], nouns: ['Suplex', 'Bridge'] },
  dragon: { label: 'Dragon suplex', kind: 'slam', needs: ['technical', 'agility'], nouns: ['Suplex', 'Bridge'] },
  spinebuster: { label: 'Spinebuster', kind: 'slam', needs: ['strength', 'psychology'], nouns: ['Buster', 'Slam'] },
  powerslam: { label: 'Powerslam', kind: 'slam', needs: ['strength', 'stamina'], nouns: ['Slam', 'Crash'] },
  superkick: { label: 'Superkick', kind: 'strike', needs: ['agility', 'charisma'], nouns: ['Kick', 'Shot'] },
  lariat: { label: 'Lariat', kind: 'strike', needs: ['strength', 'brawling'], nouns: ['Lariat', 'Hammer'] },
  spear: { label: 'Spear', kind: 'strike', needs: ['strength', 'agility'], nouns: ['Spear', 'Charge'] },
  running_knee: { label: 'Running knee', kind: 'strike', needs: ['brawling', 'agility'], nouns: ['Knee', 'Strike'] },
  roundhouse: { label: 'Roundhouse kick', kind: 'strike', needs: ['agility', 'brawling'], nouns: ['Kick', 'Blow'] },
  back_fist: { label: 'Spinning back fist', kind: 'strike', needs: ['brawling', 'agility'], nouns: ['Fist', 'Strike'] },
  forearm: { label: 'Rolling elbow', kind: 'strike', needs: ['brawling', 'technical'], nouns: ['Elbow', 'Strike'] },
  big_boot: { label: 'Big boot', kind: 'strike', needs: ['strength', 'toughness'], nouns: ['Boot', 'Stomp'] },
  curb: { label: 'Running stomp', kind: 'strike', needs: ['agility', 'psychology'], nouns: ['Stomp', 'Blow'] },
  headbutt: { label: 'Headbutt', kind: 'strike', needs: ['toughness', 'brawling'], nouns: ['Headbutt', 'Hammer'] },
  frog_splash: { label: 'Frog splash', kind: 'aerial', needs: ['aerial', 'charisma'], nouns: ['Splash', 'Press'] },
  moonsault: { label: 'Moonsault', kind: 'aerial', needs: ['aerial', 'agility'], nouns: ['Moonsault', 'Flight'] },
  shooting_star: { label: 'Shooting star press', kind: 'aerial', needs: ['aerial', 'agility'], nouns: ['Star', 'Press'] },
  splash_450: { label: '450 splash', kind: 'aerial', needs: ['aerial', 'agility'], nouns: ['Splash', 'Spin'] },
  senton: { label: 'Diving senton', kind: 'aerial', needs: ['aerial', 'toughness'], nouns: ['Senton', 'Crash'] },
  diving_elbow: { label: 'Diving elbow drop', kind: 'aerial', needs: ['aerial', 'charisma'], nouns: ['Elbow', 'Drop'] },
  springboard_cutter: { label: 'Springboard cutter', kind: 'aerial', needs: ['aerial', 'agility'], nouns: ['Cutter', 'Flight'] },
  huracanrana: { label: 'Top-rope huracanrana', kind: 'aerial', needs: ['agility', 'aerial'], nouns: ['Rana', 'Whirl'] },
  armbar: { label: 'Armbar', kind: 'hold', needs: ['technical', 'agility'], nouns: ['Bar', 'Lock'] },
  triangle: { label: 'Triangle choke', kind: 'hold', needs: ['technical', 'agility'], nouns: ['Triangle', 'Choke'] },
  figure_four: { label: 'Figure-four leglock', kind: 'hold', needs: ['technical', 'psychology'], nouns: ['Leglock', 'Knot'] },
  ankle_lock: { label: 'Ankle lock', kind: 'hold', needs: ['technical', 'strength'], nouns: ['Lock', 'Trap'] },
  sharpshooter: { label: 'Leg-trap Boston crab', kind: 'hold', needs: ['technical', 'strength'], nouns: ['Crab', 'Deathlock'] },
  crossface: { label: 'Crossface', kind: 'hold', needs: ['technical', 'toughness'], nouns: ['Crossface', 'Clutch'] },
  sleeper: { label: 'Rear choke', kind: 'hold', needs: ['psychology', 'strength'], nouns: ['Choke', 'Clutch'] },
  camel_clutch: { label: 'Camel clutch', kind: 'hold', needs: ['strength', 'psychology'], nouns: ['Clutch', 'Stretch'] },
  cobra: { label: 'Cobra twist', kind: 'hold', needs: ['technical', 'psychology'], nouns: ['Twist', 'Coil'] },
  bearhug: { label: 'Bear hug', kind: 'hold', needs: ['strength', 'toughness'], nouns: ['Squeeze', 'Vise'] },
};
export const MOVE_ORDER = Object.keys(MOVES);
export const MOVE_KIND_LABEL: Record<MoveKind, string> = { slam: 'Slams and drivers', strike: 'Strikes', aerial: 'From the top', hold: 'Submissions' };

/** Names that say nothing about who does it, by what kind of move it is. */
const NAMES: Record<MoveKind, string[]> = {
  slam: ['Closing Time', 'Dead End', 'Curtain Drop', 'Ground Zero', 'Demolition Order', 'Gravity Check', 'Last Floor', 'Paid in Full', 'The Long Way Down', 'Final Notice', 'Basement Door', 'Sinkhole', 'Trapdoor', 'Wrecking Day', 'Cold Concrete', 'Bad News', 'Landslide', 'Total Loss', 'Heavy Sky'],
  strike: ['Point Blank', 'Last Call', 'Blindside', 'Wake-Up Call', 'Knockout Price', 'Thunderclap', 'Quick Exit', 'Cold Snap', 'Door Slam', 'Hard Reset', 'Static Shock', 'Head Rush', 'Full Stop', 'Red Light', 'Loose Teeth', 'Short Fuse', 'Whiplash', 'Goodnight Kiss', 'Night Shift', 'Hit and Run'],
  aerial: ['Free Fall', 'Skyline', 'Cloud Break', 'Comet Tail', 'High Tide', 'Falling Star', 'No Parachute', 'Blue Yonder', 'Last Flight', 'Meteor Season', 'Downdraft', 'Landing Gear', 'Cliff Edge', 'Final Descent', 'Open Sky', 'Loose Kite', 'Thin Air', 'Night Flight', 'Vertigo', 'Bird of Prey'],
  hold: ['Deadlock', 'Slow Fade', 'Vise Grip', 'Dead Bolt', 'Undertow', 'Quicksand', 'Life Sentence', 'The Long Night', 'Padlock', 'Say Uncle', 'Time Out', 'Silent Treatment', 'Handcuffs', 'Closed Case', 'Breathless', 'Dead Weight', 'Old Iron', 'House Arrest', 'The Squeeze', 'Checkmate'],
};

/** Goes in front of the kind of move: "Crimson Driver", "Midnight Splash". */
const COLOURS = ['Crimson', 'Midnight', 'Iron', 'Savage', 'Electric', 'Broken', 'Hollow', 'Northern', 'Southern', 'Burning', 'Frozen', 'Silver', 'Velvet', 'Concrete', 'Stolen', 'Final', 'Double', 'Desert', 'Atomic', 'Hangman\'s', 'Devil\'s', 'Sunday', 'Graveyard', 'Harbor', 'Neon',
  'Blackout', 'Copper', 'Thunder', 'Ghost', 'Emerald', 'Royal', 'Reckless', 'Lonesome', 'Crooked', 'Scarlet', 'Winter', 'Bitter', 'Imperial', 'Outlaw', 'Phantom'];

/** Words that don't work in front of a move, titles and plain colours in other languages included. */
const SURNAME_SKIP = new Set(['the', 'el', 'la', 'los', 'las', 'de', 'del', 'dr.', 'mr.', 'jr.', 'jr', 'ii', 'iii', 'negro', 'negra', 'blanco', 'blanca', 'rojo', 'roja', 'azul', 'verde']);

/** The part of a ring name that sounds right in front of "Driver": the nickname, or the last name. */
function nameWord(name: string): string {
  const nick = name.match(/["“]([^"”]+)["”]/)?.[1];
  if (nick) return nick;
  const parts = name.split(/\s+/).filter((p) => !SURNAME_SKIP.has(p.toLowerCase()));
  // "The Venomous Bulldog" wants the adjective, "Colt Holt" the surname.
  return (/^the\s/i.test(name) ? parts[0] : parts[parts.length - 1]) ?? name;
}

/** 0-100: how well a move suits what someone can do. */
export const moveFit = (w: Wrestler, move: string) => { const [a, b] = MOVES[move]?.needs ?? ['strength', 'technical']; return Math.round(w.attrs[a] * 0.6 + w.attrs[b] * 0.4); };

/** The kind of finisher each style leans to. */
const STYLE_KIND: Partial<Record<Wrestler['style'], MoveKind>> = { technician: 'hold', brawler: 'strike', highflyer: 'aerial', powerhouse: 'slam' };

function bestMoves(w: Wrestler, seed: string): string[] {
  // Everybody sells and everybody is tough: those two skills run high, so they count for a little less.
  const plain = (k: string) => MOVES[k].needs.reduce((n, a, i) => n + (a === 'psychology' || a === 'toughness' ? 9 : 0) * (i ? 0.4 : 0.6), 0);
  const score = (k: string) => moveFit(w, k) - plain(k) + (MOVES[k].kind === STYLE_KIND[w.style] ? 9 : 0) + (hashString(`${seed}:${k}`) % 240) / 10;
  return [...MOVE_ORDER].sort((x, y) => score(y) - score(x));
}

function moveName(w: Wrestler, move: string, seed: string): string {
  const def = MOVES[move];
  const h = hashString(`${seed}:name`);
  const roll = h % 100;
  const noun = def.nouns[(h >>> 8) % def.nouns.length];
  if (roll < 32) return NAMES[def.kind][(h >>> 10) % NAMES[def.kind].length];
  if (roll < 64) return `${COLOURS[(h >>> 12) % COLOURS.length]} ${noun}`;
  return `${nameWord(w.name)} ${noun}`;
}

const topPop = (w: Wrestler) => Math.max(0, ...Object.values(w.popularity));
/** How much a crowd will ever believe in a move: a nobody's finisher only goes so far. */
const beliefCap = (w: Wrestler) => 58 + topPop(w) * 0.42;

/** The moves a wrestler would have if nobody ever chose them. Always the same for the same person. */
function defaultMoves(world: World, w: Wrestler): MoveSet {
  const seed = `${world.rosterSeed ?? world.seed}:${w.id}:moves`;
  const [fin, ...rest] = bestMoves(w, seed);
  // A signature that isn't the same kind of thing as the finisher.
  const sig = rest.find((k) => MOVES[k].kind !== MOVES[fin].kind) ?? rest[0];
  const pro = Math.min(12, (w.stats?.wins ?? 0) / 8);
  return {
    finisher: { name: moveName(w, fin, seed), move: fin },
    signature: { name: moveName(w, sig, `${seed}:sig`), move: sig },
    belief: Math.round(clamp(30 + topPop(w) * 0.42 + pro)), wins: 0, kickouts: 0,
  };
}

/** A wrestler's finisher and signature. Doesn't store anything. */
export const movesOf = (world: World, w: Wrestler): MoveSet => w.moves ?? defaultMoves(world, w);
const ownMoves = (world: World, w: Wrestler): MoveSet => (w.moves ??= defaultMoves(world, w));

export function beliefLabel(belief: number): string {
  return belief >= 82 ? 'Nobody gets up from it' : belief >= 66 ? 'It ends matches' : belief >= 50 ? 'The crowd believes in it' : belief >= 35 ? 'People expect a kick-out' : 'Just another move';
}

/** A new finisher starts well below the old one: the crowd has to learn it. */
export const NEW_FINISHER_KEEP = 0.55;

/** Give a wrestler another finisher. Only a rename keeps what the crowd believes. */
export function changeFinisher(world: World, w: Wrestler, name: string, move: string): string {
  const m = ownMoves(world, w);
  const clean = name.trim().slice(0, 40);
  if (!clean) return 'The move needs a name.';
  if (!MOVES[move]) return 'Pick a move.';
  if (move !== m.finisher.move) {
    m.belief = Math.round(m.belief * NEW_FINISHER_KEEP);
    m.wins = 0;
    m.kickouts = 0;
  }
  m.finisher = { name: clean, move };
  return '';
}

/** Rename or swap the signature move. Nothing rides on it but the story. */
export function changeSignature(world: World, w: Wrestler, name: string, move: string): string {
  const clean = name.trim().slice(0, 40);
  if (!clean) return 'The move needs a name.';
  if (!MOVES[move]) return 'Pick a move.';
  ownMoves(world, w).signature = { name: clean, move };
  return '';
}

// ------------------------------------------------------------------ how a match ends

/** Rules where a pin or a tap-out doesn't end it. */
const NO_FALL = new Set(['ladder', 'tlc', 'x_ropes', 'flag', 'king_of_mountain', 'escape_cage', 'bamboo_prison', 'rumble', 'reverse_royal', 'lottery_royal',
  'last_man_standing', 'i_quit', 'tables', 'ambulance', 'stretcher', 'casket', 'buried_alive', 'first_blood', 'strap', 'inferno', 'scaffold']);

export const HOW_ORDER: HowItEnds[] = ['finisher', 'kickout', 'rollup', 'stolen'];
export const HOW_IT_ENDS: Record<HowItEnds, { label: string; blurb: string }> = {
  finisher: { label: 'With the finisher', blurb: 'The move hits, the match is over. The crowd believes in it a little more.' },
  kickout: { label: 'Kick-out first', blurb: 'The loser survives the finisher and it takes more to win. The more people believe in the move, the louder it gets, and the more belief it costs.' },
  rollup: { label: 'Out of nowhere', blurb: 'A quick roll-up. The loser hardly loses anything, the winner gains less, and the feud wants another match.' },
  stolen: { label: 'With their own move', blurb: 'They win with the loser\'s finisher. An insult that heats a feud up. Without a feud it means little.' },
};

/** Whether this match ends with someone's shoulders down or a tap-out, so how it happens can be chosen. */
export function endsInAFall(seg: MatchSegment): boolean {
  return (seg.finish === 'clean' || seg.finish === 'cheating' || seg.finish === 'interference' || seg.finish === 'squash')
    && (seg.winner !== null || Boolean(seg.randomWinner)) && formatOf(seg) !== 'battle_royal' && !NO_FALL.has(ruleOf(seg));
}

/** Who gets the fall and who takes it: the winning side's star, over the least of the losers. */
export function fallOf(world: World, seg: MatchSegment): { by: Wrestler; on: Wrestler } | undefined {
  if (seg.winner === null || !seg.sides[seg.winner]) return undefined;
  const rank = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean).sort((a, b) => topPop(b) - topPop(a));
  const by = rank(seg.sides[seg.winner])[0];
  const losers = rank(seg.sides.filter((_, i) => i !== seg.winner).flat());
  const on = losers[losers.length - 1];
  return by && on ? { by, on } : undefined;
}

/** How it ends, if that applies: the choice made for it, or with the finisher. */
export const howItEnds = (seg: MatchSegment): HowItEnds | undefined => (endsInAFall(seg) ? (seg.finish === 'squash' ? 'finisher' : seg.how ?? 'finisher') : undefined);

export interface HowEffect {
  /** Rating points. */
  bonus: number;
  /** Feud heat. */
  heat: number;
  /** How much of a normal win and a normal loss it counts as. */
  winShare: number;
  lossShare: number;
  /** What it does to the belief in the finisher used. */
  belief: number;
}

const big = (ev: Pick<ScheduledEvent, 'kind' | 'flagship'>, isMain: boolean) => 1 + (ev.kind === 'special' ? 0.2 : 0) + (ev.flagship ? 0.15 : 0) + (isMain ? 0.15 : 0);

/** What the ending adds to the match and to the people in it. Changes nothing. */
export function howEffect(world: World, ev: ScheduledEvent, seg: MatchSegment, isMain: boolean): HowEffect {
  const none: HowEffect = { bonus: 0, heat: 0, winShare: 1, lossShare: 1, belief: 0 };
  const how = howItEnds(seg);
  const fall = fallOf(world, seg);
  if (!how || !fall) return none;
  const { by, on } = fall;
  const m = movesOf(world, by);
  const gap = popularityIn(by, ev.region) - popularityIn(on, ev.region);
  const feud = seg.feudId ? world.feuds[seg.feudId] : undefined;
  const stage = big(ev, isMain);
  switch (how) {
    case 'finisher':
      return { ...none, bonus: round1(((m.belief - 50) / 50) * 1.3), belief: Math.max(0, (beliefCap(by) - m.belief) * 0.07 * (0.5 + moveFit(by, m.finisher.move) / 130) * (seg.finish === 'squash' ? 0.5 : stage)) };
    case 'kickout': {
      // Nobody buys a nobody surviving a star's best shot.
      const buys = gap > 18 ? 0.4 : 1;
      const spent = (gap > 18 ? 15 : 10) * (seg.blowoff || ev.flagship ? 0.6 : 1);
      return { ...none, bonus: round1(Math.max(-0.5, ((m.belief - 35) / 65) * 4 * buys * stage)), lossShare: 0.7, belief: -spent };
    }
    case 'rollup':
      return { ...none, bonus: gap < -6 ? 1.2 : -1, heat: feud ? 3 : 0, winShare: 0.6, lossShare: 0.35 };
    case 'stolen':
      return { ...none, bonus: feud ? round1(0.8 + feud.heat / 60) : -0.8, heat: feud ? 6 : 0, lossShare: 1.25 };
  }
}

/** After the match: the finisher is worth more, or less. */
export function afterFinish(world: World, seg: MatchSegment, e: HowEffect) {
  const how = howItEnds(seg);
  const fall = fallOf(world, seg);
  if (!how || !fall) return;
  if (how === 'rollup') return;
  // Winning with someone else's move is the best advert that move ever had.
  const owner = how === 'stolen' ? fall.on : fall.by;
  const m = ownMoves(world, owner);
  m.belief = round1(clamp(m.belief + (how === 'stolen' ? 1.5 : e.belief), 5, 100));
  if (how !== 'stolen') m.wins++;
  if (how === 'kickout') m.kickouts++;
}

/** The booker's pick for a computer-booked match. */
export function pickHow(world: World, ev: ScheduledEvent, seg: MatchSegment, isMain: boolean, roll: () => number): HowItEnds | undefined {
  if (!endsInAFall(seg) || seg.finish === 'squash' || seg.randomWinner) return undefined;
  const fall = fallOf(world, seg);
  if (!fall) return undefined;
  const belief = movesOf(world, fall.by).belief;
  const gap = popularityIn(fall.by, ev.region) - popularityIn(fall.on, ev.region);
  const feud = seg.feudId ? world.feuds[seg.feudId] : undefined;
  const r = roll();
  if ((isMain || seg.blowoff || seg.titleId) && ev.kind === 'special' && belief >= 48 && gap < 18 && r < 0.5) return 'kickout';
  if (feud && feud.heat >= 50 && !seg.blowoff && r > 0.78) return 'stolen';
  if (seg.finish === 'clean' && gap < 4 && r > 0.55 && r < 0.72 && ev.kind !== 'special') return 'rollup';
  return undefined;
}
