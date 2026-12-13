// The press. Press conferences before and after shows (or monthly), and
// one-question moments when a reporter catches you backstage. You pick a
// tone and an answer; the wrestlers, the fans, the owner and the media all
// react. Promises made to the press are tracked until they are kept or broken.
//
// How often the player faces the press is their choice (PressFrequency);
// whatever they skip, the assistant handles quietly.

import type {
  MediaPromise, PressAnswerOption, PressConference, PressFrequency, PressKind, PressQuestion, PressState, PressTone,
  Promotion, ScheduledEvent, World, Wrestler,
} from './types';
import { sideName } from './teams';
import { canWorkFor } from './contracts';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { personalityOf } from './people';
import { popularityIn } from './ratings/wrestler';
import { incidentPost } from './social';
import { adjustConfidence, growthStatus } from './progression';
import { participantsOf } from './card';
import { dateOf } from './calendar';
import { VENUES } from './economy';
import { clamp, mean, newId, round1 } from './util';
import { contractWith, worksFor, activePromotions } from './deals';

const OUTLETS: [string, string[]][] = [
  ['The Dirt Sheet Daily', ['Rick Mallory', 'Dana Kowalczyk']],
  ['Mat Talk Radio', ['Benny Ortiz', 'Shauna Pike']],
  ['Backstage Whispers', ['Lou Fenwick', 'Priya Dhar']],
  ['Ringside Monthly', ['Gordon Ashby', 'Mei Tanaka']],
  ['The Turnbuckle Report', ['Carla Brandt', 'Ty Okafor']],
  ['Squared Circle Weekly', ['Hank Della', 'Rosa Quintero']],
];
const BAD = new Set(['tweet', 'fight', 'no_show', 'kayfabe', 'arrest', 'substance', 'public_complaint', 'fan_incident', 'unsafe']);
const SERIOUS = new Set(['arrest', 'substance']);
const AWKWARD = ['controversy', 'job', 'money', 'morale'];
/** Questions that don't depend on anything new: asked at most once every REST_DAYS. */
const RESTING = new Set(['face', 'rival', 'free_agent', 'growth', 'academy', 'tv_deal', 'women', 'job', 'money', 'morale']);
const REST_DAYS = 45;
export const QUICK_EXPIRES = 3;

export const FREQUENCY: Record<PressFrequency, { label: string; blurb: string }> = {
  every_show: { label: 'Before every show', blurb: 'A short conference before each of your shows and a full one after every special. The most control, the most interruptions.' },
  specials: { label: 'Big shows only', blurb: 'Before and after every special. The usual choice.' },
  monthly: { label: 'Once a month', blurb: 'One longer conference at the start of each month.' },
  assistant: { label: 'Leave it to my assistant', blurb: 'Your assistant handles the press. Safe, but the media will never really warm to you.' },
};

export const TONES: Record<PressTone, { label: string; hint: string; hype: number; morale: number; relation: number }> = {
  calm: { label: 'Calm', hint: 'Measured. The media respects it.', hype: 1, morale: 1, relation: 1 },
  confident: { label: 'Confident', hint: 'Sells the product. More hype.', hype: 1.4, morale: 1.1, relation: 0 },
  fiery: { label: 'Fiery', hint: 'Makes headlines, and enemies. Everything hits harder.', hype: 1.7, morale: 1.5, relation: -2 },
  reserved: { label: 'Reserved', hint: 'Gives nothing away. Less of everything.', hype: 0.5, morale: 0.6, relation: 0 },
};

const me = (world: World): Promotion => world.promotions[world.playerPromotionId];
const roster = (world: World) => Object.values(world.wrestlers).filter((w) => worksFor(w, world.playerPromotionId) && !w.retired);
const showBar = (p: Promotion) => ({ local: 52, regional: 58, national: 65, global: 70 })[p.size];
const name = (world: World, ids: string[]) => sideName(world, ids);

export function ensurePress(world: World): PressState {
  return (world.press ??= { frequency: 'specials', relation: 50, queue: [] });
}

export function setPressFrequency(world: World, f: PressFrequency) {
  ensurePress(world).frequency = f;
}

// ------------------------------------------------------------------ scheduling

function schedule(world: World, kind: PressKind, day: number, eventId?: string) {
  const press = ensurePress(world);
  if (press.queue.some((c) => c.kind === kind && c.day === day && c.eventId === eventId)) return;
  press.queue.push({ id: newId(world, 'pc'), kind, day, eventId, answers: {}, status: 'pending' });
  if (press.queue.length > 40) press.queue.splice(0, press.queue.length - 40);
}

function attends(f: PressFrequency, kind: PressKind, ev?: ScheduledEvent) {
  if (kind === 'quick') return true;
  if (f === 'assistant') return false;
  if (kind === 'monthly') return f === 'monthly';
  const big = ev?.kind === 'special';
  if (kind === 'pre') return f === 'every_show' || (f === 'specials' && big);
  return (f === 'every_show' || f === 'specials') && big;
}

/** End of day: set up tomorrow's press (pre-show, monthly, maybe a quick question). */
export function dailyPress(world: World) {
  const press = ensurePress(world);
  const tomorrow = world.day + 1;
  // Pre-show: the day before one of our shows.
  for (const e of Object.values(world.events)) {
    if (e.promotionId !== world.playerPromotionId || e.result || e.day !== tomorrow + 1) continue;
    if (attends(press.frequency, 'pre', e)) schedule(world, 'pre', tomorrow, e.id);
  }
  // Monthly: on the 1st.
  if (dateOf(world.startDate, tomorrow).getUTCDate() === 1 && attends(press.frequency, 'monthly')) schedule(world, 'monthly', tomorrow);
  // Quick questions: one every week or two, sooner when something is going on.
  const rng = new Rng(hashString(`${world.seed}:quick:${world.day}`));
  const since = world.day - (press.lastQuickDay ?? -99);
  const hot = roster(world).some((w) => (w.incidents ?? []).some((r) => BAD.has(r.kind) && r.day === world.day));
  if (since >= 5 && rng.chance(hot ? 0.6 : 0.1)) {
    press.lastQuickDay = world.day;
    schedule(world, 'quick', tomorrow);
  }
  // Quick questions you ignore go away, with a small cost.
  for (const c of press.queue) {
    if (c.kind === 'quick' && c.status === 'pending' && world.day - c.day >= QUICK_EXPIRES) {
      c.status = 'missed';
      press.relation = round1(clamp(press.relation - 1));
    }
  }
  // Without the boss in the room the media drifts towards indifference.
  if (press.frequency === 'assistant') press.relation = round1(press.relation + (45 - press.relation) * 0.01);
}

/** After one of our shows: a post-show conference the next day. */
export function afterShowPress(world: World, ev: ScheduledEvent) {
  if (ev.promotionId !== world.playerPromotionId) return;
  if (attends(ensurePress(world).frequency, 'post', ev)) schedule(world, 'post', world.day + 1, ev.id);
}

