# The game's world

These files are the default database: every new save starts from them.

- `database.json`: start date and the promotion you run by default
- `networks.json`: TV networks
- `promotions.json`: promotions, shows, TV deals, titles and champions
- `wrestlers.json`: wrestlers, with attributes, hidden potential, personality, popularity and contracts

The format is the custom database format, documented in [`docs/custom-database.md`](../../docs/custom-database.md).
To change the world without touching these files, write a mod with `"extends": "default"`.

To edit them in a spreadsheet: `npm run sheets -- export world.xlsx`, edit it in Google Sheets or Excel, save it as .xlsx and run `npm run sheets -- import world.xlsx`.
