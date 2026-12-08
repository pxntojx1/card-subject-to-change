# Custom databases

A custom database is **one JSON file**. Only a few fields are required; anything you leave out is generated.
Load it from the **New game** screen. A complete example is in [`examples/custom-database.json`](../examples/custom-database.json).

## Minimum file

```json
{
  "promotions": [{ "name": "My Promotion", "abbr": "MYP" }],
  "wrestlers": [{ "name": "Some Guy", "promotion": "MYP" }]
}
```

This creates a regional US promotion with a weekly show and a monthly special, your wrestler plus enough generated ones to fill the roster, and 40 random free agents.

## Top level

| Field | Default | Meaning |
|---|---|---|
| `name` | "Custom database" | Label |
| `startDate` | `2027-01-04` | First day of the game (YYYY-MM-DD) |
| `playerPromotion` | first promotion | id, abbreviation or name of the promotion you run |
| `includeDefaultNetworks` | `true` | Keep the built-in TV networks |
| `fillRosters` | `true` | Top up thin rosters with generated wrestlers (local 12, regional 18, national 30, global 45) |
| `generateFreeAgents` | `40` | Extra random free agents |
| `networks`, `promotions`, `wrestlers` | | Lists, described below |

Regions: `usa`, `canada`, `mexico`, `latam`, `uk`, `europe`, `japan`, `oceania`.

## Promotions

| Field | Default | Notes |
|---|---|---|
| `name`, `abbr` | required | `abbr` is how wrestlers and shows refer to it |
| `size` | `regional` | `local`, `regional`, `national`, `global` |
| `homeRegion` | `usa` | |
| `popularity` | 30 | One number (home region) or `{ "usa": 40, "mexico": 10 }` |
| `money`, `ticketPrice` | by size | |
| `matchStyle` | `workrate` | How this promotion's crowds judge matches: `workrate`, `strong_style`, `lucha`, `entertainment`, `comedy`, `hardcore`, `technical`, `old_school` or `spotfest` (see `src/engine/ratings/styles.ts`). The player's choice on the new-game screen overrides it for their promotion. |
| `shows` | weekly + monthly special | See below |
| `titles` | none | `{ "name", "division", "holder", "prestige" }`; `holder` is a wrestler name or id |

### Shows

| Field | Default | Notes |
|---|---|---|
| `name`, `day` | required | `day`: `sunday` … `saturday` |
| `kind` | `weekly_tv` | `weekly_tv`, `special`, `house_show` |
| `frequency` | weekly (TV) / monthly (special) | `weekly`, `monthly` (last `day` of the month), `yearly` |
| `month` | | 1–12, for yearly events |
| `minutes` | 120 TV / 180 special | |
| `venue` | hall / arena | `bar`, `hall`, `arena`, `big_arena`, `stadium` |
| `flagship` | false | The biggest show of the year |
| `network`, `feePerEpisode` | | Starts the game with a TV deal on that network (by id or name) |

## Networks

`{ "name", "type", "reach": { region: 0-100 }, "prestige" }`. `type` is `broadcast`, `cable`, `streaming` or `local`.

## Wrestlers

| Field | Default | Notes |
|---|---|---|
| `name` | required | |
| `promotion` | free agent | id, abbreviation or name |
| `gender` | random | `male`, `female` |
| `nationality` | random | region |
| `style` | by region | `technician`, `brawler`, `highflyer`, `powerhouse`, `allrounder`, `entertainer`, `hardcore` |
| `personality` | generated | `{ "ambition", "loyalty", "temperament", "wildness" }`, each 0-100, any subset. `wildness` is the off-screen risk: high values make controversies, arrests and failed drug tests more likely. |
| `alignment` | random | `face`, `heel`, `tweener` |
| `age` | random | |
| `level` | random (~52) | 0–100: every missing attribute is rolled around this |
| `popularity` | from level/age | One number (home region) or per region |
| `attrs` | rolled | Any subset of the 14 attributes, for example `{ "mic": 90 }` |
| `salary` | asking price | Weekly salary, or the fee per appearance for small promotions |

Errors (wrong types, unknown regions) are listed with their path, for example `wrestlers.3.style`. Unknown references (a wrestler pointing to a promotion that doesn't exist) become warnings, and the game still loads.
