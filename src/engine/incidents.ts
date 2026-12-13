// Off-screen events: controversies, injuries away from the ring, good news and
// company-level surprises. Two to four a month per promotion. The player's
// promotion gets them in the inbox (many with a choice to make); AI promotions
// decide for themselves and their events show up as news on social.
// Uses its own hash-seeded RNG so the match simulation is never affected.

import type { InboxMessage, IncidentRecord, OutReason, Promotion, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { ageOf, attributeCeiling, personalityOf, stats } from './people';
import { canWorkFor, release } from './contracts';
import { incidentPost, reportOn } from './social';
import { formatMoney } from './economy';
import { matchStyleOf } from './ratings/match';
import { popularityIn } from './ratings/wrestler';
import { REGION_IDS, regionName } from './regions';
import { clamp, newId, round1 } from './util';
import { contractsOf, worksFor } from './deals';
import { startFeud } from './card';

export type IncidentType = 'controversy' | 'injury' | 'positive' | 'company';

interface Ctx {
  world: World;
  rng: Rng;
  p: Promotion;
  mine: boolean;
  roster: Wrestler[];
}

interface Outcome {
  title: string;
  body: string;
  /** Short line for the wrestler's profile history. */
  record?: string;
  mood: IncidentRecord['mood'];
  actions?: { id: string; label: string }[];
  /** What an AI promotion picks. */
  ai?: string | ((rng: Rng) => string);
  /** Social coverage. */
  news?: { lines: string[]; mood: 'positive' | 'negative' | 'neutral' | 'hype'; who?: 'insider' | 'fan' | 'promotion' | 'wrestler' }[];
}

interface IncidentDef {
  kind: string;
  type: IncidentType;
  label: string;
  weight: number;
  /** Who it happens to (first one is the subject), or null if nobody fits. */
  pick(ctx: Ctx): Wrestler[] | null;
  run(ctx: Ctx, ws: Wrestler[]): Outcome;
  answer?(world: World, ws: Wrestler[], action: string, rng: Rng): string;
}

// ------------------------------------------------------------------ helpers

const p = personalityOf;
const out = (world: World, w: Wrestler, days: number, reason: OutReason) => {
  const until = world.day + days;
  if ((w.injuredUntil ?? -1) < until) { w.injuredUntil = until; w.outReason = reason; }
};
const morale = (w: Wrestler, d: number) => { w.morale = round1(clamp(w.morale + d)); };

/** Lose popularity everywhere they're known; bigger names lose more. */
function hurtPop(w: Wrestler, pts: number) {
  for (const r of REGION_IDS) w.popularity[r] = round1(clamp(w.popularity[r] - pts * Math.min(1.2, w.popularity[r] / 50)));
}
/** Gain popularity, mostly at home (or in one region). */
function gainPop(world: World, w: Wrestler, pts: number, region?: Wrestler['nationality']) {
  const home = region ?? world.promotions[w.contract?.promotionId ?? '']?.homeRegion ?? w.nationality;
  for (const r of REGION_IDS) {
    const share = r === home ? 1 : 0.25;
    w.popularity[r] = round1(clamp(w.popularity[r] + pts * share * Math.min(1.2, (100 - w.popularity[r]) / 60)));
  }
}
function weightedPick(rng: Rng, ws: Wrestler[], weight: (w: Wrestler) => number): Wrestler | null {
  const items = ws.map((w) => [w, Math.max(0, weight(w))] as [Wrestler, number]).filter(([, v]) => v > 0);
  return items.length ? rng.weighted(items) : null;
}
const available = (world: World, w: Wrestler) => (w.injuredUntil ?? -1) < world.day;
const daysLabel = (d: number) => (d >= 14 ? `${Math.round(d / 7)} weeks` : `${d} days`);
const pairKey = (a: string, b: string) => [a, b].sort().join('|');

/** Pull a wrestler from any card in the next `days` days. Returns the shows affected. */
function pullFromCards(world: World, w: Wrestler, days: number): string[] {
  const shows: string[] = [];
  for (const ev of Object.values(world.events)) {
    if (ev.result || !ev.card?.length || ev.day < world.day || ev.day > world.day + days) continue;
    const before = ev.card.length;
    ev.card = ev.card.filter((s) => (s.kind === 'match' ? !s.sides.flat().includes(w.id) : !s.participants.includes(w.id)));
    if (ev.card.length !== before) shows.push(ev.name);
  }
  return shows;
}

const wild = (w: Wrestler) => p(w).wildness;
const pro = (w: Wrestler) => w.hidden.professionalism;

// ------------------------------------------------------------------ the events

export const INCIDENTS: IncidentDef[] = [
  // ---------------- controversies ----------------
  {
    kind: 'tweet', type: 'controversy', label: 'Controversial post', weight: 10,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster, (x) => (wild(x) + p(x).temperament) / 2 - 15); return w && [w]; },
    run: (_c, [w]) => {
      hurtPop(w, 4);
      return {
        title: `${w.name} under fire for a social media post`, mood: 'bad', record: 'Backlash over a social media post',
        body: `${w.name} posted something late last night that has fans and sponsors furious. It was deleted, but the screenshots are everywhere.\nPopularity took a hit. How do you respond?`,
        actions: [{ id: 'suspend', label: 'Suspend for a week' }, { id: 'fine', label: 'Fine them privately' }, { id: 'ignore', label: 'Let it blow over' }],
        ai: 'fine',
        news: [
          { who: 'insider', mood: 'neutral', lines: ['{n} is facing heavy backlash over a since-deleted post. {promo} has yet to comment.', 'Hearing {promo} management is not happy with {n} after last night\'s post.'] },
          { who: 'fan', mood: 'negative', lines: ['Not {n} posting THAT. Log off, please.', 'Deleting it doesn\'t undo it, {n}.', 'Every time I start to like {n} they post something like this.'] },
        ],
      };
    },
    answer: (world, [w], a) => {
      if (a === 'suspend') { out(world, w, 7, 'suspension'); pullFromCards(world, w, 7); morale(w, -6); gainPop(world, w, 1.5); return `${w.name} is off TV for a week. Fans appreciate the response.`; }
      if (a === 'fine') { morale(w, -3); return `${w.name} paid the fine and apologised.`; }
      w.personality!.wildness = clamp(w.personality!.wildness + 5); return 'Nothing happens, for now. They might take it as permission.';
    },
  },
  {
    kind: 'fight', type: 'controversy', label: 'Backstage fight', weight: 7,
    pick: ({ rng, roster, world }) => {
      const a = weightedPick(rng, roster.filter((x) => available(world, x)), (x) => p(x).temperament - 35 + x.hidden.ego / 4);
      if (!a) return null;
      const b = weightedPick(rng, roster.filter((x) => x !== a && available(world, x) && x.gender === a.gender), (x) => 10 + x.hidden.ego / 2 + p(x).temperament / 3);
      return b ? [a, b] : null;
    },
    run: (_c, [a, b]) => {
      morale(a, -6); morale(b, -6);
      return {
        title: `${a.name} and ${b.name} came to blows backstage`, mood: 'bad', record: `Backstage fight with ${b.name}`,
        body: `It started with words in catering and ended with security pulling ${a.name} and ${b.name} apart. The locker room is on edge.\nYou can punish them, keep them apart, or put the tension on TV.`,
        actions: [{ id: 'feud', label: 'Put them in a feud' }, { id: 'fine', label: 'Fine them both' }, { id: 'separate', label: 'Keep them apart' }],
        ai: 'fine',
        news: [
          { who: 'insider', mood: 'neutral', lines: ['Multiple sources confirm a physical altercation between {n} and {x} backstage at {promo}.', 'Things got heated between {n} and {x} behind the curtain. Security had to step in.'] },
          { who: 'fan', mood: 'hype', lines: ['If {n} and {x} actually hate each other, PUT IT ON TV.', '{n} vs {x} with real heat? Sign me up.'] },
        ],
      };
    },
    answer: (world, [a, b], act) => {
      if (act === 'feud') {
        const pid = a.contract?.promotionId;
        if (!pid || !worksFor(b, pid)) return 'One of them has left; there is nothing to book.';
        const existing = Object.values(world.feuds).find((f) => !f.endedDay && ((f.sideA.includes(a.id) && f.sideB.includes(b.id)) || (f.sideA.includes(b.id) && f.sideB.includes(a.id))));
        if (existing) existing.heat = clamp(existing.heat + 25);
        else { const id = newId(world, 'f'); world.feuds[id] = { id, promotionId: pid, sideA: [a.id], sideB: [b.id], heat: 45, startDay: world.day }; }
        return `The fight is now a storyline. The heat between ${a.name} and ${b.name} is real, and the crowd can tell.`;
      }
      if (act === 'fine') { morale(a, -3); morale(b, -3); a.personality!.temperament = clamp(a.personality!.temperament - 3); return 'Both were fined. They shook hands, barely.'; }
      return 'You kept them on different parts of the show. Quiet, for now.';
    },
  },
  {
    kind: 'no_show', type: 'controversy', label: 'No-show', weight: 6,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => available(world, x)), (x) => (100 - pro(x)) * 0.7 + wild(x) * 0.5 - 40); return w && [w]; },
    run: ({ world }, [w]) => {
      out(world, w, 3, 'personal');
      const shows = pullFromCards(world, w, 3);
      return {
        title: `${w.name} didn't turn up`, mood: 'bad', record: 'Missed a show without notice',
        body: `${w.name} missed their flight and stopped answering the phone. They won't be available for the next few days.${shows.length ? `\nTheir segment on ${shows.join(', ')} has been pulled from the card: rebook the slot.` : ''}`,
        actions: [{ id: 'fine', label: 'Fine them' }, { id: 'suspend', label: 'Suspend for a week' }, { id: 'ignore', label: 'Let it slide' }],
        ai: 'fine',
        news: [{ who: 'insider', mood: 'neutral', lines: ['{n} was a no-show this week. {promo} had to rework the card at the last minute.', 'Word is {n} missed a booking and nobody could reach them.'] }],
      };
    },
    answer: (world, [w], a) => {
      if (a === 'suspend') { out(world, w, 7, 'suspension'); pullFromCards(world, w, 7); morale(w, -8); return `${w.name} is suspended for a week.`; }
      if (a === 'fine') { morale(w, -3); return `${w.name} paid the fine and promised it won't happen again.`; }
      w.personality!.wildness = clamp(w.personality!.wildness + 3); return 'You let it go.';
    },
  },
  {
    kind: 'kayfabe', type: 'controversy', label: 'Broke kayfabe', weight: 5,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster, (x) => (100 - pro(x)) / 2 + wild(x) / 3 - 20); return w && [w]; },
    run: ({ world }, [w]) => {
      w.momentum = clamp(w.momentum - 12, -100, 100);
      for (const f of Object.values(world.feuds)) if (!f.endedDay && (f.sideA.includes(w.id) || f.sideB.includes(w.id))) f.heat = round1(clamp(f.heat - 15));
      return {
        title: `${w.name} broke kayfabe on a livestream`, mood: 'bad', record: 'Broke kayfabe in public',
        body: `${w.name} went on a fan's stream and talked openly about how their storyline was planned. The rivalry they're in lost some heat.`,
        actions: [{ id: 'fine', label: 'Fine them' }, { id: 'talk', label: 'Have a word' }, { id: 'ignore', label: 'Ignore it' }],
        ai: 'talk',
        news: [{ who: 'fan', mood: 'negative', lines: ['{n} just explained their whole feud on a stream. Why would you do that?', 'Kinda hard to care about {n}\'s rivalry after that stream.'] }],
      };
    },
    answer: (_w, [w], a) => (a === 'fine' ? (morale(w, -4), `${w.name} was fined and got the message.`) : a === 'talk' ? (morale(w, 2), `${w.name} gets it. It won't happen again.`) : 'You let it go.'),
  },
  {
    kind: 'arrest', type: 'controversy', label: 'Arrested', weight: 3,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster, (x) => (wild(x) / 50) ** 3 * 10 - 1.5); return w && [w]; },
    run: (_c, [w]) => {
      hurtPop(w, 10);
      return {
        title: `${w.name} arrested`, mood: 'bad', record: 'Arrested',
        body: `${w.name} was arrested over the weekend after a night out went wrong. They were released, but the story is everywhere and sponsors are calling.\nPopularity took a big hit.`,
        actions: [{ id: 'suspend', label: 'Suspend for 4 weeks' }, { id: 'release', label: 'Release them' }, { id: 'support', label: 'Stand by them' }],
        ai: 'suspend',
        news: [
          { who: 'insider', mood: 'neutral', lines: ['BREAKING: {promo} talent {n} was arrested this weekend. More as we have it.', '{n} was arrested and released. {promo} is expected to address it this week.'] },
          { who: 'fan', mood: 'negative', lines: ['Really disappointed in {n}.', 'Not {n}. What a mess.', 'Hope {n} gets their life together. This is bad.'] },
        ],
      };
    },
    answer: (world, [w], a) => {
      if (a === 'suspend') { out(world, w, 28, 'suspension'); pullFromCards(world, w, 28); morale(w, -6); return `${w.name} is suspended for four weeks.`; }
      if (a === 'release') { release(world, w.id); return `${w.name} has been released.`; }
      morale(w, 12);
      const pr = world.promotions[w.contract?.promotionId ?? ''];
      if (pr) pr.popularity[pr.homeRegion] = round1(clamp(pr.popularity[pr.homeRegion] - 1));
      return `${w.name} won't forget it. Some fans won't either: your brand took a small hit.`;
    },
  },
  {
    kind: 'substance', type: 'controversy', label: 'Failed drug test', weight: 3,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => available(world, x)), (x) => (wild(x) / 50) ** 3 * 10 - 1.5); return w && [w]; },
    run: ({ world, rng }, [w]) => {
      const days = 28 + 7 * rng.int(0, 4);
      out(world, w, days, 'suspension');
      const shows = pullFromCards(world, w, days);
      hurtPop(w, 5);
      return {
        title: `${w.name} failed a drug test`, mood: 'bad', record: `Failed a drug test (${daysLabel(days)} out)`,
        body: `${w.name} failed the company drug test and is suspended for ${daysLabel(days)} under the wellness policy.${shows.length ? `\nPulled from: ${shows.join(', ')}.` : ''}`,
        actions: [{ id: 'treatment', label: 'Pay for treatment' }, { id: 'standard', label: 'Standard suspension' }, { id: 'release', label: 'Release them' }],
        ai: 'standard',
        news: [
          { who: 'insider', mood: 'neutral', lines: ['{n} has been suspended by {promo} for a wellness policy violation.', 'Confirmed: {n} failed a test and is out for a while.'] },
          { who: 'fan', mood: 'negative', lines: ['Hope {n} is okay. Health first.', 'Brutal timing for {n}, they were just getting going.'] },
        ],
      };
    },
    answer: (world, [w], a, _rng) => {
      if (a === 'treatment') {
        const pr = world.promotions[w.contract?.promotionId ?? ''];
        const cost = pr ? Math.round(3000 * { local: 0.5, regional: 1, national: 2, global: 3 }[pr.size]) : 0;
        if (pr) pr.money -= cost;
        w.personality!.wildness = clamp(w.personality!.wildness - 20);
        morale(w, 8);
        return `You paid ${formatMoney(cost)} for treatment. ${w.name} is grateful and says it's a turning point.`;
      }
      if (a === 'release') { release(world, w.id); return `${w.name} has been released.`; }
      return 'They serve the suspension.';
    },
  },
  {
    kind: 'public_complaint', type: 'controversy', label: 'Complained publicly', weight: 6,
    pick: ({ rng, roster, world }) => {
      const w = weightedPick(rng, roster, (x) => (x.morale < 40 ? 40 - x.morale : 0) + ((x.brokenPromiseDay ?? -999) > world.day - 60 ? 25 : 0) + (x.morale < 50 ? p(x).temperament / 5 : 0));
      return w && [w];
    },
    run: ({ world, roster }, [w]) => {
      const pr = world.promotions[w.contract!.promotionId];
      pr.popularity[pr.homeRegion] = round1(clamp(pr.popularity[pr.homeRegion] - 0.5));
      for (const x of roster) if (x !== w && x.morale < 50) morale(x, -2);
      return {
        title: `${w.name} vented about the company in a podcast`, mood: 'bad', record: 'Criticised the company in public',
        body: `${w.name} went on a podcast and spent twenty minutes on how they're being used. Others in the locker room who feel the same were nodding along.`,
        actions: [{ id: 'meet', label: 'Meet with them' }, { id: 'fine', label: 'Fine them' }, { id: 'ignore', label: 'Ignore it' }],
        ai: 'meet',
        news: [
          { who: 'insider', mood: 'neutral', lines: ['{n} did not hold back about {promo} on a podcast this week.', '{n} is unhappy with their spot in {promo}, and now everyone knows it.'] },
          { who: 'fan', mood: 'negative', lines: ['{n} is right though. They deserve better.', 'Free {n}.', '{promo} needs to listen to {n}.'] },
        ],
      };
    },
    answer: (_w, [w], a) => (a === 'meet' ? (morale(w, 6), `${w.name} appreciated being heard.`) : a === 'fine' ? (morale(w, -6), `${w.name} is even angrier now.`) : 'You let them talk.'),
  },
  {
    kind: 'fan_incident', type: 'controversy', label: 'Bad fan interaction', weight: 5,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster, (x) => (100 - x.attrs.charisma) / 3 + p(x).temperament / 3 - 15); return w && [w]; },
    run: (_c, [w]) => {
      hurtPop(w, 2);
      if (w.alignment === 'face') w.momentum = clamp(w.momentum - 6, -100, 100);
      return {
        title: `${w.name} snapped at fans at a signing`, mood: 'bad', record: 'Snapped at fans at a signing',
        body: `A video of ${w.name} being rude to a young fan at a meet-and-greet is going around.${w.alignment === 'face' ? ' Not a great look for a good guy.' : ''}`,
        actions: [{ id: 'apologize', label: 'Have them apologise' }, { id: 'ignore', label: 'Leave it' }],
        ai: 'apologize',
        news: [{ who: 'fan', mood: 'negative', lines: ['Met {n} today and honestly? Never again.', 'That {n} signing video is rough.', 'Be nice to the kids, {n}. Come on.'] }],
      };
    },
    answer: (world, [w], a) => (a === 'apologize' ? (gainPop(world, w, 1), `${w.name} apologised and sent the fan a signed shirt.`) : 'It fades in a few days.'),
  },
  {
    kind: 'unsafe', type: 'controversy', label: 'Hurt a colleague', weight: 4,
    pick: ({ rng, roster, world }) => {
      const a = weightedPick(rng, roster.filter((x) => available(world, x) && x.lastAppearanceDay !== undefined && world.day - x.lastAppearanceDay <= 10), (x) => 55 - x.attrs.safety);
      if (!a) return null;
      const b = weightedPick(rng, roster.filter((x) => x !== a && available(world, x)), () => 1);
      return b ? [a, b] : null;
    },
    run: ({ world, rng }, [a, b]) => {
      const days = 7 + rng.int(0, 14);
      out(world, b, days, 'injury');
      pullFromCards(world, b, days);
      morale(b, -5);
      return {
        title: `${a.name} hurt ${b.name} with a careless move`, mood: 'bad', record: `Injured ${b.name} with an unsafe move`,
        body: `A move went wrong and ${b.name} is out for ${daysLabel(days)}. The locker room is starting to talk about ${a.name}'s safety.`,
        actions: [{ id: 'training', label: 'Send them to training' }, { id: 'fine', label: 'Fine them' }, { id: 'ignore', label: 'Accidents happen' }],
        ai: 'training',
        news: [{ who: 'insider', mood: 'neutral', lines: ['{x} is banged up after a botched spot with {n}. Not the first time people have raised concerns.', '{x} will miss some time. The finger is being pointed at {n}.'] }],
      };
    },
    answer: (world, [a], act) => {
      if (act === 'training') { out(world, a, 7, 'personal'); pullFromCards(world, a, 7); a.attrs.safety = Math.min(attributeCeiling(a, 'safety'), round1(a.attrs.safety + 3)); return `${a.name} spends a week at the training centre. Safer already.`; }
      if (act === 'fine') { morale(a, -3); return 'Fined.'; }
      return 'Nothing changes.';
    },
  },

  // ---------------- injuries away from the ring ----------------
  {
    kind: 'gym_injury', type: 'injury', label: 'Training injury', weight: 7,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => available(world, x)), (x) => 10 + x.hidden.injuryProneness); return w && [w]; },
    run: ({ world, rng }, [w]) => {
      const days = 7 + rng.int(0, 21);
      out(world, w, days, 'injury');
      const shows = pullFromCards(world, w, days);
      return {
        title: `${w.name} hurt in training`, mood: 'bad', record: `Hurt in training (${daysLabel(days)})`,
        body: `${w.name} tweaked something at the gym and will miss about ${daysLabel(days)}.${shows.length ? `\nPulled from: ${shows.join(', ')}.` : ''}`,
        news: [{ who: 'wrestler', mood: 'neutral', lines: ['Small setback. I\'ll be back before you miss me.', 'Gym won today. I\'ll win the rematch.'] }],
      };
    },
  },
  {
    kind: 'travel', type: 'injury', label: 'Travel accident', weight: 4,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => available(world, x)), () => 1); return w && [w]; },
    run: ({ world, rng, p: pr }, [w]) => {
      const days = 14 + rng.int(0, 42);
      out(world, w, days, 'injury');
      const shows = pullFromCards(world, w, days);
      return {
        title: `${w.name} injured in a car accident`, mood: 'bad', record: `Car accident on the road (${daysLabel(days)})`,
        body: `${w.name} was hurt in a car accident between towns. They'll be fine, but they're out for ${daysLabel(days)}.${pr.shows.some((s) => s.kind === 'house_show') ? ' The house-show loop takes its toll.' : ''}${shows.length ? `\nPulled from: ${shows.join(', ')}.` : ''}`,
        news: [{ who: 'fan', mood: 'negative', lines: ['Get well soon {n}. Scary stuff.', 'Thinking of {n}. The travel in this business is brutal.'] }],
      };
    },
  },
  {
    kind: 'wear', type: 'injury', label: 'Wear and tear warning', weight: 5,
    pick: ({ rng, roster, world }) => {
      const w = weightedPick(rng, roster.filter((x) => available(world, x) && (x.wornDownUntil ?? -1) < world.day && stats(x).appearanceDays.filter((d) => d >= world.day - 28).length >= 4), (x) => 105 - x.condition + x.hidden.injuryProneness / 3 - 30);
      return w && [w];
    },
    run: (_c, [w]) => ({
      title: `Doctors are worried about ${w.name}'s knee`, mood: 'neutral', record: 'Medical warning about wear and tear',
      body: `The medical team says ${w.name} (condition ${Math.round(w.condition)}%) is running on fumes. Two weeks off now, or keep going and risk something serious.`,
      actions: [{ id: 'rest', label: 'Rest them two weeks' }, { id: 'keep', label: 'Keep them working' }],
      ai: 'rest',
    }),
    answer: (world, [w], a) => {
      if (a === 'rest') { out(world, w, 14, 'rest'); pullFromCards(world, w, 14); w.condition = Math.max(w.condition, 80); return `${w.name} is resting. They'll come back fresh.`; }
      w.wornDownUntil = world.day + 28; return `${w.name} keeps working. Their injury risk is much higher for the next four weeks.`;
    },
  },
  {
    kind: 'concussion', type: 'injury', label: 'Concussion', weight: 4,
    pick: ({ rng, roster, world, p: pr }) => {
      const hard = ['hardcore', 'strong_style'].includes(matchStyleOf(world, pr.id)) ? 2 : 1;
      const w = weightedPick(rng, roster.filter((x) => available(world, x) && x.lastAppearanceDay !== undefined && world.day - x.lastAppearanceDay <= 7),
        (x) => hard * (x.style === 'hardcore' || x.style === 'brawler' ? 3 : 1));
      return w && [w];
    },
    run: ({ world }, [w]) => {
      out(world, w, 14, 'injury');
      const shows = pullFromCards(world, w, 14);
      return {
        title: `${w.name} has a concussion`, mood: 'bad', record: 'Concussion (2 weeks)',
        body: `${w.name} reported symptoms after their last match. The doctors have pulled them for two weeks.${shows.length ? `\nPulled from: ${shows.join(', ')}.` : ''}`,
        news: [{ who: 'insider', mood: 'neutral', lines: ['{n} is out with a concussion. {promo} is being careful, which is the right call.'] }],
      };
    },
  },
  {
    kind: 'manager_split', type: 'controversy', label: 'Falling out with their manager', weight: 6,
    pick: ({ rng, roster }) => {
      const ws = roster.filter((x) => x.managerId && (x.managerBond ?? 50) < 25 && roster.some((m) => m.id === x.managerId));
      const w = weightedPick(rng, ws, (x) => 30 - (x.managerBond ?? 0));
      return w && [w, roster.find((m) => m.id === w.managerId)!];
    },
    run: (_ctx, [w, m]) => ({
      title: `${w.name} and ${m.name} are at each other's throats`, mood: 'bad', record: `Fell out with their manager, ${m.name}`,
      body: `${w.name} and their manager ${m.name} have stopped getting along. The locker room expects a split.\nYou could turn it into a storyline: ${m.name} turns on ${w.name} and they feud. Or they quietly part ways.`,
      actions: [{ id: 'feud', label: 'Make it a feud' }, { id: 'part', label: 'Let them part ways' }],
      ai: (rng) => (rng.chance(0.4) ? 'feud' : 'part'),
      news: [{ who: 'insider', mood: 'neutral', lines: ['Word is {n} and their manager are barely speaking backstage.'] }],
    }),
    answer: (world, [w, m], a) => {
      const pid = contractsOf(w).find((c) => worksFor(m, c.promotionId))?.promotionId;
      delete w.managerId; delete w.managerBond;
      if (a === 'feud' && pid) {
        if (m.alignment === w.alignment) m.alignment = w.alignment === 'heel' ? 'face' : 'heel';
        startFeud(world, pid, [w.id], [m.id]);
        return `${m.name} turned on ${w.name}. They're feuding now.`;
      }
      morale(w, 2); morale(m, 2);
      return `${m.name} no longer manages ${w.name}.`;
    },
  },
  {
    kind: 'works_hurt', type: 'injury', label: 'Wants to work hurt', weight: 4,
    pick: ({ rng, roster, world }) => {
      const w = weightedPick(rng, roster.filter((x) => (x.outReason ?? 'injury') === 'injury' && (x.injuredUntil ?? -1) - world.day >= 10), (x) => p(x).ambition);
      return w && [w];
    },
    run: ({ world }, [w]) => ({
      title: `${w.name} wants to come back early`, mood: 'neutral', record: 'Asked to return from injury early',
      body: `${w.name} is still ${daysLabel((w.injuredUntil ?? world.day) - world.day)} away from being cleared, but says they can work through it.`,
      actions: [{ id: 'allow', label: 'Let them work' }, { id: 'refuse', label: 'Keep them out' }],
      ai: 'refuse',
    }),
    answer: (world, [w], a) => {
      if (a === 'allow') { delete w.injuredUntil; delete w.outReason; w.condition = Math.min(w.condition, 60); w.wornDownUntil = world.day + 28; morale(w, 6); return `${w.name} is available, but not 100%. Injury risk is high for four weeks.`; }
      if (p(w).ambition >= 70) morale(w, -3);
      return `${w.name} stays on the sidelines.`;
    },
  },
  {
    kind: 'flu', type: 'injury', label: 'Locker room flu', weight: 3,
    pick: ({ rng, roster, world }) => {
      const pool = roster.filter((x) => available(world, x));
      if (pool.length < 6) return null;
      const n = rng.int(2, 4);
      const out_: Wrestler[] = [];
      while (out_.length < n) { const w = rng.pick(pool); if (!out_.includes(w)) out_.push(w); }
      return out_;
    },
    run: ({ world, rng }, ws) => {
      const days = 3 + rng.int(0, 2);
      const shows = new Set<string>();
      for (const w of ws) { out(world, w, days, 'personal'); pullFromCards(world, w, days).forEach((s) => shows.add(s)); }
      return {
        title: 'A bug is going round the locker room', mood: 'bad', record: `Sick for ${days} days`,
        body: `${ws.map((w) => w.name).join(', ')} are sick and out for ${days} days.${shows.size ? `\nPulled from: ${[...shows].join(', ')}.` : ''}`,
      };
    },
  },
  {
    kind: 'early_return', type: 'injury', label: 'Ahead of schedule', weight: 3,
    pick: ({ rng, roster, world }) => {
      const w = weightedPick(rng, roster.filter((x) => (x.outReason ?? 'injury') === 'injury' && (x.injuredUntil ?? -1) - world.day >= 14), () => 1);
      return w && [w];
    },
    run: ({ world }, [w]) => {
      const left = (w.injuredUntil ?? world.day) - world.day;
      w.injuredUntil = world.day + Math.max(3, Math.round(left * 0.6));
      return {
        title: `${w.name} is healing ahead of schedule`, mood: 'good', record: 'Recovering faster than expected',
        body: `Good news from the doctors: ${w.name} should be back in ${daysLabel(w.injuredUntil - world.day)} instead of ${daysLabel(left)}.`,
        news: [{ who: 'wrestler', mood: 'hype', lines: ['Rehab is going better than anyone expected. See you sooner than you think.', 'Ahead of schedule. Tell everyone.'] }],
      };
    },
  },

  // ---------------- good news ----------------
  {
    kind: 'viral', type: 'positive', label: 'Went viral', weight: 5,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => x.lastAppearanceDay !== undefined && world.day - x.lastAppearanceDay <= 14), (x) => x.attrs.charisma + Math.max(0, x.momentum)); return w && [w]; },
    run: ({ world }, [w]) => {
      gainPop(world, w, 4);
      w.momentum = clamp(w.momentum + 12, -100, 100);
      return {
        title: `${w.name} went viral`, mood: 'good', record: 'Went viral',
        body: `A clip of ${w.name} from the last show has millions of views. People who don't watch wrestling are sharing it.`,
        news: [
          { who: 'fan', mood: 'hype', lines: ['That {n} clip is EVERYWHERE. My mum sent it to me.', '{n} is about to be a household name, mark my words.', 'Non-wrestling accounts posting {n}. We made it.'] },
          { who: 'wrestler', mood: 'hype', lines: ['Didn\'t expect this. Thank you all. More coming.', 'Welcome, new fans. Stick around.'] },
        ],
      };
    },
  },
  {
    kind: 'media', type: 'positive', label: 'Mainstream media offer', weight: 4,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => available(world, x) && popularityIn(x) >= 20), (x) => x.attrs.starQuality + x.attrs.charisma - 80); return w && [w]; },
    run: ({ rng, p: pr }, [w]) => {
      const region = rng.pick(REGION_IDS.filter((r) => r !== pr.homeRegion));
      return {
        title: `${w.name} has a TV appearance offer`, mood: 'good', record: `Mainstream TV appearance (${regionName(region)})`,
        body: `A big talk show in ${regionName(region)} wants ${w.name} as a guest. It means missing three days, but it's exposure you can't buy.`,
        actions: [{ id: `allow:${region}`, label: 'Let them go' }, { id: 'decline', label: 'Turn it down' }],
        ai: `allow:${region}`,
      };
    },
    answer: (world, [w], a) => {
      if (a.startsWith('allow')) {
        const region = a.split(':')[1] as Wrestler['nationality'];
        out(world, w, 3, 'media'); pullFromCards(world, w, 3);
        gainPop(world, w, 5, region); gainPop(world, w, 1);
        morale(w, 5);
        incidentPost(world, `${w.id}:media:${world.day}`, w.contract?.promotionId ?? world.playerPromotionId, 'fan', ['Did anyone else just see {n} on TV?? Mainstream!', '{n} on a talk show was not on my bingo card. They killed it.'], 'hype', { n: w.name });
        return `${w.name} was a hit. Their name is spreading in ${regionName(region)}.`;
      }
      if (p(w).ambition >= 60) morale(w, -4);
      return `${w.name} stays on the road${p(w).ambition >= 60 ? ', not happily' : ''}.`;
    },
  },
  {
    kind: 'merch', type: 'positive', label: 'Merch sold out', weight: 5,
    pick: ({ rng, roster, p: pr }) => { const w = weightedPick(rng, roster, (x) => x.popularity[pr.homeRegion] - 20); return w && [w]; },
    run: ({ p: pr }, [w]) => {
      const money = Math.round(w.popularity[pr.homeRegion] * 150 * { local: 0.3, regional: 1, national: 3, global: 8 }[pr.size]);
      pr.money += money;
      return {
        title: `${w.name}'s new shirt sold out`, mood: 'good', record: 'Merch sell-out',
        body: `${w.name}'s new design sold out in a day. That's ${formatMoney(money)} extra for the company, and a clear sign fans connect with them.`,
        news: [{ who: 'fan', mood: 'positive', lines: ['Tried to buy the new {n} shirt. Sold out. Respect.', 'Everyone at the show was wearing {n} merch.'] }],
      };
    },
  },
  {
    kind: 'crowd_turn', type: 'positive', label: 'Crowd turned them face', weight: 4,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster.filter((x) => x.alignment === 'heel'), (x) => x.attrs.charisma - 50 + Math.max(0, x.momentum) / 2); return w && [w]; },
    run: (_c, [w]) => ({
      title: `The crowd is cheering ${w.name}`, mood: 'good', record: 'Crowds started cheering them as a heel',
      body: `${w.name} is supposed to be booed, but crowds have started cheering them. You can lean into it or keep them heel.`,
      actions: [{ id: 'turn', label: 'Turn them face' }, { id: 'keep', label: 'Keep them heel' }],
      ai: (rng) => (rng.chance(0.6) ? 'turn' : 'keep'),
      news: [{ who: 'fan', mood: 'hype', lines: ['I know {n} is a heel but I can\'t stop cheering them.', 'Whole building chanting for {n}. Turn them, cowards.'] }],
    }),
    answer: (_w, [w], a) => {
      if (a === 'turn') { w.alignment = 'face'; w.momentum = clamp(w.momentum + 10, -100, 100); return `${w.name} is a fan favourite now.`; }
      w.momentum = clamp(w.momentum - 4, -100, 100); return `${w.name} stays a heel. The cheers will fade.`;
    },
  },
  {
    kind: 'mentor', type: 'positive', label: 'Mentorship', weight: 4,
    pick: ({ rng, roster, world }) => {
      const vet = weightedPick(rng, roster.filter((x) => ageOf(x, world.day) >= 33 && pro(x) >= 55), (x) => pro(x) - 40);
      const kid = weightedPick(rng, roster.filter((x) => ageOf(x, world.day) <= 26 && (x.mentoredUntil ?? -1) < world.day), (x) => x.hidden.potential);
      return vet && kid ? [kid, vet] : null;
    },
    run: ({ world }, [kid, vet]) => {
      kid.mentoredUntil = world.day + 56;
      morale(kid, 3); morale(vet, 3);
      return {
        title: `${vet.name} has taken ${kid.name} under their wing`, mood: 'good', record: `Mentored by ${vet.name}`,
        body: `${vet.name} has been staying late to work with ${kid.name}. Expect ${kid.name} to improve faster over the next eight weeks.`,
        news: [{ who: 'wrestler', mood: 'positive', lines: ['Learning more in a week with {x} than in a year on my own. Grateful.'] }],
      };
    },
  },
  {
    kind: 'breakthrough', type: 'positive', label: 'Breakthrough in training', weight: 4,
    pick: ({ rng, roster, world }) => { const w = weightedPick(rng, roster.filter((x) => ageOf(x, world.day) <= 30), (x) => x.hidden.potential - 40); return w && [w]; },
    run: (_c, [w]) => {
      const keys = (['technical', 'brawling', 'aerial', 'psychology', 'selling', 'mic', 'charisma'] as const)
        .map((k) => [k, attributeCeiling(w, k) - w.attrs[k]] as const).sort((a, b) => b[1] - a[1]);
      const [k, room] = keys[0];
      const gain = Math.max(1, Math.min(3, Math.round(room / 3)));
      w.attrs[k] = round1(w.attrs[k] + gain);
      return {
        title: `${w.name} is making a leap`, mood: 'good', record: `Breakthrough: ${k} +${gain}`,
        body: `The trainers say something clicked for ${w.name}. Their ${k === 'mic' ? 'mic work' : k} jumped by ${gain}.`,
      };
    },
  },
  {
    kind: 'award', type: 'positive', label: 'Award', weight: 3,
    pick: ({ roster, world }) => {
      const best = roster.map((x) => ({ x, f: stats(x).form.slice(-3) })).filter((r) => r.f.length >= 3 && stats(r.x).appearanceDays.some((d) => d >= world.day - 28))
        .sort((a, b) => b.f.reduce((s, v) => s + v, 0) - a.f.reduce((s, v) => s + v, 0))[0];
      return best ? [best.x] : null;
    },
    run: ({ world, rng }, [w]) => {
      gainPop(world, w, 2); morale(w, 8);
      const mag = rng.pick(['Ringside Monthly', 'The Turnbuckle Report', 'Mat Classics Weekly']);
      return {
        title: `${w.name} named Wrestler of the Month`, mood: 'good', record: `${mag} Wrestler of the Month`,
        body: `${mag} named ${w.name} its Wrestler of the Month for a run of great matches.`,
        news: [{ who: 'insider', mood: 'positive', lines: [`${mag} Wrestler of the Month: {n}. Well deserved.`] }, { who: 'fan', mood: 'hype', lines: ['{n} Wrestler of the Month! Told you all.', 'Nobody has been better than {n} lately.'] }],
      };
    },
  },
  {
    kind: 'chemistry', type: 'positive', label: 'Natural chemistry', weight: 3,
    pick: ({ rng, roster }) => {
      if (roster.length < 4) return null;
      const a = rng.pick(roster);
      const b = rng.pick(roster.filter((x) => x !== a && x.gender === a.gender));
      return b ? [a, b] : null;
    },
    run: ({ world }, [a, b]) => {
      const key = pairKey(a.id, b.id);
      (world.chemistryBoost ??= {})[key] = Math.min(6, (world.chemistryBoost[key] ?? 0) + 4);
      return {
        title: `${a.name} and ${b.name} click in the ring`, mood: 'good', record: `Great chemistry with ${b.name}`,
        body: `Trainers watched ${a.name} and ${b.name} spar and said it looked like a match from a big show. Their matches will be better from now on.`,
      };
    },
  },
  {
    kind: 'charity', type: 'positive', label: 'Charity work', weight: 3,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster, (x) => pro(x) + x.attrs.charisma / 2 - 50); return w && [w]; },
    run: ({ world, p: pr }, [w]) => {
      gainPop(world, w, 2);
      pr.popularity[pr.homeRegion] = round1(clamp(pr.popularity[pr.homeRegion] + 0.3));
      return {
        title: `${w.name} visited a children's hospital`, mood: 'good', record: 'Charity visit',
        body: `${w.name} spent the day at a children's hospital. The photos are lovely, and good for the company too.`,
        news: [{ who: 'fan', mood: 'positive', lines: ['{n} visiting the kids on their day off. Class act.', 'This is why {n} is my favourite.'] }],
      };
    },
  },
  {
    kind: 'gimmick', type: 'positive', label: 'New look pitch', weight: 4,
    pick: ({ rng, roster }) => { const w = weightedPick(rng, roster, (x) => p(x).ambition / 2 + Math.max(0, -x.momentum) / 2); return w && [w]; },
    run: (_c, [w]) => ({
      title: `${w.name} pitched a new look`, mood: 'neutral', record: 'Pitched a new presentation',
      body: `${w.name} has new music, new gear and a new attitude ready to go. It could be the spark they need, or it could flop.`,
      actions: [{ id: 'approve', label: 'Approve it' }, { id: 'refuse', label: 'Keep the current look' }],
      ai: (rng) => (rng.chance(0.4) ? 'approve' : 'refuse'),
    }),
    answer: (_world, [w], a, rng) => {
      if (a === 'approve') {
        if (rng.chance(0.3 + w.attrs.charisma / 200)) { w.attrs.charisma = Math.min(99, round1(w.attrs.charisma + 3)); w.momentum = clamp(w.momentum + 10, -100, 100); return `It worked. ${w.name} feels like a new act.`; }
        w.momentum = clamp(w.momentum - 6, -100, 100); return `It didn't land. The crowd was confused by the new ${w.name}.`;
      }
      morale(w, -4); return `${w.name} is disappointed.`;
    },
  },

  // ---------------- company ----------------
  {
    kind: 'production', type: 'company', label: 'Production problems', weight: 3,
    pick: ({ p: pr, roster }) => (pr.shows.some((s) => s.kind === 'weekly_tv') && roster.length ? [roster[0]] : null),
    run: ({ p: pr }) => {
      const cost = Math.round(2000 * { local: 0.5, regional: 1, national: 2.5, global: 5 }[pr.size]);
      pr.money -= cost;
      pr.popularity[pr.homeRegion] = round1(clamp(pr.popularity[pr.homeRegion] - 0.3));
      return {
        title: 'Production problems on TV', mood: 'bad',
        body: `The broadcast lost audio for ten minutes last week. Viewers noticed, and fixing the equipment cost ${formatMoney(cost)}.`,
        news: [{ who: 'fan', mood: 'negative', lines: ['Is {promo}\'s audio broken or is it my TV?', 'Ten minutes of silence on {promo}. Incredible.'] }],
      };
    },
  },
  {
    kind: 'review', type: 'company', label: 'Glowing review', weight: 3,
    pick: ({ world, p: pr, roster }) => {
      const good = Object.values(world.events).some((e) => e.promotionId === pr.id && e.result && e.day >= world.day - 10 && e.result.rating >= 65);
      return good && roster.length ? [roster[0]] : null;
    },
    run: ({ p: pr }) => {
      pr.popularity[pr.homeRegion] = round1(clamp(pr.popularity[pr.homeRegion] + 0.5));
      return {
        title: 'A glowing review of your last show', mood: 'good',
        body: 'A popular wrestling site called your last show "the best night of wrestling this month". More people are tuning in to see what the fuss is about.',
        news: [{ who: 'insider', mood: 'positive', lines: ['{promo} is on a roll. Their last show is a must-watch.'] }],
      };
    },
  },
  {
    kind: 'rumor', type: 'company', label: 'Signing rumour', weight: 3,
    pick: ({ world, rng, p: pr }) => {
      const w = weightedPick(rng, Object.values(world.wrestlers).filter((x) => !x.contract && !x.retired && canWorkFor(pr, x) && popularityIn(x) >= 20), (x) => popularityIn(x));
      return w && [w];
    },
    run: ({ world, mine }, [w]) => {
      gainPop(world, w, 2, w.nationality);
      return {
        title: `Fans are buzzing about ${w.name}`, mood: 'neutral', record: 'Rumoured to be signing somewhere',
        body: `A rumour that ${w.name} is close to a deal has fans excited. They're a free agent${mine ? ', and the buzz makes now a good time to talk' : ''}.`,
        actions: mine ? [{ id: 'open_contract', label: 'Open talks' }, { id: 'pass', label: 'Not interested' }] : undefined,
        news: [{ who: 'insider', mood: 'neutral', lines: ['Hearing {n} has had talks with more than one promotion.', 'Free agent {n} is the name everyone is asking about.'] }],
      };
    },
  },
];

