# Publishing on itch.io

The game is one HTML file, so it uploads to itch.io as a browser game.

1. Run `npm run itch`. It checks types, builds, and writes `dist/itch.zip` with `index.html` inside.
2. On itch.io: Dashboard > Create new project.
3. Kind of project: **HTML**.
4. Uploads: add `dist/itch.zip` and tick **This file will be played in the browser**.
5. Embed options: viewport **1280 x 800**, tick **Fullscreen button**. Tick **Mobile friendly** too (orientation: portrait): the game has a phone layout.
6. Save, look at the page, then set Visibility to Public when you're happy.

To update the game, run `npm run itch` again and replace the zip in the same project.

## Things to know

- The text for the page is in [itch-page.md](itch-page.md).
- Bug reports: Settings > Report a problem copies the game version, the page, the save's date and any errors. Ask players to paste that and attach their exported save.
- A browser can clear saves of sites nobody has visited in a while (Safari does after a week). Remind players to export a save they care about.
- Saves stay in the player's browser, separately for each site. On the title screen, Load save > Export writes a save file, and Import a save file brings it back in, on any site or computer.
- Photo links work on itch.io, unless the site hosting a picture refuses to let other pages show it. Uploaded photos and photos embedded in a spreadsheet work everywhere.
- Don't put databases with real wrestlers, their photos or company names on a public page. Players can load their own.
