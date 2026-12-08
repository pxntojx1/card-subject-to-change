// Media scrums: once a week the player can face the press. Reporters ask about
// whatever is going on (controversies, contract rumours, the next big show,
// what fans want) and every answer has consequences. Promises made to the
// press are tracked, and the media remembers whether they were kept.

import type { MediaPromise, Promotion, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { personalityOf } from './people';
import { popularityIn } from './ratings/wrestler';
import { incidentPost } from './social';
import { adjustConfidence } from './progression';
import { clamp, newId, round1 } from './util';

export const SCRUM_COOLDOWN = 7;

export interface ScrumAnswer { id: string; label: string; hint: string }
export interface ScrumQuestion {
  id: string;
  topic: 'controversy' | 'contract' | 'show' | 'fan_idea' | 'title' | 'face';
  reporter: string;
  text: string;
  wrestlerIds: string[];
  eventId?: string;
  answers: ScrumAnswer[];
}

const REPORTERS = ['The Dirt Sheet Daily', 'Mat Talk Radio', 'Backstage Whispers', 'Ringside Monthly', 'The Turnbuckle Report'];
const BAD = new Set(['tweet', 'fight', 'no_show', 'kayfabe', 'arrest', 'substance', 'public_complaint', 'fan_incident', 'unsafe']);
const SERIOUS = new Set(['arrest', 'substance']);

const me = (world: World): Promotion => world.promotions[world.playerPromotionId];
const roster = (world: World) => Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === world.playerPromotionId && !w.retired);
const nextSpecial = (world: World) => Object.values(world.events)
  .filter((e) => e.promotionId === world.playerPromotionId && !e.result && e.kind === 'special' && e.day >= world.day && e.day - world.day <= 28)
  .sort((a, b) => a.day - b.day)[0];
const showBar = (p: Promotion) => ({ local: 58, regional: 62, national: 68, global: 72 })[p.size];

export function canHoldScrum(world: World): boolean {
  return !world.gameOver && (world.lastScrumDay === undefined || world.day - world.lastScrumDay >= SCRUM_COOLDOWN);
}

