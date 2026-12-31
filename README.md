# Chip Trajectory

Graph the hero chip stack by hand in Spin and Twister tournaments. Hand histories are read in the browser and are not uploaded to a server.

## Load histories

1. Run `npm install` and `npm run dev`.
2. Drop iPoker XML files, PokerStars text files, a zip, or a folder onto the page.
3. Or choose **Load sample fixtures** to plot the checked-in samples.

iPoker histories name the hero in `<nickname>`. PokerStars histories name the hero on the `Dealt to` line. If a file has neither, enter the screen name and the file is read again.

The tournament graph uses hand number in the tournament on x and the hero stack at the start of that hand on y. The heads-up graph is separate and starts at heads-up hand 1, the first hand dealt with two players still seated. Each heads-up point averages only the tournaments that reached that heads-up hand, and the chart shows how many tournaments are in the average. The default view averages the loaded tournaments. Pick one tournament to see its own curves.

The minimum-tournaments slider hides average points that fewer tournaments reached. Summary figures include average tournament length, average 3-handed hands, average heads-up hands, and the average hero stack change from one tournament hand to the next.

Files that cannot be parsed are listed and skipped. Cash games and tournaments that are not 3-max Spin or Twister games are not graphed.

## Samples

`public/fixtures` contains short synthetic histories. The iPoker samples follow the Twister XML written by client 26.7: `MM-DD-YYYY` dates, `tablesize` 3, chip counts with thousands separators, and the player attributes in those downloads. They are not copies of a player download.

## Scripts

- `npm run dev` — local app
- `npm test` — parser and average checks
- `npm run build` — production build
