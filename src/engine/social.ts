// Social media: fans, wrestlers, insiders and promotions posting about what happens.
// Posts use their own seeded RNG so they never change simulation outcomes.

import type {
  MatchSegment, Post, PostAuthor, PostMood, ScheduledEvent, Segment, SegmentResult, TalkSegment, World, Wrestler,
} from './types';
import { Rng, hashString } from './rng';
import { popularityIn, starsLabel } from './ratings/wrestler';
import { regionName } from './regions';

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
  return { kind: 'promotion', name: p.name, handle: `@${p.abbr}_Official`, promotionId: pid };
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
  ],
  matchGood: [
    'Really solid outing from {a} and {b} tonight.',
    '{a} vs {b} delivered. Good stuff.',
    'Enjoyed {a} vs {b} more than I expected.',
    '{w} looked strong tonight. Keep it going.',
  ],
  matchMeh: [
    '{a} vs {b} was fine. Just fine.',
    'Perfectly okay match from {a} and {b}. Nothing memorable.',
    'Not bad, not great. {a} vs {b} needed something more.',
  ],
  matchBad: [
    '{a} vs {b} put me to sleep.',
    'Bathroom break match. Sorry, {a} and {b}.',
    'Who thought {a} vs {b} was a good idea?',
    'That match had the crowd checking their phones.',
    'Rough one. {a} and {b} just were not on the same page.',
  ],
  classic: [
    'MATCH OF THE YEAR. {a} and {b} tore the house down at {show}.',
    'I have been watching wrestling for 20 years and {a} vs {b} is up there with anything.',
    'Tell your friends you watched {a} vs {b} live. That was history.',
  ],
  screwy: [
    'Another screwy finish. Just give us a clean ending for once.',
    'A {finish} finish? Really? The crowd deserved better.',
    'Booked us into a corner with that ending. Come on, {promo}.',
  ],
  heelCheat: [
    '{w} cheated AGAIN. I cannot stand this person.',
    'How is {w} getting away with this every single week?',
    'The referee needs glasses. {w} robbed {l}.',
  ],
  repeat: [
    'Did we not just see {a} vs {b}? Give us something new.',
    '{a} vs {b} again? I have seen this one already.',
  ],
  tooShort: [
    'Give {a} and {b} more than {min} minutes next time!',
    'That match was just getting good and then it was over.',
  ],
  squash: [
    '{w} just flattened {l}. Statement made.',
    'Poor {l}. {w} is a monster.',
  ],
  upset: [
    'UPSET! {w} just beat {l}!',
    'Nobody had {w} over {l} on their card tonight. Huge win.',
    'Did that really happen? {w} pinned {l}!',
  ],
  newChamp: [
    'AND NEW {title} CHAMPION: {w}!',
    '{w} finally did it. {title} champion. Chills.',
    'A new era starts tonight. Congratulations {w}.',
  ],
  retains: [
    '{w} retains the {title}. Who can beat them?',
    'Still champion. {w} keeps finding a way.',
  ],
  injury: [
    'Hope {n} is okay. That did not look good.',
    'Get well soon, {n}.',
    'That landing looked nasty. Thinking of {n}.',
  ],
  injuryInsider: [
    'Hearing {n} could be out for a while after {show}. More as we get it.',
    'Word backstage is that {n} is hurt. Card plans may change.',
  ],
  promoMeh: [
    'That segment with {a} was fine. Moving on.',
    'Okay promo from {a}. Not much more to say.',
  ],
  promoGreat: [
    '{a} on the mic tonight was something else.',
    'Every word {a} said landed. Give them a microphone every week.',
    'That promo gave me goosebumps.',
  ],
  promoBad: [
    'That promo from {a} was rough. Cue cards, maybe?',
    'Fast forward button got a workout during that talking segment.',
    'I lost the thread of what {a} was even saying.',
  ],
  showGreat: [
    'What a show from {promo} tonight. Every segment worked.',
    '{show} was a blast from start to finish.',
    '{promo} is on a roll. Best show I have seen in a while.',
  ],
  showBad: [
    '{show} was a slog. Long night.',
    'Not {promo} at its best tonight.',
    'I want my three hours back. {show} missed.',
  ],
  tvNumbers: [
    '{show} drew {viewers} viewers on {network}, a {tv} rating.',
    'Ratings are in: {show} did a {tv} with {viewers} viewers.',
  ],
  attendance: [
    '{promo} drew {att} fans in {region} for {show}.',
    'Reported crowd for {show}: {att}.',
  ],
  winnerFace: [
    'Thank you {region}! Tonight was for every one of you.',
    'Hard work pays off. On to the next one.',
    'Grateful for every person who believed in me. What a night.',
  ],
  winnerHeel: [
    'Told you. Nobody in that locker room is on my level.',
    'Boo all you want. I won. Again.',
    'Another one beaten. Who is next? Anyone?',
  ],
  loserFace: [
    'Not my night. I will be back stronger.',
    'Respect to {w}. This is not over.',
  ],
  loserHeel: [
    'That referee robbed me and everyone saw it.',
    'A fluke. {w} knows it. I know it.',
  ],
  newChampSelf: [
    'They said I would never hold the {title}. Look at me now.',
    'Champion. Say it with me. CHAMPION.',
  ],
  feudHeel: [
    '{b}, you are living on borrowed time.',
    'Everyone cheers for {b}. Soon they will be crying for {b}.',
    '{b} talks a lot for someone I have already figured out.',
  ],
  feudFace: [
    '{b} wants to run their mouth? Fine. I will see you in the ring.',
    'I am done talking about {b}. Actions now.',
    '{b} picked the wrong fight.',
  ],
  hypePromo: [
    '{days} until {show}. Are you ready?',
    '{show} is almost here. Do not miss it.',
    'The card for {show} is shaping up to be something special.',
  ],
  hypeFan: [
    'Cannot wait for {show}!',
    'Already cleared my schedule for {show}.',
    'Predictions for {show}? I have a feeling about this one.',
  ],
  hotStar: [
    '{n} is on fire right now. Push them to the top!',
    'Is it just me or is {n} the best thing going right now?',
    '{n} deserves a title shot. I said what I said.',
  ],
  backFromInjury: [
    'Cleared. Back. Hungry.',
    'Took a while but I am ready to go again.',
  ],
  rivalGreat: [
    '{promo} put on a great show tonight with {show}. Competition is good for everyone.',
    'Say what you want about {promo}, {show} was excellent.',
  ],
  rivalBad: [
    'Rough night for {promo}. {show} did not land.',
  ],
} satisfies Record<string, Bank>;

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
  let tpl = rng.pick(bank);
  for (let i = 0; i < 4 && recent.includes(tpl); i++) tpl = rng.pick(bank);
  recent.push(tpl);
  if (recent.length > 40) recent.shift();
  recentTemplates.set(world, recent);
  return tpl;
}

