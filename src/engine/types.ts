// Core data model. Everything here is plain JSON so a world can be saved,
// exported and imported (custom databases) without transformation.

export type RegionId =
  | 'usa'
  | 'canada'
  | 'mexico'
  | 'latam'
  | 'uk'
  | 'europe'
  | 'japan'
  | 'oceania';

export type Gender = 'male' | 'female';
export type Alignment = 'face' | 'heel' | 'tweener';

/** A heel or face turn booked into a segment. */
export interface TurnPlan {
  wrestlerId: string;
  to: Alignment;
  /** Who they turn on (a partner, a friend); that betrayal starts a feud. */
  betrayId?: string;
}

export interface TurnRecord {
  day: number;
  from: Alignment;
  to: Alignment;
  /** Where it happened; empty for an off-screen change. */
  eventName?: string;
  /** How the fans took it. */
  result: 'hit' | 'ok' | 'flop' | 'quiet';
}
export type Style =
  | 'technician'
  | 'brawler'
  | 'highflyer'
  | 'powerhouse'
  | 'allrounder'
  | 'entertainer'
  | 'hardcore';

/** How a promotion's crowd judges a match. See ratings/styles.ts. */
/** What the workers are told to go out and do. */
export type MatchAim = 'balanced' | 'storytelling' | 'hardcore' | 'slow_burn' | 'high_spots';

export type MatchStyle =
  | 'workrate'
  | 'strong_style'
  | 'lucha'
  | 'entertainment'
  | 'comedy'
  | 'hardcore'
  | 'technical'
  | 'old_school'
  | 'spotfest';

export type CardPosition =
  | 'main'
  | 'upper'
  | 'mid'
  | 'lower'
  | 'opener'
  | 'jobber';

/** Visible skills, all 0-100. */
export interface Attributes {
  // In-ring
  technical: number;
  brawling: number;
  aerial: number;
  psychology: number;
  selling: number;
  safety: number;
  // Physical
  stamina: number;
  strength: number;
  agility: number;
  toughness: number;
  // Entertainment
  charisma: number;
  mic: number;
  acting: number;
  starQuality: number;
}

/** Hidden traits, 0-100. Revealed gradually / never shown exactly. */
export interface HiddenAttributes {
  potential: number;
  consistency: number;
  professionalism: number;
  ego: number;
  injuryProneness: number;
}

/** Extra terms a contract can carry. */
export interface ContractClauses {
  /** Creative control: they won't lose clean or turn unless they agree. */
  creative?: boolean;
  /** Guaranteed appearances every four weeks; missed dates are paid and hurt morale. */
  dates?: number;
  /** Paid on top for every special event they work. */
  ppvBonus?: number;
  /** Exit clause: they can leave on 30 days' notice, and the promotion can let them go for this fee. */
  buyout?: number;
  /** The promotion owns the ring name: they lose it when they leave. */
  nameRights?: boolean;
  /** Weeks they can't work for a rival after they're released or give notice. */
  noCompete?: number;
}

export interface WrestlerContract {
  promotionId: string;
  /** Paid every week (written deal) or per show worked (per-appearance). */
  type: 'written' | 'per_appearance';
  amount: number;
  startDay: number;
  endDay: number;
  /** Exclusive: they work only here. Otherwise they can take deals with other non-exclusive promotions. */
  exclusive: boolean;
  clauses?: ContractClauses;
  /** Last day the date guarantee was checked. */
  datesCheckedDay?: number;
  /** They gave notice under an exit clause; the deal ends on endDay. */
  notice?: boolean;
}

/** Who a promotion signs: exclusive deals only, non-exclusive only, or both. */
export type ContractPolicy = 'exclusive' | 'mixed' | 'open';

export interface WrestlingMove { name: string; move: string }

export interface MoveSet {
  finisher: WrestlingMove;
  signature: WrestlingMove;
  /** 0-100: how sure the crowd is that the finisher ends the match. */
  belief: number;
  /** Matches it has ended, and times somebody kicked out of it. */
  wins: number;
  kickouts: number;
}

/** How a fall happens: with the finisher, after a kick-out, by surprise, or with the loser's own move. */
export type HowItEnds = 'finisher' | 'kickout' | 'rollup' | 'stolen';