const BY_KIND = Object.fromEntries(INCIDENTS.map((d) => [d.kind, d]));

/** Share of events of each type. */
const TYPE_WEIGHTS: Record<IncidentType, number> = { controversy: 35, injury: 25, positive: 30, company: 10 };

// ------------------------------------------------------------------ running

function record(world: World, w: Wrestler, kind: string, text: string, mood: IncidentRecord['mood']) {
  const list = (w.incidents ??= []);
  list.push({ day: world.day, kind, text, mood });
  if (list.length > 20) list.splice(0, list.length - 20);
}

function fire(world: World, ctx: Ctx, def: IncidentDef, ws: Wrestler[]) {
  const o = def.run(ctx, ws);
  if (o.record) {
    if (def.kind === 'flu') ws.forEach((w) => record(world, w, def.kind, o.record!, o.mood));
    else record(world, world.wrestlers[ws[0].id], def.kind, o.record, o.mood);
  }
  const vars = { n: ws[0]?.name, x: ws[1]?.name };
  const loud = ctx.mine || popularityIn(ws[0]) >= 25 || def.type === 'controversy';
  if (loud) for (const [i, n] of (o.news ?? []).entries()) {
    if (!ctx.mine && n.who === 'fan' && i > 0) continue;
    const made = incidentPost(world, `${def.kind}:${ws[0]?.id ?? ''}:${world.day}:${i}`, ctx.p.id, n.who ?? 'fan', n.lines, n.mood, vars, ws[0]);
    // The dirt sheets broke the story: tell the player, who can go and talk to the people involved.
    if (ctx.mine && n.who === 'insider' && def.type !== 'company') reportOn(world, made, def.kind, ws);
  }

  if (ctx.mine) {
    addInbox(world, {
      category: def.type === 'injury' ? 'injury' : def.type === 'company' ? 'news' : 'roster',
      title: o.title,
      body: o.body,
      ref: ws.length && def.type !== 'company' ? { type: 'wrestler', id: ws[0].id } : def.kind === 'rumor' ? { type: 'wrestler', id: ws[0].id } : undefined,
      actions: o.actions,
      topic: `incident:${def.kind}:${ws.map((w) => w.id).join(',')}`,
    });
  } else if (o.actions && def.answer) {
    const choice = typeof o.ai === 'function' ? o.ai(ctx.rng) : o.ai ?? o.actions[0].id;
    def.answer(world, ws, choice, ctx.rng);
  }
}

