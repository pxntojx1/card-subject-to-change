// One-to-one talks with wrestlers: praise or warn. How they take it depends on
// their personality, their mood and what you're talking about (a dirt-sheet
// report, good news, or nothing in particular). Deterministic: no RNG.

import type { Wrestler, World } from './types';
import { hashString } from './rng';
import { ageOf, makePromise, personalityOf } from './people';
import { enemiesOf, shiftRelation } from './relationships';
import { formatMoney } from './economy';
import { clamp, round1 } from './util';
import { worksFor } from './deals';

export type TalkTone = 'praise' | 'warn';

export interface TalkResult {
  you: string;
  them: string;
  /** How they took it, for styling. */
  reaction: 'good' | 'neutral' | 'bad';
  effects: string[];
}

const BAD = new Set(['tweet', 'fight', 'no_show', 'kayfabe', 'arrest', 'substance', 'public_complaint', 'fan_incident', 'unsafe', 'unhappy']);
const GOOD = new Set(['viral', 'merch', 'award', 'charity', 'media', 'crowd_turn', 'breakthrough', 'mentor', 'chemistry', 'early_return']);

type Context = 'bad' | 'good' | 'none';
const contextOf = (kind?: string): Context => (kind && BAD.has(kind) ? 'bad' : kind && GOOD.has(kind) ? 'good' : 'none');

const YOU: Record<TalkTone, Record<Context, string[]>> = {
  praise: {
    none: ['Great work lately. The office has noticed.', "You've been one of the best things on the show. Keep it up.", 'I wanted to say thanks. You make my job easier.', 'The crowd loves you right now. So do I.'],
    good: ['Saw the news. Proud of you.', "That's exactly what this company needs more of. Well done.", 'Everyone is talking about you, for the right reasons. Nice work.'],
    bad: ["I read the report. I've got your back.", "Whatever happened, I know who you are. We'll get through it.", "Don't let the noise get to you. You're still important here."],
  },
  warn: {
    none: ['I need more from you. Effort, attitude, all of it.', "You're slipping, and people are noticing.", "Consider this a warning. Don't make me have this talk twice."],
    good: ["Good news is good news, but don't let it go to your head.", 'Enjoy it. Then get back to work. Nothing changes.'],
    bad: ["I read the report. This can't happen again.", "You're embarrassing the company. Fix it.", "One more story like this and we're going to have a different conversation."],
  },
};

type Bucket = { lines: string[]; morale: number; wildness?: number; reaction: TalkResult['reaction'] };

