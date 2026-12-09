import { describe, expect, it } from 'vitest';
import { ROSTER_SEED, databaseToSheets, defaultDatabase, importDatabase, readXlsx, sheetsToDatabase, writeXlsx } from '../src/engine';

describe('database spreadsheet', () => {
  it('round-trips the built-in world through an .xlsx file', async () => {
    const db = defaultDatabase();
    const back = sheetsToDatabase(await readXlsx(writeXlsx(databaseToSheets(db))));
    expect(back.warnings).toEqual([]);
    expect(back.db).toEqual(JSON.parse(JSON.stringify(db)));
  });

  it('reads edits the way Google Sheets saves them', async () => {
    const tabs = databaseToSheets(defaultDatabase());
    const wr = tabs.find((t) => t.name === 'Wrestlers')!;
    const col = (k: string) => (wr.rows[0] as string[]).indexOf(k);
    wr.rows[1][col('name')] = 'Edited Name';
    wr.rows[1][col('attrs.mic')] = '88';
    wr.rows[1][col('birthDate')] = 33000; // a date typed in the sheet: a serial number
    wr.rows.push(['', 'Brand New Guy']);
    const { db, warnings } = sheetsToDatabase(await readXlsx(writeXlsx(tabs)));
    expect(warnings).toEqual([]);
    const ws = db.wrestlers as Record<string, any>[];
    expect(ws[0].name).toBe('Edited Name');
    expect(ws[0].attrs.mic).toBe(88);
    expect(ws[0].birthDate).toBe('1990-05-07');
    expect(ws[ws.length - 1]).toEqual({ name: 'Brand New Guy' });
    const res = importDatabase(db, ROSTER_SEED);
    expect(res.errors).toEqual([]);
    expect(Object.values(res.world!.wrestlers).some((w) => w.name === 'Brand New Guy')).toBe(true);
  });

  it('flags cells it cannot read', async () => {
    const tabs = databaseToSheets(defaultDatabase());
    const wr = tabs.find((t) => t.name === 'Wrestlers')!;
    wr.rows[2][(wr.rows[0] as string[]).indexOf('morale')] = 'lots';
    const { warnings } = sheetsToDatabase(await readXlsx(writeXlsx(tabs)));
    expect(warnings[0]).toMatch(/Wrestlers row 3, morale/);
  });
});