/** Up to three questions, most pressing first. */
export function scrumQuestions(world: World): ScrumQuestion[] {
  const rng = new Rng(hashString(`${world.seed}:scrum:${world.day}`));
  const qs: ScrumQuestion[] = [];
  const reporter = () => rng.pick(REPORTERS);
  const ros = roster(world);
  const p = me(world);
  const open = new Set((world.mediaPromises ?? []).filter((m) => m.status === 'open').flatMap((m) => m.wrestlerIds));

  // 1. A recent controversy.
  const scandal = ros
    .flatMap((w) => (w.incidents ?? []).filter((r) => BAD.has(r.kind) && world.day - r.day <= 21).map((r) => ({ w, r })))
    .sort((a, b) => (SERIOUS.has(b.r.kind) ? 1 : 0) - (SERIOUS.has(a.r.kind) ? 1 : 0) || b.r.day - a.r.day)[0];
  if (scandal) qs.push({
    id: `controversy:${scandal.r.kind}`, topic: 'controversy', reporter: reporter(), wrestlerIds: [scandal.w.id],
    text: `${scandal.w.name} has been in the news: "${scandal.r.text}". What's the company's position?`,
    answers: [
      { id: 'defend', label: `We stand by ${scandal.w.name}.`, hint: 'They love you for it. Some fans won\'t.' },
      { id: 'condemn', label: "That behaviour isn't acceptable here.", hint: 'Good for the brand, hard on them.' },
      { id: 'deflect', label: "We're handling it internally.", hint: 'Safe. Nobody is impressed.' },
    ],
  });

  // 2. A contract rumour.
  const wanted = ros.filter((w) => w.rivalOffer && !open.has(w.id)).sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion))[0];
  if (wanted) qs.push({
    id: 'contract', topic: 'contract', reporter: reporter(), wrestlerIds: [wanted.id],
    text: `${world.promotions[wanted.rivalOffer!.promotionId].name} wants ${wanted.name}. Are you going to lose them?`,
    answers: [
      { id: 'promise', label: `${wanted.name} isn't going anywhere.`, hint: 'A promise: re-sign them before the deal runs out.' },
      { id: 'vague', label: "We'll see. Talks are ongoing.", hint: 'Honest, and forgettable.' },
      { id: 'bigger', label: 'Nobody is bigger than this company.', hint: `${wanted.name} won't like hearing that.` },
    ],
  });

  // 3. The next big show.
  const sp = nextSpecial(world);
  if (sp && !(world.mediaPromises ?? []).some((m) => m.eventId === sp.id)) qs.push({
    id: 'show', topic: 'show', reporter: reporter(), wrestlerIds: [], eventId: sp.id,
    text: `${sp.name} is coming up. What can fans expect?`,
    answers: [
      { id: 'guarantee', label: 'Show of the year. I guarantee it.', hint: `A promise: the show has to rate ${showBar(p)}+. Big hype either way.` },
      { id: 'strong', label: "We've built a strong card. Come and see.", hint: 'A little hype, no risk.' },
      { id: 'surprise', label: "You'll have to watch and find out.", hint: 'Nothing gained, nothing risked.' },
    ],
  });

  // 4. What the fans are asking for.
  const idea = [...(world.feed ?? [])].reverse()
    .find((x) => x.idea?.kind === 'dream_match' && world.day - x.day <= 21 && x.idea.wrestlerIds.every((id) => world.wrestlers[id]?.contract?.promotionId === p.id));
  if (idea && qs.length < 3) {
    const [a, b] = idea.idea!.wrestlerIds.map((id) => world.wrestlers[id]);
    qs.push({
      id: 'fan_idea', topic: 'fan_idea', reporter: reporter(), wrestlerIds: [a.id, b.id],
      text: `Fans keep asking for ${a.name} vs ${b.name}. Will it happen?`,
      answers: [
        { id: 'yes', label: 'Yes. Sooner than you think.', hint: 'A promise: book it within five weeks.' },
        { id: 'maybe', label: 'Never say never.', hint: 'Keeps the door open.' },
        { id: 'no', label: "It's not in our plans.", hint: 'Fans will grumble.' },
      ],
    });
  }

  // 5. The title picture.
  if (qs.length < 3) {
    const champs = new Set(Object.values(world.titles).filter((t) => t.promotionId === p.id).flatMap((t) => t.holderIds));
    const hot = ros.filter((w) => !champs.has(w.id) && !open.has(w.id) && w.momentum >= 8).sort((a, b) => b.momentum - a.momentum)[0];
    if (hot) qs.push({
      id: 'title', topic: 'title', reporter: reporter(), wrestlerIds: [hot.id],
      text: `${hot.name} is on a roll. Do they deserve a title shot?`,
      answers: [
        { id: 'yes', label: "They'll get one. Soon.", hint: 'A promise: a title match within six weeks.' },
        { id: 'champ', label: 'The champions decide who they face.', hint: 'Neutral.' },
        { id: 'notyet', label: 'Not yet. They have more to prove.', hint: 'Ambitious wrestlers take it badly.' },
      ],
    });
  }

  // 6. Always available: who's the face of the company?
  if (qs.length < 3 && ros.length >= 3) {
    const top = [...ros].sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion)).slice(0, 3);
    qs.push({
      id: 'face', topic: 'face', reporter: reporter(), wrestlerIds: top.map((w) => w.id),
      text: `Who is the face of ${p.name} right now?`,
      answers: top.map((w) => ({ id: w.id, label: w.name, hint: `${w.name} gets a lift. The others notice.` })),
    });
  }
  return qs.slice(0, 3);
}

function promise(world: World, m: Omit<MediaPromise, 'id' | 'madeDay' | 'status'>) {
  (world.mediaPromises ??= []).push({ id: newId(world, 'mp'), madeDay: world.day, status: 'open', ...m });
}

