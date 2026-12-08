/** Key for "have we seen this exact match recently?" (any sides, any order). */
export function matchupKey(sides: string[][]): string {
  return sides.map((s) => [...s].sort().join('+')).sort().join(' vs ');
}