/** A conference that has to be handled before the calendar moves on. */
export function duePress(world: World): PressConference | undefined {
  return world.press?.queue.find((c) => c.status === 'pending' && c.kind !== 'quick' && c.day <= world.day);
}

/** Open quick questions (they don't block the calendar). */
export function quickPress(world: World): PressConference[] {
  return (world.press?.queue ?? []).filter((c) => c.status === 'pending' && c.kind === 'quick' && c.day <= world.day);
}

// ------------------------------------------------------------------ questions

type Builder = (world: World, rng: Rng, c: PressConference) => Omit<PressQuestion, 'id' | 'reporter' | 'outlet'> | null;

const opt = (id: string, label: string, hint: string, safe = false): PressAnswerOption => ({ id, label, hint, ...(safe ? { safe } : {}) });
const openPromiseIds = (world: World) => new Set((world.mediaPromises ?? []).filter((m) => m.status === 'open').flatMap((m) => m.wrestlerIds));

const Q: Record<string, Builder> = {
  controversy: (world) => {
    // Each incident is asked about once; after that it's old news.
    const asked = new Set((world.press?.queue ?? []).flatMap((c) => c.questions ?? []).filter((q) => q.topic === 'controversy').map((q) => `${q.wrestlerIds[0]}:${q.data}:${q.text}`));
    const s = roster(world)
      .flatMap((w) => (w.incidents ?? []).filter((r) => BAD.has(r.kind) && world.day - r.day <= 21).map((r) => ({ w, r })))
      .filter(({ w, r }) => !asked.has(`${w.id}:${r.kind}:${w.name} has been in the news: "${r.text}". What's the company's position?`))
      .sort((a, b) => (SERIOUS.has(b.r.kind) ? 1 : 0) - (SERIOUS.has(a.r.kind) ? 1 : 0) || b.r.day - a.r.day)[0];
    if (!s) return null;
    return {
      topic: 'controversy', data: s.r.kind, wrestlerIds: [s.w.id], hostile: SERIOUS.has(s.r.kind),
      text: `${s.w.name} has been in the news: "${s.r.text}". What's the company's position?`,
      answers: [opt('defend', `We stand by ${s.w.name}.`, "They'll love you for it. Not everyone will."), opt('condemn', "That behaviour isn't acceptable here.", 'Good for the brand, hard on them.'), opt('deflect', "We're handling it internally.", 'Safe. Nobody is impressed.', true)],
    };
  },
  contract: (world) => {
    const p = me(world);
    const w = roster(world).filter((x) => x.rivalOffer && !openPromiseIds(world).has(x.id)).sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion))[0];
    if (!w) return null;
    return {
      topic: 'contract', wrestlerIds: [w.id],
      text: `${world.promotions[w.rivalOffer!.promotionId].name} wants ${w.name}. Are you going to lose them?`,
      answers: [opt('promise', `${w.name} isn't going anywhere.`, 'A promise: re-sign them before their deal runs out.'), opt('vague', "We'll see. Talks are ongoing.", 'Honest, and forgettable.', true), opt('bigger', 'Nobody is bigger than this company.', `${w.name} won't like hearing that.`)],
    };
  },
  hype: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : Object.values(world.events)
      .filter((e) => e.promotionId === world.playerPromotionId && !e.result && e.kind === 'special' && e.day >= world.day && e.day - world.day <= 28)
      .sort((a, b) => a.day - b.day)[0];
    if (!ev || ev.result || (world.mediaPromises ?? []).some((m) => m.eventId === ev.id && m.kind === 'great_show')) return null;
    const bar = showBar(me(world)) + (ev.kind === 'special' ? 4 : 0);
    return {
      topic: 'hype', eventId: ev.id, wrestlerIds: [], data: String(bar),
      text: ev.kind === 'special' ? `${ev.name} is almost here. What can fans expect?` : `What should people watching ${ev.name} look forward to?`,
      answers: [opt('guarantee', 'Show of the year. I guarantee it.', `A promise: the show has to rate ${bar}+. Big hype either way.`), opt('strong', "We've built a strong card. Come and see.", 'A little hype, no risk.', true), opt('surprise', "You'll have to watch and find out.", 'Nothing gained, nothing risked.')],
    };
  },
  main_event: (world, rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : undefined;
    if (!ev || ev.result) return null;
    const p = me(world);
    const top = roster(world).filter((w) => (w.injuredUntil ?? -1) <= ev.day).sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion));
    const star = top.length ? rng.pick(top.slice(0, 2)) : undefined;
    if (!star) return null;
    return {
      topic: 'main_event', eventId: ev.id, wrestlerIds: [star.id],
      text: `Fans want to know: will ${star.name} be in the main event of ${ev.name}?`,
      answers: [opt('yes', `${star.name} will close the show.`, 'A promise: put them in the last match of the night.'), opt('maybe', "The card isn't final yet.", 'Keeps your options open.', true), opt('no', `${star.name} has other plans that night.`, `${star.name} won't love that.`)],
    };
  },
  tickets: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : undefined;
    if (!ev || ev.result || ev.kind === 'weekly_tv') return null;
    return {
      topic: 'tickets', eventId: ev.id, wrestlerIds: [],
      text: `How are ticket sales for ${ev.name}?`,
      answers: [opt('sellout', "We're close to a sell-out. Get yours now.", 'Big hype. If the building is half empty, reporters will remember.'), opt('good', "Moving well. There's still time to grab a seat.", 'A little push, no risk.', true), opt('numbers', "We don't talk numbers.", 'The press hates a non-answer.')],
    };
  },
  fan_idea: (world) => {
    const p = me(world);
    const idea = [...(world.feed ?? [])].reverse()
      .find((x) => x.idea?.kind === 'dream_match' && world.day - x.day <= 28 && x.idea.wrestlerIds.every((id) => worksFor(world.wrestlers[id], p.id)));
    if (!idea) return null;
    const [a, b] = idea.idea!.wrestlerIds.map((id) => world.wrestlers[id]);
    if ((world.mediaPromises ?? []).some((m) => m.kind === 'dream_match' && m.status === 'open' && m.wrestlerIds.includes(a.id) && m.wrestlerIds.includes(b.id))) return null;
    return {
      topic: 'fan_idea', wrestlerIds: [a.id, b.id],
      text: `Fans keep asking for ${a.name} vs ${b.name}. Will it happen?`,
      answers: [opt('yes', 'Yes. Sooner than you think.', 'A promise: book it within five weeks.'), opt('maybe', 'Never say never.', 'Keeps the door open.', true), opt('no', "It's not in our plans.", 'Fans will grumble.')],
    };
  },
  title_shot: (world) => {
    const p = me(world);
    const champs = new Set(Object.values(world.titles).filter((t) => t.promotionId === p.id).flatMap((t) => t.holderIds));
    const hot = roster(world).filter((w) => !champs.has(w.id) && !openPromiseIds(world).has(w.id) && w.momentum >= 8).sort((a, b) => b.momentum - a.momentum)[0];
    if (!hot) return null;
    return {
      topic: 'title_shot', wrestlerIds: [hot.id],
      text: `${hot.name} is on a roll. Do they deserve a title shot?`,
      answers: [opt('yes', "They'll get one. Soon.", 'A promise: a title match within six weeks.'), opt('champ', 'The champions decide who they face.', 'Neutral.', true), opt('notyet', 'Not yet. They have more to prove.', 'Ambitious wrestlers take it badly.')],
    };
  },
  face: (world) => {
    const p = me(world);
    const top = roster(world).sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion)).slice(0, 3);
    if (top.length < 3) return null;
    return {
      topic: 'face', wrestlerIds: top.map((w) => w.id),
      text: `Who is the face of ${p.name} right now?`,
      answers: [...top.map((w) => opt(w.id, w.name, `${w.name} gets a lift. The others notice.`)), opt('all', "It's a team effort.", 'Nobody minds. Nobody cares.', true)],
    };
  },
  show_review: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : undefined;
    if (!ev?.result) return null;
    const r = ev.result.rating, bar = showBar(me(world));
    if (r >= bar) return {
      topic: 'review_good', eventId: ev.id, wrestlerIds: [],
      text: `People are calling ${ev.name} one of your best shows. Agree?`,
      answers: [opt('more', "We're just getting started.", 'Ride the wave. Hype for what comes next.'), opt('credit', 'All credit to the wrestlers.', 'Everyone on the card feels appreciated.', true), opt('better', 'We can still do better.', 'Humble. The hungry ones hear a challenge.')],
    };
    if (r < bar - 8) return {
      topic: 'review_bad', eventId: ev.id, wrestlerIds: [], hostile: true,
      text: `Critics panned ${ev.name}. What went wrong?`,
      answers: [opt('me', "That's on me. I'll fix it.", 'The media respects it. The owner reads it too.', true), opt('them', "Some people didn't deliver tonight.", 'The worst performers take it hard.'), opt('critics', 'The critics are wrong. The fans had fun.', 'Fans like defiance. Reporters do not.')],
    };
    return {
      topic: 'review_ok', eventId: ev.id, wrestlerIds: [],
      text: `How do you feel about how ${ev.name} went?`,
      answers: [opt('good', 'A solid night. Building towards something big.', 'A little hype.', true), opt('meh', "Not our best. We'll be better.", 'Honest. Reporters like honest.')],
    };
  },
  star_match: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : undefined;
    if (!ev?.result || !ev.card) return null;
    const best = ev.result.segments.map((s) => ({ s, seg: ev.card!.find((x) => x.id === s.segmentId) }))
      .filter((x) => x.seg?.kind === 'match').sort((a, b) => b.s.rating - a.s.rating)[0];
    if (!best || best.s.rating < showBar(me(world)) + 5 || best.seg?.kind !== 'match') return null;
    const sides = best.seg.sides;
    return {
      topic: 'star_match', eventId: ev.id, wrestlerIds: sides.flat(),
      text: `${sides.map((s) => name(world, s)).join(' vs ')} stole the show. Your thoughts?`,
      answers: [opt('praise', 'They were incredible. That was special.', 'They hear it and walk taller.'), opt('team', 'Everyone delivered tonight.', 'Nice, but a little flat.', true), opt('expect', "That's what we expect from them.", 'Some take it as a compliment. Some do not.')],
    };
  },
  new_champ: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : undefined;
    const since = ev ? ev.day : world.day - 10;
    const t = Object.values(world.titles).find((x) => x.promotionId === world.playerPromotionId && x.history.length > 1 && x.history[x.history.length - 1].wonDay >= since && x.holderIds.length);
    if (!t) return null;
    return {
      topic: 'new_champ', wrestlerIds: t.holderIds, data: t.id,
      text: `${name(world, t.holderIds)} is the new ${t.name} holder. A long reign ahead?`,
      answers: [opt('era', 'A new era starts now.', 'The champion gets a real boost.'), opt('prove', 'Every champion has to prove it.', 'Neutral.', true), opt('target', "There's a target on their back already.", 'Builds challengers. The champion feels less secure.')],
    };
  },
  attendance: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : Object.values(world.events)
      .filter((e) => e.promotionId === world.playerPromotionId && e.result).sort((a, b) => b.day - a.day)[0];
    if (!ev?.result) return null;
    const fill = ev.result.attendance / VENUES[ev.venueSize].capacity;
    return {
      topic: 'attendance', eventId: ev.id, wrestlerIds: [], data: fill.toFixed(2), hostile: fill < 0.5,
      text: fill >= 0.9
        ? `${ev.result.attendance.toLocaleString('en-US')} fans at ${ev.name}. Is ${me(world).abbr} the hottest ticket around?`
        : `${ev.name} drew ${ev.result.attendance.toLocaleString('en-US')}. ${fill < 0.5 ? 'There were plenty of empty seats.' : 'Are you happy with that crowd?'}`,
      answers: fill >= 0.9
        ? [opt('hottest', "Hottest ticket in wrestling. Next time we'll need a bigger building.", 'Big hype.'), opt('thanks', 'Thank you to everyone who showed up.', 'The fans like it.', true)]
        : [opt('building', "We're building. It'll grow.", 'Reasonable.', true), opt('market', "It's a tough market right now.", 'The owner reads it as an excuse.'), opt('happy', 'Best crowd we have had.', fill < 0.5 ? 'Reporters were there. They counted.' : 'A stretch. Nobody checks.')],
    };
  },
  booking_call: (world, _rng, c) => {
    const ev = c.eventId ? world.events[c.eventId] : undefined;
    if (!ev?.result || !ev.card) return null;
    const p = me(world);
    const losses = ev.card.filter((s) => s.kind === 'match' && s.winner !== null && s.sides.length === 2 && s.sides.every((x) => x.length === 1))
      .map((s) => s.kind === 'match' ? { win: world.wrestlers[s.sides[s.winner!][0]], lose: world.wrestlers[s.sides[1 - s.winner!][0]] } : null)
      .filter((x): x is { win: Wrestler; lose: Wrestler } => Boolean(x?.win && x.lose))
      .filter((x) => popularityIn(x.lose, p.homeRegion) - popularityIn(x.win, p.homeRegion) >= 8)
      .sort((a, b) => popularityIn(b.lose, p.homeRegion) - popularityIn(a.lose, p.homeRegion));
    const x = losses[0];
    if (!x) return null;
    return {
      topic: 'booking_call', eventId: ev.id, wrestlerIds: [x.lose.id, x.win.id],
      text: `A lot of fans didn't like ${x.lose.name} losing to ${x.win.name}. Why that decision?`,
      answers: [opt('story', "It's part of a bigger story. Be patient.", `Fans give you time. ${x.lose.name} hopes you mean it.`, true), opt('earned', `${x.win.name} earned it. Simple as that.`, `${x.win.name} walks taller. ${x.lose.name} doesn't love it.`), opt('nobody', 'Nobody is bigger than the company.', `${x.lose.name} hears it loud and clear.`)],
    };
  },
  injury: (world) => {
    const p = me(world);
    const w = roster(world).filter((x) => (x.injuredUntil ?? -1) > world.day + 6 && (x.outReason ?? 'injury') === 'injury')
      .sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion))[0];
    if (!w || popularityIn(w, p.homeRegion) < 20) return null;
    const weeks = Math.max(1, Math.round((w.injuredUntil! - world.day) / 7));
    return {
      topic: 'injury', wrestlerIds: [w.id], data: String(weeks),
      text: `What's the latest on ${w.name}? When will we see them back?`,
      answers: [opt('timeline', `About ${weeks} week${weeks === 1 ? '' : 's'}, if rehab goes well.`, 'Honest. The press likes a straight answer.', true), opt('soon', 'Sooner than you think.', `Fans get excited. ${w.name} feels the pressure to come back early.`), opt('private', 'Medical matters stay private.', `${w.name} appreciates the discretion.`)],
    };
  },
  tv_deal: (world) => {
    const p = me(world);
    const weekly = p.shows.filter((s) => s.kind === 'weekly_tv');
    const deals = Object.values(world.tvContracts).filter((c) => c.promotionId === p.id && c.startDay <= world.day && c.endDay >= world.day);
    const ending = deals.filter((c) => c.endDay - world.day <= 60 && !c.cancelledDay).sort((a, b) => a.endDay - b.endDay)[0];
    const noTv = weekly.some((s) => !deals.some((c) => c.showTemplateId === s.id));
    if (!ending && !noTv) return null;
    return {
      topic: 'tv_deal', wrestlerIds: [], data: ending?.networkId,
      text: ending ? `Your deal with ${world.networks[ending.networkId].name} is up soon. Are you staying?` : 'Any news on a TV deal?',
      answers: [opt('talks', "We're talking to several networks. Big things are coming.", 'Hype. Networks read the papers too.'), opt('happy', ending ? "We're happy where we are." : "We'll be on TV when the deal is right.", 'Sensible.', true), opt('nocomment', 'No comment on business matters.', 'The press shrugs.')],
    };
  },
  free_agent: (world) => {
    const p = me(world);
    const fa = Object.values(world.wrestlers).filter((w) => !w.contract && !w.retired && canWorkFor(p, w) && popularityIn(w, p.homeRegion) >= 25)
      .sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion))[0];
    if (!fa) return null;
    return {
      topic: 'free_agent', wrestlerIds: [fa.id],
      text: `${fa.name} is a free agent. Would you bring them in?`,
      answers: [opt('want', `We'd love to have ${fa.name}. My door is open.`, `Fans get excited. ${fa.name} will expect a call, and a good offer.`), opt('roster', 'I believe in the roster we have.', 'Your roster likes hearing it.', true), opt('nocomment', "I don't talk about people under no contract with us.", 'Neutral.')],
    };
  },
  women: (world) => {
    const ros = roster(world);
    const women = ros.filter((w) => w.gender === 'female');
    if (women.length < 4) return null;
    const recent = Object.values(world.events).filter((e) => e.promotionId === world.playerPromotionId && e.result && world.day - e.day <= 35);
    const ids = recent.flatMap((e) => (e.card ?? []).flatMap(participantsOf));
    if (ids.length < 10) return null;
    const share = ids.filter((id) => world.wrestlers[id]?.gender === 'female').length / ids.length;
    if (share >= (women.length / ros.length) * 0.6) return null;
    return {
      topic: 'women', wrestlerIds: women.map((w) => w.id),
      text: "Fans say the women's division barely gets any TV time. Will that change?",
      answers: [opt('more', "Yes. They'll get more time, starting now.", 'The women in the locker room are thrilled. Now book them.'), opt('merit', 'Time goes to whoever earns it.', 'Neutral, and a little cold.', true), opt('enough', 'They get plenty of time.', 'The numbers say otherwise. So will they.')],
    };
  },
  job: (world) => {
    if ((world.board?.confidence ?? 60) >= 40) return null;
    return {
      topic: 'job', wrestlerIds: [], hostile: true,
      text: 'Rumour has it the owner is losing patience. Is your job safe?',
      answers: [opt('results', 'Judge me on the results.', 'Calm under pressure.', true), opt('backed', 'I have the full backing of the owner.', 'If the owner disagrees, it gets awkward.'), opt('rumours', "I don't answer gossip.", 'The press takes it badly.')],
    };
  },
  money: (world) => {
    const p = me(world);
    if (p.money > 20_000) return null;
    return {
      topic: 'money', wrestlerIds: [], hostile: true,
      text: `There are reports ${p.abbr} is in financial trouble. Can you pay your wrestlers?`,
      answers: [opt('fine', 'Everyone gets paid. Always.', 'Reassures the roster.', true), opt('invest', "We're investing in the future.", 'Bold spin.'), opt('none', "Our finances are nobody's business.", 'Feeds the rumours.')],
    };
  },
  growth: (world) => {
    const st = growthStatus(world);
    if (!st || st.checks.filter((c) => !c.ok).length > 2) return null;
    return {
      topic: 'growth', wrestlerIds: [], data: st.next,
      text: `Is ${me(world).name} ready to go ${st.next}?`,
      answers: [opt('ready', "We're ready. Watch us.", 'Hype. Fans in other regions take note.'), opt('step', 'One step at a time.', 'Sensible.', true)],
    };
  },
  rival: (world) => {
    const p = me(world);
    const r = activePromotions(world).filter((x) => x.id !== p.id && x.homeRegion === p.homeRegion).sort((a, b) => b.popularity[p.homeRegion] - a.popularity[p.homeRegion])[0];
    if (!r) return null;
    return {
      topic: 'rival', wrestlerIds: [], data: r.id,
      text: `Do you see ${r.name} as competition?`,
      answers: [opt('respect', 'They do good work. So do we.', 'Classy.', true), opt('beat', "We're coming for them.", 'Fires up your roster and the fans.'), opt('ignore', "I don't watch their shows.", 'A little arrogant.')],
    };
  },
  academy: (world) => {
    const t = me(world).academy?.trainees.slice().sort((a, b) => b.w.hidden.potential - a.w.hidden.potential)[0];
    if (!t) return null;
    return {
      topic: 'academy', wrestlerIds: [], data: t.w.id,
      text: 'Anyone from your academy we should keep an eye on?',
      answers: [opt('name', `${t.w.name}. Remember that name.`, 'Builds them up before they debut.'), opt('all', 'The whole class is working hard.', 'Neutral.', true)],
    };
  },
  morale: (world) => {
    const ros = roster(world);
    if (!ros.length || mean(ros.map((w) => w.morale)) >= 45) return null;
    return {
      topic: 'morale', wrestlerIds: [], hostile: true,
      text: 'We hear the locker room is unhappy. Is that true?',
      answers: [opt('listen', "I'm listening to them. Things will change.", 'The roster appreciates it.', true), opt('fine', 'The locker room is fine.', 'Nobody believes it.'), opt('pro', "Professionals don't complain to the press.", 'The roster hears it.')],
    };
  },
};