/** Weekly: each promotion gets 2-4 off-screen events a month. */
export function weeklyIncidents(world: World) {
  for (const pr of Object.values(world.promotions)) {
    const days = (pr.incidentDays ??= []).filter((d) => d > world.day - 63);
    pr.incidentDays = days;
    const month = days.filter((d) => d > world.day - 28).length;
    const rng = new Rng(hashString(`${world.seed}:incidents:${pr.id}:${world.day}`));
    const chance = month >= 4 ? 0 : month <= 1 ? 0.85 : month === 2 ? 0.5 : 0.25;
    let fired = 0;
    for (let tries = 0; tries < 2 && fired < 1 + (month === 0 ? 1 : 0); tries++) {
      if (!rng.chance(tries === 0 ? chance : 0.3)) break;
      if (tryOne(world, pr, rng)) { fired++; pr.incidentDays.push(world.day); }
    }
  }
}

function tryOne(world: World, pr: Promotion, rng: Rng): boolean {
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, pr.id) && !w.retired);
  if (roster.length < 3) return false;
  const ctx: Ctx = { world, rng, p: pr, mine: pr.id === world.playerPromotionId, roster };
  for (let i = 0; i < 6; i++) {
    const type = rng.weighted(Object.entries(TYPE_WEIGHTS) as [IncidentType, number][]);
    const defs = INCIDENTS.filter((d) => d.type === type);
    const def = rng.weighted(defs.map((d) => [d, d.weight] as [IncidentDef, number]));
    const ws = def.pick(ctx);
    if (!ws?.length) continue;
    // Same thing to the same person twice in two months is too much.
    if (ws[0].incidents?.some((r) => r.kind === def.kind && r.day > world.day - 60)) continue;
    fire(world, ctx, def, ws);
    return true;
  }
  return false;
}

