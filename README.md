# Chip Trajectory

Graph the hero chip stack by hand in Spin and Twister tournaments. Hand histories are read in the browser and are not uploaded to a server.

## Load histories

1. Run `npm install` and `npm run dev`.
2. Open the app in a normal browser tab. Choose **Choose folder** to read every history in that folder, including nested folders and a zip stored inside it. **Choose files** still accepts individual histories or a zip.
3. If a preview blocks the folder window, the page says so. Open the same app in a browser tab, or use **Choose files**.
4. Or choose **Load sample fixtures** to plot the checked-in samples.

iPoker histories name the hero in `<nickname>`. PokerStars histories name the hero on the `Dealt to` line. If a file has neither, enter the screen name and the file is read again.

The graph uses tournament hand number on x. One series is the average hero stack on 3-handed hands, and the other is the average hero stack on heads-up hands. For a given hand number, each series averages only the tournaments whose hand at that number was 3-handed or heads-up. The default view averages the loaded tournaments. Pick one tournament to see its own stacks.

The minimum-tournaments slider hides a series point when that hand number has fewer tournaments than the minimum. The stack-change figures are the average change in the plotted 3H average from one tournament hand to the next. The filtered figure uses only the hand numbers that meet the minimum. The overall figure stays unfiltered. Summary figures also include average tournament length and the average number of 3-handed and heads-up hands.

Files that cannot be parsed are listed and skipped. Cash games and tournaments that are not 3-max Spin or Twister games are not graphed.

## Samples

`public/fixtures` contains short synthetic histories. The iPoker samples follow the Twister XML written by client 26.7: `MM-DD-YYYY` dates, `tablesize` 3, chip counts with thousands separators, and the player attributes in those downloads. They are not copies of a player download.

## Scripts

- `npm run dev` — local app
- `npm test` — parser and average checks
- `npm run build` — production build