const PLAN: Record<PressKind, { first: string[]; pool: string[]; count: number }> = {
  // A booker is never asked who wins: they decide it. They get asked about the
  // card, the business, people's health, contracts and the calls they made.
  pre: { first: ['hype', 'main_event', 'tickets'], pool: ['controversy', 'contract', 'fan_idea', 'title_shot', 'injury', 'free_agent', 'rival', 'face'], count: 3 },
  post: { first: ['show_review', 'star_match', 'new_champ'], pool: ['booking_call', 'attendance', 'controversy', 'fan_idea', 'title_shot', 'contract', 'injury'], count: 3 },
  monthly: { first: [], pool: ['controversy', 'contract', 'hype', 'fan_idea', 'title_shot', 'job', 'money', 'morale', 'growth', 'rival', 'academy', 'face', 'tv_deal', 'free_agent', 'injury', 'women', 'attendance'], count: 4 },
  quick: { first: [], pool: ['controversy', 'new_champ', 'contract', 'fan_idea', 'title_shot', 'rival', 'academy', 'face', 'injury', 'free_agent', 'tv_deal', 'women'], count: 1 },
};

/** The questions for a conference, generated the first time it is opened. */
export function pressQuestions(world: World, c: PressConference): PressQuestion[] {
  if (c.questions) return c.questions;
  const rng = new Rng(hashString(`${world.seed}:press:${c.id}`));
  const plan = PLAN[c.kind];
  const relation = ensurePress(world).relation;
  const max = plan.count + (relation < 35 && c.kind !== 'quick' ? 1 : 0);
  const out: PressQuestion[] = [];
  // Evergreen topics rest for a while once they've been asked.
  const recent = new Set(ensurePress(world).queue
    .filter((x) => x.id !== c.id && world.day - x.day <= REST_DAYS && x.questions)
    .flatMap((x) => x.questions!.map((q) => q.topic)));
  const add = (topic: string) => {
    if (out.length >= max) return;
    if (RESTING.has(topic) && recent.has(topic)) return;
    const q = Q[topic](world, rng, c);
    if (!q || out.some((x) => x.topic === q.topic)) return;
    const [outlet, people] = rng.pick(OUTLETS);
    out.push({ ...q, id: `${c.id}:${q.topic}`, outlet, reporter: rng.pick(people) });
  };
  const ev = c.eventId ? world.events[c.eventId] : undefined;
  // Weekly shows get a shorter conference with one of the show questions.
  const first = c.kind === 'pre' && ev?.kind !== 'special' ? [rng.pick(plan.first)] : plan.first;
  const cap = c.kind === 'pre' && ev?.kind !== 'special' ? 2 : max;
  for (const t of first) add(t);
  // A hostile media (or a reporter in a corridor) goes for the awkward ones first.
  const pool = rng.shuffle([...plan.pool]);
  if (relation < 35 || c.kind === 'quick') pool.sort((a, b) => (AWKWARD.includes(b) ? 1 : 0) - (AWKWARD.includes(a) ? 1 : 0));
  for (const t of pool) if (out.length < cap) add(t);
  c.questions = out;
  // Nothing to ask: nothing to attend.
  if (!out.length && c.status === 'pending') c.status = 'delegated';
  return out;
}

