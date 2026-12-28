import type { ShowTemplate } from './types';

// Game days are integers counted from World.startDate (day 0). We map them onto
// the real Gregorian calendar so weekdays, months and "last Sunday of the
// month" behave naturally.

const MS_PER_DAY = 86_400_000;

export function dateOf(startDate: string, day: number): Date {
  return new Date(Date.parse(`${startDate}T00:00:00Z`) + day * MS_PER_DAY);
}

export function dayOf(startDate: string, date: Date): number {
  return Math.round((date.getTime() - Date.parse(`${startDate}T00:00:00Z`)) / MS_PER_DAY);
}

export function weekday(startDate: string, day: number): number {
  return dateOf(startDate, day).getUTCDay();
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const weekdayName = (d: number) => WEEKDAYS[d];
export const monthName = (m: number) => MONTHS[m];

export function formatDate(startDate: string, day: number, withWeekday = true): string {
  const d = dateOf(startDate, day);
  const base = `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  return withWeekday ? `${WEEKDAYS[d.getUTCDay()].slice(0, 3)}, ${base}` : base;
}

/** Nth weekday of a month (n = 1..4, or -1 for last). */
function nthWeekdayOfMonth(year: number, month: number, dow: number, n: number): Date {
  if (n === -1) {
    const last = new Date(Date.UTC(year, month + 1, 0));
    const diff = (last.getUTCDay() - dow + 7) % 7;
    return new Date(Date.UTC(year, month, last.getUTCDate() - diff));
  }
  const first = new Date(Date.UTC(year, month, 1));
  const diff = (dow - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, month, 1 + diff + (n - 1) * 7));
}

/** Which weekday of its month a day is: 1-4, or -1 for the last one. */
export function weekOfMonth(startDate: string, day: number): number {
  const n = Math.ceil(dateOf(startDate, day).getUTCDate() / 7);
  return n > 4 ? -1 : n;
}

/** All days in [from, to] on which a template's show happens. */
export function occurrences(startDate: string, t: ShowTemplate, from: number, to: number): number[] {
  const days: number[] = [];
  if (t.frequency === 'once') return t.day !== undefined && t.day >= from && t.day <= to ? [t.day] : [];
  if (t.frequency === 'weekly') {
    for (let d = from; d <= to; d++) if (weekday(startDate, d) === t.dayOfWeek) days.push(d);
    return days;
  }
  const start = dateOf(startDate, from);
  const end = dateOf(startDate, to);
  for (let y = start.getUTCFullYear(); y <= end.getUTCFullYear(); y++) {
    for (let m = 0; m < 12; m++) {
      if (t.frequency === 'yearly' && m !== t.month) continue;
      const d = dayOf(startDate, nthWeekdayOfMonth(y, m, t.dayOfWeek, t.weekOfMonth ?? -1));
      if (d >= from && d <= to) days.push(d);
    }
  }
  return days;
}
