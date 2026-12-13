import { describe, expect, it } from 'vitest';
import {
  advanceDay, advanceDays, answerPress, createGame, delegatePress, objectiveProgress, pressQuestions, promoteTrainee,
  readiness, setDevelop, setPressFrequency, setRecruit, type World,
} from '../src/engine';

describe('owner objectives', () => {
  it('sets three objectives and tracks confidence', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    advanceDays(w, 8, { autoBookPlayer: true });
    const active = w.board!.objectives.filter((o) => o.status === 'active');
    expect(active.length).toBe(3);
    for (const o of active) expect(typeof objectiveProgress(w, o).value).toBe('number');
    advanceDays(w, 380, { autoBookPlayer: true });
    expect(w.board!.objectives.some((o) => o.status !== 'active')).toBe(true);
    expect(w.awards?.length ?? 0).toBeGreaterThan(0);
  });
});

/** Play like a human: book with the assistant, answer every press question with the first option. */
function play(w: World, days: number, onPress?: (id: string) => void) {
  const stop = w.day + days;
  while (w.day < stop && !w.gameOver) {
    const r = advanceDay(w);
    if (r.status === 'needs_booking') advanceDays(w, 1, { autoBookPlayer: true });
    if (r.status === 'press') {
      if (onPress) onPress(r.pressId);
      else delegatePress(w, r.pressId);
    }
  }
}

describe('press conferences', () => {
  it('stops the calendar for conferences you chose to attend, and answers matter', () => {
    const w = createGame({ seed: 5, playerPromotionId: 'p_anw' });
    w.onboarded = true;
    setPressFrequency(w, 'every_show');
    let held = 0;
    const kinds = new Set<string>();
    play(w, 70, (id) => {
      const c = w.press!.queue.find((x) => x.id === id)!;
      kinds.add(c.kind);
      const qs = pressQuestions(w, c);
      for (const q of qs) expect(answerPress(w, id, q.id, q.answers[0].id, 'fiery')).toBeDefined();
      if (!qs.length) delegatePress(w, id);
      held++;
    });
    expect(held).toBeGreaterThan(3);
    expect(kinds.has('pre')).toBe(true);
    expect(w.press!.queue.some((c) => c.status === 'done')).toBe(true);
    expect(w.press!.relation).not.toBe(50);
  });

  it('quick questions have one question and never block', () => {
    const w = createGame({ seed: 6, playerPromotionId: 'p_anw' });
    setPressFrequency(w, 'assistant');
    advanceDays(w, 120, { autoBookPlayer: true });
    const quick = w.press!.queue.filter((c) => c.kind === 'quick');
    expect(quick.length).toBeGreaterThan(2);
    for (const c of quick) expect(pressQuestions(w, c).length).toBeLessThanOrEqual(1);
    expect(w.press!.queue.some((c) => c.kind !== 'quick')).toBe(false);
  });

  it('the assistant handles conferences when the calendar is automated', () => {
    const w = createGame({ seed: 7, playerPromotionId: 'p_anw' });
    setPressFrequency(w, 'specials');
    advanceDays(w, 120, { autoBookPlayer: true });
    const big = w.press!.queue.filter((c) => c.kind !== 'quick');
    expect(big.length).toBeGreaterThan(0);
    expect(big.every((c) => c.status === 'delegated')).toBe(true);
  });
});