const R: Record<string, Bucket> = {
  again: { lines: ['You already told me, boss. But thanks.', "Careful, I'll start thinking I'm your favourite.", 'Twice in one week? What do you need from me?'], morale: 1, reaction: 'neutral' },
  bitter: { lines: ['Nice words. Want to put me on the show, then?', "Praise doesn't pay the bills.", "If I'm so good, why am I sitting in catering?"], morale: 1, reaction: 'bad' },
  cocky: { lines: ["I know. Tell me something I don't know.", 'About time someone said it.', "Of course. I'm the best thing you've got."], morale: 4, reaction: 'neutral' },
  humble: { lines: ['Thank you. That means a lot coming from you.', 'Just doing my job, but I appreciate it.', "I'll keep working. Thanks for noticing."], morale: 6, reaction: 'good' },
  happy: { lines: ['Thanks, boss! Means a lot.', "Appreciate it. I'm having fun out there.", "Glad it shows. I've been putting in the work."], morale: 5, reaction: 'good' },
  proud: { lines: ["Honestly? I didn't see it coming. Feels amazing.", 'Told you I had it in me.', 'Means a lot. Let\'s use it while it\'s hot.'], morale: 6, reaction: 'good' },
  relieved: { lines: ['Thanks for having my back. Those sites blow everything up.', "I won't forget this.", 'Good to know someone here is on my side.'], morale: 8, wildness: 3, reaction: 'good' },
  grateful: { lines: ["Thank you. I know I let you down. I'll make it right.", "You didn't have to do that. I owe you one.", "I'm going to earn that back."], morale: 6, wildness: -4, reaction: 'good' },

  nagged: { lines: ['Again? I heard you the first time.', "Okay, I get it. You don't need to keep saying it.", 'Is this going to be a weekly thing?'], morale: -4, reaction: 'bad' },
  apologetic: { lines: ['You\'re right. I messed up. It won\'t happen again.', "I know how it looks. I'm sorry.", "No excuses. I'll fix it."], morale: -1, wildness: -10, reaction: 'good' },
  deny: { lines: ["That's not what happened. Those sites make things up.", 'Half of that report is lies and you know it.', 'You believe the dirt sheets over me?'], morale: -5, wildness: -2, reaction: 'bad' },
  angry: { lines: ["Don't talk to me like I'm a kid.", 'You want to warn somebody? Warn whoever keeps leaking things.', "Fine. Anything else? Didn't think so."], morale: -8, wildness: -3, reaction: 'bad' },
  accept: { lines: ['Understood.', "Got it. I'll be more careful.", "Heard. It won't be a problem."], morale: -3, wildness: -6, reaction: 'neutral' },
  offended: { lines: ["Seriously? I'm carrying half the show.", 'Wow. Okay. Noted.', "That's rich, considering what I do for this place."], morale: -7, reaction: 'bad' },
  takes: { lines: ["Fair. I'll step it up.", "Thanks for being straight with me. I'll be better.", "You're right. I've been coasting."], morale: -1, wildness: -3, reaction: 'good' },
  sulks: { lines: ['...Fine.', "Okay. If that's how you feel.", "I'll do better, I guess."], morale: -4, wildness: -3, reaction: 'neutral' },
  grounded: { lines: ['Yeah, yeah. Feet on the ground. Got it.', "Don't worry, I'm not going anywhere.", 'Back to work. Understood.'], morale: -1, reaction: 'neutral' },
};

function bucketFor(w: Wrestler, world: World, tone: TalkTone, ctx: Context): string {
  const p = personalityOf(w);
  const h = w.hidden;
  const recent = w.lastTalk && w.lastTalk.tone === tone && world.day - w.lastTalk.day < 7;
  if (tone === 'praise') {
    if (recent) return 'again';
    if (ctx === 'bad') return h.professionalism >= 60 || p.loyalty >= 65 ? 'grateful' : 'relieved';
    if (w.morale < 35 && p.loyalty < 55) return 'bitter';
    if (ctx === 'good') return h.ego >= 70 ? 'cocky' : 'proud';
    if (h.ego >= 70) return 'cocky';
    if (h.professionalism >= 65 || h.ego <= 30) return 'humble';
    return 'happy';
  }
  if (recent) return 'nagged';
  if (ctx === 'bad') {
    if (h.professionalism >= 60 || p.loyalty >= 65) return 'apologetic';
    if (h.ego >= 70 || p.wildness >= 70) return 'deny';
    if (p.temperament >= 70) return 'angry';
    return 'accept';
  }
  if (ctx === 'good') return h.ego >= 70 ? 'offended' : 'grounded';
  if (w.morale >= 65 && h.ego >= 65) return 'offended';
  if (h.professionalism >= 65) return 'takes';
  if (p.temperament >= 70) return 'angry';
  return 'sulks';
}

const pickLine = (lines: string[], key: string) => lines[hashString(key) % lines.length];

