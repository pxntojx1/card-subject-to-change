// Social media: fans, wrestlers, insiders and promotions posting about what happens.
// Posts use their own seeded RNG so they never change simulation outcomes.

import { MOVES, fallOf, howItEnds, movesOf } from './moves';
import { eventsBetween } from './eventindex';
import type { Promotion,
  MatchSegment, Post, PostAuthor, PostIdea, PostMood, ScheduledEvent, Segment, SegmentResult, TalkSegment, World, Wrestler,
} from './types';
import { sideName } from './teams';
import { TALK_STYLES, styleOf } from './talkstyles';
import { castOf, topSide } from './beats';
import { Rng, hashString } from './rng';
import { addAlert } from './inbox';
import { popularityIn, starsLabel } from './ratings/wrestler';
import { regionName } from './regions';
import { worksFor, activePromotions } from './deals';

const FEED_CAP = 500;

// ---------- Authors ----------

const FAN_FIRST = ['Ringside', 'TopRope', 'Turnbuckle', 'Suplex', 'Headlock', 'Bodyslam', 'Moonsault', 'Lariat', 'Cagematch', 'Ladder', 'Kayfabe', 'Mark', 'Smark', 'Heat', 'Pinfall', 'Highspot', 'Hardway', 'Apron', 'Canvas', 'Bellringer'];
const FAN_LAST = ['Rita', 'Terry', 'Dad', 'Kid', 'Queen', 'Steve', 'Jen', 'Marco', 'Lou', 'Priya', 'Hiro', 'Gabi', 'Owen', 'Ana', 'Dee', 'Sal', 'Bea', 'Kofi', 'Mia', 'Nate'];
const FAN_SUFFIX = ['', '', '', '84', '99', '_', 'XL', '2k', 'Live', 'Fan'];

const INSIDERS: PostAuthor[] = [
  { kind: 'insider', name: 'The Dirt Sheet Daily', handle: '@dirtsheetdaily' },
  { kind: 'insider', name: 'Mat Talk Radio', handle: '@mattalkradio' },
  { kind: 'insider', name: 'Backstage Whispers', handle: '@bkstgwhispers' },
  { kind: 'insider', name: 'Ratings Watch', handle: '@ratingswatch' },
];

function fan(rng: Rng): PostAuthor {
  const first = rng.pick(FAN_FIRST);
  const last = rng.pick(FAN_LAST);
  return { kind: 'fan', name: `${first} ${last}`, handle: `@${first}${last}${rng.pick(FAN_SUFFIX)}` };
}

