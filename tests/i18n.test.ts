import { describe, expect, it } from 'vitest';
import { DICT, translate } from '../src/ui/i18n';

describe('spanish dictionary', () => {
  it('translates once and stays put', () => {
    for (const k of DICT.keys()) expect(translate(translate(k))).toBe(translate(k));
  });
  it('handles dates and numbers, keeps spacing', () => {
    expect(translate('Tue, Mar 16, 2027')).toBe('Mar, 16 mar 2027');
    expect(translate(' Roster ')).toBe(' Plantilla ');
    expect(translate('24 wrestlers, ratings for United States')).toBe('24 luchadores, calificaciones para United States');
    expect(translate('Jake Kane')).toBe('Jake Kane');
  });
});
describe('spanish patterns', () => {
  it('booking meta lines', () => {
    expect(translate('Segment 2, promo, 5 min')).toBe('Segmento 2, promo, 5 min');
    expect(translate('Opener, tag team, 8 min + 4 entrances')).toBe('Apertura, parejas, 8 min + 4 entradas');
    expect(translate('Tue, Mar 16, 2027, 60 minutes. TV on Dixie Local 12')).toBe('Mar, 16 mar 2027, 60 minutos. TV en Dixie Local 12');
  });
});
