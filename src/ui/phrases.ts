import { allBeatLines } from '../engine/beatlines';
import { allMatchLines } from '../engine/matchlines';
import * as spanish from './spanish';

const PACKS = Object.values(spanish);

/**
 * Sentences the game writes, matched whole. Each entry is an English template and its Spanish
 * version with the same {names}. "{x:t}" also translates what it captured (a kind of show, a
 * position); plain captures are names, where only the "and" of a list changes.
 */
type Phrase = [en: string, es: string];

interface Compiled { re: RegExp; keys: { name: string; t: boolean }[]; es: string; probe: string }

const VAR = /\{(\w+)(:t)?\}/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile([en, es]: Phrase): Compiled {
  const keys: Compiled['keys'] = [];
  const literals = en.split(/\{\w+(?::t)?\}/);
  let src = '';
  let at = 0;
  for (const m of en.matchAll(VAR)) {
    src += esc(en.slice(at, m.index));
    const i = keys.findIndex((k) => k.name === m[1]);
    // The same name twice has to be the same text twice.
    if (i >= 0) src += `\\${i + 1}`;
    else { keys.push({ name: m[1], t: Boolean(m[2]) }); src += '(.+?)'; }
    at = m.index! + m[0].length;
  }
  src += esc(en.slice(at));
  return { re: new RegExp(`^${src}$`), keys, es, probe: literals.reduce((a, b) => (b.length > a.length ? b : a), '') };
}

/** "A, B and C" in Spanish: "y", or "e" before an i sound. */
export const listEs = (s: string) => s.replace(/ and (?=(\S*))/g, (_, next: string) => (/^h?i(?![aeo])/i.test(next) ? ' e ' : ' y '));

let compiled: Compiled[] | undefined;
let fixed: Map<string, string> | undefined;

const parse = (raw: string): Phrase[] => raw.split('\n').flatMap((line) => {
  const i = line.indexOf('|');
  return i > 0 ? [[line.slice(0, i), line.slice(i + 1)] as Phrase] : [];
});
export const allPhrases = (): Phrase[] => [...PACKS.flatMap(parse), ...allBeatLines(), ...allMatchLines()];

function load() {
  if (compiled) return;
  const all = allPhrases();
  // Sentences without names in them are a plain lookup.
  fixed = new Map(all.filter(([en]) => !en.includes('{')));
  // The most specific template goes first: "{a} attacked {b}." would also match a longer sentence.
  const literal = (t: string) => t.replace(VAR, '').length;
  compiled = all.filter(([en]) => en.includes('{')).sort((p, q) => literal(q[0]) - literal(p[0])).map(compile);
}

/** A fixed label or sentence. */
export function word(text: string): string | undefined { load(); return fixed!.get(text); }

/** The Spanish for a whole sentence, or null when no template matches it. */
export function phrase(text: string, tr: (s: string) => string | null): string | null {
  const whole = word(text);
  if (whole !== undefined) return whole;
  for (const c of compiled!) {
    if (!text.includes(c.probe)) continue;
    const m = c.re.exec(text);
    if (!m) continue;
    const v = Object.fromEntries(c.keys.map((k, i) => [k.name, k.t ? tr(m[i + 1]) ?? m[i + 1] : listEs(m[i + 1])]));
    // "de el", "a el" don't exist in Spanish.
    return c.es.replace(VAR, (_, k: string) => v[k] ?? '').replace(/\b([Dd])e el (?=[a-z])/g, '$1el ').replace(/\b([Aa]) el (?=[a-z])/g, '$1l ');
  }
  return null;
}