// ------------------------------------------------------------------ answers

function promise(world: World, m: Omit<MediaPromise, 'id' | 'madeDay' | 'status'>) {
  (world.mediaPromises ??= []).push({ id: newId(world, 'mp'), madeDay: world.day, status: 'open', ...m });
}

const REACTIONS: Record<PressTone, string[]> = {
  calm: ['The reporter nods and moves on.', 'A measured answer. The room seems satisfied.', 'Calm and clear. Nobody can twist that.'],
  confident: ['Reporters are scribbling fast.', 'That one will get quoted.', 'The room perks up.'],
  fiery: ["That's going to be a headline.", 'A few reporters exchange looks.', 'Phones come out. That clip will travel.'],
  reserved: ['The reporter looks unconvinced.', 'Not much to print there.', 'A shrug from the back row.'],
};

export interface PressAnswerResult { you: string; result: string; reaction: string }

/** Answer one question with a tone. Returns what happened and how the room took it. */
export function answerPress(world: World, confId: string, questionId: string, answerId: string, tone: PressTone, byAssistant = false): PressAnswerResult | undefined {
  const press = ensurePress(world);
  const c = press.queue.find((x) => x.id === confId);
  const q = c?.questions?.find((x) => x.id === questionId);
  if (!c || !q || c.answers[q.id] || c.status !== 'pending') return undefined;
  const p = me(world);
  const T = TONES[tone];
  const rng = new Rng(hashString(`${world.seed}:pressans:${q.id}:${answerId}:${tone}`));
  const ws = q.wrestlerIds.map((id) => world.wrestlers[id]).filter(Boolean) as Wrestler[];
  const w = ws[0];
  const you = q.answers.find((a) => a.id === answerId)?.label ?? '';
  const hype = (d: number) => {
    const k = d > 0 ? T.hype * (0.6 + press.relation / 125) : 1;
    p.popularity[p.homeRegion] = round1(clamp(p.popularity[p.homeRegion] + d * k));
  };
  const mor = (x: Wrestler | undefined, d: number) => {
    if (!x) return;
    const k = T.morale * (tone === 'fiery' && d > 0 && personalityOf(x).temperament >= 60 ? 1.2 : 1);
    x.morale = round1(clamp(x.morale + d * k));
  };
  const fan = (lines: string[], mood: 'positive' | 'negative' | 'neutral' | 'hype', vars: Record<string, string> = {}) =>
    incidentPost(world, `press:${q.id}:${answerId}`, p.id, 'fan', lines, mood, vars);
  let rel = T.relation + (q.hostile ? (tone === 'calm' ? 2 : tone === 'fiery' ? -3 : 0) : 0);
  let result = '';

  switch (q.topic) {
    case 'controversy': {
      if (!w) break;
      if (answerId === 'defend') {
        mor(w, 8);
        personalityOf(w).wildness = clamp(personalityOf(w).wildness + 2);
        if (SERIOUS.has(q.data ?? '')) { hype(-0.6); adjustConfidence(world, -2, `Defended ${w.name} in public`); rel -= 2; }
        fan(['Respect to {promo} for backing {n}.', 'Standing by {n} after that? Bold.'], 'neutral', { n: w.name });
        result = `${w.name} appreciated it.${SERIOUS.has(q.data ?? '') ? ' Sponsors and some fans did not.' : ''}`;
      } else if (answerId === 'condemn') {
        mor(w, -8);
        personalityOf(w).wildness = clamp(personalityOf(w).wildness - 5);
        hype(0.3);
        rel += 1;
        adjustConfidence(world, 1, 'Handled a controversy well');
        fan(['Good on {promo} for taking it seriously.', "Finally a company that doesn't sweep things under the rug."], 'positive');
        result = `The press liked it. ${w.name} feels thrown under the bus.`;
      } else result = 'The press moved on, a little disappointed.';
      break;
    }
    case 'contract': {
      if (!w) break;
      if (answerId === 'promise' && w.contract) {
        promise(world, { kind: 'keep', text: `Keep ${w.name}`, wrestlerIds: [w.id], dueDay: w.contract.endDay + 1 });
        mor(w, 5);
        result = `Now you have to re-sign ${w.name} before anyone else does.`;
      } else if (answerId === 'bigger') { mor(w, -6); result = `${w.name} read it, and didn't like it.`; }
      else result = 'Noted.';
      break;
    }
    case 'hype': {
      const ev = world.events[q.eventId!];
      if (answerId === 'guarantee') {
        promise(world, { kind: 'great_show', text: `${ev.name} rated ${q.data}+`, wrestlerIds: [], dueDay: ev.day, eventId: ev.id, target: Number(q.data) });
        hype(0.6);
        fan([`A guarantee? Now I HAVE to watch ${ev.name}.`, `Bold words. ${ev.name} better deliver.`], 'hype');
        result = `The hype is real. Now ${ev.name} has to deliver.`;
      } else if (answerId === 'strong') { hype(0.2); result = 'A little buzz for the show.'; }
      else result = 'Mysterious. Nobody minded.';
      break;
    }
    case 'main_event': {
      const ev = world.events[q.eventId!];
      if (!w) break;
      if (answerId === 'yes') {
        promise(world, { kind: 'main_event', text: `${w.name} in the main event of ${ev.name}`, wrestlerIds: [w.id], dueDay: ev.day, eventId: ev.id });
        mor(w, 4);
        hype(0.3);
        result = `${w.name} is pleased. Now they have to close ${ev.name}.`;
      } else if (answerId === 'no') { mor(w, -5); result = `${w.name} heard that.`; }
      else result = 'Fair enough.';
      break;
    }
    case 'tickets': {
      const ev = world.events[q.eventId!];
      if (answerId === 'sellout') {
        hype(0.4);
        fan([`Sell-out talk for ${ev.name}? Better grab tickets.`, `If ${ev.name} is selling out, I want in.`], 'hype');
        result = 'People rushed to buy. Reporters will check the crowd.';
      } else if (answerId === 'numbers') { rel -= 1; result = 'The press wrote "declined to comment".'; }
      else { hype(0.15); result = 'A little push for the show.'; }
      break;
    }
    case 'attendance': {
      const fill = Number(q.data ?? 1);
      if (answerId === 'hottest') { hype(0.5); result = 'That quote is going everywhere.'; }
      else if (answerId === 'thanks') { hype(0.2); rel += 1; result = 'Fans liked being thanked.'; }
      else if (answerId === 'market') { adjustConfidence(world, -1, 'Blamed the market for a small crowd'); result = 'The owner read it as an excuse.'; }
      else if (answerId === 'happy') {
        if (fill < 0.5) { rel -= 3; fan(['"Best crowd we have had"? I was there. Half the seats were empty.', 'Lol. We all saw the empty seats.'], 'negative'); result = 'Reporters were in the building. They printed the real number.'; }
        else { hype(0.1); result = 'Nobody checked.'; }
      } else result = 'Fair enough.';
      break;
    }
    case 'booking_call': {
      const [loser, winner] = ws;
      if (!loser || !winner) break;
      if (answerId === 'story') { mor(loser, 2); hype(0.1); result = `Fans will wait. ${loser.name} is holding you to it.`; }
      else if (answerId === 'earned') { mor(winner, 5); winner.momentum = clamp(winner.momentum + 4 * T.hype, -100, 100); mor(loser, -3); result = `${winner.name} walked taller. ${loser.name} noticed.`; }
      else { mor(loser, -6 * (loser.hidden.ego >= 60 ? 1.5 : 1)); hype(-0.1); result = `${loser.name} heard that loud and clear.`; }
      break;
    }
    case 'injury': {
      if (!w) break;
      if (answerId === 'timeline') { rel += 1; result = 'A straight answer. The press appreciated it.'; }
      else if (answerId === 'soon') { hype(0.3); mor(w, -2); w.wornDownUntil = Math.max(w.wornDownUntil ?? 0, (w.injuredUntil ?? world.day) + 21); result = `Fans are excited. ${w.name} will feel rushed when they come back.`; }
      else { mor(w, 3); result = `${w.name} appreciated the discretion.`; }
      break;
    }
    case 'tv_deal': {
      if (answerId === 'talks') { hype(0.3); result = 'The business press picked it up. Networks are curious.'; }
      else if (answerId === 'nocomment') { rel -= 1; result = 'The press shrugged.'; }
      else result = 'Sensible.';
      break;
    }
    case 'free_agent': {
      if (!w) break;
      if (answerId === 'want') {
        hype(0.2);
        for (const x of roster(world)) if (x.style === w.style && personalityOf(x).ambition >= 60) mor(x, -2);
        fan(['{n} to {promo}?? Make it happen.', '{promo} wants {n}. I like where this is going.'], 'hype', { n: w.name });
        result = `Fans want it now. ${w.name}'s people will expect a strong offer.`;
      } else if (answerId === 'roster') { for (const x of roster(world)) mor(x, 1); result = 'The locker room liked hearing it.'; }
      else result = 'Neutral.';
      break;
    }
    case 'women': {
      if (answerId === 'more') { for (const x of ws) mor(x, 4); hype(0.15); result = 'The women in the locker room are thrilled. Now give them the time.'; }
      else if (answerId === 'enough') { for (const x of ws) mor(x, -4); rel -= 1; fan(["{promo} says the women get plenty of time. They don't.", 'Watch any {promo} show and count the women. I will wait.'], 'negative'); result = 'Fans and the women on your roster disagree.'; }
      else { for (const x of ws) mor(x, -1); result = 'A little cold.'; }
      break;
    }
    case 'prediction': {
      // Only in conferences generated by older versions.
      const [a, b] = (q.data ?? '|').split('|').map((s) => s.split(',').map((id) => world.wrestlers[id]).filter(Boolean));
      if (answerId === 'a' || answerId === 'b') {
        const [pick, other] = answerId === 'a' ? [a, b] : [b, a];
        for (const x of pick) mor(x, 4);
        for (const x of other) mor(x, -3 * (x.hidden.ego >= 60 ? 1.5 : 1));
        hype(0.2);
        result = `${pick.map((x) => x.name).join(' & ')} loved it. ${other.map((x) => x.name).join(' & ')} took it personally.`;
      } else { hype(0.15); result = 'The match gets a little extra attention.'; }
      break;
    }
    case 'fan_idea': {
      const [a, b] = ws;
      if (!a || !b) break;
      if (answerId === 'yes') {
        promise(world, { kind: 'dream_match', text: `Book ${a.name} vs ${b.name}`, wrestlerIds: [a.id, b.id], dueDay: world.day + 35 });
        fan(["IT'S HAPPENING. {n} vs {x}!", 'Holding {promo} to that. {n} vs {x} in five weeks.'], 'hype', { n: a.name, x: b.name });
        hype(0.2);
        result = 'Fans are counting the days. Book it within five weeks.';
      } else if (answerId === 'no') {
        hype(-0.3);
        fan(['Why would you say no to {n} vs {x}?', "{promo} doesn't listen to its fans."], 'negative', { n: a.name, x: b.name });
        result = 'Fans grumbled.';
      } else result = 'Fans will keep asking.';
      break;
    }
    case 'title_shot': {
      if (!w) break;
      if (answerId === 'yes') {
        promise(world, { kind: 'title_shot', text: `Title match for ${w.name}`, wrestlerIds: [w.id], dueDay: world.day + 42 });
        mor(w, 6);
        result = `${w.name} is fired up. Get them a title match within six weeks.`;
      } else if (answerId === 'notyet') { if (personalityOf(w).ambition >= 60) mor(w, -5); result = `${w.name} heard that.`; }
      else result = 'Diplomatic.';
      break;
    }
    case 'face': {
      const chosen = world.wrestlers[answerId];
      if (!chosen) { result = 'Nobody minds.'; break; }
      mor(chosen, 6);
      chosen.momentum = clamp(chosen.momentum + 5 * T.hype, -100, 100);
      for (const o of ws) if (o !== chosen && personalityOf(o).ambition >= 65) mor(o, -3);
      result = `${chosen.name} walked a little taller this week.`;
      break;
    }
    case 'review_good': {
      const ev = world.events[q.eventId!];
      const onCard = [...new Set((ev.card ?? []).flatMap(participantsOf))].map((id) => world.wrestlers[id]).filter(Boolean);
      if (answerId === 'more') { hype(0.5); result = 'Fans are already looking forward to the next one.'; }
      else if (answerId === 'credit') { for (const x of onCard) mor(x, 3); result = 'Everyone on the card feels appreciated.'; }
      else { for (const x of onCard) if (personalityOf(x).ambition >= 55) mor(x, 2); result = 'The hungry ones took it as a challenge.'; }
      break;
    }
    case 'review_bad': {
      const ev = world.events[q.eventId!];
      if (answerId === 'me') { rel += 2; adjustConfidence(world, -1, `Took the blame for ${ev.name}`); result = 'Reporters respect it. The owner noticed too.'; }
      else if (answerId === 'them') {
        const worst = ev.result!.segments.map((s) => ({ s, seg: ev.card?.find((x) => x.id === s.segmentId) })).filter((x) => x.seg).sort((a, b) => a.s.rating - b.s.rating)[0];
        for (const id of worst?.seg ? participantsOf(worst.seg) : []) mor(world.wrestlers[id], -6);
        result = 'The ones in the worst segment know who you meant.';
      } else {
        rel -= 3;
        hype(0.2);
        fan(['Love that {promo} backs its own product.', 'The critics can stay mad.'], 'positive');
        result = 'Fans liked the defiance. The press did not.';
      }
      break;
    }
    case 'review_ok': {
      if (answerId === 'good') { hype(0.2); result = 'Fine.'; } else { rel += 1; result = 'Honest. The press appreciated it.'; }
      break;
    }
    case 'star_match': {
      if (answerId === 'praise') { for (const x of ws) { mor(x, 5); x.momentum = clamp(x.momentum + 3, -100, 100); } result = 'They heard it. They will remember it.'; }
      else if (answerId === 'expect') { for (const x of ws) mor(x, x.hidden.ego >= 60 ? -2 : 2); result = 'Mixed feelings in the locker room.'; }
      else { for (const x of ws) mor(x, 1); result = 'Fair.'; }
      break;
    }
    case 'new_champ': {
      if (answerId === 'era') { for (const x of ws) { mor(x, 5); x.momentum = clamp(x.momentum + 6 * T.hype, -100, 100); } result = 'The new champion feels like a star.'; }
      else if (answerId === 'target') { for (const x of ws) mor(x, -2); hype(0.2); result = 'Challengers are lining up. The champion feels the pressure.'; }
      else result = 'Neutral.';
      break;
    }
    case 'job': {
      if (answerId === 'backed') { adjustConfidence(world, -2, 'Spoke for the owner in public'); result = "The owner didn't love being spoken for."; }
      else if (answerId === 'rumours') { rel -= 3; result = 'The press will dig harder now.'; }
      else { rel += 1; result = 'Calm under pressure.'; }
      break;
    }
    case 'money': {
      if (answerId === 'fine') { for (const x of roster(world)) mor(x, 1); result = 'The roster breathes a little easier.'; }
      else if (answerId === 'none') { rel -= 3; for (const x of roster(world)) mor(x, -1); result = 'The rumours just got louder.'; }
      else { hype(0.1); result = 'Some bought it.'; }
      break;
    }
    case 'growth': {
      if (answerId === 'ready') {
        hype(0.3);
        const r = (Object.keys(p.popularity) as (keyof typeof p.popularity)[]).filter((k) => k !== p.homeRegion).sort((a, b) => p.popularity[b] - p.popularity[a])[0];
        if (r) p.popularity[r] = round1(clamp(p.popularity[r] + 0.3 * T.hype));
        result = 'Fans outside your home region take note.';
      } else result = 'Sensible.';
      break;
    }
    case 'rival': {
      if (answerId === 'beat') { for (const x of roster(world)) if (personalityOf(x).ambition >= 55) mor(x, 2); hype(0.3); rel -= 1; result = 'The roster loves the fight in you.'; }
      else if (answerId === 'ignore') { rel -= 2; result = 'A little arrogant.'; }
      else { rel += 1; result = 'Classy.'; }
      break;
    }
    case 'academy': {
      const t = p.academy?.trainees.find((x) => x.w.id === q.data);
      if (answerId === 'name' && t) {
        for (const r of Object.keys(t.w.popularity) as (keyof typeof t.w.popularity)[]) t.w.popularity[r] = round1(clamp(t.w.popularity[r] + (r === p.homeRegion ? 3 : 1) * T.hype));
        t.w.morale = clamp(t.w.morale + 5);
        result = `People are talking about ${t.w.name} before their debut.`;
      } else result = 'Neutral.';
      break;
    }
    case 'morale': {
      if (answerId === 'listen') { for (const x of roster(world)) mor(x, 2); result = 'The locker room appreciated that.'; }
      else if (answerId === 'pro') { for (const x of roster(world)) mor(x, -2); result = 'The locker room heard it.'; }
      else { rel -= 1; result = 'Nobody believes it.'; }
      break;
    }
  }

  if (!byAssistant) press.relation = round1(clamp(press.relation + rel));
  const reaction = byAssistant ? 'Your assistant handled it.' : rng.pick(REACTIONS[tone]);
  c.answers[q.id] = { answerId, tone, you, result, reaction, byAssistant };
  if (c.questions!.every((x) => c.answers[x.id])) finish(world, c);
  return c.answers[q.id];
}