/** Talk to a wrestler. `about` is the kind of report or event being discussed, if any. */
export function talkTo(world: World, w: Wrestler, tone: TalkTone, about?: string): TalkResult {
  const ctx = contextOf(about);
  const key = bucketFor(w, world, tone, ctx);
  const b = R[key];
  const seed = `${w.id}:${world.day}:${tone}:${about ?? ''}`;
  const before = Math.round(w.morale);
  w.morale = round1(clamp(w.morale + b.morale));
  const p = personalityOf(w);
  if (b.wildness) p.wildness = clamp(p.wildness + b.wildness);
  w.lastTalk = { day: world.day, tone };

  const effects: string[] = [];
  const d = Math.round(w.morale) - before;
  if (d) effects.push(`Morale ${d > 0 ? '+' : ''}${d}`);
  if (b.wildness && b.wildness <= -5) effects.push('Less likely to get in trouble');
  else if (b.wildness && b.wildness < 0) effects.push('A little more careful');
  else if (b.wildness && b.wildness > 0) effects.push('Might feel untouchable');
  if (!effects.length) effects.push('No real change');
  return { you: pickLine(YOU[tone][ctx], seed + ':you'), them: pickLine(b.lines, seed + ':them'), reaction: b.reaction, effects };
}

/** Days until a talk of this tone has full effect again (0 = now). */
export function talkCooldown(world: World, w: Wrestler, tone: TalkTone): number {
  if (!w.lastTalk || w.lastTalk.tone !== tone) return 0;
  return Math.max(0, 7 - (world.day - w.lastTalk.day));
}

/** Days between locker-room talks; sooner than this and nobody listens. */
export const TEAM_TALK_EVERY = 28;

export function teamTalkCooldown(world: World): number {
  return world.teamTalkDay === undefined ? 0 : Math.max(0, TEAM_TALK_EVERY - (world.day - world.teamTalkDay));
}

/**
 * A pep talk to the whole roster. The unhappy get the most out of it, big egos the least,
 * and a roster that is already happy barely notices. Returns how many it reached and the average lift.
 */
export function teamTalk(world: World): { reached: number; lift: number } | undefined {
  if (teamTalkCooldown(world) > 0) return undefined;
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, world.playerPromotionId) && !w.retired);
  let total = 0;
  let reached = 0;
  for (const w of roster) {
    const base = w.morale < 35 ? 6 : w.morale < 50 ? 4 : w.morale < 70 ? 2 : 1;
    const ego = w.hidden.ego >= 75 ? 0.3 : w.hidden.ego >= 60 ? 0.7 : 1;
    const d = round1(base * ego * (0.8 + personalityOf(w).loyalty / 250));
    if (d >= 0.5) reached++;
    w.morale = round1(clamp(w.morale + d));
    total += d;
  }
  world.teamTalkDay = world.day;
  return { reached, lift: roster.length ? round1(total / roster.length) : 0 };
}

// ---------------------------------------------------------------- conversations beyond praise and warn

export type TalkAction =
  | TalkTone | 'listen' | 'promise_usage' | 'promise_push' | 'promise_wins' | 'promise_title'
  | 'raise' | 'patience' | 'earn_it' | 'make_peace' | 'checkup' | 'mentor' | 'remind';

export interface TalkOption { id: TalkAction; label: string; hint: string; disabled?: string; topical?: boolean }

/** What's on their mind: the biggest thing hurting their mood (from the weekly happiness report). */
export function mainConcern(w: Wrestler): string | undefined {
  return w.happiness?.factors.filter((f) => f.value < 0).sort((a, b) => a.value - b.value)[0]?.label;
}

const has = (w: Wrestler, label: string) => Boolean(w.happiness?.factors.some((f) => f.value < 0 && f.label.startsWith(label)));
const recentlyDid = (world: World, w: Wrestler, id: TalkAction, days: number) => (w.talkLog?.[id] ?? -999) > world.day - days;

function enemyHere(world: World, w: Wrestler): Wrestler | undefined {
  return enemiesOf(world, w.id).find((e) => worksFor(e, world.playerPromotionId) && !e.retired);
}
function menteeFor(world: World, w: Wrestler): Wrestler | undefined {
  return Object.values(world.wrestlers)
    .filter((k) => k.id !== w.id && worksFor(k, world.playerPromotionId) && !k.retired && ageOf(k, world.day) <= 26 && (k.mentoredUntil ?? -1) < world.day)
    .sort((a, b) => b.hidden.potential - a.hidden.potential)[0];
}

