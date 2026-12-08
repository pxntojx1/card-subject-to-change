import { describe, expect, it } from 'vitest';
import {
  advanceDays, answerScrum, canHoldScrum, createGame, finishScrum, objectiveProgress, promoteTrainee,
  readiness, scrumQuestions, setDevelop, setRecruit,
} from '../src/engine';

describe('owner objectives', () => {
  it('sets three objectives and tracks confidence', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_stw' });
    advanceDays(w, 8, { autoBookPlayer: true });
    const active = w.board!.objectives.filter((o) => o.status === 'active');
    expect(active.length).toBe(3);
    for (const o of active) expect(typeof objectiveProgress(w, o).value).toBe('number');
    advanceDays(w, 380, { autoBookPlayer: true });
    expect(w.board!.objectives.some((o) => o.status !== 'active')).toBe(true);
    expect(w.awards?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('media scrums', () => {
  it('asks questions and promises are judged', () => {
    const w = createGame({ seed: 5, playerPromotionId: 'p_stw' });
    advanceDays(w, 30, { autoBookPlayer: true });
    expect(canHoldScrum(w)).toBe(true);
    const qs = scrumQuestions(w);
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) expect(answerScrum(w, q, q.answers[0].id)).toBeTypeOf('string');
    finishScrum(w);
    expect(canHoldScrum(w)).toBe(false);
    advanceDays(w, 120, { autoBookPlayer: true });
    expect((w.mediaPromises ?? []).every((m) => m.status !== 'open' || m.dueDay >= w.day - 1)).toBe(true);
  });
});

describe('academy', () => {
  it('recruits, develops and graduates trainees', () => {
    const w = createGame({ seed: 7, playerPromotionId: 'p_stw' });
    setRecruit(w, 'indie');
    setDevelop(w, 'dojo');
    const money = w.promotions.p_stw.money;
    advanceDays(w, 21, { autoBookPlayer: true });
    const a = w.promotions.p_stw.academy!;
    expect(a.trainees.length).toBeGreaterThan(0);
    const t = a.trainees[0];
    const before = readiness(t.w);
    advanceDays(w, 84, { autoBookPlayer: true });
    expect(readiness(t.w)).toBeGreaterThan(before);
    expect(w.promotions.p_stw.money).not.toBe(money);
    const g = promoteTrainee(w, t.w.id)!;
    expect(w.wrestlers[g.id].contract?.promotionId).toBe('p_stw');
  });

  it('a dojo builds better workers than a school, a performance center better talkers', () => {
    const run = (d: 'school' | 'dojo' | 'pc') => {
      const w = createGame({ seed: 9, playerPromotionId: 'p_stw' });
      setRecruit(w, 'school_mid');
      setDevelop(w, d);
      advanceDays(w, 300, { autoBookPlayer: true });
      const ts = w.promotions.p_stw.academy!.trainees.filter((t) => w.day - t.joinedDay > 200);
      const avg = (f: (x: typeof ts[number]) => number) => ts.reduce((s, x) => s + f(x), 0) / ts.length;
      return { ring: avg((t) => t.w.attrs.technical + t.w.attrs.selling), talk: avg((t) => t.w.attrs.mic + t.w.attrs.charisma) };
    };
    const school = run('school'), dojo = run('dojo'), pc = run('pc');
    expect(dojo.ring).toBeGreaterThan(school.ring);
    expect(dojo.ring).toBeGreaterThan(pc.ring);
    expect(pc.talk).toBeGreaterThan(dojo.talk);
  });
});