export interface Wrestler {
  id: string;
  name: string;
  /** Picture link (https) chosen by the player; the drawn avatar is used when empty or broken. */
  photo?: string;
  /** Works under a mask. Lost for good in a mask match. */
  masked?: boolean;
  /** Lost their mask: day and to whom. */
  unmasked?: { day: number; by: string[] };
  /** Head shaved after losing a hair match. */
  shaved?: { day: number; by: string[] };
  /** Lost a loser-leaves-town match: can't work for this company until the day. */
  barred?: { promotionId: string; until: number };
  gender: Gender;
  birthDay: number; // game day number (negative = before start)
  nationality: RegionId;
  style: Style;
  alignment: Alignment;
  cardPosition: CardPosition;
  attrs: Attributes;
  hidden: HiddenAttributes;
  /** Popularity ("overness") 0-100 per region. */
  popularity: Record<RegionId, number>;
  /** -100..100, short-term heat from recent results. */
  momentum: number;
  /** Finisher and signature move; the default ones are worked out until something changes them. */
  moves?: MoveSet;
  /** 0-100, physical condition (fatigue/injury wear). */
  condition: number;
  morale: number;
  injuredUntil?: number;
  /** Why the wrestler is unavailable until injuredUntil (defaults to injury). */
  outReason?: OutReason;
  /** Monthly snapshots of attributes, newest last, for the progress arrows. */
  attrHistory?: { day: number; attrs: Attributes }[];
  /** Extra training the player pays for. */
  training?: { focus: TrainingFocus; since: number };
  /** Away at a training camp: unavailable until injuredUntil (outReason 'training'). */
  camp?: { startDay: number; ovrBefore: number; focus: TrainingFocus };
  /** Working hurt: injury risk is higher until this day. */
  wornDownUntil?: number;
  /** Last time the player talked to them one-to-one, and how. */
  lastTalk?: { day: number; tone: 'praise' | 'warn' };
  /** Last day each kind of one-to-one talk happened. */
  talkLog?: Record<string, number>;
  /** Learning faster thanks to a mentor until this day. */
  mentoredUntil?: number;
  /** Things that happened outside the ring, newest last (capped). */
  incidents?: IncidentRecord[];
  lastAppearanceDay?: number;
  contract?: WrestlerContract;
  retired?: boolean;
  /** Day they last lost their only deal; a long wait and they leave the business. */
  idleSince?: number;
  /** Personality beyond the hidden attributes (filled in for old saves). */
  personality?: Personality;
  /** Career record, updated after every segment. */
  stats?: CareerStats;
  /** Fractional attribute progress from experience; whole points move into attrs. */
  growth?: Partial<Record<keyof Attributes, number>>;
  /** What drives morale right now, recalculated weekly. */
  happiness?: HappinessReport;
  /** An open promise the office made to this wrestler. */
  promise?: Promise_;
  /** Last day this wrestler complained, so they don't nag every week. */
  lastComplaintDay?: number;
  /** Last day the office broke a promise to this wrestler. */
  brokenPromiseDay?: number;
  /** A rival promotion's standing offer, taken when the current deal ends. */
  rivalOffer?: { promotionId: string; type: WrestlerContract['type']; amount: number; weeks: number; day: number; exclusive?: boolean; clauses?: ContractClauses };
  /** A deal agreed with the player while still under contract elsewhere; it starts when the current one ends. */
  preContract?: { promotionId: string; type: WrestlerContract['type']; amount: number; weeks: number; day: number; exclusive?: boolean; clauses?: ContractClauses };
  /** Non-exclusive deals with other promotions, on top of the main contract (which is then non-exclusive too). */
  sideDeals?: WrestlerContract[];
  /** Can't sign with anyone but this promotion until the day (non-compete clause). */
  noCompete?: { promotionId: string; until: number };
  /** Brand they were drafted to in their main promotion. */
  brandId?: string;
  /** The character they play, and since when. */
  gimmick?: { kind: import('./gimmicks').GimmickKind; since: number };
  /** Characters they played before, oldest first. */
  formerGimmicks?: import('./gimmicks').GimmickKind[];
  /** Ring names they had to give up (the promotion owned them). */
  formerNames?: string[];
  /** Their manager or valet: another wrestler on the same roster. */
  managerId?: string;
  /** How well they get on with their manager, 0-100. */
  /** Works only as a manager: doesn't wrestle. */
  managerOnly?: boolean;
  /** Day they hung up the boots, and the promotion they retired from. */
  retiredDay?: number;
  retiredFrom?: string;
  /** Retiring after a farewell match, by this day at the latest. */
  farewell?: { announcedDay: number; byDay: number };
  /** Last time retirement came up with the office, so it isn't asked every week. */
  retireTalkDay?: number;
  /** A legend from before the game started: career told by numbers, not match history. */
  legend?: { from: number; to: number; titles: number; peak: number };
  /** Every alignment change, oldest first. */
  turns?: TurnRecord[];
  /** Contract talks with the player's promotion. */
  talks?: { rounds: number; lastDay: number; walkedUntil?: number; counter?: { type: WrestlerContract['type']; amount: number; weeks: number; exclusive?: boolean; clauses?: ContractClauses } };
}

export interface Personality {
  /** Wants a push, titles, the main event. */
  ambition: number;
  /** Sticks with the company through bad times. */
  loyalty: number;
  /** How hard swings in mood hit; also how public the complaints get. */
  temperament: number;
  /** Off-screen risk: 0 = clean living, 100 = trouble magnet (controversies, arrests, failed tests). */
  wildness: number;
}

export type ObjectiveKind = 'popularity' | 'profit' | 'great_show' | 'great_match' | 'morale' | 'tv' | 'expand' | 'media';

export interface Objective {
  id: string;
  kind: ObjectiveKind;
  text: string;
  target: number;
  /** Starting value, for "grow by" objectives. */
  base?: number;
  region?: RegionId;
  startDay: number;
  dueDay: number;
  status: 'active' | 'met' | 'failed';
  /** Money the owner adds when it's met. */
  reward: number;
}

export interface BoardState {
  /** 0-100. At 10 or below you're fired. */
  confidence: number;
  objectives: Objective[];
  lastSetDay: number;
  log: { day: number; text: string; delta: number }[];
  /** Road to Glory: the player owns the company. No one can fire them; only debt ends the game. */
  selfOwned?: boolean;
  /** Weeks in a row the company has been in debt (self-owned). */
  debtWeeks?: number;
}

export interface Award {
  category: string;
  winner: string;
  detail: string;
  wrestlerIds?: string[];
  promotionId?: string;
  eventId?: string;
}

