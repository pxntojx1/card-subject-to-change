// One-to-one talks with wrestlers: praise or warn. How they take it depends on
// their personality, their mood and what you're talking about (a dirt-sheet
// report, good news, or nothing in particular). Deterministic: no RNG.

import type { Wrestler, World } from './types';
import { hashString } from './rng';
import { personalityOf } from './people';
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