/** Everything you could bring up with them right now; the ones that match their worries are marked topical. */
export function talkOptions(world: World, w: Wrestler): TalkOption[] {
  const out: TalkOption[] = [];
  const promised = w.promise ? 'They are still waiting on your last promise.' : undefined;
  out.push({ id: 'listen', label: 'Ask how things are', hint: 'Let them tell you what is on their mind.' });
  if (has(w, 'Barely being used') || has(w, 'Wants to be used more'))
    out.push({ id: 'promise_usage', label: 'Promise more TV time', hint: 'At least 3 appearances in the next 4 weeks.', disabled: promised, topical: true });
  if (has(w, 'No main events'))
    out.push({ id: 'promise_push', label: 'Promise a main event', hint: 'A main event within 6 weeks.', disabled: promised, topical: true });
  if (has(w, 'Losing too often'))
    out.push({ id: 'promise_wins', label: 'Promise some wins', hint: '2 wins in the next 5 weeks.', disabled: promised, topical: true });
  if (personalityOf(w).ambition >= 60 && w.momentum >= 10 && !Object.values(world.titles).some((t) => t.holderIds.includes(w.id)))
    out.push({ id: 'promise_title', label: 'Promise a title match', hint: 'A title match within 8 weeks.', disabled: promised, topical: true });
  if (has(w, 'Feels underpaid') && w.contract)
    out.push({ id: 'raise', label: 'Give a 15% raise', hint: `From ${formatMoney(w.contract.amount)} to about ${formatMoney(Math.round(w.contract.amount * 1.15 / 50) * 50)}.`, topical: true });
  if (w.promise) out.push({ id: 'remind', label: "Say you haven't forgotten your promise", hint: 'Keeps them calm while you deliver.', topical: true });
  if (w.morale < 55) {
    out.push({ id: 'patience', label: 'Ask for patience', hint: 'Tell them there is a plan for them. Loyal people buy it.', topical: true });
    out.push({ id: 'earn_it', label: 'Tell them to earn it', hint: 'Tough love. Professionals take it; big egos don\'t.' });
  }
  const enemy = enemyHere(world, w);
  if (enemy) out.push({ id: 'make_peace', label: `Ask them to bury the hatchet with ${enemy.name}`, hint: 'Calm heads make it work; hot tempers might not.', disabled: recentlyDid(world, w, 'make_peace', 28) ? 'You asked them about this recently.' : undefined, topical: true });
  if (w.injuredUntil !== undefined && w.injuredUntil > world.day && (w.outReason ?? 'injury') === 'injury')
    out.push({ id: 'checkup', label: 'Check on their recovery', hint: 'Shows you care while they are out.', topical: true });
  const kid = ageOf(w, world.day) >= 32 && w.hidden.professionalism >= 50 ? menteeFor(world, w) : undefined;
  if (kid) out.push({ id: 'mentor', label: `Ask them to mentor ${kid.name}`, hint: `${kid.name} learns faster for 8 weeks.` });
  out.push({ id: 'praise', label: 'Praise them', hint: talkCooldown(world, w, 'praise') ? 'You praised them recently: it will mean less.' : 'Tell them they are doing well.' });
  out.push({ id: 'warn', label: 'Warn them', hint: talkCooldown(world, w, 'warn') ? 'You warned them recently: it will land worse.' : 'Tell them to shape up.' });
  return out;
}