function finish(world: World, c: PressConference) {
  if (c.status !== 'pending') return;
  const all = Object.values(c.answers);
  c.status = all.every((a) => a.byAssistant) ? 'delegated' : 'done';
  if (c.status !== 'done') return;
  const q = c.questions!.find((x) => !c.answers[x.id].byAssistant)!;
  const abbr = me(world).abbr;
  incidentPost(world, `pc:${c.id}`, world.playerPromotionId, 'insider', [
    `${c.kind === 'quick' ? 'Caught backstage' : "At today's press conference"}, ${abbr} management was asked "${q.text}" The answer: "${c.answers[q.id].you}"`,
  ], 'neutral', {});
}

/** Let the assistant answer whatever is left (or the whole conference). */
export function delegatePress(world: World, confId: string) {
  const press = ensurePress(world);
  const c = press.queue.find((x) => x.id === confId);
  if (!c || c.status !== 'pending') return;
  const qs = pressQuestions(world, c);
  const before = Object.keys(c.answers).length;
  for (const q of qs) if (!c.answers[q.id]) answerPress(world, c.id, q.id, (q.answers.find((a) => a.safe) ?? q.answers[q.answers.length - 1]).id, 'reserved', true);
  // Skipping one you'd normally attend is noticed.
  if (c.kind !== 'quick' && before === 0) press.relation = round1(clamp(press.relation - 2));
  if (c.status === 'pending') c.status = 'delegated';
}