export function wrestlerHandle(w: Wrestler): string {
  return '@' + w.name.replace(/["'.]/g, '').split(/\s+/).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
}

function wrestlerAuthor(w: Wrestler): PostAuthor {
  return { kind: 'wrestler', name: w.name, handle: wrestlerHandle(w), wrestlerId: w.id };
}

function promotionAuthor(world: World, pid: string): PostAuthor {
  const p = world.promotions[pid];
  return { kind: 'promotion', name: p.name, handle: `@${p.abbr.replace(/[^A-Za-z0-9]/g, '')}_Official`, promotionId: pid };
}

// ---------- Template banks ----------
// {a} {b}: the two sides; {w} winner; {l} loser; {show}; {promo}; {stars}; {title}; {n} a name; {min} minutes; {region}.

type Bank = string[];
const T = {
  matchGreat: [
    '{a} vs {b} was INCREDIBLE. {stars} and I will hear no arguments.',
    'I need a minute after {a} vs {b}. What did we just watch?',
    '{a} and {b} just stole {show}. Run it back on a bigger stage.',
    'That {a} vs {b} match is going on my end-of-year list.',
    'Standing ovation in my living room for {a} and {b}.',
    'The near falls in {a} vs {b}. I was off my couch three times.',
    '{a} vs {b} told a story from the first lock-up to the last count. That is wrestling.',
    'Somebody clip the last five minutes of {a} vs {b} and send it to everyone you know.',
    'My group chat has not stopped talking about {a} vs {b}.',
    'Every time I thought {a} vs {b} was over, it kicked into another gear.',
    'I came for the main event. I will remember {show} for {a} vs {b}.',
    '{w} and {l} owe nobody anything after that. Both of them looked like stars.',
    'Rewound {a} vs {b} twice already. The pacing was perfect.',
    '{a} vs {b} is the kind of match you show people who say wrestling is fake.',
    'Give {a} and {b} a series. Best of five. I will watch every one.',
    '{stars} for {a} vs {b}. Might be underrating it.',
    "OH MY GODDD????????? BROTHER WHATTTTTTTTT. {a} vs {b} WAS FUCKIN SICKKKKKK",
    "Never, and I mean never, ever will I get tired of watching {a} and {b}. Wrestling soulmates.",
    "If you tell me there are gods living among us after {a} vs {b}, I believe you.",
    "{a} v {b}\n{show}\n{stars}\nTons of great counters and stiff strikes. Really liked this.",
    "{w} is so good in this match. Makes it feel even bigger than it already is.",
    "Focused. On a mission. Pure electricity. {w} is the definition of aura. WOWZERS.",
    "That's wrasslin!",
    "{w} is THE GOD OF THIS SHIT",
    "{a} vs {b} had me yelling at my TV. In a good way.",
    "BROTHER. {a}. {b}. WHAT.",
    "{w} and {l} wrestled like their lives depended on it.",
    "how was {a} vs {b} THAT good",
    "{a} vs {b} is my new comfort match",
    "Every move in {a} vs {b} meant something. Beautiful.",
    "the crowd for {a} vs {b} was ELECTRIC",
    "{stars}. {a} vs {b}. That's the review.",
    "{w} hitting that finish clean. Goosebumps.",
    "Someone check on {l}, they gave EVERYTHING in that one",
  ],
  matchGood: [
    'Really solid outing from {a} and {b} tonight.',
    '{a} vs {b} delivered. Good stuff.',
    'Enjoyed {a} vs {b} more than I expected.',
    '{w} looked strong tonight. Keep it going.',
    'Nice little match between {a} and {b}. Did exactly what it needed to.',
    '{a} vs {b} had a great closing stretch.',
    'Good chemistry between {a} and {b}. Would watch a rematch.',
    'That {a} vs {b} match was better than it had any right to be.',
    'Clean, crisp and fun. {a} vs {b} was a good time.',
    '{w} getting the win there was the right call.',
    'Nothing fancy from {a} and {b}, just good wrestling.',
    'Quietly one of the better matches on {show}: {a} vs {b}.',
    '{l} lost but looked great doing it.',
    'Give {a} and {b} five more minutes next time and that is a banger.',
    "{a} v {b}\n{show}\n{stars}\nA fun and short showing from them. Excited to see where the rest of their matches go.",
    "{w} and {l} had some gnarly stuff in there. Good match.",
    "{a} vs {b} was a good time. No complaints.",
    "Fun stuff from {a} and {b}.",
    "{w} is on a roll. Keep feeding them.",
    "{a} vs {b} was solid. Wouldn't mind a rematch.",
    "Good hard-hitting match between {a} and {b}.",
    "{a} and {b} have something. Build on it.",
    "Not a classic but {a} vs {b} was a good watch.",
    "{l} looked good in defeat. Respect.",
  ],
  matchMeh: [
    '{a} vs {b} was fine. Just fine.',
    'Perfectly okay match from {a} and {b}. Nothing memorable.',
    'Not bad, not great. {a} vs {b} needed something more.',
    '{a} vs {b} felt like it was missing a third act.',
    'I watched {a} vs {b}. I could not tell you a single spot from it.',
    'Solid enough from {a} and {b} but the crowd never really bit.',
    'Filler match. {w} wins. Moving on.',
    '{a} vs {b} was a match that happened.',
    'Some good moments in {a} vs {b}, a lot of resting in between.',
    'It was {a} vs {b}. It was what I thought it would be.',
    'Wish {a} and {b} had a story going in. Hard to care about that one.',
    "{a} vs {b}. Sure.",
    "{a} vs {b} was... a match.",
    "I zoned out during {a} vs {b} and didn't miss anything.",
    "{w} won. That's all I've got.",
    "Fine match, forgettable match. {a} vs {b}.",
    "{a} and {b} did their thing. Neither of them did anything new.",
    "{a} vs {b} needed five fewer minutes or a lot more fire.",
    "Background noise match. {a} vs {b}.",
    "Wasn't bad. Wasn't anything. {a} vs {b}.",
    "{a} vs {b} felt like a house show match on TV.",
  ],
  matchBad: [
    '{a} vs {b} put me to sleep.',
    'Bathroom break match. Sorry, {a} and {b}.',
    'Who thought {a} vs {b} was a good idea?',
    'That match had the crowd checking their phones.',
    'Rough one. {a} and {b} just were not on the same page.',
    'You could hear people talking about dinner plans during {a} vs {b}.',
    'Some of the spots in {a} vs {b} were missed by a mile.',
    '{a} vs {b} was the longest {min} minutes of my week.',
    'I will be nice and say {a} and {b} tried.',
    'Not sure what the plan was with {a} vs {b}. Neither did they, it looked like.',
    'Dead crowd, sloppy work. {a} vs {b} was not it.',
    'If {a} vs {b} happens again I am changing the channel.',
    "I truly think {a} vs {b} is one of the worst matches I've ever watched live. Bro, the things they do are ridiculous.",
    "Show me one sequence from {a} vs {b} that doesn't look like a rehearsed circus act and I'll give you my house. This isn't wrestling.",
    "{a} v {b}\n{show}\n{stars}\nNever clicked. All spots, no story.",
    "{a} vs {b} was painful",
    "Not sure {a} and {b} have ever met before tonight. Zero chemistry.",
    "The crowd went silent for {a} vs {b}. Deservedly.",
    "{a} vs {b}. I want those {min} minutes back.",
    "Botch city. {a} vs {b} was a mess.",
    "bro what was {a} vs {b}",
    "Please never book {a} vs {b} again. Please.",
    "{a} vs {b} had the energy of a Tuesday morning meeting.",
  ],
  /** Only for bad matches that went past 25 minutes. Kept word for word. */
  longBad: [
    "I was ready to confess to crimes if they'd end this Chinese water torture match eight minutes ago.",
  ],
  classic: [
    'MATCH OF THE YEAR. {a} and {b} tore the house down at {show}.',
    'I have been watching wrestling for 20 years and {a} vs {b} is up there with anything.',
    'Tell your friends you watched {a} vs {b} live. That was history.',
    'People will be talking about {a} vs {b} at {show} for a decade.',
    'I am shaking. {a} vs {b}. Five stars. Six if I could.',
    'That was not a match. That was art. {a} vs {b}, thank you.',
    'Put {a} vs {b} in the time capsule. This is what this business is for.',
    "{a} vs {b} was transcendent bro",
    "idgaf, {a} vs {b} is LEGENDARY",
    "OHHHHHH MY GODDDDD. {a}. {b}. I HAVE NO WORDS",
  ],
  screwy: [
    'Another screwy finish. Just give us a clean ending for once.',
    'A {finish} finish? Really? The crowd deserved better.',
    'Booked us into a corner with that ending. Come on, {promo}.',
    'Built the whole thing up and then a {finish}. Classic {promo}.',
    'I get protecting people, but a {finish}? Again?',
    'The crowd booed that {finish} ending and they were right to.',
    'Twenty minutes of story and the payoff is a {finish}. Brutal.',
  ],
  heelCheat: [
    '{w} cheated AGAIN. I cannot stand this person.',
    'How is {w} getting away with this every single week?',
    'The referee needs glasses. {w} robbed {l}.',
    'Somebody please wipe that smirk off {w}. {l} deserved that.',
    '{w} is the worst person in wrestling and I mean that as a compliment.',
    'I threw a pillow at the TV. {w} stole another one.',
    'Justice for {l}. That was not a fair fight.',
  ],
  repeat: [
    'Did we not just see {a} vs {b}? Give us something new.',
    '{a} vs {b} again? I have seen this one already.',
    'Running {a} vs {b} back this soon was a mistake. Crowd knew every spot.',
    'Love {a} and {b} but we just saw this match.',
    'Same match, same spots, less heat. Let {a} vs {b} rest for a while.',
  ],
  tooShort: [
    'Give {a} and {b} more than {min} minutes next time!',
    'That match was just getting good and then it was over.',
    '{min} minutes for {a} vs {b}? That is a crime.',
    'Felt like we got the trailer for {a} vs {b}, not the match.',
    'Somebody give {a} and {b} a real amount of time.',
  ],
  squash: [
    '{w} just flattened {l}. Statement made.',
    'Poor {l}. {w} is a monster.',
    'That was over before my snack was ready. {w} means business.',
    '{w} did not even break a sweat.',
    'Somebody check on {l}. {w} showed no mercy.',
    'Every division needs a wrecking ball. {w} is it.',
    "{w} ran through {l} like they weren't there.",
    "That was a beatdown. {w} is a monster.",
  ],
  upset: [
    'UPSET! {w} just beat {l}!',
    'Nobody had {w} over {l} on their card tonight. Huge win.',
    'Did that really happen? {w} pinned {l}!',
    '{w} over {l}?! I did not see that coming at all.',
    'Biggest win of {w} career, and it is not close.',
    '{l} is going to be hearing about that loss for a while.',
    'Never count out {w}. Ever.',
    "{w} BEAT {l}?? Didn't see that coming.",
    "Upset of the year candidate: {w} over {l}.",
    "{l} lost to {w}. My bracket is ruined.",
  ],
  newChamp: [
    'AND NEW {title} CHAMPION: {w}!',
    '{w} finally did it. {title} champion. Chills.',
    'A new era starts tonight. Congratulations {w}.',
    'The {title} has a new home. {w}, you earned it.',
    'I screamed. {w} is your new {title} champion.',
    'Title change! {l} drops the {title} to {w}.',
    'Long overdue. {w} with the {title}. Perfect moment.',
    "AND NEWWWWWWWWW",
    "AND NEWWWWW!!!! {w} IS YOUR {title} HOLDER",
    "Imagine ending your reign this way. Respect to {l}, only a few can say they went out like that.",
    "{w} is your new champion and I'm not crying, you are",
    "FINALLY. {w} with the {title}.",
  ],
  retains: [
    '{w} retains the {title}. Who can beat them?',
    'Still champion. {w} keeps finding a way.',
    '{w} survives again. The {title} is not going anywhere.',
    'Thought {l} had {w} beat there. Nope. Still champ.',
    '{w} is building a hell of a title reign.',
    'Another successful defense for {w}. The line of challengers is getting short.',
    "{w} keeps the {title}. Who's next?",
    "{l} came close but {w} is still champion.",
    "{w} retains. That reign is getting serious.",
  ],
  injury: [
    'Hope {n} is okay. That did not look good.',
    'Get well soon, {n}.',
    'That landing looked nasty. Thinking of {n}.',
    'Prayers up for {n}. The trainers came out fast on that one.',
    '{n} was holding that arm the whole way to the back. Not good.',
    'Hate to see it. Heal up, {n}.',
  ],
  injuryInsider: [
    'Hearing {n} could be out for a while after {show}. More as we get it.',
    'Word backstage is that {n} is hurt. Card plans may change.',
    'Early word: {n} is being evaluated after {show}. {promo} is not saying much yet.',
    'Sources say {n} got hurt during {show} and will miss upcoming dates.',
  ],
  promoMeh: [
    'That segment with {a} was fine. Moving on.',
    'Okay promo from {a}. Not much more to say.',
    '{a} said some words. Some of them were good.',
    'Not a bad promo from {a}, just did not go anywhere.',
    'The crowd was polite during that {a} segment. That is about it.',
    "{a}'s promo was okay. Needed more bite.",
    "{a} said words. I heard them. I'll forget them.",
    "Not {a}'s best night on the mic.",
    "{a} rambled a bit there.",
  ],
  promoGreat: [
    '{a} on the mic tonight was something else.',
    'Every word {a} said landed. Give them a microphone every week.',
    'That promo gave me goosebumps.',
    'You could hear a pin drop while {a} was talking. That is control.',
    '{a} just cut the promo of the year and I am not exaggerating.',
    'Whoever is writing for {a}, give them a raise. Wait, it was all {a}? Even better.',
    'The crowd hung on every word. {a} is a natural.',
    'I would pay to watch {a} read a phone book at this point.',
    '{a} made me care about this story in five minutes flat.',
    "I'm at a point in my wrestling life where I only see promo and aura. {a} has both.",
    "idgaf, {a} on the mic is LEGENDARY",
    "{a} on the mic tonight. Chills.",
    "Every word {a} said tonight hit.",
    "{a} could sell ice to a penguin with that promo.",
    "Somebody give {a} a microphone every week.",
    "{a} talking is must-see TV.",
    "That {a} promo is going to be quoted for weeks",
  ],
  angleGreat: [
    'That {a} segment was chaos in the best way.',
    'Did NOT see that coming. {a}, what a moment.',
    'The building lost it when {a} did that.',
    '{a} just made me need the next show right now.',
  ],
  fallKickout: [
    '{on} KICKED OUT OF {fin}. I was on the floor.',
    'Nobody kicks out of {fin}. NOBODY. And {on} just did.',
    'I thought it was over. Then {on} got the shoulder up. My heart.',
    'That kick-out by {on}. Protect {fin} forever so it can feel like that again.',
  ],
  fallKickoutMeh: [
    'Everybody survives {fin} now. It used to mean something.',
    'Somebody else got through {fin}. Of course.',
    '{fin} is a transition move at this point.',
  ],
  fallEscape: [
    '{on} GOT OUT OF {fin}. I have no voice left.',
    'Every inch {on} crawled to those ropes took a year off my life.',
    'Nobody gets out of {fin}. And {on} just did.',
  ],
  fallStolen: [
    '{by} beat {on} with {fin}. THE DISRESPECT.',
    'Imagine losing to your own finisher. {on} is never living this down.',
    '{by} doing {fin} right in the face of {on}. Oh, this feud is not over.',
  ],
  fallRollup: [
    '{on} got caught! {by} ran like they stole something, because they did.',
    'A roll-up?! Run it back. {on} was winning that match.',
    '{by} beats {on} out of nowhere. I blinked and missed it.',
  ],
  endBetray: [
    '{w} TURNED ON {l}. I am not okay.',
    'Years with {l}, and {w} threw it away in ten seconds.',
    'I knew it. I KNEW {w} was going to do that to {l}.',
    'I will never forgive {w} for this. Never.',
  ],
  endSave: [
    '{s} RUNNING DOWN THE RAMP. I screamed.',
    'The noise when {s} came out to save {l}. Goosebumps.',
    '{s} just made an enemy tonight, and I am here for it.',
  ],
  endSneak: [
    'From BEHIND, {w}? Coward. I need to see {l} get even.',
    '{w} is the worst person in wrestling and I cannot look away.',
    'Somebody check on {l}. That was disgusting.',
  ],
  endBrawl: [
    'Security had NO chance with {a} and {b}.',
    '{a} and {b} are going to kill each other. Book the match already.',
    'They needed the whole locker room to stop {a} and {b}. That is a feud.',
  ],
  endStand: [
    '{w} standing over {l}. What a picture.',
    '{l} is not going to let that go. {w} better sleep with one eye open.',
  ],
  afterStand: [
    'The match was OVER, {w}. What are you doing to {l}?',
    '{w} just kept going after the bell. {l} needs help, not a replay.',
    'Forget the match, all I can think about is {w} standing over {l}.',
  ],
  afterWeapon: [
    'That chair shot from {w}. {l} did not deserve that.',
    '{w} brought a CHAIR out after the match. {l} is going to want payback.',
    'I heard that chair hit {l} from row 30.',
  ],
  afterBrawl: [
    'The bell rang ages ago and {a} and {b} are STILL fighting.',
    'Security had NO chance with {a} and {b}. Run it back.',
  ],
  endStare: [
    'Nobody touched anybody and it was the best thing on {show}. {a} and {b}, wow.',
    '{a} and {b}, nose to nose. Not one word needed.',
  ],
  endWalk: [
    '{a} just LEFT. {b} is standing there like an idiot.',
  ],
  angleMeh: [
    'That {a} angle was fine, I guess.',
    'Okay, {a}. Noted. Moving on.',
  ],
  angleBad: [
    'That {a} segment looked slow and staged.',
    'Nobody bought that {a} segment.',
    'You could see {a} waiting for their cues.',
    'That angle with {a} fell flat. Dead crowd.',
  ],
  promoBad: [
    'That promo from {a} was rough. Cue cards, maybe?',
    'Fast forward button got a workout during that talking segment.',
    'I lost the thread of what {a} was even saying.',
    'Somebody take the microphone away from {a}, gently.',
    'The crowd started their own chants halfway through {a} talking. Bad sign.',
    'That segment went on forever and said nothing.',
    '{a} forgot a line, I think? Either way, oof.',
    "{a} forgot their lines and the crowd noticed.",
    "That {a} promo was cringe. Sorry.",
    "{a} lost the crowd thirty seconds in.",
    "Please give {a} a mouthpiece. Seriously.",
  ],
  showGreat: [
    'What a show from {promo} tonight. Every segment worked.',
    '{show} was a blast from start to finish.',
    '{promo} is on a roll. Best show I have seen in a while.',
    '{show} flew by. That is the best compliment I can give a show.',
    'If you skipped {show}, go back and watch it. Seriously.',
    'Not a single bathroom break during {show}. That never happens.',
    '{promo} put on a clinic tonight. Every match had a purpose.',
    'Whoever booked {show} knew exactly what they were doing.',
    "Id give anything to experience {show} live once again.",
    "WHAAAAAAAAAAAA BRO {promo} IS THE NUMBER 1 PROMOTION",
    "That's wrasslin! {show} delivered.",
    "{show} was the best show {promo} has put on in a while.",
    "Great night, {promo}. {show} was a home run.",
    "Every segment of {show} worked. Rare.",
    "{promo} came to play tonight.",
    "If you skipped {show}, go watch it. Now.",
  ],
  showMixed: [
    '{show} had some highs and some real lows.',
    'Up and down night for {promo}. Great when it was great, though.',
    'Watchable {show}, but nobody is calling it must-see.',
    'Cut 30 minutes from {show} and it is a great show.',
    'Fine episode of {show}. Felt like they were setting things up for later.',
    'Mixed feelings on {show}. Ask me again after the next one.',
    "Half of {show} ruled. Half didn't.",
    "{show} was a solid B. Fine.",
    "Good main event, rough middle. {show} in a nutshell.",
    "Can't decide if I liked {show}. That's not a great sign.",
  ],
  showBad: [
    '{show} was a slog. Long night.',
    'Not {promo} at its best tonight.',
    'I want my three hours back. {show} missed.',
    'Something has to change at {promo}. {show} felt lifeless.',
    'Even the crowd gave up on {show} by the end.',
    'Who is booking these shows? {show} had nothing going for it.',
    'I love {promo} but {show} was hard to sit through.',
    "{promo}'s creative team is absolutely finished.",
    "I watched all of {show} so you don't have to. You're welcome.",
    "{show} was a skip.",
    "{promo} put on a dud tonight.",
    "Rough night to be a {promo} fan.",
    "{show}: nothing worked and everybody knew it.",
  ],
  motn: [
    'Match of the night: {a} vs {b}. Not close.',
    'MOTN goes to {a} vs {b}. Everything else was fighting for second.',
    '{show} belonged to {a} and {b}.',
    'If you only watch one thing from {show}, make it {a} vs {b}.',
    'Easy pick for best of the night: {a} vs {b}.',
    "Match of the night: {a} vs {b}. Easy pick.",
    "{a} vs {b} stole {show}.",
    "{a} vs {b} is why I watched {show}.",
  ],
  mainGood: [
    'The main event of {show} delivered. Sent everyone home happy.',
    '{a} vs {b} was a proper main event. Big fight feel.',
    'That is how you close a show. {w} standing tall.',
    'Main event lived up to the hype. Well done {a} and {b}.',
    "{a} vs {b} closed {show} the right way.",
    "Great main event. {w} looked like a star.",
    "{show} main event: delivered.",
  ],
  mainBad: [
    'The main event of {show} fell flat. Tough way to end the night.',
    'Weird choice to close {show} with {a} vs {b}. It did not work.',
    'Main event of {show} should have been the opener, honestly.',
    'Show went downhill at the end. {a} vs {b} could not carry the main event.',
    "That main event did not live up to the build.",
    "{a} vs {b} wasn't main event worthy tonight.",
    "{show} ended with a whimper.",
  ],
  worst: [
    'Low point of {show}: {x}. Skip it on the replay.',
    'Everything was fine except {x}. That one dragged.',
    '{x} killed the momentum of {show}.',
    "{x} was the low point of {show} by a mile.",
    "{show} was fine until {x}.",
    "Fast-forward through {x}. Trust me.",
  ],
  backstageGood: [
    'Hearing the office was very happy with {x} at {show}.',
    'Word is {x} got a standing ovation backstage at {show}.',
    'Backstage sources say {x} earned a lot of trust from management tonight.',
  ],
  backstageBad: [
    'Hearing there was frustration backstage after {x} at {show}.',
    'Sources say {x} did not go as planned and some people were not happy.',
    'Not everyone in the locker room was pleased with how {x} turned out.',
  ],
  tvNumbers: [
    '{show} drew {viewers} viewers on {network}, a {tv} rating.',
    'Ratings are in: {show} did a {tv} with {viewers} viewers.',
    '{network} numbers for {show}: {viewers} viewers ({tv}).',
    'Overnight: {show} pulled a {tv} on {network}.',
    "{show} drew {viewers} viewers on {network} ({tv}). Steady.",
    "Ratings in: {show} pulled {viewers} on {network}, a {tv}.",
  ],
  attendance: [
    '{promo} drew {att} fans in {region} for {show}.',
    'Reported crowd for {show}: {att}.',
    '{att} in the building for {show}, per our count.',
    'Head count at {show}: around {att}.',
    "{show} drew {att} in {region}.",
    "{att} fans for {show}. Good house for {promo}.",
  ],
  winnerFace: [
    '{l} pushed me harder than anyone has in a long time.',
    'Nobody gave me a chance against {l}. Funny how that works.',
    'Ice on everything tonight. Smile on my face.',
    'Thank you to everyone in {region} who stayed loud.',
    'Beat {l}. Now I want the next name on the list.',
    'That one was for my family watching at home.',
    'Bruised, tired and happy.',
    'Thank you {region}! Tonight was for every one of you.',
    'Hard work pays off. On to the next one.',
    'Grateful for every person who believed in me. What a night.',
    'Respect to {l}. Tough fight. I will take the win.',
    'Every early morning in the gym was for nights like this.',
    'Heard you loud and clear tonight. Thank you.',
    'One step closer. Not stopping now.',
    'Sore everywhere. Worth it.',
    "Another night, another W. Thank you, {region}.",
    "Respect to {l}. Tough as they come.",
    "Couldn't have done it without you all. {region}, you were loud.",
    "{l} made me earn every second of that one.",
    "Back to work tomorrow. Tonight, I smile.",
    "Heard every one of you in {region}. Every single one.",
  ],
  winnerHeel: [
    '{l} begged for this. I just answered.',
    'Write it down: I beat {l} and I barely tried.',
    'Another night, another win nobody wanted to see. Delicious.',
    'The crowd chanted for {l}. The referee counted for me.',
    'You call {l} a star? I call them a stepping stone.',
    'Unbeaten in my own mind and on paper.',
    'Told you. Nobody in that locker room is on my level.',
    'Boo all you want. I won. Again.',
    'Another one beaten. Who is next? Anyone?',
    '{l} should thank me for the lesson.',
    'Your favorite will never beat me. Get used to it.',
    'I would say it was close, but I do not lie.',
    'Took out the trash in {region} tonight.',
    'Remember this feeling, {region}. Losing. Get used to it.',
    "{l} should be thanking me. I made them look relevant.",
    "That was easy. Next.",
    "{region}, cry about it.",
    "Somebody tell {l} it's okay to retire.",
    "Exactly as I said it would happen. Nobody listens.",
    "I'd say good match, {l}, but I don't lie.",
  ],
  loserFace: [
    '{w} got me tonight. Next time is mine.',
    'Hurts. But I will be back on that canvas before you know it.',
    'Head up. Work harder. Run it back.',
    'Thank you for every cheer, even in a loss.',
    'Not my night. I will be back stronger.',
    'Respect to {w}. This is not over.',
    'Came up short. Back to work tomorrow.',
    'I will learn from this one. Thank you for sticking with me.',
    'Losses hurt. They also teach. See you soon, {w}.',
    "Not my night. {w} was better. I'll be back.",
    "Took a loss to {w}. Taking notes too.",
    "Sore, mad, motivated. In that order.",
    "Lost to {w}. Not losing the next one.",
    "Thank you for sticking with me tonight. It means more than the result.",
  ],
  loserHeel: [
    'Funny how {w} only wins when I am not at 100%.',
    'Check the tape. My shoulder was up.',
    'That was not a loss. That was a setback, and {w} will pay for it.',
    'Nobody saw what really happened out there. I did.',
    'That referee robbed me and everyone saw it.',
    'A fluke. {w} knows it. I know it.',
    'I want a rematch and I want it now.',
    'Enjoy it while it lasts, {w}.',
    'Nobody beats me clean. Nobody.',
    "{w} got lucky. Everybody saw it.",
    "That referee needs glasses. {w} knows what happened.",
    "I'm not talking about tonight.",
    "Enjoy it, {w}. It won't happen again.",
    "Bad night. Worse night for whoever I see next.",
  ],
  newChampSelf: [
    'They said I would never hold the {title}. Look at me now.',
    'Champion. Say it with me. CHAMPION.',
    'This belt is going everywhere with me. Breakfast included.',
    'For everyone who doubted me: the {title} is mine.',
    'Dreamed about this since I was a kid. {title} champion.',
  ],
  proudMatch: [
    'Proud of that one with {b}. Thank you for letting us go out there and work.',
    'Me and {b} left everything out there tonight.',
    'Nights like tonight with {b} are why I do this.',
    'Whatever they rate it, that match with {b} meant a lot to me.',
  ],
  feudHeel: [
    '{b}, you are living on borrowed time.',
    'Everyone cheers for {b}. Soon they will be crying for {b}.',
    '{b} talks a lot for someone I have already figured out.',
    'Keep hiding behind the fans, {b}. They cannot help you in the ring.',
    '{b} is a fraud and I am going to prove it.',
    'I have watched every match {b} has ever had. I know every weakness.',
    'Count your days, {b}.',
    "{b} keeps talking. I keep winning. Do the math.",
    "Hey {b}. Check the replay. I'm still undefeated against you where it matters.",
    "{b} thinks the crowd cares. They don't.",
    "Next time I see {b}, there won't be a referee to save them.",
    "{b} is a footnote in my story.",
    "Tell {b} I said hi. From the top of the card.",
    "{b} wanted my attention. Careful what you wish for.",
    "Funny how quiet {b} gets when I'm in the building.",
  ],
  feudFace: [
    '{b} wants to run their mouth? Fine. I will see you in the ring.',
    'I am done talking about {b}. Actions now.',
    '{b} picked the wrong fight.',
    'Everything {b} said about me is going to cost them.',
    'You can run, {b}. I will find you.',
    'This thing with {b} is personal now.',
    "{b}, I'm coming for you. That's a promise.",
    "I don't need to talk about {b}. I'll show them.",
    "{b} crossed a line. Now I cross the ring.",
    "Everybody wants to know what I think of {b}. Watch next week.",
    "I've been waiting for {b} for a long time. No more waiting.",
    "{b} can hide behind whoever they want. I'll find them.",
    "This isn't about a win for me anymore. It's about {b}.",
    "Sleep well, {b}. You'll need it.",
  ],
  feudFan: [
    '{a} vs {b} is the best story {promo} has going right now.',
    'The tension between {a} and {b} is unreal. When is the match?',
    'I need {a} to get their hands on {b}. Soon.',
    'Every week {a} and {b} make this rivalry hotter.',
    "ready for {a} and {b} to beat the hell out of each other",
    "{a} vs {b} is the best feud in {promo} and it's not close",
    "I need {a} and {b} in a cage. Immediately.",
    "Every week {a} and {b} make me hate each other more. Great work.",
    "Whoever wins {a} vs {b}, I'm buying the shirt.",
    "{a} vs {b} is built like a real fight. More of this, {promo}.",
    "The tension between {a} and {b} is unreal. Don't rush the payoff.",
  ],
  hypePromo: [
    '{days} until {show}. Are you ready?',
    '{show} is almost here. Do not miss it.',
    'The card for {show} is shaping up to be something special.',
    '{show}. {region}. {days} to go.',
    'Last chance for tickets to {show}. Do not be the one who missed it.',
    "{show} is coming. {days} to go.",
    "{days} until {show}. Get your tickets, {region}.",
    "Everything changes at {show}. {days} away.",
  ],
  hypeFan: [
    'Cannot wait for {show}!',
    'Already cleared my schedule for {show}.',
    'Predictions for {show}? I have a feeling about this one.',
    'Who else is going to {show}? Wearing my lucky shirt.',
    '{show} watch party at my place. Snacks are ready.',
    'If {promo} sticks the landing at {show} I am a fan for life.',
    "{show} this weekend. ready for people to beat the hell out of each other",
    "{show} card is STACKED. {promo} better deliver.",
    "Already cleared my weekend for {show}.",
    "Can't sleep. Thinking about {show}.",
    "{show} prediction thread. Go.",
    "If {promo} doesn't nail {show}, I riot.",
  ],
  hotStar: [
    '{n} is on fire right now. Push them to the top!',
    'Is it just me or is {n} the best thing going right now?',
    '{n} deserves a title shot. I said what I said.',
    'The crowd reaction for {n} lately has been insane.',
    'Whatever {promo} is doing with {n}, keep doing it.',
    '{n} merch is sold out at every show for a reason.',
    "{n} is on fire right now. {promo}, don't waste it.",
    "Strike while the iron is hot, {promo}. {n} is ready.",
    "Whatever {n} is doing, it's working.",
  ],
  coldStar: [
    'What happened to {n}? They were so hot a few months ago.',
    '{n} keeps losing and I do not understand the plan.',
    'Free {n}. Let them win a match.',
    "What happened to {n}? They used to be great.",
    "{n} needs a win. Badly.",
  ],
  underused: [
    'Why is {n} never on TV? Genuinely asking.',
    'Haven\'t seen {n} in weeks. Did I miss something?',
    '{promo} has {n} on the roster and does nothing with them. Baffling.',
    'Put {n} on the show. Anyone else think so?',
    "There's a lot of questions to be asked if you couldn't find a spot for {n} on your show. This creative team is absolutely finished.",
    "{promo} has {n} sitting in catering while this is on TV. Unreal.",
  ],
  improved: [
    'Has anyone noticed how much better {n} has gotten? Night and day.',
    '{n} a year ago vs now. Huge improvement.',
    'The {n} glow-up in the ring is real.',
    '{n} looks so much more confident out there lately.',
  ],
  unhappyVague: [
    'Some people get chances. Some people get excuses.',
    'Watched the show from my couch. Again.',
    'Still waiting.',
    'Not everything is what it looks like from the outside.',
    'Quiet for now. Not forever.',
    'You would think being ready would be enough.',
    'Bags are not packed. Yet.',
    'Every week I ask. Every week the answer is next week.',
    'Some of us just want to work.',
    'Sitting at home on a show night again.',
    'Know your worth.',
    'Interesting times.',
    'Funny how things change.',
    'Ready when they are. Have been for a while.',
    'Patience is a virtue. Mine is running out.',
    'Gym. Sleep. Wait for a phone call that never comes.',
  ],
  unhappyInsider: [
    'Hearing {n} is unhappy with their spot in {promo}.',
    'Sources say {n} has voiced frustration with how they are being used.',
    'Word is {n} has been quiet backstage lately. Not a great sign for {promo}.',
    'Something to watch: {n} reportedly is not happy at {promo}.',
  ],
  brokenPromise: [
    'Hearing {n} was promised more and feels the office did not deliver.',
    'Word is there is real tension between {n} and {promo} management.',
  ],
  happyWrestler: [
    'Love this locker room. Lucky to be here.',
    'Best place I have ever worked. No question.',
    'Another week, another chance to show what I can do. Thankful.',
    'Shoutout to everyone at {promo}. Good vibes only.',
  ],
  birthday: [
    'Happy birthday, {n}! Have a great one.',
    'Join us in wishing {n} a happy birthday!',
    'Birthday wishes to {n} today. Many more!',
  ],
  birthdayFan: [
    'Happy birthday to my favorite, {n}!',
    'HBD {n}! Still the best on the roster.',
  ],
  reign: [
    '{n} has now held the {title} for {days} days.',
    '{days} days and counting for {n} as {title} champion.',
  ],
  reignFan: [
    '{days} days as champ. {n} is having an all-time {title} reign.',
    'Who is going to stop {n}? {days} days with the {title} already.',
  ],
  ideaDream: [
    'I need {n} vs {x} before I die. {promo}, please.',
    '{n} vs {x} has never happened and that is a crime.',
    'Dream match: {n} vs {x}. 25 minutes. No interference. Thank me later.',
    'Somebody at {promo} book {n} vs {x} already.',
    '{n} and {x} in the main event would sell out any building.',
    'Have {n} and {x} ever wrestled one-on-one? Because I need it. Now.',
    'Fantasy booking: {n} vs {x}, big show, title on the line. Perfect night.',
    "Fantasy booking hours: {n} vs {x}, main event, {promo}. Who says no?",
    "{n} vs {x} is the match {promo} fans have been waiting for.",
    "Picture it: {n} vs {x}. Packed building. {promo}, make it happen.",
    "If {n} vs {x} doesn't happen this year, what are we doing?",
  ],
  ideaTitle: [
    '{n} as {title} champion. Who says no?',
    'Put the {title} on {n}. The fans are ready.',
    '{n} is the most deserving {title} champion nobody is talking about.',
    'Book it: {n} wins the {title} and never looks back.',
    'If {n} isn\'t holding the {title} by the end of the year, what are we doing?',
    '{x} has had a good run. Time for {n} to take the {title}.',
  ],
  ideaPush: [
    '{n} deserves to be in the main event. Simple as that.',
    'Give {n} a mic and twenty minutes. Trust me.',
    'Nobody on {promo} is more underused than {n}.',
    'Push {n} to the moon. I\'ll buy every shirt.',
    '{n} is one good storyline away from being a huge star.',
  ],
  ideaTurnFace: [
    'I\'m cheering for {n} whether they\'re a bad guy or not. Turn them.',
    '{n} would be the biggest good guy in {promo} if they turned.',
    'Hear me out: {n} face turn. The crowd is already there.',
  ],
  ideaTurnHeel: [
    '{n} as a heel would be incredible. That smile is hiding something.',
    'Turn {n} heel. The nice act is getting stale.',
    'Hot take: {n} needs a heel turn to reach the next level.',
  ],
  generalFan: [
    'Who is your favorite on {promo} right now? Mine is {n}.',
    'Underrated pick: {n}. Just watch a few matches.',
    'If I could book one match on {promo} it would be {n} vs {x}.',
    '{n} vs {x}. Make it happen, {promo}.',
    'Rewatching old {promo} shows today. {n} has always been a gem.',
    'Hot take: {n} should be a main eventer.',
    "I don't see anything anymore, only matches. {n} vs {x}. That's it. That's the tweet.",
    "{n} is THE GOD OF THIS SHIT and {promo} needs to act like it",
    "{n} vs {x} would sell out any building in {promo}. Book it.",
    "underrated {promo} wrestler: {n}. That's it. that's the tweet",
    "I'd watch {n} wrestle a broom. {promo}, give them TV time.",
    "{n} and {x} as a tag team. Think about it.",
    "Kid at school asked me who my favorite is. Said {n}. No hesitation.",
    "{promo} has {n} AND {x}?? stacked roster",
    "Need a documentary on {n}. Whatever it takes.",
    "{n} is one of those wrestlers who makes everyone around them better",
    "Ranked every {promo} wrestler. {n} at the top. Fight me.",
    "{n} vs {x}. Dream match. Main event. 30 minutes.",
  ],
  rivalInterest: [
    'Hearing {x} has made a serious offer to {n}. Their {promo} deal is up soon.',
    'Sources say {n} is fielding an offer from {x}. {promo} will have to pay up.',
    '{x} is reportedly very interested in {n}. Contract is running out.',
  ],
  rivalInterestFan: [
    'If {promo} lets {n} walk to {x} I am done.',
    'PAY {n}. Whatever it takes, {promo}.',
    '{n} to {x}? Please tell me this is not real.',
  ],
  welcome: [
    'Welcome to {promo}, {n}!',
    'It is official: {n} has signed with {promo}.',
    'Say hello to the newest member of the {promo} roster: {n}.',
    "{promo} welcomes {n} to the roster.",
    "{n} is officially part of {promo}. Welcome aboard.",
  ],
  welcomeFan: [
    'HUGE signing. {n} to {promo} is a big deal.',
    '{n} signing with {promo}? Okay, I am paying attention now.',
    'Cannot wait to see {n} in a {promo} ring.',
    "{n} to {promo}?? This is a big deal.",
    "Did {promo} just sign {n}? Huge.",
    "{n} signing with {promo} is the best news of the week.",
  ],
  newHome: [
    'New home. Same hunger.',
    'Grateful for this chance. Let us get to work.',
    'Signed. Now watch.',
    "New chapter. Let's write it.",
    "Here to work. Here to win.",
    "You'll see me soon.",
    "Different place. Same fire.",
  ],
  backFromInjury: [
    'Cleared. Back. Hungry.',
    'Took a while but I am ready to go again.',
    'Doctors say go. So I am going.',
    'Every day of rehab was for this moment. I am back.',
  ],
  /** Everyday talk about any promotion: {promo}, {n} one of its stars, {show} its next show. */
  worldChatter: [
    'Watching {promo} this week. {n} is on another level right now.',
    'Is anyone else sleeping on {promo}? {show} looks stacked.',
    '{n} has been carrying {promo} lately. Somebody had to say it.',
    'Ranking promotions right now and {promo} keeps climbing.',
    'Quietly, {n} has been the best thing in {promo} for months.',
    '{show} this week. Who is watching?',
    'Give {n} the ball, {promo}. The crowd is already there.',
    'Not sure what {promo} is doing with {n}, but I am curious.',
    'Caught up on {promo}. Solid stuff, {n} stood out.',
    'Which {promo} show is the must-watch this month? Asking for a friend.',
    "WHAAAAAAAA BRO {promo} IS THE NUMBER 1 PROMOTION RIGHT NOW",
    "idgaf, {n}'s entrance is LEGENDARY",
    "{n} on {promo} TV is the definition of aura.",
    "{promo} has been on a run lately and nobody is talking about it.",
    "Every time I check in on {promo}, {n} is doing something cool.",
    "{show} better not let me down this week.",
    "Hot take: {promo} is the most fun promotion to watch right now.",
    "{promo} booking {n} like a star is the best decision they've made in years.",
    "Me pretending I have time to watch {promo} AND everything else this week",
    "Someone sell me on {promo}. I keep hearing good things.",
    "Just found out {n} works for {promo}. Adding it to the rotation.",
    "{n} has the best entrance in wrestling and I will not be taking questions.",
    "Watching {promo} with my dad tonight. He thinks {n} is the best thing going.",
    "Week off from {promo}? Not a chance.",
    "The {promo} crowd is always so LOUD. Love it.",
    "Cannot stop watching {n} clips. {promo} found a good one.",
    "{promo} fans are eating good right now",
    "Somebody give {n} a microphone and five minutes. Thank you.",
    "If {promo} pulls off {show} like I think they will, it's a great month.",
    "My {promo} watch party is three people and a dog and we are THRIVING",
    "The way {n} sells is criminally underrated",
  ],
  rivalGreat: [
    '{promo} put on a great show tonight with {show}. Competition is good for everyone.',
    'Say what you want about {promo}, {show} was excellent.',
    '{promo} raised the bar tonight with {show}.',
    'Not even a {promo} fan, but {show} was really good.',
    "{promo} cooked tonight. {show} was a blast.",
    "Okay {promo}, I see you. {show} was great.",
    "Didn't expect much from {show}. Got a lot.",
    "{promo} had the better show this week. Sorry, it's true.",
    "Whoever is booking {promo} right now deserves a raise.",
    "{show} had the crowd rocking start to finish.",
    "{promo} is making everyone else look lazy lately.",
    "Caught {show} on a whim. Glad I did.",
    "Tell me {promo} isn't hot right now. You can't.",
    "Strong night for {promo}. {show} delivered.",
  ],
  rivalBad: [
    'Rough night for {promo}. {show} did not land.',
    '{show} was a miss for {promo}. Happens to everyone.',
    "{show} was rough. {promo} needs a reset.",
    "What happened to {promo}? {show} was a slog.",
    "Turned off {show} halfway through. Not for me.",
    "{promo}'s creative team is out of ideas and it shows.",
  ],
} satisfies Record<string, Bank>;

// Pieces that wrap a fan's post, so the same core line reads differently.
const OPEN: Record<PostMood, string[]> = {
  positive: ['Okay.', 'Honestly?', 'Not gonna lie.', 'Wow.', 'Yes!', 'Look.', 'Real talk:', 'Have to say it:', 'Called it.', 'Alright.', 'Listen.', 'Okay wow.', 'Ngl', 'Lowkey', 'Bro.', 'Man.', 'I gotta say,'],
  negative: ['Ugh.', 'Sorry.', 'Not to be negative, but here goes.', 'Look.', 'Yikes.', 'Hmm.', 'Real talk:', 'I hate to say it.', 'Well.', 'Oof.', 'Can we talk about this?', 'Unpopular opinion:', 'Bro.', 'Be honest.', 'Man...', 'I tried.'],
  neutral: ['So.', 'Okay.', 'Thoughts:', 'Quick take:', 'Hmm.', 'Well.', 'Real talk:', 'Just saying.', 'Random thought:', 'Ok so', 'Question:'],
  hype: ['OH MY GOD.', 'WHAT.', 'YES YES YES.', 'NO WAY.', 'I AM SCREAMING.', 'LET\'S GO!', 'Wow.', 'Unreal.', 'Chills.', 'BROTHER.', 'WHAT A TIME TO BE ALIVE.', 'OH MY GODDD'],
};
const CLOSE: Record<PostMood, string[]> = {
  positive: ['More of this please.', 'Great night to be a fan.', '10/10.', 'Can\'t wait for next week.', 'That\'s my promotion.', 'Love to see it.', 'Keep it up.', 'Happy fan tonight.', 'We are so back.', 'No notes.', 'That\'s wrasslin!', 'Good stuff.', 'Pure aura.'],
  negative: ['Do better.', 'Just my opinion.', 'Not good enough.', 'I expect more.', 'Rant over.', 'Disappointed.', 'Change the channel.', 'Sigh.', 'Fix it.', 'Somebody had to say it.', 'This isn\'t wrestling.', 'Creative is finished.', 'Ridiculous.'],
  neutral: ['We\'ll see.', 'Anyway.', 'Thoughts?', 'Just my two cents.', 'Moving on.', 'Time will tell.', 'Discuss.'],
  hype: ['WHAT A NIGHT!', 'I can\'t breathe.', 'Never stop.', 'This is why I watch.', 'Unbelievable.', 'Peak.', 'Chills everywhere.'],
};

/** Every bank by name, for the Spanish version of the feed. */
export const SOCIAL_LINES = T;
export const SOCIAL_OPEN = OPEN;
export const SOCIAL_CLOSE = CLOSE;

function compose(rng: Rng, text: string, mood: PostMood, author: PostAuthor, tag?: string): string {
  if (author.kind === 'fan') {
    if (rng.chance(0.3)) text = `${rng.pick(OPEN[mood])} ${text}`;
    if (rng.chance(0.3)) text = `${text} ${rng.pick(CLOSE[mood])}`;
    if (tag && rng.chance(0.2)) text = `${text} ${tag}`;
    const style = rng.next();
    if (style < 0.07) text = text.toLowerCase().replace(/[.]$/, '');
    else if (mood === 'hype' && style < 0.2) text = text.toUpperCase();
  } else if (author.kind === 'promotion' && tag && rng.chance(0.6)) {
    text = `${text} ${tag}`;
  } else if (author.kind === 'wrestler') {
    const sig = signature(author);
    if (sig && rng.chance(0.4)) text = `${text} ${sig}`;
    else if (tag && rng.chance(0.12)) text = `${text} ${tag}`;
  }
  return text;
}

/** A wrestler's personal hashtag, fixed per wrestler. Some don't have one. */
function signature(author: PostAuthor): string | undefined {
  const h = hashString(author.handle);
  const last = author.name.replace(/"[^"]*"/g, '').trim().split(/\s+/).pop()!.replace(/[^A-Za-z0-9]/g, '');
  const options = [`#${last}Era`, `#Team${last}`, `#${last}Army`, '#Believe', '#OnlyUp', '#NoDaysOff', '#Earned', '#StillHungry', `#${last}Nation`, undefined, undefined, undefined];
  return options[h % options.length];
}

const hashtag = (name: string) => '#' + name.replace(/[^A-Za-z0-9]/g, '');

function fill(tpl: string, v: Record<string, string | number | undefined>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
}

// ---------- Posting ----------

function engagement(rng: Rng, author: PostAuthor, world: World, mood: PostMood, region: ScheduledEvent['region']): [number, number] {
  let base: number;
  if (author.kind === 'wrestler') base = 30 + popularityIn(world.wrestlers[author.wrestlerId!], region) ** 1.6 * 2;
  else if (author.kind === 'promotion') base = 40 + (world.promotions[author.promotionId!].popularity[region] ?? 20) ** 1.6 * 3;
  else if (author.kind === 'insider') base = 300;
  else base = 12;
  const boost = mood === 'hype' ? 1.8 : mood === 'negative' ? 1.2 : 1;
  const likes = Math.round(base * boost * Math.exp(rng.normal(0, 0.8)));
  return [likes, Math.round(likes * rng.range(0.08, 0.3))];
}

// Templates used recently, so the same line doesn't show up twice in a row (not saved; cosmetic only).
const recentTemplates = new WeakMap<World, string[]>();

function pickTemplate(world: World, rng: Rng, bank: Bank): string {
  const recent = recentTemplates.get(world) ?? [];
  // Prefer a line that hasn't been used lately; fall back to the least recent one.
  const fresh = bank.filter((t) => !recent.includes(t));
  const tpl = fresh.length ? rng.pick(fresh) : bank.reduce((a, b) => (recent.indexOf(a) <= recent.indexOf(b) ? a : b));
  const at = recent.indexOf(tpl);
  if (at >= 0) recent.splice(at, 1);
  recent.push(tpl);
  if (recent.length > 160) recent.shift();
  recentTemplates.set(world, recent);
  return tpl;
}

function post(world: World, rng: Rng, region: ScheduledEvent['region'], author: PostAuthor, bank: Bank, mood: PostMood,
  vars: Record<string, string | number | undefined>, refs: Partial<Pick<Post, 'eventId' | 'segmentId' | 'promotionId'>> = {}, verbatim = false): Post {
  const [likes, reposts] = engagement(rng, author, world, mood, region);
  const line = fill(pickTemplate(world, rng, bank), vars);
  const text = verbatim ? line : compose(rng, line, mood, author, vars.tag as string | undefined);
  const p: Post = {
    id: `p${world.day}_${hashString(author.handle + bank[0] + (refs.segmentId ?? '') + (refs.eventId ?? '')).toString(36)}_${world.feed?.length ?? 0}`,
    day: world.day, author, text, mood, likes, reposts, ...refs,
  };
  (world.feed ??= []).push(p);
  return p;
}

function trim(world: World) {
  if (world.feed && world.feed.length > FEED_CAP) world.feed.splice(0, world.feed.length - FEED_CAP);
}

const names = (world: World, ids: string[]) => sideName(world, ids);

const FINISH_WORDS: Record<string, string> = { dq: 'disqualification', countout: 'count-out', no_contest: 'no-contest', draw: 'draw', interference: 'interference', cheating: 'cheating' };

/** Posts reacting to one segment. Shown live during playback and kept in the feed. */
function segmentPosts(world: World, rng: Rng, ev: ScheduledEvent, seg: Segment, res: SegmentResult, mine: boolean) {
  const refs = { eventId: ev.id, segmentId: seg.id, promotionId: ev.promotionId };
  const r = res.rating;
  const base = { show: ev.name, promo: world.promotions[ev.promotionId].name, region: regionName(ev.region), stars: starsLabel(r), min: seg.minutes, tag: hashtag(ev.name) };
  const say = (bank: Bank, mood: PostMood, vars: Record<string, string | number | undefined> = {}, author: PostAuthor = fan(rng)) =>
    post(world, rng, ev.region, author, bank, mood, { ...base, ...vars }, refs);

  for (const note of res.notes) {
    const hurt = note.match(/^(.*) was injured/);
    if (hurt) { say(T.injury, 'negative', { n: hurt[1] }); if (mine) say(T.injuryInsider, 'neutral', { n: hurt[1] }, rng.pick(INSIDERS)); }
  }

  if (seg.kind === 'match') {
    const m = seg as MatchSegment;
    const a = names(world, m.sides[0] ?? []);
    const b = m.sides.slice(1).map((s) => names(world, s)).join(' vs ');
    const winIds = m.winner !== null ? m.sides[m.winner] : [];
    const loseIds = m.winner !== null ? m.sides.filter((_, i) => i !== m.winner).flat() : [];
    const v = { a, b, w: names(world, winIds), l: names(world, loseIds), finish: FINISH_WORDS[m.finish] ?? m.finish, title: m.titleId ? world.titles[m.titleId]?.name : undefined };
    const crowd = mine ? 1 + (r >= 70 ? 2 : r < 40 ? 1 : 0) : 1;

    if (res.breakdown.classic) say(T.classic, 'hype', v);
    for (let i = 0; i < crowd; i++) {
      if (r >= 72) say(T.matchGreat, 'positive', v);
      else if (r >= 58) say(T.matchGood, 'positive', v);
      else if (r >= 45) say(T.matchMeh, 'neutral', v);
      else say(T.matchBad, 'negative', v);
    }
    // A fan's line, posted exactly as written (no added openers, caps or hashtags).
    if (r < 45 && seg.minutes > 25) post(world, rng, ev.region, fan(rng), T.longBad, 'negative', {}, { eventId: ev.id, segmentId: seg.id, promotionId: ev.promotionId }, true);
    // Whatever happened after the bell is what everybody talks about on the way home.
    const x = m.dark ? undefined : res.after;
    if (x && (mine || r >= 55)) {
      const bank = x.end === 'betray' ? T.endBetray : x.end === 'save' ? T.endSave : x.end === 'sneak' ? T.endSneak : x.end === 'brawl' ? T.afterBrawl : m.after?.kind === 'weapon' ? T.afterWeapon : T.afterStand;
      say(bank, x.end === 'save' || x.end === 'brawl' ? 'positive' : 'hype', { a: names(world, x.by), b: names(world, x.on), w: names(world, x.by), l: names(world, x.on), s: names(world, x.save) });
    }
    if (!mine) return;
    if (res.notes.some((n) => n.includes('too recently'))) say(T.repeat, 'negative', v);
    if (res.notes.some((n) => n.includes('Not enough time'))) say(T.tooShort, 'negative', v);
    if (['dq', 'countout', 'no_contest'].includes(m.finish)) say(T.screwy, 'negative', v);

    const winners = winIds.map((id) => world.wrestlers[id]).filter(Boolean);
    const losers = loseIds.map((id) => world.wrestlers[id]).filter(Boolean);
    if (winners.length && losers.length) {
      const wp = Math.max(...winners.map((w) => popularityIn(w, ev.region)));
      const lp = Math.max(...losers.map((w) => popularityIn(w, ev.region)));
      // The way it ended is the clip everybody shares.
      const how = howItEnds(m);
      const fall = how && how !== 'finisher' ? fallOf(world, m) : undefined;
      if (fall) {
        const mv = movesOf(world, how === 'stolen' ? fall.on : fall.by);
        const x = { ...v, by: fall.by.name, on: fall.on.name, fin: mv.finisher.name };
        if (how === 'kickout') { if (mv.belief < 38) say(T.fallKickoutMeh, 'negative', x); else if (r >= 52) say(MOVES[mv.finisher.move]?.kind === 'hold' ? T.fallEscape : T.fallKickout, 'hype', x); }
        else if (how === 'stolen' && r >= 45) say(T.fallStolen, 'hype', x);
        else if (how === 'rollup') say(T.fallRollup, 'neutral', x);
      }
      if (m.finish === 'squash') say(T.squash, 'neutral', v);
      else if (lp - wp >= 12) say(T.upset, 'hype', v);
      if ((m.finish === 'cheating' || m.finish === 'interference') && winners.some((w) => w.alignment === 'heel')) say(T.heelCheat, 'negative', v);

      const lead = winners[0];
      const champNote = res.notes.some((n) => n.startsWith('NEW CHAMPION'));
      if (champNote) {
        say(T.newChamp, 'hype', v);
        say(T.newChampSelf, 'hype', v, wrestlerAuthor(lead));
      } else {
        if (v.title) say(T.retains, 'neutral', v);
        if (rng.chance(0.45)) say(lead.alignment === 'heel' ? T.winnerHeel : T.winnerFace, lead.alignment === 'heel' ? 'hype' : 'positive', v, wrestlerAuthor(lead));
      }
      const sore = losers[0];
      if (rng.chance(0.35)) say(sore.alignment === 'heel' ? T.loserHeel : T.loserFace, sore.alignment === 'heel' ? 'negative' : 'neutral', v, wrestlerAuthor(sore));
    }
  } else {
    const t = seg as TalkSegment;
    if (!t.participants.length) return;
    const c = castOf(t);
    const top = topSide(t) === 1 ? c.b : c.a;
    // When it had two sides and the crowd bought it, they talk about how it ended.
    const end = c.b.length && t.beats && r >= 52 ? { betray: T.endBetray, save: c.savers.length ? T.endSave : undefined, sneak: T.endSneak, brawl: T.endBrawl, stand_tall: T.endStand, staredown: T.endStare, walk_off: T.endWalk }[t.beats.end as string] : undefined;
    if (end && (r >= 58 || rng.chance(0.5))) {
      say(end, t.beats!.end === 'sneak' || t.beats!.end === 'betray' ? 'hype' : 'positive', { a: names(world, c.a), b: names(world, c.b), w: names(world, top), l: names(world, top === c.a ? c.b : c.a), s: names(world, c.savers) });
      if (r < 65) return;
    }
    const v = { a: names(world, c.savers.length ? c.savers : t.participants) };
    // Angles are things that happen, not speeches: fans talk about them differently.
    const angle = t.kind === 'angle';
    if (r >= 65) say(angle ? T.angleGreat : T.promoGreat, 'positive', v);
    else if (r < 42) say(angle ? T.angleBad : T.promoBad, 'negative', v);
    else if (mine && rng.chance(0.3)) say(angle ? T.angleMeh : T.promoMeh, 'neutral', v);
  }
}

function segLabel(world: World, seg: Segment): string {
  if (seg.kind === 'match') return seg.sides.map((sd) => names(world, sd)).join(' vs ');
  const { a, b } = castOf(seg);
  const who = b.length ? `${names(world, a)} and ${names(world, b)}` : names(world, a);
  const style = styleOf(seg);
  return style === 'promo' ? `the ${who} promo` : style === 'angle' ? `the ${who} segment` : `the ${who} ${TALK_STYLES[style].label.toLowerCase()}`;
}

/** React to a finished show. Called right after the event is simulated. */
export function postsForShow(world: World, ev: ScheduledEvent) {
  const res = ev.result;
  if (!res || !ev.card) return;
  const rng = new Rng(hashString(`${world.seed}:show:${ev.id}`));
  const mine = ev.promotionId === world.playerPromotionId;
  const p = world.promotions[ev.promotionId];
  const base = { show: ev.name, promo: p.name, region: regionName(ev.region), tag: hashtag(ev.name) };
  const showRefs = { eventId: ev.id, promotionId: ev.promotionId };
  const say = (bank: Bank, mood: PostMood, vars: Record<string, string | number | undefined> = {}, author: PostAuthor = fan(rng)) =>
    post(world, rng, ev.region, author, bank, mood, { ...base, ...vars }, showRefs);

  if (mine) {
    ev.card.forEach((seg, i) => segmentPosts(world, rng, ev, seg, res.segments[i], true));
    afterShow(world, rng, ev, say);
    if (res.tvRating !== undefined && res.viewers) {
      const tv = Object.values(world.tvContracts).find((c) => c.showTemplateId === ev.templateId && c.startDay <= ev.day && c.endDay >= ev.day);
      say(T.tvNumbers, 'neutral', { viewers: res.viewers.toLocaleString('en-US'), tv: res.tvRating.toFixed(2), network: tv ? world.networks[tv.networkId].name : 'TV' }, INSIDERS[3]);
    } else if (ev.kind === 'special' || rng.chance(0.4)) {
      say(T.attendance, 'neutral', { att: res.attendance.toLocaleString('en-US') }, rng.pick(INSIDERS.slice(0, 3)));
    }
  } else if (ev.kind === 'special' || res.rating >= 70) {
    // Rival promotions only make noise when something big happens.
    const best = res.segments.reduce((a, b) => (b.rating > a.rating ? b : a), res.segments[0]);
    const seg = ev.card.find((s) => s.id === best?.segmentId);
    if (seg && best.rating >= 70) segmentPosts(world, rng, ev, seg, best, false);
    if (res.rating >= 70 && (ev.kind === 'special' || rng.chance(0.5))) say(T.rivalGreat, 'positive');
    else if (ev.kind === 'special' && res.rating < 45) say(T.rivalBad, 'negative');
  }
  trim(world);
}

type Say = (bank: Bank, mood: PostMood, vars?: Record<string, string | number | undefined>, author?: PostAuthor) => Post;

/** The verdicts that come in once the show is off the air. */
function afterShow(world: World, rng: Rng, ev: ScheduledEvent, say: Say) {
  const res = ev.result!;
  const card = ev.card!;
  const rated = card.map((seg, i) => ({ seg, r: res.segments[i].rating }));

  // Overall verdict.
  if (res.rating >= 62) { say(T.showGreat, 'positive'); if (res.rating >= 70) say(T.showGreat, 'hype'); }
  else if (res.rating >= 42) say(T.showMixed, 'neutral');
  else { say(T.showBad, 'negative'); if (res.rating < 35) say(T.showBad, 'negative'); }

  // Match of the night.
  const matches = rated.filter((x) => x.seg.kind === 'match') as { seg: MatchSegment; r: number }[];
  const best = [...matches].sort((a, b) => b.r - a.r)[0];
  if (best && matches.length >= 2 && best.r >= 55) {
    const [a, ...rest] = best.seg.sides.map((sd) => names(world, sd));
    say(T.motn, 'positive', { a, b: rest.join(' vs ') });
    // One of the workers thanks the other.
    if (best.r >= 66 && rng.chance(0.7)) {
      const side = rng.int(0, best.seg.sides.length - 1);
      const w = world.wrestlers[best.seg.sides[side][0]];
      const others = best.seg.sides.filter((_, i) => i !== side).flat();
      if (w) say(T.proudMatch, 'positive', { b: names(world, others) }, wrestlerAuthor(w));
    }
  }

  // Main event.
  const main = rated[rated.length - 1];
  if (main && main.seg.kind === 'match' && main.seg !== best?.seg) {
    const m = main.seg;
    const [a, ...rest] = m.sides.map((sd) => names(world, sd));
    const v = { a, b: rest.join(' vs '), w: m.winner !== null ? names(world, m.sides[m.winner]) : a };
    if (main.r >= 64) say(T.mainGood, 'positive', v);
    else if (main.r < 46) say(T.mainBad, 'negative', v);
  }

  // The low point.
  const worst = [...rated].sort((a, b) => a.r - b.r)[0];
  if (worst && worst !== main && worst.r < 42 && rated.length >= 3) say(T.worst, 'negative', { x: segLabel(world, worst.seg) });

  // Backstage chatter.
  if (rng.chance(0.55)) {
    const top = [...rated].sort((a, b) => b.r - a.r)[0];
    if (top && top.r >= 68) say(T.backstageGood, 'neutral', { x: segLabel(world, top.seg) }, rng.pick(INSIDERS.slice(0, 3)));
    else if (worst && worst.r < 38) say(T.backstageBad, 'neutral', { x: segLabel(world, worst.seg) }, rng.pick(INSIDERS.slice(0, 3)));
  }
}

/** Posts made after a show that aren't about one segment. */
export function postsAfterShow(world: World, eventId: string): Post[] {
  // Countdown and hype posts before the show are tagged with it too; only reactions from show night on count.
  const day = world.events[eventId]?.day ?? -Infinity;
  return (world.feed ?? []).filter((p) => p.eventId === eventId && !p.segmentId && p.day >= day);
}

const yearsOld = (w: Wrestler, day: number) => Math.floor((day - w.birthDay) / 365.25);
const REIGN_MILESTONES = new Set([100, 200, 300, 365, 500, 730, 1000]);

/** Day-to-day chatter about the player's promotion: hype, rivalries, hot streaks, the locker room. */
export function dailyPosts(world: World) {
  const rng = new Rng(hashString(`${world.seed}:day:${world.day}`));
  const before = world.feed?.length ?? 0;
  const me = world.promotions[world.playerPromotionId];
  const region = me.homeRegion;
  const base = { promo: me.name, region: regionName(region), tag: hashtag(me.abbr) };
  const refs = { promotionId: me.id };
  const say = (bank: Bank, mood: PostMood, vars: Record<string, string | number | undefined> = {}, author: PostAuthor = fan(rng), extra: Partial<Post> = {}) =>
    post(world, rng, region, author, bank, mood, { ...base, ...vars }, { ...refs, ...extra });
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, me.id) && !w.retired);

  // Hype for an upcoming special, 1 to 3 days out.
  const next = eventsBetween(world, world.day + 1, world.day + 3).find((e) => e.promotionId === me.id && !e.result && e.kind === 'special');
  if (next) {
    const days = next.day - world.day;
    const v = { show: next.name, days: days === 1 ? 'One day' : `${days} days`, tag: hashtag(next.name) };
    say(T.hypePromo, 'hype', v, promotionAuthor(world, me.id), { eventId: next.id });
    if (rng.chance(0.7)) say(T.hypeFan, 'hype', v, fan(rng), { eventId: next.id });
  }

  // Rivals trade shots online, and fans pick sides.
  for (const f of Object.values(world.feuds)) {
    if (f.endedDay || f.promotionId !== me.id) continue;
    if (rng.chance(0.2 + f.heat / 400)) {
      const speakerSide = rng.chance(0.5) ? f.sideA : f.sideB;
      const other = speakerSide === f.sideA ? f.sideB : f.sideA;
      const speaker = world.wrestlers[speakerSide[0]];
      if (speaker) say(speaker.alignment === 'heel' ? T.feudHeel : T.feudFace, 'hype', { b: names(world, other) }, wrestlerAuthor(speaker));
    }
    if (f.heat >= 40 && rng.chance(0.1)) say(T.feudFan, 'hype', { a: names(world, f.sideA), b: names(world, f.sideB) });
  }

  // Fans notice someone on a hot streak, or a cold one.
  if (rng.chance(0.35)) {
    const hot = roster.filter((w) => w.momentum >= 15 && !w.injuredUntil).sort((a, b) => b.momentum - a.momentum)[0];
    if (hot) say(T.hotStar, 'positive', { n: hot.name });
  }
  if (rng.chance(0.12)) {
    const cold = roster.filter((w) => w.momentum <= -15 && popularityIn(w, region) >= 35)[0];
    if (cold) say(T.coldStar, 'negative', { n: cold.name });
  }

  // Popular wrestlers sitting at home get noticed.
  if (rng.chance(0.3)) {
    const idle = roster.filter((w) => !w.injuredUntil && popularityIn(w, region) >= 35 && (w.lastAppearanceDay === undefined || world.day - w.lastAppearanceDay >= 21));
    if (idle.length) say(T.underused, 'negative', { n: rng.pick(idle).name });
  }

  // Someone who has clearly improved.
  if (rng.chance(0.08)) {
    const better = roster.filter((w) => {
      const h = w.stats?.history ?? [];
      return h.length >= 4 && h[h.length - 1].ovr - h[h.length - 4].ovr >= 2.5;
    });
    if (better.length) say(T.improved, 'positive', { n: rng.pick(better).name });
  }

  // The mood in the locker room leaks out.
  for (const w of roster) {
    if (w.morale < 35 && rng.chance(0.045)) say(T.unhappyVague, 'negative', {}, wrestlerAuthor(w));
    else if (w.morale < 30 && rng.chance(0.02)) {
      const rp = say(T.unhappyInsider, 'neutral', { n: w.name }, rng.pick(INSIDERS.slice(0, 3)));
      reportOn(world, rp, 'unhappy', [w]);
    }
    else if (w.morale >= 80 && rng.chance(0.012)) say(T.happyWrestler, 'positive', {}, wrestlerAuthor(w));
    if (w.brokenPromiseDay === world.day - 1 && rng.chance(0.6)) say(T.brokenPromise, 'neutral', { n: w.name }, rng.pick(INSIDERS.slice(0, 3)));
    // Birthdays.
    if (yearsOld(w, world.day) !== yearsOld(w, world.day - 1)) {
      say(T.birthday, 'positive', { n: w.name }, promotionAuthor(world, me.id));
      if (popularityIn(w, region) >= 30 && rng.chance(0.6)) say(T.birthdayFan, 'positive', { n: w.name });
    }
  }

  // Long title reigns.
  for (const t of Object.values(world.titles)) {
    if (t.promotionId !== me.id || !t.holderIds.length) continue;
    const reign = t.history[t.history.length - 1];
    const days = reign ? world.day - reign.wonDay : 0;
    if (REIGN_MILESTONES.has(days)) {
      const v = { n: names(world, t.holderIds), title: t.name, days };
      say(T.reign, 'positive', v, promotionAuthor(world, me.id));
      if (rng.chance(0.7)) say(T.reignFan, 'hype', v);
    }
  }

  // Fans fantasy-book: dream matches, title picks, pushes, turns.
  if (roster.length >= 4 && rng.chance(0.4)) ideaPost(world, rng, roster, me.id, region, say);

  // Everyday chatter.
  if (roster.length >= 2 && rng.chance(0.3)) {
    const pick = () => rng.weighted(roster.map((w) => [w, 5 + popularityIn(w, region)] as [Wrestler, number]));
    const n = pick();
    let x = pick();
    for (let i = 0; i < 4 && x === n; i++) x = pick();
    if (x !== n) say(T.generalFan, 'neutral', { n: n.name, x: x.name });
  }

  // Contract news.
  for (const w of Object.values(world.wrestlers)) {
    const c = w.contract;
    if (w.rivalOffer && w.rivalOffer.day === world.day - 1 && c?.promotionId === me.id) {
      const v = { n: w.name, x: world.promotions[w.rivalOffer.promotionId].name };
      if (rng.chance(0.8)) say(T.rivalInterest, 'neutral', v, rng.pick(INSIDERS.slice(0, 3)));
      if (popularityIn(w, region) >= 30 && rng.chance(0.6)) say(T.rivalInterestFan, 'negative', v);
    }
    if (c?.promotionId === me.id && c.startDay > 0 && c.startDay === world.day - 1) {
      say(T.welcome, 'hype', { n: w.name }, promotionAuthor(world, me.id));
      if (popularityIn(w, region) >= 25) say(T.welcomeFan, 'hype', { n: w.name });
      if (rng.chance(0.6)) say(T.newHome, 'positive', {}, wrestlerAuthor(w));
    }
  }

  // Back from injury (runs before the day's recovery clears injuredUntil).
  for (const w of roster) {
    if (w.injuredUntil !== undefined && w.injuredUntil <= world.day && (w.outReason ?? 'injury') === 'injury') say(T.backFromInjury, 'positive', {}, wrestlerAuthor(w));
  }

  // The wrestling world never goes quiet: one or two posts about any promotion on slow days.
  const extra = Math.max(0, (rng.chance(0.5) ? 2 : 1) - ((world.feed?.length ?? 0) - before));
  for (let i = 0; i < extra; i++) chatter(world, rng);
  trim(world);
}

