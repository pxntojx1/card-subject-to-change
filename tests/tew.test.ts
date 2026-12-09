import { describe, expect, it } from 'vitest';
import { ROSTER_SEED, importDatabase, tewCompanies, tewToDatabase, type TewTables } from '../src/engine';

// A tiny made-up TEW database: two companies, four wrestlers, a title, a tag team.
const over = (n: number) => Object.fromEntries(Array.from({ length: 57 }, (_, i) => [`Over${i + 1}`, n]));
const skill = (uid: number, v: number) => ({
  WorkerUID: uid, Brawl: v, Air: v, Technical: v, Power: v, Athletic: v, Stamina: v, Psych: v, Tough: v, Sell: v,
  Charisma: v, Mic: v, Safety: v, Star: v, Consistency: v, Act: v, Injury: 70,
});
const worker = (UID: number, Name: string, extra: Record<string, unknown> = {}) => ({
  UID, Name, Active: true, Dead: false, Retired: false, NonWrestler: false, Position_Wrestler: true, Gender: 1, CompetesAgainst: 2,
  Birthday: new Date(Date.UTC(1990, 4, 1)), Nationality: 1, Style: 12, Based_In: 5, ...extra,
});
const tables: Record<string, Record<string, unknown>[]> = {
  tblInfo: [{ Title: 'Test DB', StartYear: 2026, StartMonth: 11 }],
  tblFed: [
    { UID: 1, Initials: 'BIG', Name: 'Big Wrestling', Prestige: 90, Based_In: 5, Trading: true },
    { UID: 2, Initials: 'SML', Name: 'Small Wrestling', Prestige: 25, Based_In: 26, Trading: true },
    { UID: 3, Initials: 'OLD', Name: 'Old Wrestling', Prestige: 40, Based_In: 5, Trading: false },
  ],
  tblFedStyle: [{ FedUID: 1, Style_Name: 'Sports Entertainment', CompanyGender: 6 }, { FedUID: 2, Style_Name: 'Joshi', CompanyGender: 7 }],
  tblFedOver: [{ FedUID: 1, ...over(70) }, { FedUID: 2, ...over(20) }],
  tblWorker: [
    worker(10, 'Alpha'), worker(11, 'Bravo'), worker(12, 'Charlie', { Gender: 5, CompetesAgainst: 3 }),
    worker(13, 'Delta'), worker(14, 'Echo', { Retired: true }),
  ],
  tblWorkerSkill: [skill(10, 80), skill(11, 60), skill(12, 70), skill(13, 50), skill(14, 50)],
  tblWorkerOver: [{ WorkerUID: 10, ...over(85) }, { WorkerUID: 11, ...over(40) }, { WorkerUID: 12, ...over(30) }, { WorkerUID: 13, ...over(10) }],
  tblContract: [
    { FedUID: 1, WorkerUID: 10, Name: 'Alpha', Face: true, WrittenContract: true, ExclusiveContract: true, Daysleft: 6 },
    { FedUID: 1, WorkerUID: 11, Name: 'Bravo', Face: false, WrittenContract: true, ExclusiveContract: true, Daysleft: 0 },
    { FedUID: 2, WorkerUID: 12, Name: 'Charlie', Face: true },
    { FedUID: 2, WorkerUID: 11, Name: 'Bravo', Face: false },
  ],
  tblBelt: [{ UID: 5, Name: 'Big World', Fed: 1, Active: true, AnnualTitle: false, BeltGender: 1, BeltLevel: 1, Prestige: 90, Holder1: 10, Holder2: 0, Holder3: 0, BeltCaptured: new Date(Date.UTC(2026, 5, 1)) }],
  tblTeam: [{ UID: 7, Name: 'Alpha Bravo', Fed: 1, Worker1: 10, Worker2: 11, Experience: 80, Formed: new Date(Date.UTC(2025, 0, 1)) }],
  tblTV: [{ UID: 20, Name: 'Big Monday', Fed: 1, Showday: 1, Length: 4, Dormant: false, B_Show: false }],
  tblBroadcaster: [{ UID: 30, Name: 'Big Network', BroadcastType: 6, BroadcasterSize: 5, ...Object.fromEntries(Array.from({ length: 57 }, (_, i) => [`Shown${i + 1}`, i < 11 ? 5 : 0])) }],
  tblBroadcasterSlot: [{ BroadcasterUID: 30, FedUID: 1, TVShow: 20 }],
  tblCard: [{ UID: 40, Name: 'Big Mania', Fed: 1, Dormant: false, ShowIntent: 1, Importance: 100, Length: 8, EventLockMonth: 4, NextEventDate: new Date(Date.UTC(2027, 3, 18)) }],
  tblStable: [],
};
const get: TewTables = (n) => tables[n] ?? [];

describe('TEW databases', () => {
  it('lists the companies, open ones first', () => {
    const list = tewCompanies(get);
    expect(list.map((c) => c.abbr)).toEqual(['BIG', 'SML', 'OLD']);
    expect(list[0].roster).toBe(2);
    expect(list[1].womenOnly).toBe(true);
  });

  it('brings in only the chosen companies; everyone else still wrestling is a free agent', () => {
    const { db, summary } = tewToDatabase(get, { companies: [1], player: 1 });
    const ws = db.wrestlers as Record<string, any>[];
    expect(ws.map((w) => w.name).sort()).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
    expect(ws.find((w) => w.name === 'Charlie')!.promotion).toBeUndefined();
    expect(ws.find((w) => w.name === 'Alpha')!.attrs.technical).toBe(80);
    expect(summary).toMatchObject({ signed: 2, freeAgents: 2, titles: 1, teams: 1 });
    const p = (db.promotions as Record<string, any>[])[0];
    expect(p).toMatchObject({ abbr: 'BIG', size: 'national', matchStyle: 'entertainment' });
    expect(p.shows.find((s: any) => s.kind === 'weekly_tv')).toMatchObject({ name: 'Big Monday', day: 'monday', minutes: 120 });
    expect(p.shows.find((s: any) => s.kind === 'special')).toMatchObject({ name: 'Big Mania', month: 4, flagship: true });
    expect(p.titles[0]).toMatchObject({ name: 'Big World Championship', division: 'world', holder: ws.find((w) => w.name === 'Alpha')!.id });
  });

  it('makes a world the game can start', () => {
    const { db } = tewToDatabase(get, { companies: [1, 2], player: 2 });
    const res = importDatabase(db, ROSTER_SEED);
    expect(res.errors).toEqual([]);
    const w = res.world!;
    expect(w.promotions[w.playerPromotionId].name).toBe('Small Wrestling');
    expect(w.promotions[w.playerPromotionId].womenOnly).toBe(true);
  });
});