/** Storm out. The press will not forget it. */
export function walkOutPress(world: World, confId: string) {
  const press = ensurePress(world);
  const c = press.queue.find((x) => x.id === confId);
  if (!c || c.status !== 'pending') return;
  c.status = 'walked';
  press.relation = round1(clamp(press.relation - 6));
  adjustConfidence(world, -1, 'Walked out of a press conference');
  incidentPost(world, `walk:${c.id}`, world.playerPromotionId, 'insider', ["{promo}'s booker just walked out of the press conference.", 'Awkward scenes: {promo} management left the presser mid-question.'], 'negative', {});
  incidentPost(world, `walk:${c.id}`, world.playerPromotionId, 'fan', ['The {promo} booker walking out of the presser is peak wrestling.', 'Whatever they asked, {promo} did NOT like it.'], 'neutral', {});
}

export function pressRelationLabel(r: number) {
  return r >= 75 ? 'Loved by the press' : r >= 58 ? 'Respected' : r >= 42 ? 'Neutral' : r >= 25 ? 'Wary' : 'Hostile';
}

export function pressTitle(world: World, c: PressConference) {
  const ev = c.eventId ? world.events[c.eventId] : undefined;
  return c.kind === 'quick' ? 'Quick question'
    : c.kind === 'monthly' ? 'Monthly press conference'
      : c.kind === 'pre' ? `Pre-show press conference: ${ev?.name ?? ''}`
        : `Post-show press conference: ${ev?.name ?? ''}`;
}