const popBump = (p: Promotion, d: number) => { p.popularity[p.homeRegion] = round1(clamp(p.popularity[p.homeRegion] + d)); };
const morale = (w: Wrestler, d: number) => { w.morale = round1(clamp(w.morale + d)); };
const quote = (world: World, key: string, text: string, mood: 'positive' | 'negative' | 'neutral' | 'hype' = 'neutral') =>
  incidentPost(world, `scrum:${world.day}:${key}`, world.playerPromotionId, 'insider', [`{boss} on ${text}`], mood, { boss: `${me(world).abbr} management` });

/** Answer one question. Returns what happened, in a sentence. */
export function answerScrum(world: World, q: ScrumQuestion, answerId: string): string {
  const p = me(world);
  const ws = q.wrestlerIds.map((id) => world.wrestlers[id]).filter(Boolean);
  const w = ws[0];
  const label = q.answers.find((a) => a.id === answerId)?.label ?? '';
  const fanSays = (lines: string[], mood: 'positive' | 'negative' | 'neutral' | 'hype', vars: Record<string, string> = {}) =>
    incidentPost(world, `scrum:${world.day}:${q.id}:${answerId}`, p.id, 'fan', lines, mood, vars);

  switch (q.topic) {
    case 'controversy': {
      const kind = q.id.split(':')[1];
      quote(world, q.id, `${w.name}: "${label}"`);
      if (answerId === 'defend') {
        morale(w, 8);
        personalityOf(w).wildness = clamp(personalityOf(w).wildness + 2);
        if (SERIOUS.has(kind)) { popBump(p, -0.6); adjustConfidence(world, -2, `Defended ${w.name} in public`); }
        fanSays(['Respect to {promo} for backing {n}.', 'Standing by {n} after that? Bold.'], 'neutral', { n: w.name });
        return `${w.name} appreciated it.${SERIOUS.has(kind) ? ' Sponsors and some fans did not.' : ''}`;
      }
      if (answerId === 'condemn') {
        morale(w, -8);
        personalityOf(w).wildness = clamp(personalityOf(w).wildness - 5);
        popBump(p, 0.3);
        adjustConfidence(world, 1, 'Handled a controversy well');
        fanSays(['Good on {promo} for taking it seriously.', 'Finally a company that doesn\'t sweep things under the rug.'], 'positive');
        return `The press liked it. ${w.name} feels thrown under the bus.`;
      }
      return 'The press moved on, a little disappointed.';
    }
    case 'contract': {
      quote(world, q.id, `${w.name}'s future: "${label}"`);
      if (answerId === 'promise') {
        promise(world, { kind: 'keep', text: `Keep ${w.name}`, wrestlerIds: [w.id], dueDay: w.contract!.endDay + 1 });
        morale(w, 5);
        return `Now you have to re-sign ${w.name} before ${world.promotions[w.rivalOffer?.promotionId ?? ''].name ?? 'anyone else'} does.`;
      }
      if (answerId === 'bigger') { morale(w, -6); return `${w.name} read it, and didn't like it.`; }
      return 'Noted.';
    }
    case 'show': {
      const ev = world.events[q.eventId!];
      quote(world, q.id, `${ev.name}: "${label}"`, answerId === 'guarantee' ? 'hype' : 'neutral');
      if (answerId === 'guarantee') {
        promise(world, { kind: 'great_show', text: `${ev.name} rated ${showBar(p)}+`, wrestlerIds: [], dueDay: ev.day, eventId: ev.id, target: showBar(p) });
        popBump(p, 0.6);
        fanSays([`A guarantee? Now I HAVE to watch ${ev.name}.`, `Bold words. ${ev.name} better deliver.`], 'hype');
        return `The hype is real. Now ${ev.name} has to deliver.`;
      }
      if (answerId === 'strong') { popBump(p, 0.2); return 'A little buzz for the show.'; }
      return 'Mysterious. Nobody minded.';
    }
    case 'fan_idea': {
      const [a, b] = ws;
      quote(world, q.id, `${a.name} vs ${b.name}: "${label}"`);
      if (answerId === 'yes') {
        promise(world, { kind: 'dream_match', text: `Book ${a.name} vs ${b.name}`, wrestlerIds: [a.id, b.id], dueDay: world.day + 35 });
        fanSays(['IT\'S HAPPENING. {n} vs {x}!', 'Holding {promo} to that. {n} vs {x} in five weeks.'], 'hype', { n: a.name, x: b.name });
        return 'Fans are counting the days. Book it within five weeks.';
      }
      if (answerId === 'no') { popBump(p, -0.3); fanSays(['Why would you say no to {n} vs {x}?', '{promo} doesn\'t listen to its fans.'], 'negative', { n: a.name, x: b.name }); return 'Fans grumbled.'; }
      return 'Fans will keep asking.';
    }
    case 'title': {
      quote(world, q.id, `${w.name}: "${label}"`);
      if (answerId === 'yes') {
        promise(world, { kind: 'title_shot', text: `Title match for ${w.name}`, wrestlerIds: [w.id], dueDay: world.day + 42 });
        morale(w, 6);
        return `${w.name} is fired up. Get them a title match within six weeks.`;
      }
      if (answerId === 'notyet') { if (personalityOf(w).ambition >= 60) morale(w, -5); return `${w.name} heard that.`; }
      return 'Diplomatic.';
    }
    case 'face': {
      const chosen = world.wrestlers[answerId];
      if (!chosen) return '';
      quote(world, q.id, `the face of the company: "${chosen.name}"`, 'hype');
      morale(chosen, 6);
      chosen.momentum = clamp(chosen.momentum + 5, -100, 100);
      for (const o of ws) if (o !== chosen && personalityOf(o).ambition >= 65) morale(o, -3);
      return `${chosen.name} walked a little taller this week.`;
    }
  }
}

