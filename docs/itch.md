# Publishing on itch.io

The game is one HTML file, so it uploads to itch.io as a browser game.

1. Run `npm run itch`. It checks types, builds, and writes `dist/itch.zip` with `index.html` inside.
2. On itch.io: Dashboard > Create new project.
3. Kind of project: **HTML**.
4. Uploads: add `dist/itch.zip` and tick **This file will be played in the browser**.
5. Embed options: viewport **1280 x 800**, tick **Fullscreen button**. Leave **Mobile friendly** off: the game is built for a mouse and a wide screen.
6. Save, look at the page, then set Visibility to Public when you're happy.

To update the game, run `npm run itch` again and replace the zip in the same project.

## Things to know

- Saves stay in the player's browser, separately for each site. On the title screen, Load save > Export writes a save file, and Import a save file brings it back in, on any site or computer.
- Photo links work on itch.io, unless the site hosting a picture refuses to let other pages show it. Uploaded photos and photos embedded in a spreadsheet work everywhere.
- Don't put databases with real wrestlers, their photos or company names on a public page. Players can load their own.