describe('academy', () => {
  it('recruits, develops and graduates trainees', () => {
    const w = createGame({ seed: 7, playerPromotionId: 'p_anw' });
    setRecruit(w, 'indie');
    setDevelop(w, 'dojo');
    const money = w.promotions.p_anw.money;
    advanceDays(w, 21, { autoBookPlayer: true });
    const a = w.promotions.p_anw.academy!;
    expect(a.prospects!.length).toBeGreaterThan(0);
    expect(enrollProspect(w, a.prospects![0].w.id)).toBe('');
    expect(a.trainees.length).toBe(1);
    expect(a.trainees[0].ovrAtJoin).toBeGreaterThan(0);
    const t = a.trainees[0];
    const before = readiness(t.w);
    advanceDays(w, 84, { autoBookPlayer: true });
    expect(readiness(t.w)).toBeGreaterThan(before);
    expect(w.promotions.p_anw.money).not.toBe(money);
    const g = promoteTrainee(w, t.w.id)!;
    expect(w.wrestlers[g.id].contract?.promotionId).toBe('p_anw');
  });

  it('a dojo builds better workers than a school, a performance center better talkers', () => {
    const run = (d: 'school' | 'dojo' | 'pc') => {
      const w = createGame({ seed: 9, playerPromotionId: 'p_anw' });
      setRecruit(w, 'school_mid');
      setDevelop(w, d);
      for (let i = 0; i < 43; i++) {
        advanceDays(w, 7, { autoBookPlayer: true });
        for (const t of [...(w.promotions.p_anw.academy!.prospects ?? [])]) enrollProspect(w, t.w.id);
      }
      const ts = w.promotions.p_anw.academy!.trainees.filter((t) => w.day - t.joinedDay > 200);
      const avg = (f: (x: typeof ts[number]) => number) => ts.reduce((s, x) => s + f(x), 0) / ts.length;
      return { ring: avg((t) => t.w.attrs.technical + t.w.attrs.selling), talk: avg((t) => t.w.attrs.mic + t.w.attrs.charisma) };
    };
    const school = run('school'), dojo = run('dojo'), pc = run('pc');
    expect(dojo.ring).toBeGreaterThan(school.ring);
    expect(dojo.ring).toBeGreaterThan(pc.ring);
    expect(pc.talk).toBeGreaterThan(dojo.talk);
  }, 30_000);
});

import { knowledgeOf, overallRating, potentialEstimate, potentialRating, enrollProspect } from '../src/engine';

describe('ability and potential', () => {
  it('potential is never below current ability, and the estimate brackets it', () => {
    const w = createGame({ seed: 2, playerPromotionId: 'p_anw' });
    for (const x of Object.values(w.wrestlers)) {
      const pa = potentialRating(x), ca = overallRating(x.attrs);
      expect(pa).toBeGreaterThanOrEqual(ca);
      const e = potentialEstimate(w, x);
      expect(e.low).toBeGreaterThanOrEqual(Math.round(ca) - 1);
      expect(e.high).toBeGreaterThanOrEqual(e.low);
    }
  });

  it('scouts get sharper the longer a wrestler works for you', () => {
    const w = createGame({ seed: 2, playerPromotionId: 'p_anw' });
    const young = Object.values(w.wrestlers).find((x) => x.contract?.promotionId === 'p_anw' && (w.day - x.birthDay) / 365.25 < 26)!;
    young.contract!.startDay = w.day;
    const before = potentialEstimate(w, young), kb = knowledgeOf(w, young);
    advanceDays(w, 280, { autoBookPlayer: true });
    if (young.contract?.promotionId !== 'p_anw') return;
    young.contract.startDay = Math.min(young.contract.startDay, w.day - 280);
    const after = potentialEstimate(w, young);
    expect(knowledgeOf(w, young)).toBeGreaterThan(kb);
    expect(after.high - after.low).toBeLessThan(before.high - before.low);
  });
});

describe('what the press asks a booker', () => {
  it('never asks who will win, and covers the business and people', async () => {
    const { advanceDay, createGame, pressQuestions, delegatePress, setPressFrequency, quickPress, autoBook, Rng } = await import('../src/engine');
    const w = createGame({ seed: 2 });
    w.onboarded = true;
    setPressFrequency(w, 'every_show');
    const topics = new Set<string>();
    for (let d = 0; d < 300 && w.day < 200 && !w.gameOver; d++) {
      const r = advanceDay(w);
      if (r.status === 'needs_booking') { const ev = w.events[r.eventId]; const rng = new Rng(w.rngState); ev.card = autoBook(w, ev, rng); w.rngState = rng.state; continue; }
      const confs = r.status === 'press' ? [w.press!.queue.find((c) => c.id === r.pressId)!] : quickPress(w);
      for (const c of confs) { for (const q of pressQuestions(w, c)) topics.add(q.topic); delegatePress(w, c.id); }
    }
    expect(topics.has('prediction')).toBe(false);
    expect([...topics].filter((t) => ['tickets', 'injury', 'free_agent', 'attendance', 'booking_call'].includes(t)).length).toBeGreaterThanOrEqual(3);
  });
});
