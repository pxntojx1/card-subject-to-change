import { describe, expect, it } from 'vitest';
import {
  advanceDays, cardIssues, createGame, nextPlayerShow, quietTurn, segmentFromIdea, teamsIn, turnDraft, turnOutlook,
  type TalkSegment,
} from '../src/engine';

const mine = (w: ReturnType<typeof createGame>) => Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired);

describe('heel and face turns', () => {
  it('a booked turn changes alignment at the show and is recorded', () => {
    const w = createGame({ seed: 5 });
    const face = mine(w).find((x) => x.alignment === 'face')!;
    const ev = nextPlayerShow(w)!;
    const seg = turnDraft(w, face, 'heel');
    ev.card = [seg];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    expect(face.alignment).toBe('heel');
    expect(face.turns?.at(-1)).toMatchObject({ from: 'face', to: 'heel', eventName: ev.name });
    const r = w.events[ev.id].result!.segments.find((s) => s.segmentId === seg.id)!;
    expect(r.breakdown.Turn).toBeDefined();
    expect(r.notes.join(' ')).toMatch(/turn/);
  });

  it('turning on a partner breaks the team and starts a feud', () => {
    const w = createGame({ seed: 5 });
    const t = teamsIn(w, w.playerPromotionId, 'tag')[0];
    const [a, b] = t.memberIds.map((id) => w.wrestlers[id]);
    const to = a.alignment === 'heel' ? 'face' : 'heel';
    const ev = nextPlayerShow(w)!;
    ev.card = [turnDraft(w, a, to, b.id)];
    const feuds = Object.keys(w.feuds).length;
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    expect(a.alignment).toBe(to);
    expect(t.memberIds).not.toContain(a.id);
    expect(Object.values(w.feuds).some((f) => f.sideA.includes(a.id) && f.sideB.includes(b.id))).toBe(true);
    expect(Object.keys(w.feuds).length).toBeGreaterThan(feuds);
  });

  it('turning again soon is a hard sell', () => {
    const w = createGame({ seed: 5 });
    const x = mine(w)[0];
    const before = turnOutlook(w, x, x.alignment === 'heel' ? 'face' : 'heel').score;
    quietTurn(w, x, x.alignment === 'heel' ? 'face' : 'heel');
    expect(x.turns?.at(-1)?.result).toBe('quiet');
    const back = turnOutlook(w, x, x.alignment === 'heel' ? 'face' : 'heel');
    expect(back.score).toBeLessThan(before);
    expect(back.reasons.join(' ')).toMatch(/recently/);
  });

  it('flags a turn whose wrestler is not in the segment, or already that alignment', () => {
    const w = createGame({ seed: 5 });
    const [x, y] = mine(w);
    const ev = nextPlayerShow(w)!;
    const seg = turnDraft(w, x, x.alignment) as TalkSegment;
    expect(cardIssues(w, ev, [seg]).some((i) => /already/.test(i.text))).toBe(true);
    seg.turn = { wrestlerId: y.id, to: 'tweener' };
    expect(cardIssues(w, ev, [seg]).some((i) => /has to be in/.test(i.text))).toBe(true);
  });

  it('a fan turn idea drafts the turn', () => {
    const w = createGame({ seed: 5 });
    const x = mine(w).find((m) => m.alignment === 'heel')!;
    const seg = segmentFromIdea(w, { kind: 'turn', wrestlerIds: [x.id] });
    expect(seg.turn).toEqual({ wrestlerId: x.id, to: 'face' });
  });
});