function post(world: World, rng: Rng, region: ScheduledEvent['region'], author: PostAuthor, bank: Bank, mood: PostMood,
  vars: Record<string, string | number | undefined>, refs: Partial<Pick<Post, 'eventId' | 'segmentId' | 'promotionId'>> = {}): Post {
  const [likes, reposts] = engagement(rng, author, world, mood, region);
  const p: Post = {
    id: `p${world.day}_${hashString(author.handle + bank[0] + (refs.segmentId ?? '') + (refs.eventId ?? '')).toString(36)}_${world.feed?.length ?? 0}`,
    day: world.day, author, text: fill(pickTemplate(world, rng, bank), vars), mood, likes, reposts, ...refs,
  };
  (world.feed ??= []).push(p);
  return p;
}

function trim(world: World) {
  if (world.feed && world.feed.length > FEED_CAP) world.feed.splice(0, world.feed.length - FEED_CAP);
}

const names = (world: World, ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');

const FINISH_WORDS: Record<string, string> = { dq: 'disqualification', countout: 'count-out', no_contest: 'no-contest', interference: 'interference', cheating: 'cheating' };

/** Posts reacting to one segment. Shown live during playback and kept in the feed. */
function segmentPosts(world: World, rng: Rng, ev: ScheduledEvent, seg: Segment, res: SegmentResult, mine: boolean) {
  const refs = { eventId: ev.id, segmentId: seg.id, promotionId: ev.promotionId };
  const r = res.rating;
  const base = { show: ev.name, promo: world.promotions[ev.promotionId].name, region: regionName(ev.region), stars: starsLabel(r), min: seg.minutes };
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
    if (!mine) return;
    if (res.notes.some((n) => n.includes('too recently'))) say(T.repeat, 'negative', v);
    if (res.notes.some((n) => n.includes('Not enough time'))) say(T.tooShort, 'negative', v);
    if (['dq', 'countout', 'no_contest'].includes(m.finish)) say(T.screwy, 'negative', v);

    const winners = winIds.map((id) => world.wrestlers[id]).filter(Boolean);
    const losers = loseIds.map((id) => world.wrestlers[id]).filter(Boolean);
    if (winners.length && losers.length) {
      const wp = Math.max(...winners.map((w) => popularityIn(w, ev.region)));
      const lp = Math.max(...losers.map((w) => popularityIn(w, ev.region)));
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
        if (rng.chance(0.6)) say(lead.alignment === 'heel' ? T.winnerHeel : T.winnerFace, lead.alignment === 'heel' ? 'hype' : 'positive', v, wrestlerAuthor(lead));
      }
      const sore = losers[0];
      if (rng.chance(0.35)) say(sore.alignment === 'heel' ? T.loserHeel : T.loserFace, sore.alignment === 'heel' ? 'negative' : 'neutral', v, wrestlerAuthor(sore));
    }
  } else {
    const t = seg as TalkSegment;
    if (!t.participants.length) return;
    const v = { a: names(world, t.participants) };
    if (r >= 65) say(T.promoGreat, 'positive', v);
    else if (r < 42) say(T.promoBad, 'negative', v);
    else if (mine && rng.chance(0.3)) say(T.promoMeh, 'neutral', v);
  }
}

