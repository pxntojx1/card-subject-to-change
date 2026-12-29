# Custom databases

The game's own world is a database too: it lives in [`data/world/`](../data/world) and uses exactly the format below.

| File | What's in it |
|---|---|
| `data/world/database.json` | Start date, the promotion you run by default, and generation switches |
| `data/world/networks.json` | TV networks: reach per region and prestige |
| `data/world/promotions.json` | Promotions, their shows, current TV deals and titles with their champions |
| `data/world/wrestlers.json` | Every wrestler: attributes, hidden traits (potential...), personality, popularity, contract |
| `data/world/teams.json` | Tag teams and factions: members, leader, chemistry and record |

Edit those files and rebuild to change the default world. The same data can be downloaded from the **New game** screen ("Download the built-in world") as one file.

A custom database is **one JSON file**. Only a few fields are required; anything you leave out is generated.
Load it from the **New game** screen. A complete example is in [`examples/custom-database.json`](../examples/custom-database.json).

## Total Extreme Wrestling databases

A TEW database (`.mdb`) loads straight from the **New game** screen. The game lists its companies; tick the ones to bring in and pick the one you run. Everyone who still wrestles but isn't signed to a chosen company becomes a free agent.

- Wrestlers keep their skills (mapped to this game's attributes), popularity per region, birth date, nationality, style, alignment and contract length.
- Titles come with their current champions (tournaments such as annual cups are left out). A wrestler signed to several chosen companies goes to the one whose title they hold, otherwise the most prestigious.
- Weekly TV shows keep their night, length and main network; touring companies get a weekly show on the service that streams their tours. Up to twelve major events a year come across, in their month.
- Size, money and ticket prices are set on this game's scale from each company's prestige; the crowd style comes from its product. Women's companies stay women only.
- "Download as a spreadsheet" saves the converted world as .xlsx, to edit before playing.

From this repository: `npm run tew -- TEW.mdb` lists the companies, and `npm run tew -- TEW.mdb --companies WWE,AEW --player AEW --out world.xlsx` converts them.

## Editing in a spreadsheet

The whole database also works as a spreadsheet (.xlsx), so you can edit it in Google Sheets, Excel or LibreOffice instead of in JSON.

- **In the game**: on the **New game** screen, "Download as a spreadsheet". Open it in Google Sheets (File > Import > Upload), edit, then File > Download > Microsoft Excel (.xlsx) and load that file on the same screen.
- **In this repository**: `npm run sheets -- export world.xlsx` writes `data/world/*.json` as one spreadsheet; `npm run sheets -- import world.xlsx` writes it back into `data/world/` (rebuild afterwards). A ready copy of the built-in world is in [`examples/world.xlsx`](../examples/world.xlsx).

One tab per list: Settings, Wrestlers, Promotions, Shows, Titles, Teams and Networks, plus a Help tab that explains every column. Each row is one item; the first row names the fields and must stay as it is.

- Columns with a dot are a group: `attrs.mic`, `popularity.usa`, `contract.ends`.
- Shows and Titles have a `promotion` column: the id or abbreviation of the promotion they belong to.
- Lists (team members, tag team champions) are separated with `;`.
- Empty cells are left out, so the game generates them, as in JSON. Delete a row to remove something; add a row to add something.
- Columns with a fixed set of values have a drop-down list.
- Set `extends` to `default` on the Settings tab to make the spreadsheet a mod (see below).

## Mods: change the built-in world

Add `"extends": "default"` and the file is laid over the built-in world instead of replacing it:

```json
{
  "extends": "default",
  "remove": { "promotions": ["PRWW"], "wrestlers": ["w40"] },
  "promotions": [{ "abbr": "ANW", "money": 2000000 }],
  "wrestlers": [
    { "id": "w1", "name": "New Ring Name", "attrs": { "mic": 95 } },
    { "name": "My Own Wrestler", "promotion": "ANW", "level": 65 }
  ]
}
```

- A wrestler, promotion or network with the **same id** (or name; abbreviation for promotions) as a built-in one is **edited**: only the fields you write change. Inside `attrs`, `hidden`, `personality`, `popularity` and `contract` only the values you give change.
- Lists inside a promotion (`shows`, `titles`) are **replaced** as a whole when you give them.
- Anything new is **added**. `remove` takes ids or names out.
- Wrestlers of a removed promotion become free agents.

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
| `extends` | | `"default"` to make the file a mod of the built-in world |
| `remove` | | With `extends`: `{ "networks": [], "promotions": [], "wrestlers": [], "teams": [] }` ids or names to take out |
| `startDate` | `2027-01-04` | First day of the game (YYYY-MM-DD) |
| `playerPromotion` | first promotion | id, abbreviation or name of the promotion you run. In the game you still pick one (or create your own) after loading the file; this is only the default for the command line |
| `includeDefaultNetworks` | `true` | Keep the built-in TV networks |
| `fillRosters` | `true` | Top up thin rosters with generated wrestlers (local 12, regional 18, national 30, global 45) |
| `generateFreeAgents` | `40` | Extra random free agents |
| `networks`, `promotions`, `wrestlers`, `teams` | | Lists, described below. Leave `teams` out and the game forms some; `[]` for none |

Regions: `usa`, `canada`, `mexico`, `latam`, `uk`, `europe`, `japan`, `oceania`.

## Promotions

| Field | Default | Notes |
|---|---|---|
| `id` | `p_` + abbr | Stable reference (`p_stw`) |
| `name`, `abbr` | required | Wrestlers and titles can refer to a promotion by id, abbreviation or name |
| `prestige` | home popularity | 0-100 |
| `fillRoster` | the database's `fillRosters` | `true` or `false` for this promotion only. With `true` and no `titles`, it also gets the usual belts |
| `size` | `regional` | `local`, `regional`, `national`, `global` |
| `homeRegion` | `usa` | |
| `popularity` | 30 | One number (home region) or `{ "usa": 40, "mexico": 10 }` |
| `money`, `ticketPrice` | by size | |
| `matchStyle` | `workrate` | How this promotion's crowds judge matches: `workrate`, `strong_style`, `lucha`, `entertainment`, `comedy`, `hardcore`, `technical`, `old_school` or `spotfest` (see `src/engine/ratings/styles.ts`). The player's choice on the new-game screen overrides it for their promotion. |
| `shows` | weekly + monthly special | See below |
| `titles` | none | `{ "id", "name", "division", "holder", "since", "prestige" }`; `holder` is a wrestler name or id (a list for tag titles), `since` the date the reign began |

### Shows

| Field | Default | Notes |
|---|---|---|
| `id` | generated | Keep it stable if saves or TV deals should find the show |
| `name`, `day` | required | `day`: `sunday` … `saturday` |
| `kind` | `weekly_tv` | `weekly_tv`, `special`, `house_show` |
| `frequency` | weekly (TV) / monthly (special) | `weekly`, `monthly` (last `day` of the month), `yearly` |
| `month` | | 1–12, for yearly events |
| `weekOfMonth` | -1 | Monthly/yearly shows: 1–4, or -1 for the last one |
| `minutes` | 120 TV / 180 special | |
| `venue` | hall / arena | `bar`, `hall`, `arena`, `big_arena`, `stadium` |
| `flagship` | false | The biggest show of the year |
| `network`, `feePerEpisode` | | Starts the game on that network (by id or name). A company has one deal for its TV shows and one for its specials: several shows on a network share it, and if they name different networks the best paid one takes them all |
| `contractStart`, `contractEnds` | | Dates of that TV deal |

## Networks

`{ "id", "name", "type", "reach": { region: 0-100 }, "prestige" }`. `type` is `broadcast`, `cable`, `streaming` or `local`.

## Wrestlers

| Field | Default | Notes |
|---|---|---|
| `id` | `w` + number | Stable reference (`w12`), used by titles and mods |
| `name` | required | |
| `promotion` | free agent | id, abbreviation or name |
| `gender` | random | `male`, `female` |
| `nationality` | random | region |
| `style` | by region | `technician`, `brawler`, `highflyer`, `powerhouse`, `allrounder`, `entertainer`, `hardcore` |
| `personality` | generated | `{ "ambition", "loyalty", "temperament", "wildness" }`, each 0-100, any subset. `wildness` is the off-screen risk: high values make controversies, arrests and failed drug tests more likely. |
| `alignment` | random | `face`, `heel`, `tweener` |
| `age` | random | |
| `birthDate` | from age | `YYYY-MM-DD`, wins over `age` |
| `cardPosition` | from popularity | `main`, `upper`, `mid`, `lower`, `opener`, `jobber` |
| `hidden` | rolled | `{ "potential", "consistency", "professionalism", "ego", "injuryProneness" }`, 0-100. `potential` is the ceiling the wrestler can grow to (never shown exactly in the game) |
| `morale`, `momentum` | 65, 0 | Morale 0-100, momentum -100..100 |
| `level` | random (~52) | 0–100: every missing attribute is rolled around this |
| `popularity` | from level/age | One number (home region) or per region |
| `attrs` | rolled | Any subset of the 14 attributes, for example `{ "mic": 90 }` |
| `salary` | asking price | Weekly salary, or the fee per appearance for small promotions |
| `contract` | generated | `{ "type": "written" \| "per_appearance", "salary", "start", "ends", "exclusive" }`, dates as `YYYY-MM-DD` |

## Teams

| Field | Default | Notes |
|---|---|---|
| `id` | from the name | |
| `name` | required | |
| `promotion` | required | id, abbreviation or name |
| `kind` | `tag` | `tag` (2-3 members) or `stable` (a faction, 3-6 members) |
| `members` | required | Wrestler ids or names. All of them must work for that promotion |
| `leader` | first member | Factions only |
| `chemistry` | 40 | 0-100. Higher chemistry makes their tag matches better |
| `formed` | 60 days before the start | `YYYY-MM-DD` |
| `wins`, `losses` | 0 | Record as a unit |

A team with a member who isn't found, or who works elsewhere, is left out with a warning.

Errors (wrong types, unknown regions) are listed with their path, for example `wrestlers.3.style`. Unknown references (a wrestler pointing to a promotion that doesn't exist) become warnings, and the game still loads.
