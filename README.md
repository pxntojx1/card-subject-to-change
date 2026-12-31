# Card Subject To Change

A web-based professional wrestling booking simulator inspired by the management-sim genre (Football Manager, Football GM, Total Extreme Wrestling), set in a fully fictional, global wrestling world.

## Run it

```bash
npm install
npm run dev        # play at http://localhost:5173
npm test           # engine tests (rating calibration, calendar, TV, import)
npm run calibrate  # writes docs/calibration-report.md
```

## Layout

| Path | What |
|---|---|
| `src/engine/` | Pure TypeScript game engine, no UI (world, ratings, calendar, TV, simulation, AI booker, DB import) |
| `src/ui/` | React interface |
| `scripts/calibrate.ts` | Rating and economy calibration report |
| `tests/` | Vitest suites |
| `docs/` | Design docs (Spanish) and custom database format |
| `examples/` | Example custom database |

## Docs

- [Version history](CHANGELOG.md) (Spanish)
- [Feature analysis and pipeline](docs/01-analisis-y-pipeline.md)
- [Rating system](docs/02-sistema-de-calificaciones.md)
- [Calibration report](docs/calibration-report.md)
- [Custom database format](docs/custom-database.md)
