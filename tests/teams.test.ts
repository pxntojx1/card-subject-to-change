import { describe, expect, it } from 'vitest';
import {
  advanceDays, answerInbox, createGame, createTeam, disbandTeam, exportDatabase, importDatabase, nextPlayerShow, sideName,
  teamForSide, teamMatchDraft, teamProblem, teamsIn, teamsOf, teamwork, turnOnTeam, weeklyTeams,
  type MatchSegment,
} from '../src/engine';

const mineFree = (w: ReturnType<typeof createGame>) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && !teamsOf(w, x.id).length);

describe('teams and factions', () => {
  it('every promotion starts with teams, and tag titles held by a real team', () => {
    const w = createGame({ seed: 2 });
    for (const p of Object.values(w.promotions)) {
      const tag = Object.values(w.titles).find((t) => t.promotionId === p.id && t.division === 'tag');
      if (!tag) continue;
      const team = teamForSide(w, tag.holderIds);
      expect(team?.kind).toBe('tag');
      expect(sideName(w, tag.holderIds)).toBe(team!.name);
    }
    expect(teamsIn(w, w.playerPromotionId).length).toBeGreaterThan(0);
  });

  it('regular teams work better together than a makeshift pair', () => {
    const w = createGame({ seed: 2 });
    const t = teamsIn(w, w.playerPromotionId, 'tag')[0];
    const [a, b] = mineFree(w);
    expect(teamwork(w, t.memberIds)).toBeGreaterThan(0);
    expect(teamwork(w, [a.id, b.id])).toBeLessThan(0);
  });

  it('checks who can form a team', () => {
    const w = createGame({ seed: 2 });
    const t = teamsIn(w, w.playerPromotionId, 'tag')[0];
    const [a] = mineFree(w);
    expect(teamProblem(w, w.playerPromotionId, 'tag', [a.id])).toMatch(/2 or 3/);
    expect(teamProblem(w, w.playerPromotionId, 'tag', [a.id, t.memberIds[0]])).toMatch(/already in/);
    const outsider = Object.values(w.wrestlers).find((x) => x.contract && x.contract.promotionId !== w.playerPromotionId)!;
    expect(teamProblem(w, w.playerPromotionId, 'tag', [a.id, outsider.id])).toMatch(/roster/);
  });

  it('teams build chemistry and a record when booked together', () => {
    const w = createGame({ seed: 2 });
    const [a, b] = mineFree(w);
    const t = createTeam(w, w.playerPromotionId, { name: 'The Test Pilots', kind: 'tag', memberIds: [a.id, b.id] });
    const ev = nextPlayerShow(w)!;
    const seg = teamMatchDraft(w, t);
    expect(seg.sides[0]).toEqual([a.id, b.id]);
    expect(seg.sides[1].length).toBe(2);
    ev.card = [seg];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    expect(w.events[ev.id].result).toBeTruthy();
    const played = w.events[ev.id].card!.find((s) => s.id === seg.id) as MatchSegment;
    expect(played).toBeTruthy();
    expect(t.chemistry).toBeGreaterThan(20);
    expect(t.wins + t.losses).toBe(1);
    expect(t.lastMatchDay).toBe(ev.day);
  });

  it('turning on a faction leaves it, swaps sides and starts a feud', () => {
    const w = createGame({ seed: 2 });
    const f = Object.values(w.teams!).find((t) => t.kind === 'stable' && t.promotionId === w.playerPromotionId)!;
    const rebel = f.memberIds.find((id) => id !== f.leaderId)!;
    const feuds = Object.keys(w.feuds).length;
    expect(turnOnTeam(w, f, rebel)).toMatch(/turned on/);
    expect(f.memberIds).not.toContain(rebel);
    expect(w.wrestlers[rebel].alignment).not.toBe(w.wrestlers[f.leaderId!].alignment);
    expect(Object.keys(w.feuds).length).toBe(feuds + 1);
  });

  it('a tag team that loses a member breaks up; departures leave the group', () => {
    const w = createGame({ seed: 2 });
    const t = teamsIn(w, w.playerPromotionId, 'tag')[0];
    const gone = w.wrestlers[t.memberIds[0]];
    gone.contract = undefined;
    weeklyTeams(w);
    if (t.memberIds.length < 2) expect(t.disbandedDay).toBe(w.day);
    expect(t.memberIds).not.toContain(gone.id);
  });

  it('answers a solo-run request from the inbox', () => {
    const w = createGame({ seed: 2 });
    const t = teamsIn(w, w.playerPromotionId, 'tag')[0];
    const [a] = t.memberIds;
    w.inbox.push({ id: 'm1', day: w.day, category: 'roster', title: 'solo', body: '', read: false, topic: `team:${t.id}:solo:${a}`,
      actions: [{ id: 'team_split', label: 'Split' }] } as never);
    answerInbox(w, 'm1', 'team_split');
    expect(t.disbandedDay).toBe(w.day);
  });

  it('teams survive export and import', () => {
    const w = createGame({ seed: 2 });
    const t = teamsIn(w, w.playerPromotionId, 'stable')[0];
    const back = importDatabase(exportDatabase(w));
    expect(back.errors).toEqual([]);
    const same = Object.values(back.world!.teams!).find((x) => x.name === t.name)!;
    expect(same.kind).toBe('stable');
    expect(same.memberIds.map((id) => back.world!.wrestlers[id].name).sort()).toEqual(t.memberIds.map((id) => w.wrestlers[id].name).sort());
    expect(back.world!.wrestlers[same.leaderId!].name).toBe(w.wrestlers[t.leaderId!].name);
    disbandTeam(w, t);
    expect(teamsIn(w, w.playerPromotionId, 'stable')).not.toContain(t);
  });
});