/** React to a finished show. Called right after the event is simulated. */
export function postsForShow(world: World, ev: ScheduledEvent) {
  const res = ev.result;
  if (!res || !ev.card) return;
  const rng = new Rng(hashString(`${world.seed}:show:${ev.id}`));
  const mine = ev.promotionId === world.playerPromotionId;
  const p = world.promotions[ev.promotionId];
  const base = { show: ev.name, promo: p.name, region: regionName(ev.region) };

  if (mine) {
    ev.card.forEach((seg, i) => segmentPosts(world, rng, ev, seg, res.segments[i], true));
    const showRefs = { eventId: ev.id, promotionId: ev.promotionId };
    if (res.rating >= 62) post(world, rng, ev.region, fan(rng), T.showGreat, 'positive', base, showRefs);
    else if (res.rating < 42) post(world, rng, ev.region, fan(rng), T.showBad, 'negative', base, showRefs);
    if (res.tvRating !== undefined && res.viewers) {
      const tv = Object.values(world.tvContracts).find((c) => c.showTemplateId === ev.templateId && c.startDay <= ev.day && c.endDay >= ev.day);
      post(world, rng, ev.region, INSIDERS[3], T.tvNumbers, 'neutral',
        { ...base, viewers: res.viewers.toLocaleString('en-US'), tv: res.tvRating.toFixed(2), network: tv ? world.networks[tv.networkId].name : 'TV' }, showRefs);
    } else if (ev.kind === 'special' || rng.chance(0.4)) {
      post(world, rng, ev.region, rng.pick(INSIDERS.slice(0, 3)), T.attendance, 'neutral', { ...base, att: res.attendance.toLocaleString('en-US') }, showRefs);
    }
  } else if (ev.kind === 'special' || res.rating >= 70) {
    // Rival promotions only make noise when something big happens.
    const best = res.segments.reduce((a, b) => (b.rating > a.rating ? b : a), res.segments[0]);
    const seg = ev.card.find((s) => s.id === best?.segmentId);
    if (seg && best.rating >= 70) segmentPosts(world, rng, ev, seg, best, false);
    if (res.rating >= 66) post(world, rng, ev.region, fan(rng), T.rivalGreat, 'positive', base, { eventId: ev.id, promotionId: ev.promotionId });
    else if (ev.kind === 'special' && res.rating < 45) post(world, rng, ev.region, fan(rng), T.rivalBad, 'negative', base, { eventId: ev.id, promotionId: ev.promotionId });
  }
  trim(world);
}

/** Day-to-day chatter about the player's promotion: hype, rivalries, hot streaks. */
export function dailyPosts(world: World) {
  const rng = new Rng(hashString(`${world.seed}:day:${world.day}`));
  const me = world.promotions[world.playerPromotionId];
  const region = me.homeRegion;
  const base = { promo: me.name, region: regionName(region) };

  // Hype for an upcoming special, 1 to 3 days out.
  const next = Object.values(world.events).find((e) => e.promotionId === me.id && !e.result && e.kind === 'special' && e.day - world.day >= 1 && e.day - world.day <= 3);
  if (next) {
    const days = next.day - world.day;
    const v = { ...base, show: next.name, days: days === 1 ? 'One day' : `${days} days` };
    post(world, rng, region, promotionAuthor(world, me.id), T.hypePromo, 'hype', v, { eventId: next.id, promotionId: me.id });
    if (rng.chance(0.7)) post(world, rng, region, fan(rng), T.hypeFan, 'hype', v, { eventId: next.id, promotionId: me.id });
  }

  // Rivals trade shots online.
  for (const f of Object.values(world.feuds)) {
    if (f.endedDay || f.promotionId !== me.id || !rng.chance(0.2 + f.heat / 400)) continue;
    const speakerSide = rng.chance(0.5) ? f.sideA : f.sideB;
    const other = speakerSide === f.sideA ? f.sideB : f.sideA;
    const speaker = world.wrestlers[speakerSide[0]];
    if (!speaker) continue;
    post(world, rng, region, wrestlerAuthor(speaker), speaker.alignment === 'heel' ? T.feudHeel : T.feudFace, 'hype', { ...base, b: names(world, other) }, { promotionId: me.id });
  }

  // Fans notice someone on a hot streak.
  if (rng.chance(0.35)) {
    const hot = Object.values(world.wrestlers)
      .filter((w) => w.contract?.promotionId === me.id && w.momentum >= 15 && !w.injuredUntil)
      .sort((a, b) => b.momentum - a.momentum)[0];
    if (hot) post(world, rng, region, fan(rng), T.hotStar, 'positive', { ...base, n: hot.name }, { promotionId: me.id });
  }

  // Back from injury (runs before the day's recovery clears injuredUntil).
  for (const w of Object.values(world.wrestlers)) {
    if (w.contract?.promotionId === me.id && w.injuredUntil !== undefined && w.injuredUntil <= world.day) post(world, rng, region, wrestlerAuthor(w), T.backFromInjury, 'positive', base, { promotionId: me.id });
  }
  trim(world);
}

export function postsForSegment(world: World, segmentId: string): Post[] {
  return (world.feed ?? []).filter((p) => p.segmentId === segmentId);
}
