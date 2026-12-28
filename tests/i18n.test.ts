import { readFileSync } from 'node:fs';
import { ENDINGS, OPENINGS, SUBJECTS } from '../src/engine';
import { allPhrases } from '../src/ui/phrases';
import { describe, expect, it } from 'vitest';
import { DICT, keepNames, translate } from '../src/ui/i18n';

describe('spanish dictionary', () => {
  it('translates once and stays put', () => {
    for (const k of DICT.keys()) expect(translate(translate(k))).toBe(translate(k));
  });
  it('handles dates and numbers, keeps spacing', () => {
    expect(translate('Tue, Mar 16, 2027')).toBe('Mar, 16 mar 2027');
    expect(translate(' Roster ')).toBe(' Plantilla ');
    expect(translate('24 wrestlers, ratings for United States')).toBe('24 luchadores, calificaciones para Estados Unidos');
    expect(translate('Jake Kane')).toBe('Jake Kane');
    expect(translate('Talk to Wade "Electric" Steele')).toBe('Hablar con Wade "Electric" Steele');
    expect(translate('5 matches, 3 segments, 1 for titles, 63 min')).toBe('5 luchas, 3 segmentos, 1 por títulos, 63 min');
    expect(translate('Running for 1.4 years.')).toBe('Lleva 1.4 años.');
  });
});
describe('spanish patterns', () => {
  it('booking meta lines', () => {
    expect(translate('Segment 2, promo, 5 min')).toBe('Segmento 2, promo, 5 min');
    expect(translate('Opener, tag team, 8 min + 4 entrances')).toBe('Apertura, parejas, 8 min + 4 entradas');
    expect(translate('Tue, Mar 16, 2027, 60 minutes. TV on Dixie Local 12')).toBe('Mar, 16 mar 2027, 60 minutos. TV en Dixie Local 12');
  });
});

describe('sentences the game writes', () => {
  const vars = (t: string) => [...new Set([...t.matchAll(/\{(\w+)(?::t)?\}/g)].map((m) => m[1]))].sort().join();
  it('every template has the same names on both sides and is written once', () => {
    const seen = new Set<string>();
    for (const [en, es] of allPhrases()) {
      expect(vars(es), en).toBe(vars(en));
      expect(seen.has(en) || DICT.has(en), `repeated: ${en}`).toBe(false);
      seen.add(en);
    }
  });
  it('every template translates with names and numbers in it', () => {
    const sample: Record<string, string> = { n: '3', lo: '2', hi: '7', d: '+6' };
    const fill = (t: string) => t.replace(/\{(\w+)(?::t)?\}/g, (_, k: string) => sample[k] ?? `Kane ${k.toUpperCase()}`);
    for (const [en, es] of allPhrases()) {
      const got = translate(fill(en));
      expect(got, en).not.toBe(fill(en));
      expect(got, en).toBe(fill(es).replace(/\b([Dd])e el (?=[a-z])/g, '$1el ').replace(/\b([Aa]) el (?=[a-z])/g, '$1l '));
    }
  });
  it('everything about beats is covered: names, blurbs, effects and the reasons a choice fits', () => {
    const missing: string[] = [];
    const need = (t: string) => { if (translate(t) === t) missing.push(t); };
    for (const x of [...Object.values(OPENINGS), ...Object.values(SUBJECTS), ...Object.values(ENDINGS)]) { need(x.label); need(x.blurb); if ('effect' in x) need(x.effect as string); }
    const src = readFileSync('src/engine/beats.ts', 'utf8');
    for (const m of src.matchAll(/why(?:: | = )'((?:[^'\\]|\\.)*)'/g)) need(m[1].replace(/\\'/g, "'"));
    expect(missing).toEqual([]);
  });
});

describe('names in a world', () => {
  it('are never translated, alone or inside a sentence', () => {
    keepNames(['New Nippon Wrestling', 'Hit and Run', 'Main event']);
    expect(translate('New Nippon Wrestling')).toBe('New Nippon Wrestling');
    expect(translate('Hit and Run')).toBe('Hit and Run');
    // A label of the game stays a label, whatever somebody called their show.
    expect(translate('Main event')).toBe('Lucha estelar');
    keepNames([]);
  });
  it('minutes keep their unit', () => {
    expect(translate(' min')).toBe(' min');
  });
});