// ------------------------------------------------------------------ keeping your word

function resolve(world: World, m: MediaPromise, kept: boolean) {
  const p = me(world);
  m.status = kept ? 'kept' : 'broken';
  const lines = kept
    ? ['{promo} said it, and {promo} did it: {n}.', 'Credit where due: {promo} kept its word ({n}).']
    : ['Remember when {promo} promised "{n}"? Yeah.', '{promo} told the press "{n}". Didn\'t happen.'];
  incidentPost(world, `mp:${m.id}`, p.id, 'insider', lines, kept ? 'positive' : 'negative', { n: m.text });
  const press = ensurePress(world);
  press.relation = round1(clamp(press.relation + (kept ? 3 : -5)));
  p.popularity[p.homeRegion] = round1(clamp(p.popularity[p.homeRegion] + (kept ? (m.kind === 'great_show' ? 1 : 0.6) : -0.8)));
  adjustConfidence(world, kept ? 2 : -4, `${kept ? 'Kept' : 'Broke'} a promise to the press: ${m.text}`);
  for (const id of m.wrestlerIds) {
    const w = world.wrestlers[id];
    if (w && m.kind !== 'dream_match') w.morale = round1(clamp(w.morale + (kept ? 4 : -10)));
  }
  addInbox(world, { category: 'news', title: kept ? 'Promise to the press: kept' : 'Promise to the press: broken', body: `"${m.text}". The media noticed, and so did the owner.` });
}