export interface AwardYear {
  year: number;
  awards: Award[];
}

export interface MediaPromise {
  id: string;
  kind: 'dream_match' | 'great_show' | 'title_shot' | 'keep' | 'main_event';
  /** Rating the show has to reach (great_show). */
  target?: number;
  text: string;
  wrestlerIds: string[];
  madeDay: number;
  dueDay: number;
  eventId?: string;
  status: 'open' | 'kept' | 'broken';
}

/** Which press conferences the player attends in person. */
export type PressFrequency = 'every_show' | 'specials' | 'monthly' | 'assistant';
export type PressTone = 'calm' | 'confident' | 'fiery' | 'reserved';
export type PressKind = 'pre' | 'post' | 'monthly' | 'quick';

export interface PressAnswerOption {
  id: string;
  label: string;
  hint: string;
  /** What the assistant would say. */
  safe?: boolean;
}

export interface PressQuestion {
  id: string;
  topic: string;
  reporter: string;
  outlet: string;
  text: string;
  wrestlerIds: string[];
  eventId?: string;
  /** Extra data for the answer (incident kind, title id...). */
  data?: string;
  hostile?: boolean;
  answers: PressAnswerOption[];
}

export interface PressConference {
  id: string;
  kind: PressKind;
  /** Day it takes place (blocking kinds stop the calendar until handled). */
  day: number;
  eventId?: string;
  /** Filled in when the conference opens. */
  questions?: PressQuestion[];
  answers: Record<string, { answerId: string; tone: PressTone; you: string; result: string; reaction: string; byAssistant?: boolean }>;
  status: 'pending' | 'done' | 'delegated' | 'walked' | 'missed';
}

export interface PressState {
  frequency: PressFrequency;
  /** 0-100: how the media sees you. Low = hostile questions, less hype. */
  relation: number;
  queue: PressConference[];
  lastQuickDay?: number;
}

export type RecruitStructure = 'school_basic' | 'school_mid' | 'school_adv' | 'indie' | 'athlete';
export type DevelopStructure = 'school' | 'dojo' | 'pc';

export interface Trainee {
  w: Wrestler;
  joinedDay: number;
  source: RecruitStructure;
  /** Overall when they started training, to show progress. */
  ovrAtJoin?: number;
  /** Readiness when they started training. */
  readyAtJoin?: number;
}

/** A recruit waiting for a decision: send them to development or pass. */
export interface Prospect extends Trainee {
  /** They take another offer after this day. */
  expiresDay: number;
}

export interface Academy {
  recruit?: RecruitStructure;
  develop?: DevelopStructure;
  trainees: Trainee[];
  /** Recruits scouted but not yet taken in. */
  prospects?: Prospect[];
  lastIntakeDay?: number;
  /** A class is due but the academy is full; it arrives once there's room. */
  waitingForRoom?: boolean;
  /** Graduates, for the record. */
  graduated: number;
}

export type OutReason = 'injury' | 'suspension' | 'personal' | 'media' | 'rest' | 'training';

export type TrainingFocus = 'in_ring' | 'mic' | 'physical' | 'star';

export interface IncidentRecord {
  day: number;
  kind: string;
  text: string;
  mood: 'good' | 'bad' | 'neutral';
}

export interface CareerStats {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  talks: number;
  mainEvents: number;
  titleWins: number;
  ratingSum: number;
  best: number;
  titleMatches: number;
  /** Ratings of the last 5 matches, newest last. */
  form: number[];
  /** Results of the last 5 matches, newest last. */
  last: ('W' | 'L' | 'D')[];
  /** Days of recent appearances (any segment), newest last. */
  appearanceDays: number[];
  /** Days of recent main events, newest last. */
  mainEventDays: number[];
  /** Monthly snapshot of OVR and popularity, for the development chart. */
  history: { day: number; ovr: number; pop: number }[];
}

export interface HappinessReport {
  target: number;
  factors: { label: string; value: number }[];
}

export interface Promise_ {
  kind: 'usage' | 'push' | 'title_shot' | 'wins';
  /** Counter value when the promise was made. */
  base: number;
  madeDay: number;
  dueDay: number;
  /** Appearances or main events needed by dueDay, counted from madeDay. */
  needed: number;
}

export type PromotionSize = 'local' | 'regional' | 'national' | 'global';

