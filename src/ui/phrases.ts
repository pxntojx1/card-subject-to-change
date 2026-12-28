import { allBeatLines } from '../engine/beatlines';
import { allMatchLines } from '../engine/matchlines';
import { EXTRA } from './es/extra';
import { INCIDENTS } from './es/incidents';
import { OFFICE } from './es/office';
import { PEOPLE } from './es/people';
import { PRESS } from './es/press';
import { SCREENS } from './es/screens';
import { SHOWS } from './es/shows';
import * as spanish from './spanish';

const PACKS = [...Object.values(spanish), PRESS, PEOPLE, INCIDENTS, SHOWS, OFFICE, EXTRA, SCREENS];

/**
 * Sentences the game writes, matched whole. Each entry is an English template and its Spanish
 * version with the same {names}. "{x:t}" also translates what it captured (a kind of show, a
 * position); plain captures are names, where only the "and" of a list changes.
 */
type Phrase = [en: string, es: string];

interface Compiled { re: RegExp; loose?: RegExp; src: string; keys: { name: string; t: boolean }[]; es: string; probe: string; strict: boolean; vague: boolean }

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
  const letters = literals.join('').replace(/[^\p{L}]/gu, '').length;
  return { re: new RegExp(`^${src}$`), src, keys, es, probe: literals.reduce((a, b) => (b.length > a.length ? b : a), ''), strict: letters < 11, vague: letters < 5 && en.startsWith('{') };
}