/** Daily: check open promises against what actually happened. */
export function checkMediaPromises(world: World) {
  for (const m of world.mediaPromises ?? []) {
    if (m.status !== 'open') continue;
    const mine = Object.values(world.events).filter((e) => e.promotionId === world.playerPromotionId && e.result && e.day >= m.madeDay && e.day <= world.day);
    if (m.kind === 'great_show' || m.kind === 'main_event') {
      const ev = world.events[m.eventId!];
      if (ev?.result) {
        if (m.kind === 'great_show') resolve(world, m, ev.result.rating >= (m.target ?? 0));
        else {
          const matches = (ev.card ?? []).filter((s) => s.kind === 'match');
          const last = matches[matches.length - 1];
          resolve(world, m, !!last && participantsOf(last).includes(m.wrestlerIds[0]));
        }
      } else if (!ev || world.day > m.dueDay + 1) resolve(world, m, false);
      continue;
    }
    if (m.kind === 'dream_match') {
      const [a, b] = m.wrestlerIds;
      const done = mine.some((e) => e.card?.some((s) => s.kind === 'match' && s.sides.some((x) => x.includes(a)) && s.sides.some((x) => x.includes(b)) && !s.sides.some((x) => x.includes(a) && x.includes(b))));
      if (done) resolve(world, m, true); else if (world.day > m.dueDay) resolve(world, m, false);
      continue;
    }
    if (m.kind === 'title_shot') {
      const [a] = m.wrestlerIds;
      const done = mine.some((e) => e.card?.some((s) => s.kind === 'match' && s.titleId && s.sides.some((x) => x.includes(a))));
      if (done) resolve(world, m, true); else if (world.day > m.dueDay) resolve(world, m, false);
      continue;
    }
    const w = world.wrestlers[m.wrestlerIds[0]];
    if (!w || !worksFor(w, world.playerPromotionId)) resolve(world, m, false);
    else if ((contractWith(w, world.playerPromotionId)?.endDay ?? 0) > m.dueDay) resolve(world, m, true);
    else if (world.day > m.dueDay) resolve(world, m, false);
  }
}