export interface Promotion {
  id: string;
  /** Separate rosters within the company (see brands.ts). */
  brands?: import('./brands').Brand[];
  /** The AI has decided whether to split into brands. */
  brandsChecked?: boolean;
  /** Day an AI company was founded during the game. */
  founded?: number;
  /** Weeks in a row with money in the red (AI companies). */
  brokeWeeks?: number;
  /** Day the company folded; it keeps its history but runs no more shows. */
  closed?: number;
  /** Card templates the player saved: the shape of a show, without the people. */
  cardTemplates?: import('./templates').CardTemplate[];
  /** AI booking: the first day another stakes match (mask, hair, career...) may go on a card. */
  nextStakeDay?: number;
  /** AI booking: the show holding the stakes match that is waiting to run. */
  stakeEventId?: string;
  name: string;
  abbr: string;
  size: PromotionSize;
  homeRegion: RegionId;
  /** Brand popularity per region, 0-100. */
  popularity: Record<RegionId, number>;
  prestige: number;
  money: number;
  ticketPrice: number;
  /** Recurring shows this promotion runs. */
  shows: ShowTemplate[];
  aiControlled: boolean;
  /** How this company's crowds judge a match (see ratings/styles.ts). Each promotion has its own. */
  matchStyle?: MatchStyle;
  /** What the crowd wants from a show (see product.ts). */
  taste?: import('./product').CrowdTaste;
  /** Women's promotion: only women can sign. */
  womenOnly?: boolean;
  /** Exclusive deals only, non-exclusive only, or both. Unset: decided by size. */
  contractPolicy?: ContractPolicy;
  /** Last change of crowd style and how long the fans take to adjust. */
  styleShift?: { from: MatchStyle; to: MatchStyle; day: number; until: number; severity: 1 | 2 | 3 };
  /** Last day the monthly roster report was sent. */
  lastDevReportDay?: number;
  /** Roster size the AI tries to keep by signing free agents. */
  rosterTarget?: number;
  /** Other companies: young wrestlers being pushed, and until when. */
  pushes?: { id: string; until: number }[];
  /** Home popularity on Jan 1, for the promotion of the year. */
  yearStartPop?: number;
  /** Day the promotion last grew a size. */
  grewDay?: number;
  /** Weeks in a row with fans gone or money in debt; half a year and it shrinks. */
  troubleWeeks?: number;
  /** Player's recruiting and development set-up. */
  academy?: Academy;
  /** Days on which an off-screen event hit this promotion (last ~2 months). */
  incidentDays?: number[];
  /** Weekly popularity per region, oldest first. */
  popHistory?: { day: number; pop: Record<RegionId, number> }[];
}

export type EventKind = 'weekly_tv' | 'special' | 'house_show' | 'taping';

/** What a TV taping records: a weekly show, and how many of its episodes (unset = every one until the next taping). */
export interface TapingPlan { showId: string; episodes?: number }

export interface ShowTemplate {
  id: string;
  name: string;
  /** The brand whose roster works this show. */
  brandId?: string;
  kind: EventKind;
  /** 0 = Sunday ... 6 = Saturday */
  dayOfWeek: number;
  /** weekly, monthly on the Nth (1-4, -1 = last) given weekday, yearly, or once on `day`. */
  frequency: 'weekly' | 'monthly' | 'yearly' | 'once';
  /** One-off shows: the game day they run. */
  day?: number;
  /** TV tapings: what they record. A show taped every week or every month has one of its own. */
  records?: TapingPlan;
  /** A TV show kept out of the company's TV deal: it plays to the crowd in the building. */
  offTv?: boolean;
  weekOfMonth?: number;
  /** 0-11, used by yearly events. */
  month?: number;
  durationMinutes: number;
  venueSize: VenueSize;
  /** Special events: the biggest show of the year gets a hype multiplier. */
  flagship?: boolean;
  /** Day the show last moved to a new night; viewers take a few weeks to follow. */
  movedDay?: number;
  /** Card template laid out when the player opens an empty card for this show. */
  cardTemplateId?: string;
  /** Production budget, 1 (bare bones) to 5 (blockbuster). Defaults by company size. */
  production?: import('./economy').ProductionLevel;
}

export type VenueSize = 'bar' | 'hall' | 'arena' | 'big_arena' | 'stadium';

export type NetworkType = 'broadcast' | 'cable' | 'streaming' | 'local' | 'ppv';

export interface TvNetwork {
  id: string;
  name: string;
  type: NetworkType;
  /** Share of each region's households that can watch, 0-100. */
  reach: Partial<Record<RegionId, number>>;
  prestige: number;
}

/** What a deal with a network is for: the company's TV shows, or its special events. */
export type DealKind = 'tv' | 'specials';

/** A deal between a company and a network. It covers the company's shows of a kind, not one show in particular. */
export interface TvContract {
  id: string;
  promotionId: string;
  networkId: string;
  covers: DealKind;
  /** How much the network takes: TV shows a week, or special events a month. */
  shows: number;
  /** Paid for every episode (or special) that goes out. */
  feePerEpisode: number;
  startDay: number;
  endDay: number;
  /** Network expectation: average TV rating below this hurts renewal. */
  targetRating: number;
  history: { day: number; rating: number; viewers: number }[];
  /** Conditions the network attached to the deal. */
  clauses?: TvClause[];
  /** Broken clauses so far; three and the network walks. */
  strikes?: number;
  /** Set when the network has given notice. */
  cancelledDay?: number;
  /** Set when the player ended it early. */
  leftDay?: number;
}

/** Conditions a network can attach to a deal (each one pays extra). */
export type TvClause = 'family' | 'star_power';

export interface TvTerms {
  fee: number;
  /** TV shows a week, or special events a month. */
  shows: number;
  weeks: number;
  /** Rating the network expects. */
  target: number;
  clauses: TvClause[];
}

/** Talks the player has open with a network about the company's TV or its specials. */
export interface TvTalks {
  id: string;
  networkId: string;
  covers: DealKind;
  /** The network's current offer on the table. */
  offer: TvTerms;
  /** Most the network would pay per episode with all its clauses, for a single show. */
  maxFee: number;
  /** The rating they'd normally ask for. */
  baseTarget: number;
  rounds: number;
  patience: number;
  status: 'open' | 'signed' | 'walked';
}

