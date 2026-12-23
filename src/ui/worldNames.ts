import type { World } from '../engine';

/** Every proper name in a world. The translator leaves these alone. */
export function* worldNames(world: World): Generator<string> {
  for (const w of Object.values(world.wrestlers)) {
    yield w.name;
    if (w.moves) for (const m of [w.moves.finisher, w.moves.signature]) { yield m.name; yield m.move; }
  }
  for (const p of Object.values(world.promotions)) {
    yield p.name;
    yield p.abbr;
    for (const s of p.shows) yield s.name;
    for (const b of p.brands ?? []) yield b.name;
  }
  for (const t of Object.values(world.titles)) yield t.name;
  for (const t of Object.values(world.teams ?? {})) yield t.name;
  for (const n of Object.values(world.networks)) yield n.name;
  for (const s of Object.values(world.staff ?? {})) yield s.name;
  for (const t of Object.values(world.tournaments ?? {})) yield t.name;
  // Yearly and one-off shows carry names no template has any more.
  for (const e of Object.values(world.events)) yield e.name;
}