function chatter(world: World, rng: Rng) {
  const promos = activePromotions(world);
  const p = rng.chance(0.4) ? world.promotions[world.playerPromotionId] : rng.weighted(promos.map((x) => [x, 5 + x.prestige] as [Promotion, number]));
  const stars = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, p.id) && !w.retired)
    .sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion))
    .slice(0, 8);
  if (!stars.length) return;
  const show = eventsBetween(world, world.day + 1).find((e) => e.promotionId === p.id && !e.result);
  const author = rng.chance(0.2) ? rng.pick(INSIDERS.slice(0, 3)) : fan(rng);
  post(world, rng, p.homeRegion, author, T.worldChatter, rng.chance(0.7) ? 'positive' : 'neutral',
    { promo: p.name, n: rng.pick(stars).name, show: show?.name ?? `${p.abbr} TV`, region: regionName(p.homeRegion), tag: hashtag(p.abbr) }, { promotionId: p.id });
}

export function postsForSegment(world: World, segmentId: string): Post[] {
  return (world.feed ?? []).filter((p) => p.segmentId === segmentId);
}

/** A post about an off-screen event (controversy, injury, good news). Uses its own RNG. */
export function incidentPost(
  world: World, key: string, promotionId: string, who: 'insider' | 'fan' | 'wrestler' | 'promotion',
  lines: string[], mood: PostMood, vars: Record<string, string | number | undefined>, w?: Wrestler,
): Post {
  const rng = new Rng(hashString(`${world.seed}:incident:${key}:${who}`));
  const p = world.promotions[promotionId];
  const author = who === 'insider' ? rng.pick(INSIDERS.slice(0, 3))
    : who === 'wrestler' && w ? wrestlerAuthor(w)
      : who === 'promotion' ? promotionAuthor(world, promotionId)
        : fan(rng);
  const made = post(world, rng, p.homeRegion, author, lines, mood, { promo: p.name, region: regionName(p.homeRegion), tag: hashtag(p.abbr), ...vars }, { promotionId });
  trim(world);
  return made;
}