export interface TvOffer {
  id: string;
  promotionId: string;
  networkId: string;
  covers: DealKind;
  shows: number;
  feePerEpisode: number;
  lengthWeeks: number;
  targetRating: number;
  expiresDay: number;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
}

/** How a reign ended. */
export type ReignEnd = 'match' | 'vacated' | 'injury' | 'released' | 'left' | 'retired' | 'unified';

/** One title reign, kept for good so the lineage survives roster changes. */
export interface TitleReign {
  holderIds: string[];
  /** Names at the time, in case a wrestler later leaves the database. */
  holderNames?: string[];
  wonDay: number;
  lostDay?: number;
  defenses: number;
  /** Show where the title was won, and who they beat for it. */
  wonAt?: { eventId: string; eventName: string; beat: string[] };
  /** Every successful defense. */
  defenseLog?: { day: number; eventId: string; eventName: string; opponents: string[]; rating: number }[];
  endedBy?: ReignEnd;
  /** Show where it was lost, if lost in a match. */
  lostAt?: { eventId: string; eventName: string };
}

export interface Title {
  id: string;
  promotionId: string;
  /** Defended on this brand's shows. */
  brandId?: string;
  name: string;
  division: 'world' | 'secondary' | 'tag' | 'women' | 'cruiser' | 'trios';
  prestige: number;
  holderIds: string[];
  history: TitleReign[];
  /** The champion is out injured and what the promotion decided to do about it. */
  absence?: { wrestlerId: string; choice: 'pending' | 'wait' | 'interim'; since: number };
  /** On a title: its active interim belt. */
  interimId?: string;
  /** On an interim belt: the title it stands in for. */
  interimOf?: string;
  /** Unified into its parent title; no longer defended. */
  retired?: boolean;
  /** Earned the next shot at the title. */
  contender?: { ids: string[]; since: number };
  /** Lost a last-chance match: no more shots while this champion holds it. */
  lastChance?: { ids: string[]; holderIds: string[] }[];
  /** Who can hold it. Unset: men's titles by division, women's division is women only. */
  gender?: 'male' | 'female' | 'any';
  /** Day the title was retired or created by the player. */
  retiredDay?: number;
  createdDay?: number;
}

/** A tag team (2-3 wrestlers who team up) or a faction (3-6 under a leader). */
export interface RatingsWarNight {
  day: number;
  eventId: string;
  rivalId: string;
  rivalEventId: string;
  rivalShow: string;
  /** Viewers. */
  mine: number;
  theirs: number;
  /** TV ratings (share of each network's homes): the night goes to the higher one. */
  mineRating: number;
  theirsRating: number;
  /** Viewers each side lost to the other. */
  lostMine: number;
  lostTheirs: number;
}

export interface HallOfFamer {
  wrestlerId: string;
  name: string;
  /** Class year. */
  year: number;
  day: number;
  legacy: number;
  summary: string;
}

export interface Team {
  id: string;
  promotionId: string;
  name: string;
  kind: 'tag' | 'stable';
  memberIds: string[];
  /** Factions have a leader; their popularity rubs off on the others. */
  leaderId?: string;
  /** 0-100: how well they work together. Grows with every match as a unit. */
  chemistry: number;
  formedDay: number;
  disbandedDay?: number;
  lastMatchDay?: number;
  wins: number;
  losses: number;
  /** What happened to the group: formed, joined, left, turned on them. */
  log: { day: number; text: string }[];
}

export interface Feud {
  id: string;
  promotionId: string;
  sideA: string[];
  sideB: string[];
  heat: number; // 0-100
  /** Title the feud is about, if any. */
  titleId?: string;
  startDay: number;
  endedDay?: number;
  lastMatchDay?: number;
  /** Last day it was part of a show, and last day it cooled off for being left out of one. */
  seenDay?: number;
  cooledDay?: number;
  /** Highest heat the feud reached. */
  peakHeat?: number;
  /** How its latest segments went, oldest first. */
  angles?: FeudAngle[];
  /** Ended by a blowoff match: who won it, and where. */
  blowoff?: { winner: string[]; eventId: string; rating: number };
}

// ---------- Booking ----------

export type MatchType =
  | 'singles'
  | 'tag'
  | 'triple_threat'
  | 'fatal_four_way'
  | 'no_dq'
  | 'ladder'
  | 'cage'
  | 'submission'
  | 'battle_royal'
  | 'six_man'
  | 'triple_threat_tag'
  | 'fatal_four_way_tag'
  | 'street_fight'
  | 'tables'
  | 'last_man_standing'
  | 'falls_count_anywhere'
  | 'i_quit'
  | 'iron_man'
  | 'tlc'
  | 'standard' | 'two_out_of_three' | 'elimination' | 'gauntlet' | 'lumberjack' | 'rumble' | 'team_elimination' | 'tornado'
  | 'extreme_rules' | 'backstage_brawl' | 'barbed_wire' | 'deathmatch' | 'first_blood' | 'arena_brawl'
  | 'weapons' | 'pole' | 'king_of_mountain' | 'strap'
  | 'cell' | 'chamber' | 'war_cage' | 'bamboo_prison' | 'escape_cage'
  | 'ambulance' | 'stretcher' | 'casket' | 'buried_alive' | 'inferno' | 'blindfold' | 'flag' | 'mud_pit' | 'scaffold' | 'x_ropes'
  | 'scramble' | 'reverse_royal' | 'lottery_royal' | 'underground' | 'cinematic';

