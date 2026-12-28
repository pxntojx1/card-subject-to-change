import { describe, expect, it } from 'vitest';
import {
  answerInbox, personalityOf, cardIssues, createGame, createTeam, factionPower, runInEffect, runInOptions, teamsIn, weeklyTeams, worksFor,
  type MatchSegment, type World,
} from '../src/engine';

function faction(w: World) {
  const mine = Object.values(w.wrestlers).filter((x) => worksFor(x, w.playerPromotionId) && !x.retired && x.gender === 'male' && x.injuredUntil === undefined);
  const free = mine.filter((x) => !teamsIn(w, w.playerPromotionId, 'stable').some((t) => t.memberIds.includes(x.id)));
  const t = createTeam(w, w.playerPromotionId, { name: 'The Test Order', kind: 'stable', memberIds: free.slice(0, 4).map((x) => x.id), leaderId: free[0].id, chemistry: 50 });
  const opp = free[5];
  return { t, opp, members: free.slice(0, 4) };
}

describe('factions', () => {
  it('members not in the match can run in; a cheap win heats the crowd up or turns it off', () => {
    const w = createGame({ seed: 41 });
    const { t, opp, members } = faction(w);
    const ev = Object.values(w.events).find((e) => e.promotionId === w.playerPromotionId && !e.result)!;
    const m: MatchSegment = { kind: 'match', id: 'mx', sides: [[members[0].id], [opp.id]], matchType: 'singles', minutes: 10, winner: 0, finish: 'clean' };
    expect(runInOptions(w, m).map((x) => x.id)).toContain(t.id);
    m.runIn = t.id;
    w.promotions[w.playerPromotionId].taste!.story = 90;
    const won = runInEffect(w, ev, m);
    expect(won.bonus).toBeGreaterThan(0);
    expect(won.notes[0]).toMatch(/ran in/);
    w.promotions[w.playerPromotionId].taste!.story = 10;
    expect(runInEffect(w, ev, m).bonus).toBeLessThan(0);
    m.winner = 1;
    expect(runInEffect(w, ev, m).notes[0]).toMatch(/backfired/);
    ev.card = [m];
    expect(cardIssues(w, ev, [m]).some((i) => /backfire/.test(i.text))).toBe(true);
    expect(factionPower(w, t)).toBeGreaterThan(0);
  });

  it('a member who outgrows the leader starts a power struggle', () => {
    const w = createGame({ seed: 42 });
    const { t, members } = faction(w);
    const home = w.promotions[w.playerPromotionId].homeRegion;
    const rival = members[1];
    rival.popularity[home] = 95;
    w.wrestlers[t.leaderId!].popularity[home] = 20;
    rival.personality = { ...personalityOf(rival), ambition: 90 };
    // A small chance every time it runs. Only the teams' upkeep runs, on days in a row, so
    // no contract ends and nobody gets hurt first.
    for (let i = 0; i < 200 && !w.inbox.some((m) => m.topic?.includes(':lead:')); i++) { w.day += 1; weeklyTeams(w); }
    const msg = w.inbox.find((m) => m.topic?.includes(':lead:'));
    expect(msg).toBeTruthy();
    if (!msg) return;
    answerInbox(w, msg.id, 'team_lead');
    expect(w.teams![t.id].leaderId).toBe(msg.topic!.split(':')[3]);
  });
});