const CONCERN_LINES: Record<string, string[]> = {
  'Barely being used': ["Honestly? I'm sitting in catering every week. I came here to wrestle.", "I'm barely on the show. Do you even have plans for me?"],
  'Wants to be used more': ["I'd like to be on the show more. I'm ready.", 'Give me more time out there and I\'ll show you.'],
  'No main events lately': ["I'm one of your top names and I keep getting slotted under the main event.", 'I want to close the show again.'],
  'Losing too often': ["Every week I'm the one taking the pin. It's hard to get over like that.", "I need a win. The fans are starting to see me as a loser."],
  'Feels underpaid': ["I'll be straight with you: I think I'm worth more than I'm being paid.", "Other places pay more for what I do."],
  'Cold streak': ["I can't seem to get anything going lately.", 'Nothing I do seems to connect right now.'],
  'Broken promise': ["You promised me something and didn't deliver. Hard to trust you right now.", "I remember the last thing you promised me."],
  'Injured': ["Being hurt is driving me crazy. I just want to get back out there."],
};

function reply(world: World, w: Wrestler, id: TalkAction, morale: number, them: string, you: string, reaction: TalkResult['reaction'], extra: string[] = []): TalkResult {
  const before = Math.round(w.morale);
  w.morale = round1(clamp(w.morale + morale));
  (w.talkLog ??= {})[id] = world.day;
  const d = Math.round(w.morale) - before;
  const effects = [...(d ? [`Morale ${d > 0 ? '+' : ''}${d}`] : []), ...extra];
  return { you, them, reaction, effects: effects.length ? effects : ['No real change'] };
}