const LINKING = /^(and|&|the|of|vs\.?|de|del|la|las|los|el|y|a|an|von|van|da|di|-|\+)$/;
/** Whether text could be a name, a list of names or an amount: short templates would match half the page otherwise. */
export const nameLike = (s: string) => !PRONOUN.test(s) && !s.endsWith(',') && s.split(' ').every((w) => LINKING.test(w) || /^["'“(¿¡]*[\p{Lu}\d$+~★¼½¾-]/u.test(w));
const PRONOUN = /^["“]?(I|I'm|I've|It|They|You|We|He|She|This|That|Everyone|Everybody|Nobody|Not|No|Both)$/;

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

/** "de el", "a el" don't exist in Spanish. */
export const contract = (s: string) => s.replace(/\b([Dd])e el (?=[a-z])/g, '$1el ').replace(/\b([Aa]) el (?=[a-z])/g, '$1l ');

type Tr = (s: string) => string | null;

/** "Colt Holt & Hunter Banks", "A y B": the verb that follows has to be plural in Spanish, not in English. */
const SEVERAL = /^(?!["¡¿]).* (?:&|y|e) (?=[\p{Lu}"])|^(?:Los|Las) \p{Lu}[^,]*$|^The (?:\p{Lu}\S* )+\p{L}*[^su]s$/u;
const IRREGULAR: Record<string, string> = {
  hizo: 'hicieron', dijo: 'dijeron', fue: 'fueron', quiso: 'quisieron', tuvo: 'tuvieron', puso: 'pusieron', vino: 'vinieron', dio: 'dieron', pudo: 'pudieron', supo: 'supieron', trajo: 'trajeron', estuvo: 'estuvieron',
  es: 'son', está: 'están', ha: 'han', va: 'van', tiene: 'tienen', quiere: 'quieren', gana: 'ganan', puede: 'pueden', sigue: 'siguen', pierde: 'pierden', derrota: 'derrotan', vence: 'vencen', hace: 'hacen', lucha: 'luchan', necesita: 'necesitan', sale: 'salen', firma: 'firman', vuelve: 'vuelven', cobra: 'cobran',
};
function pluralVerb(v: string): string | null {
  if (IRREGULAR[v]) return IRREGULAR[v];
  if (/(?:camb|anunc|inic|negoc|renunc|limp|estud|cop|envid|pronunc|presenc|desafi|aprec|acarici|odi)ió$/.test(v)) return v.replace(/ó$/, 'aron');
  if (v === 'día') return null;
  if (/[ií]ó$/.test(v)) return v.replace(/[ií]ó$/, 'ieron');
  if (/yó$/.test(v)) return v.replace(/yó$/, 'yeron');
  if (/[^aeiou]ó$/.test(v) || /[aeu]ó$/.test(v)) return v.replace(/ó$/, 'aron');
  if (/(?:aba|ía|iba)$/.test(v)) return `${v}n`;
  return null;
}
/** Make the verbs right after {name} plural: "{b} salió y atacó" becomes "{b} salieron y atacaron". */
function plural(es: string, name: string): string {
  const clitic = '(?:(?:ya|se|no|le|les|la|las|lo|los|nunca|también|todavía|solo|casi) )*';
  return es.replace(new RegExp(`(\\{${name}(?::t)?\\} ${clitic})([\\p{L}]+)((?: y ${clitic}[\\p{L}]+)?)`, 'gu'), (all, head: string, verb: string, more: string) => {
    const p = pluralVerb(verb);
    if (!p) return all;
    return head + p + more.replace(/[\p{L}]+$/u, (w) => pluralVerb(w) ?? w);
  });
}


const BREAK = /(?<!\b(?:No|vs|Dr|Mr|Mrs|St|Jr|Sr))[.?]["”')]?\s+\p{Lu}/u;

function fits(c: Compiled, m: RegExpExecArray, tr: Tr): boolean {
  // A name never runs into the next sentence.
  if (c.keys.some((k, i) => BREAK.test(m[i + 1]) && !(k.t && !c.strict && tr(m[i + 1]) !== null))) return false;
  return !c.strict || c.keys.every((k, i) => (k.t && tr(m[i + 1]) !== null) || nameLike(m[i + 1]));
}

function fill(c: Compiled, m: RegExpExecArray, tr: Tr): string {
  const v = Object.fromEntries(c.keys.map((k, i) => {
    const got = m[i + 1];
    // Amounts ("3 weeks") are words too, whatever the template says.
    return [k.name, (k.t || /^\d+ [a-z]/.test(got) ? tr(got) : null) ?? listEs(got)];
  }));
  let es = c.es;
  for (const k of c.keys) if (SEVERAL.test(v[k.name])) es = plural(es, k.name);
  return contract(es.replace(VAR, (_, k: string) => v[k] ?? ''));
}

/**
 * The Spanish for a whole sentence, or null when no template matches it.
 * Vague templates ("{a} to {b}") fit half of what gets written, so they are asked for apart, last.
 */
export function phrase(text: string, tr: Tr, vague = false): string | null {
  const whole = word(text);
  if (whole !== undefined) return whole;
  for (const c of compiled!) {
    if (c.vague !== vague || !text.includes(c.probe)) continue;
    const m = c.re.exec(text);
    if (m && fits(c, m, tr)) return fill(c, m, tr);
  }
  return null;
}

let small: Map<string, string> | undefined;

/** The same for text that fans have shouted or typed in lowercase, without its last full stop. */
export function loosePhrase(text: string, tr: Tr): string | null {
  load();
  small ??= new Map([...fixed!].flatMap(([en, es]) => [[en.toLowerCase(), es], [en.toLowerCase().replace(/\.$/, ''), es]]));
  const low = text.toLowerCase();
  const whole = small.get(low);
  if (whole !== undefined) return whole;
  for (const c of compiled!) {
    if (!low.includes(c.probe.toLowerCase().replace(/\.$/, ''))) continue;
    const m = (c.loose ??= new RegExp(`^${c.src.replace(/\\\.$/, '\\.?')}$`, 'i')).exec(text);
    if (m) return fill(c, m, tr);
  }
  return null;
}

/** Endings that look like the end of a sentence and aren't: titles, and a promotion that shouts its name. */
const ABBR = /(?:^|[\s("])(?:(?:No|vs|Dr|Mr|Mrs|St|Jr|Sr)\.|ACTION!)$/;

/** Text cut into sentences, each with the space that follows it. */
export function sentences(text: string): [string, string][] {
  const out: [string, string][] = [];
  let at = 0;
  for (const m of text.matchAll(/\n+|(?<=[.!?]["”')]?)\s+(?=["“'(]?[\p{Lu}\d$])/gu)) {
    const s = text.slice(at, m.index);
    if (!m[0].includes('\n') && ABBR.test(s)) continue;
    out.push([s, m[0]]);
    at = m.index! + m[0].length;
  }
  out.push([text.slice(at), '']);
  return out;
}
