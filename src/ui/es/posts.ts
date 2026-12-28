import { SOCIAL_CLOSE, SOCIAL_LINES, SOCIAL_OPEN } from '../../engine/social';
import { translate } from '../i18n';
import { contract, listEs, loosePhrase, sentences } from '../phrases';
import { SOCIAL_ES } from './social';

/**
 * A post is a line from a bank with an opener, a closer and a hashtag around it, sometimes in
 * capitals or all lowercase. This takes it apart, translates the pieces and puts it back together.
 */
interface Line { re: RegExp; keys: string[]; es: string; probe: string; size: number }

const VAR = /\{(\w+)\}/g;
/** Values that are words of the game, not names. */
const WORDS = new Set(['region', 'days', 'finish', 'x', 'stars']);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let lines: Line[] | undefined;
let openers: [string, string][] = [];
let closers: [string, string][] = [];

function load() {
  if (lines) return;
  lines = Object.entries(SOCIAL_LINES).flatMap(([bank, all]) => (all as readonly string[]).flatMap((en, i) => {
    const es = SOCIAL_ES[bank]?.[i];
    if (!es) return [];
    const keys: string[] = [];
    let src = '', at = 0;
    for (const m of en.matchAll(VAR)) {
      src += esc(en.slice(at, m.index));
      const k = keys.indexOf(m[1]);
      if (k >= 0) src += `\\${k + 1}`;
      else { keys.push(m[1]); src += '(.+?)'; }
      at = m.index! + m[0].length;
    }
    // Lowercase posts lose their last full stop.
    src += esc(en.slice(at)).replace(/\\\.$/, '\\.?');
    const literal = en.split(VAR).filter((_, n) => n % 2 === 0);
    return [{ re: new RegExp(`^${src}$`, 'i'), keys, es, probe: literal.reduce((a, b) => (b.length > a.length ? b : a), '').replace(/\.$/, '').toLowerCase(), size: literal.join('').length }];
  })).sort((a, b) => b.size - a.size);
  const pairs = (bank: Record<string, string[]>, name: string) => Object.entries(bank).flatMap(([mood, all]) => all.map((en, i) => [en, SOCIAL_ES[`${name}.${mood}`]?.[i] ?? en] as [string, string]))
    .sort((a, b) => b[0].length - a[0].length);
  openers = pairs(SOCIAL_OPEN, 'OPEN');
  closers = pairs(SOCIAL_CLOSE, 'CLOSE');
}

function body(text: string): string | undefined {
  const low = text.toLowerCase();
  for (const l of lines!) {
    if (!low.includes(l.probe)) continue;
    const m = l.re.exec(text);
    if (!m) continue;
    return contract(l.es.replace(VAR, (_, k: string) => {
      const got = m[l.keys.indexOf(k) + 1] ?? '';
      return WORDS.has(k) ? translate(got) : listEs(got);
    }));
  }
  // Posts about an incident, a turn or a deal are written with the story, not in a bank.
  const t = translate(text);
  if (t !== text) return t;
  const own = (s: string) => { const got = translate(s); return got === s ? null : got; };
  const parts = sentences(text).map(([s, gap]) => { const got = loosePhrase(s, own); return got === null ? null : got + gap; });
  return parts.includes(null) ? undefined : parts.join('');
}

/** The post in Spanish, or as it was when it isn't one of ours. */
export function translatePost(text: string): string {
  load();
  const tag = text.match(/(\s#\w+)$/)?.[0] ?? '';
  const core = tag ? text.slice(0, -tag.length) : text;
  const letters = core.replace(/[^\p{L}]/gu, '');
  const shout = letters.length > 12 && letters === letters.toUpperCase();
  const quiet = letters === letters.toLowerCase();
  const low = core.toLowerCase();
  // A name at the start would swallow the opener, so the taken-apart readings go first.
  const heads: [string, string][] = [...openers.filter(([en]) => low.startsWith(`${en.toLowerCase()} `)), ['', '']];
  const tails: [string, string][] = [...closers.filter(([en]) => low.endsWith(` ${en.toLowerCase()}`) || low.endsWith(` ${en.toLowerCase().replace(/\.$/, '')}`)), ['', '']];
  for (const [he, hs] of heads) for (const [te, ts] of tails) {
    const cut = te && !low.endsWith(te.toLowerCase()) ? te.length - 1 : te.length;
    const mid = core.slice(he ? he.length + 1 : 0, te ? core.length - cut - 1 : undefined);
    const got = mid && body(mid);
    if (!got) continue;
    const out = [hs, got, ts].filter(Boolean).join(' ');
    return (shout ? out.toUpperCase() : quiet ? out.toLowerCase().replace(/\.$/, '') : out) + tag;
  }
  return text;
}
