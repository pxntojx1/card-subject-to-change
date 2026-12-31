import { type World, formatDate } from '../engine';
import { getLang } from './i18n';

declare const __VERSION__: string;
declare const __BUILD__: string;

/** The number players see. Each one's changes are in CHANGELOG.md. */
export const VERSION_NUMBER = typeof __VERSION__ === 'string' ? `v${__VERSION__.replace('-', ' ')}` : 'dev';

/** Which copy of the game this is, for bug reports. */
export const VERSION = typeof __VERSION__ === 'string' ? `${__VERSION__}${typeof __BUILD__ === 'string' && __BUILD__ ? ` (${__BUILD__})` : ''}` : 'dev';

interface Seen { at: string; where: string; error: string }
const seen: Seen[] = [];
let page = 'title screen';

/** Kept up to date by the app, so a report says where the player was. */
export const setReportPage = (name: string) => { page = name; };

const describe = (e: unknown): string => {
  if (!(e instanceof Error)) return String(e);
  const stack = (e.stack ?? '').split('\n').filter((l) => !l.includes(e.message)).slice(0, 8).map((l) => l.trim());
  return [`${e.name}: ${e.message}`, ...stack].join('\n  ');
};

/** Remember an error for the next report (the last five, this session only). */
export function noteError(e: unknown, where = page) {
  const error = describe(e);
  if (seen[seen.length - 1]?.error === error) return;
  seen.push({ at: new Date().toISOString().slice(11, 19), where, error });
  if (seen.length > 5) seen.shift();
}

/** Errors nobody caught still end up in the report. */
export function watchErrors() {
  window.addEventListener('error', (e) => { if (e.error) noteError(e.error); });
  window.addEventListener('unhandledrejection', (e) => noteError(e.reason));
}

/** What someone fixing a bug needs to know. Nothing in it says who the player is. */
export function bugReport(world?: World | null): string {
  const p = world && world.promotions[world.playerPromotionId];
  return [
    `Card Subject To Change ${VERSION}`,
    `Page: ${page}`,
    world ? `Save: ${p?.abbr ?? '?'}, ${formatDate(world.startDate, world.day)} (day ${world.day}), seed ${world.seed}` : 'Save: none open',
    `Language: ${getLang()}, window ${window.innerWidth}x${window.innerHeight}`,
    `Browser: ${navigator.userAgent}`,
    ...(seen.length ? ['', 'Errors:', ...seen.map((s) => `[${s.at}, ${s.where}] ${s.error}`)] : ['', 'No errors this session.']),
  ].join('\n');
}
