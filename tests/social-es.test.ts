import { describe, expect, it } from 'vitest';
import { SOCIAL_CLOSE, SOCIAL_LINES, SOCIAL_OPEN } from '../src/engine/social';
import { SOCIAL_ES } from '../src/ui/es/social';
import { translatePost } from '../src/ui/es/posts';
import { advanceDay, createGame } from '../src/engine';

const vars = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

describe('the feed in Spanish', () => {
  it('has every line of every bank, with no name the English one lacks', () => {
    const banks: Record<string, readonly string[]> = { ...SOCIAL_LINES };
    for (const [m, l] of Object.entries(SOCIAL_OPEN)) banks[`OPEN.${m}`] = l;
    for (const [m, l] of Object.entries(SOCIAL_CLOSE)) banks[`CLOSE.${m}`] = l;
    expect(Object.keys(SOCIAL_ES).sort()).toEqual(Object.keys(banks).sort());
    for (const [k, l] of Object.entries(banks)) {
      expect(SOCIAL_ES[k].length, k).toBe(l.length);
      l.forEach((en, i) => { for (const v of vars(SOCIAL_ES[k][i])) expect(vars(en).has(v), `${k} ${i}: ${SOCIAL_ES[k][i]}`).toBe(true); });
    }
  });

  it('takes a post apart and puts it back together', () => {
    expect(translatePost('Honestly? Ann Lee vs Bo Kay delivered. Good stuff. No notes. #ANWPowerhour')).toBe('¿La verdad? Ann Lee vs Bo Kay cumplió. Buena lucha. Sin comentarios. #ANWPowerhour');
    expect(translatePost('ann lee vs bo kay delivered. good stuff')).toBe('ann lee vs bo kay cumplió. buena lucha');
    expect(translatePost('UPSET! ANN LEE JUST BEAT BO KAY!')).toBe('¡SORPRESA! ¡ANN LEE ACABA DE VENCER A BO KAY!');
    expect(translatePost('Something nobody wrote.')).toBe('Something nobody wrote.');
  });

  it('covers what a season of shows writes', () => {
    const w = createGame({ seed: 5 });
    const seen = new Set<string>();
    for (let d = 0; d < 120; d++) { advanceDay(w, { autoBookPlayer: true }); for (const p of w.feed ?? []) seen.add(p.text); }
    const left = [...seen].filter((t) => translatePost(t) === t);
    expect(left.slice(0, 40), `${left.length} of ${seen.size}`).toEqual([]);
  });
});