/** The player's reply to an incident in the inbox. */
export function answerIncident(world: World, msg: InboxMessage, actionId: string): string {
  if (msg.answered) return '';
  const [, kind, ids] = msg.topic!.split(':');
  const def = BY_KIND[kind];
  const ws = (ids ?? '').split(',').map((id) => world.wrestlers[id]).filter(Boolean);
  if (!def?.answer || !ws.length) return '';
  msg.answered = actionId;
  msg.read = true;
  const rng = new Rng(hashString(`${world.seed}:answer:${msg.id}`));
  return def.answer(world, ws, actionId, rng);
}

/** Text for why someone is unavailable. */
export function outLabel(w: Wrestler): string {
  return { injury: 'Injured', suspension: 'Suspended', personal: 'Unavailable', media: 'Media duties', rest: 'Resting', training: 'At training camp' }[w.outReason ?? 'injury'];
}

/** Chemistry found through events, added on top of hidden chemistry. */
export function chemistryBoost(world: World, a: Wrestler, b: Wrestler): number {
  return world.chemistryBoost?.[pairKey(a.id, b.id)] ?? 0;
}

/** Labels for the debug / help screen. */
export function incidentList() {
  return INCIDENTS.map((d) => ({ kind: d.kind, type: d.type, label: d.label }));
}