/** Say something to a wrestler. Praise and warn keep their own logic; the rest is here. */
export function talkAction(world: World, w: Wrestler, id: TalkAction, about?: string): TalkResult {
  if (id === 'praise' || id === 'warn') {
    const r = talkTo(world, w, id, about);
    (w.talkLog ??= {})[id] = world.day;
    return r;
  }
  const p = personalityOf(w);
  const pro = w.hidden.professionalism;
  const seed = `${w.id}:${world.day}:${id}`;
  const distrust = w.brokenPromiseDay !== undefined && world.day - w.brokenPromiseDay < 120;
  switch (id) {
    case 'listen': {
      const c = mainConcern(w);
      const again = recentlyDid(world, w, 'listen', 7);
      const line = c ? pickLine(CONCERN_LINES[Object.keys(CONCERN_LINES).find((k) => c.startsWith(k)) ?? ''] ?? [`It's mostly this: ${c.toLowerCase()}.`], seed) : pickLine(["Things are good, boss. No complaints.", "I'm happy. Just keep doing what you're doing.", 'All good here.'], seed);
      return reply(world, w, id, again ? 0 : w.morale < 50 ? 2 : 0.5, line, 'How are things? Anything on your mind?', c ? 'neutral' : 'good', c ? [`On their mind: ${c.toLowerCase()}`] : []);
    }
    case 'promise_usage': case 'promise_push': case 'promise_wins': case 'promise_title': {
      if (w.promise) return reply(world, w, id, 0, 'You already promised me something. Deliver that first.', "I've got something for you.", 'neutral');
      const kind = ({ promise_usage: 'usage', promise_push: 'push', promise_wins: 'wins', promise_title: 'title_shot' } as const)[id];
      const you = ({ promise_usage: "You'll be on the show a lot more. You have my word.", promise_push: "You'll be in a main event soon.", promise_wins: "You'll get some wins. I'll make sure of it.", promise_title: "Keep this up and you'll get a title match." } as const)[id];
      makePromise(world, w, kind);
      if (distrust) return reply(world, w, id, 2, "You said something like that before. I'll believe it when I see it.", you, 'bad', ['Promise made', 'They don\'t trust you yet']);
      return reply(world, w, id, id === 'promise_push' || id === 'promise_title' ? 10 : 8, pickLine(['That\'s all I wanted to hear. Thank you.', "Deal. I'll hold you to it.", 'Okay. I can work with that.'], seed), you, 'good', ['Promise made: break it and they will remember']);
    }
    case 'raise': {
      const c = w.contract!;
      c.amount = Math.round((c.amount * 1.15) / 50) * 50 || c.amount + 50;
      return reply(world, w, id, 14, pickLine(["Really? Thank you. I won't forget it.", "That's fair. Appreciate it, boss."], seed), "You're right. Let's fix your pay.", 'good', [`Now ${formatMoney(c.amount)} ${c.type === 'written' ? 'a week' : 'per show'}`]);
    }
    case 'remind': {
      const again = recentlyDid(world, w, 'remind', 14);
      return reply(world, w, id, again ? -1 : 2, again ? "You keep saying that. Just do it." : 'Good. I\'m counting on it.', "I haven't forgotten what I promised you.", again ? 'bad' : 'good');
    }
    case 'patience': {
      const again = recentlyDid(world, w, 'patience', 28);
      const d = again ? -2 : p.loyalty >= 60 ? 5 : pro >= 60 ? 2 : -3;
      return reply(world, w, id, d, again ? "That's what you said last time." : d > 0 ? pickLine(["Okay. I trust you. I'll wait.", "Alright, I'll be patient. For now."], seed) : pickLine(["Patience. Right. Everyone says that.", "I've been patient. It hasn't helped."], seed), "There's a plan for you. Give it a little time.", d > 0 ? 'good' : 'bad');
    }
    case 'earn_it': {
      const d = pro >= 70 ? -2 : -(6 + w.hidden.ego / 10);
      const extra: string[] = [];
      if (pro >= 70 && p.ambition >= 55) { w.momentum = clamp(w.momentum + 5, -100, 100); extra.push('Fired up'); }
      return reply(world, w, id, d, d > -4 ? "Fair enough. I'll make it impossible to ignore me." : pickLine(["Earn it? I've been earning it for months.", "Wow. Okay. Good to know where I stand."], seed), 'Nobody gets handed anything here. Earn it.', d > -4 ? 'neutral' : 'bad', extra);
    }
    case 'make_peace': {
      const e = enemyHere(world, w);
      if (!e) return reply(world, w, id, 0, 'There\'s nobody here I have a problem with.', 'About that grudge of yours...', 'neutral');
      const calm = (pro + e.hidden.professionalism) / 2 - (p.temperament + personalityOf(e).temperament) / 4;
      const ok = (hashString(seed) % 100) < clamp(35 + calm, 10, 85);
      shiftRelation(world, w.id, e.id, ok ? 30 : 5);
      return reply(world, w, id, ok ? 2 : -3, ok ? `Fine. I'll talk to ${e.name}. For the good of the show.` : `Me and ${e.name}? Not happening. Don't push it.`, `I need you and ${e.name} to sort it out.`, ok ? 'good' : 'bad', [ok ? `Getting along better with ${e.name}` : 'The grudge stays']);
    }
    case 'checkup': {
      const again = recentlyDid(world, w, 'checkup', 14);
      return reply(world, w, id, again ? 1 : 4, pickLine(['Thanks for checking in. It means a lot.', "Getting there. Can't wait to be back."], seed), 'How is the recovery going? Take the time you need.', 'good');
    }
    case 'mentor': {
      const kid = menteeFor(world, w);
      if (!kid) return reply(world, w, id, 0, "There's nobody who needs me right now.", 'Would you look after one of the kids?', 'neutral');
      if (w.hidden.ego >= 70 && pro < 60) return reply(world, w, id, -3, "I'm not a babysitter. Find someone else.", `Would you take ${kid.name} under your wing?`, 'bad');
      kid.mentoredUntil = world.day + 56;
      shiftRelation(world, w.id, kid.id, 30);
      kid.morale = clamp(kid.morale + 3);
      return reply(world, w, id, 3, `Sure. ${kid.name} has something. I'll show them the ropes.`, `Would you take ${kid.name} under your wing?`, 'good', [`${kid.name} learns faster for 8 weeks`]);
    }
  }
  return reply(world, w, id, 0, '...', '', 'neutral');
}