/** Flag a post as a dirt-sheet report and pop up a notification about it. */
export function reportOn(world: World, p: Post, kind: string, ws: Wrestler[]) {
  p.report = { kind, wrestlerIds: ws.map((w) => w.id) };
  addAlert(world, { source: p.author.name, text: p.text, postId: p.id, kind, wrestlerIds: p.report.wrestlerIds });
}

type IdeaSay = (bank: Bank, mood: PostMood, vars?: Record<string, string | number | undefined>, author?: PostAuthor, extra?: Partial<Post>) => Post;

function ideaPost(world: World, rng: Rng, roster: Wrestler[], pid: string, region: ScheduledEvent["region"], say: IdeaSay) {
  const pop = (w: Wrestler) => 5 + popularityIn(w, region);
  const pick = (ws: Wrestler[], weight = pop) => (ws.length ? rng.weighted(ws.map((w) => [w, Math.max(1, weight(w))] as [Wrestler, number])) : undefined);
  const healthy = roster.filter((w) => !w.injuredUntil);
  const kind = rng.weighted([['dream_match', 4], ['title', 2], ['push', 2], ['turn', 1]] as [PostIdea['kind'], number][]);
  if (kind === 'dream_match') {
    const a = pick(healthy);
    const b = a && pick(healthy.filter((w) => w !== a && w.gender === a.gender));
    if (!a || !b) return;
    say(T.ideaDream, 'hype', { n: a.name, x: b.name }, fan(rng), { idea: { kind, wrestlerIds: [a.id, b.id] } });
  } else if (kind === 'title') {
    const titles = Object.values(world.titles).filter((t) => t.promotionId === pid && t.holderIds.length === 1 && t.division !== 'tag' && t.division !== 'trios');
    if (!titles.length) return;
    const t = rng.pick(titles);
    const champ = world.wrestlers[t.holderIds[0]];
    if (!champ) return;
    const n = pick(healthy.filter((w) => w !== champ && w.gender === champ.gender), (w) => pop(w) + Math.max(0, w.momentum));
    if (!n) return;
    say(T.ideaTitle, 'hype', { n: n.name, x: champ.name, title: t.name }, fan(rng), { idea: { kind, wrestlerIds: [n.id], titleId: t.id } });
  } else if (kind === 'push') {
    const n = pick(healthy.filter((w) => w.cardPosition !== 'main'), (w) => pop(w) * 2 + w.attrs.charisma - 60);
    if (!n) return;
    say(T.ideaPush, 'positive', { n: n.name }, fan(rng), { idea: { kind, wrestlerIds: [n.id] } });
  } else {
    const heel = pick(healthy.filter((w) => w.alignment === 'heel' && w.attrs.charisma >= 55));
    const face = pick(healthy.filter((w) => w.alignment === 'face' && w.momentum <= 0));
    const n = rng.chance(0.5) ? heel ?? face : face ?? heel;
    if (!n) return;
    say(n.alignment === 'heel' ? T.ideaTurnFace : T.ideaTurnHeel, 'neutral', { n: n.name }, fan(rng), { idea: { kind, wrestlerIds: [n.id] } });
  }
}

/** Save a post (a copy, so it outlives the feed). Returns true if it is now saved. */
export function toggleSavedPost(world: World, p: Post): boolean {
  const list = (world.saved ??= []);
  const at = list.findIndex((x) => x.id === p.id);
  if (at >= 0) { list.splice(at, 1); return false; }
  list.push(structuredClone(p));
  return true;
}

export function isSaved(world: World, postId: string): boolean {
  return Boolean(world.saved?.some((x) => x.id === postId));
}