/** Who is in a match: how many sides and how many on each. */
export type MatchFormat =
  | 'one_on_one' | 'tag' | 'trios' | 'eight_man' | 'ten_man'
  | 'triple_threat' | 'four_way' | 'five_way' | 'six_way' | 'three_way_tag' | 'four_way_tag'
  | 'handicap_2v1' | 'handicap_3v1' | 'handicap_3v2' | 'battle_royal';

/** What the loser (or winner) gets: luchas de apuestas and other stipulations. */
export type MatchStake = 'mask' | 'hair' | 'mask_hair' | 'career' | 'loser_leaves' | 'contender' | 'humiliation' | 'last_chance';

export type Finish =
  | 'clean'
  | 'cheating'
  | 'dq'
  | 'countout'
  | 'no_contest'
  /** Time-limit draw (or double pin): nobody wins, the result counts as a draw. */
  | 'draw'
  | 'interference'
  | 'squash';

/** How somebody goes after somebody once the bell has rung (see aftermath.ts). */
export type AttackKind = 'beatdown' | 'sneak' | 'weapon' | 'brawl';

export interface PostMatchAttack {
  kind: AttackKind;
  /** The losing side, the winning side, or the people picked in `by` and `on`. */
  from: 'loser' | 'winner' | 'pick';
  by?: string[];
  /** Always people in the match. */
  on?: string[];
  /** Whoever runs in to stop it. */
  save?: string[];
}

export interface MatchSegment {
  kind: 'match';
  id: string;
  /** Dark match: before the cameras roll. Only the live crowd sees it; it doesn't count for the show. */
  dark?: boolean;
  /** Road agent who produced it and the referee (picked before the show). */
  agentId?: string;
  refereeId?: string;
  sides: string[][];
  matchType: MatchType;
  /** Format when the match type alone doesn't say it (rules in a non-default format). */
  format?: MatchFormat;
  /** What is on the line. */
  /** An empty slot from a card template that asks for a title match; the assistant fills it with one. */
  wantsTitle?: boolean;
  stakes?: MatchStake;
  /** For a No. 1 contender's match: the title at stake. */
  contenderFor?: string;
  minutes: number;
  /** Index into sides; null = no winner (draw / no contest). */
  winner: number | null;
  finish: Finish;
  /** How the fall happens; with the finisher when unset. */
  how?: HowItEnds;
  /** The approach the workers take; balanced when unset. */
  aim?: MatchAim;
  /** Wrestlers working hurt who are kept out of harm's way: short, safe spots, the others carry it. */
  protect?: string[];
  titleId?: string;
  feudId?: string;
  /** Someone turns after the match. */
  turn?: TurnPlan;
  /** This is their last match: they retire right after it. */
  farewellOf?: string;
  /** The match that ends its feud: the hotter the feud, the bigger the payoff. */
  blowoff?: boolean;
  /** The winner is drawn when the show runs (weighted by popularity, ability and momentum). */
  randomWinner?: boolean;
  /** A faction's members not in the match run in to help (team id). */
  runIn?: string;
  /** Wrestlers not in the match who run in to help a side (index into sides). */
  runIns?: { id: string; side: number }[];
  /** An attack once the match is over. */
  after?: PostMatchAttack;
  /** A match in a tournament bracket. */
  tournament?: { id: string; round: number; slot: number };
}

export interface TournamentMatch {
  /** The two entrants; null until the earlier round decides them. */
  sides: [string[] | null, string[] | null];
  winner?: 0 | 1;
  /** Won without a match: the other side couldn't go on. */
  forfeit?: boolean;
  eventId?: string;
  rating?: number;
}

export interface Tournament {
  id: string;
  promotionId: string;
  name: string;
  matchType: MatchType;
  /** rounds[0] is the first round; the last round holds the final. */
  rounds: TournamentMatch[][];
  prize?: { titleId: string };
  startDay: number;
  winner?: string[];
  endedDay?: number;
}

export type TalkStyle = 'promo' | 'interview' | 'faceoff' | 'challenge' | 'celebration' | 'angle' | 'attack' | 'signing' | 'debut'
  | 'video' | 'brawl' | 'save' | 'betrayal' | 'open_challenge';

/** How a segment starts, what it's about and how it ends (see beats.ts). */
export type OpenBeat = 'alone' | 'interrupted' | 'face' | 'ambush' | 'backstage' | 'video' | 'return';
export type AboutBeat = 'self' | 'title' | 'match' | 'personal' | 'mock' | 'respect' | 'hype';
export type EndBeat = 'last_word' | 'walk_off' | 'staredown' | 'challenge' | 'signing' | 'stand_tall' | 'save' | 'sneak' | 'brawl' | 'betray';
export interface SegmentBeats {
  open: OpenBeat;
  about: AboutBeat;
  end: EndBeat;
  /** Who comes out on top: 0 = the lead side, 1 = the other. */
  top?: 0 | 1;
}

/** One segment in a feud's memory. */
export interface FeudAngle {
  day: number;
  open: OpenBeat;
  about: AboutBeat;
  end: EndBeat;
  /** The feud's side that came out on top: 0 = side A, 1 = side B. */
  top?: 0 | 1;
  rating: number;
  eventName: string;
}

