export const clamp = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));
export const round1 = (v: number) => Math.round(v * 10) / 10;
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function newId(world: { nextId: number }, prefix: string): string {
  return `${prefix}${world.nextId++}`;
}