/** Mark the scrum as held (once per week). */
export function finishScrum(world: World) {
  world.lastScrumDay = world.day;
}

// ------------------------------------------------------------------ keeping your word

function resolve(world: World, m: MediaPromise, kept: boolean) {
  const p = me(world);
  m.status = kept ? 'kept' : 'broken';
  const lines = kept
    ? ['{promo} said it, and {promo} did it: {n}.', 'Credit where due: {promo} kept its word ({n}).']
    : ['Remember when {promo} promised "{n}"? Yeah.', '{promo} told the press "{n}". Didn\'t happen.'];
  incidentPost(world, `mp:${m.id}`, p.id, 'insider', lines, kept ? 'positive' : 'negative', { n: m.text });
  if (kept) { popBump(p, m.kind === 'great_show' ? 1 : 0.6); adjustConfidence(world, 2, `Kept a promise to the press: ${m.text}`); }
  else { popBump(p, -0.8); adjustConfidence(world, -4, `Broke a promise to the press: ${m.text}`); }
  for (const id of m.wrestlerIds) { const w = world.wrestlers[id]; if (w && m.kind !== 'dream_match') morale(w, kept ? 4 : -10); }
  addInbox(world, { category: 'news', title: kept ? 'Promise to the press: kept' : 'Promise to the press: broken', body: `"${m.text}". ${kept ? 'The media noticed, and so did the owner.' : 'The media noticed. So did the owner.'}` });
}

/** Daily: check open promises against what actually happened. */
export function checkMediaPromises(world: World) {
  for (const m of world.mediaPromises ?? []) {
    if (m.status !== 'open') continue;
    const mine = Object.values(world.events).filter((e) => e.promotionId === world.playerPromotionId && e.result && e.day >= m.madeDay && e.day <= world.day);
    if (m.kind === 'great_show') {
      const ev = world.events[m.eventId!];
      if (ev?.result) resolve(world, m, ev.result.rating >= (m.target ?? 0));
      else if (!ev || world.day > m.dueDay + 1) resolve(world, m, false);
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
    // keep: they must still be under contract with us after the old deal's end.
    const w = world.wrestlers[m.wrestlerIds[0]];
    if (!w || w.contract?.promotionId !== world.playerPromotionId) resolve(world, m, false);
    else if (w.contract.endDay > m.dueDay) resolve(world, m, true);
    else if (world.day > m.dueDay) resolve(world, m, false);
  }
}