export interface TalkSegment {
  kind: 'promo' | 'angle';
  id: string;
  /** What kind of segment it amounts to; older saves only have kind. */
  style?: TalkStyle;
  /** The three beats it's built from. Older saves get theirs from the style. */
  beats?: SegmentBeats;
  /** "The save": who runs in to help (a subset of participants, on neither side). */
  savers?: string[];
  /** Everyone in it. */
  participants: string[];
  /** For two-sided styles: the people on the receiving end (a subset of participants). */
  targets?: string[];
  minutes: number;
  feudId?: string;
  /** Someone turns in this segment. */
  turn?: TurnPlan;
  /** Promo written word for word by the office: weak talkers sound better, great ones lose their spark. */
  scripted?: boolean;
}

/** A match a challenge or contract signing set up, waiting for the player to put it on a card. */
export interface PendingMatch {
  id: string;
  promotionId: string;
  sides: [string[], string[]];
  feudId?: string;
  /** A contract signing: meant for a special. */
  big: boolean;
  /** Someone wants to answer an open challenge: nothing is promised until you say yes. */
  answer?: boolean;
  day: number;
  /** Put off: it must be on a card by this day or the fans lose faith. */
  deadline?: number;
}

export type Segment = MatchSegment | TalkSegment;

export interface ScheduledEvent {
  id: string;
  promotionId: string;
  templateId: string;
  name: string;
  kind: EventKind;
  day: number;
  durationMinutes: number;
  venueSize: VenueSize;
  region: RegionId;
  flagship?: boolean;
  card?: Segment[];
  result?: EventResult;
  /** Matches on this card promoted ahead of time (paid ads or announced on an earlier show). */
  adverts?: MatchAdvert[];
  /** Money spent going all out for a head-to-head night. */
  allOut?: number;
  /** Matches on later cards this show announces to its audience. */
  announces?: { eventId: string; segmentId: string }[];
  /** A TV taping: what it records. The cards are on the episodes. */
  records?: TapingPlan;
  /** An episode recorded at a taping: which one, and the night it's wrestled. `day` is still the day it airs. */
  tapedAt?: string;
  night?: number;
  /** Recorded and waiting to air: how the night went. It becomes the result the day it airs. */
  taped?: TapedShow;
}

export interface TapedShow {
  result: EventResult;
  /** Popularity won and lost at the taping. The country only finds out when the episode airs. */
  popularity: Record<string, Partial<Record<RegionId, number>>>;
  /** The same for what it did to each running feud's heat. */
  heat: Record<string, number>;
}

export interface MatchAdvert {
  segmentId: string;
  /** Who was billed when it was promoted; fans expect exactly this. */
  sides: string[][];
  label: string;
  paid?: { day: number; cost: number };
  /** `sold`: how well a segment sold it, 1 = a plain announcement. */
  announced?: { day: number; eventId: string; eventName: string; tv: boolean; sold?: number };
}

/** One moment of a match, for the recap and the live show. */
export interface MatchBeat { beat: 'start' | 'turn' | 'finish' | 'after'; id: string; score: number; text: string; who: string[]; on: string[]; /** Whoever made the save. */ save?: string[] }

export interface SegmentResult {
  segmentId: string;
  rating: number; // 0-100
  breakdown: Record<string, number>;
  popularityChanges: Record<string, number>;
  notes: string[];
  /** Matches: how it went, in a line or two. Talking segments tell it beat by beat instead. */
  story?: string[];
  /** How the crowd took each beat of a talking segment, with a line on what happened. */
  beats?: { beat: 'open' | 'about' | 'end'; id: string; score: number; text: string }[];
  /** Matches on the player's shows, told in three moments. */
  match?: MatchBeat[];
  /** Two-sided segments: 0 = the first side came out on top, 1 = the other. */
  /** Who attacked whom after the match. */
  after?: { end: EndBeat; by: string[]; on: string[]; save: string[] };
  upperHand?: 0 | 1;
}

export interface EventResult {
  rating: number;
  segments: SegmentResult[];
  attendance: number;
  gate: number;
  tvRating?: number;
  viewers?: number;
  tvRevenue: number;
  ppvBuys?: number;
  ppvRevenue: number;
  /** Merchandise sold at the building. */
  merch?: number;
  expenses: number;
  /** Where the money went. */
  costs?: import('./economy').ShowCosts;
  /** Production level the show ran at. */
  production?: import('./economy').ProductionLevel;
  /** What advertising did: extra crowd/viewers (share), and promised matches that didn't happen. */
  buzz?: { attendance: number; viewers: number; broken: string[] };
  /** Share of the audience kept against shows on the same night (1 = no competition). */
  competition?: number;
  /** Taped episodes: share of the audience lost to spoilers. */
  spoiled?: number;
  /** Share of the crowd lost to running too many shows in a short time. */
  crowded?: number;
  /** TV tapings: what the assistant changed on the night, because someone was hurt or a title moved. */
  changes?: string[];
}

export interface InboxMessage {
  id: string;
  day: number;
  title: string;
  body: string;
  category: 'show' | 'finance' | 'tv' | 'contract' | 'news' | 'injury' | 'system' | 'roster';
  read: boolean;
  /** Link to something actionable, e.g. a TV offer id. */
  ref?: { type: 'tv_offer' | 'event' | 'wrestler'; id: string };
  /** Choices the player can make in reply. */
  actions?: { id: string; label: string }[];
  /** The action the player picked, once answered. */
  answered?: string;
  /** Machine-readable topic, for handling the reply. */
  topic?: string;
}

export interface World {
  version: 1;
  /** Seed of this save: drives the simulation's luck, social posts and contract talks. */
  seed: number;
  /** Seed the roster was generated from. Same for every new save, so the roster never changes. */
  rosterSeed?: number;
  rngState: number;
  /** Real calendar date of day 0 (ISO yyyy-mm-dd). */
  startDate: string;
  day: number;
  playerPromotionId: string;
  wrestlers: Record<string, Wrestler>;
  promotions: Record<string, Promotion>;
  /** What happened in the world, oldest first (see history.ts). */
  chronicle?: import('./history').ChronicleEntry[];
  /** Scripted angles told in phases (see storylines.ts). */
  storylines?: Record<string, import('./storylines').Storyline>;
  /** Companies at the start of the save: openings slow down above it. */
  startingPromotions?: number;
  /** Backstage feelings between two wrestlers, -100..100, keyed by the two ids sorted and joined with |. */
  relations?: Record<string, number>;
  /** Road agents and referees. */
  staff?: Record<string, import('./staff').StaffMember>;
  networks: Record<string, TvNetwork>;
  tvContracts: Record<string, TvContract>;
  tvOffers: Record<string, TvOffer>;
  /** Player's open TV talks. */
  tvTalks?: Record<string, TvTalks>;
  /** Networks that won't take the player's calls until a day. */
  tvCooldown?: Record<string, number>;
  titles: Record<string, Title>;
  /** Tag teams and factions. Unset on old saves until they're generated. */
  teams?: Record<string, Team>;
  /** Head-to-head TV nights against the player's shows, oldest first. */
  ratingsWar?: RatingsWarNight[];
  /** The player's Hall of Fame, in order of induction. */
  hallOfFame?: HallOfFamer[];
  feuds: Record<string, Feud>;
  tournaments?: Record<string, Tournament>;
  events: Record<string, ScheduledEvent>;
  /** Masks handed out to older worlds' luchadores. */
  masksAssigned?: boolean;
  /** Active wrestlers when the world began: new talent keeps the business near this size. */
  talentBaseline?: number;
  inbox: InboxMessage[];
  nextId: number;
  /** Optional for saves made before settings existed. */
  settings?: WorldSettings;
  /** matchupKey -> last day that exact match happened (pruned weekly). */
  recentMatchups?: Record<string, number>;
  /** How the last meeting of each matchup looked: its stipulation and the feud's heat then. */
  matchupInfo?: Record<string, { type: string; stakes?: string; heat?: number }>;
  /** Matches set up by segments that the player still has to book. */
  pendingMatches?: PendingMatch[];
  /** Social media posts, oldest first (capped). */
  feed?: Post[];
  /** Posts the player saved (copies, so they survive the feed being trimmed). */
  saved?: Post[];
  /** Pop-up notifications, newest last. */
  alerts?: Alert[];
  /** The owner's view of the player: objectives and confidence. */
  board?: BoardState;
  /** Year-end awards, oldest first. */
  awards?: AwardYear[];
  /** Set when the player has been fired. */
  gameOver?: { day: number; reason: string };
  /** Things said to the press that the media will hold the player to. */
  mediaPromises?: MediaPromise[];
  /** Press conferences, quick questions and how the media sees you. */
  press?: PressState;
  /** False until the player has finished the opening tutorial. */
  onboarded?: boolean;
  /** Last day the player gave the whole locker room a pep talk. */
  teamTalkDay?: number;
  /** God mode: the player can create wrestlers and edit anyone's numbers. */
  godMode?: boolean;
  /** Sponsors: the pool, our deals and the offers on the table. */
  sponsorship?: import('./sponsors').Sponsorship;
  /** Chemistry discovered through events, pair key -> bonus. */
  chemistryBoost?: Record<string, number>;
}

export type PostMood = 'positive' | 'negative' | 'neutral' | 'hype';

export interface PostAuthor {
  kind: 'fan' | 'wrestler' | 'insider' | 'promotion';
  name: string;
  handle: string;
  wrestlerId?: string;
  promotionId?: string;
}

export interface Post {
  id: string;
  day: number;
  author: PostAuthor;
  text: string;
  mood: PostMood;
  likes: number;
  reposts: number;
  /** What the post is about, for linking and for the live show view. */
  eventId?: string;
  segmentId?: string;
  promotionId?: string;
  /** A fan's booking idea (dream match, title pick...), which the player can save. */
  idea?: PostIdea;
  /** A dirt-sheet report about something backstage, with who it involves. */
  report?: { kind: string; wrestlerIds: string[] };
  /** The show the player booked this idea on. */
  bookedEventId?: string;
  /** The segment on that show; the idea counts as booked only while it is still on the card. */
  bookedSegmentId?: string;
}

export interface PostIdea {
  kind: 'dream_match' | 'title' | 'push' | 'turn';
  wrestlerIds: string[];
  titleId?: string;
}

/** A pop-up notification, e.g. a dirt sheet reporting on one of your wrestlers. */
export interface Alert {
  id: string;
  day: number;
  source: string;
  text: string;
  postId?: string;
  kind: string;
  wrestlerIds: string[];
  seen: boolean;
}

export interface WorldSettings {
  /** How much the crowd matters in match ratings. */
  matchStyle: MatchStyle;
  /** Version of the default house styles applied to AI promotions. */
  stylesVersion?: number;
  /** Jobs handed to the assistant (see assistant.ts DUTIES). */
  assistant?: string[];
}
