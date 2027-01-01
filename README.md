# Chip Trajectory

Graph the hero chip stack by hand in Spin and Twister tournaments. Hand histories are read in the browser and are not uploaded to a server.

## Load histories

1. Run `npm install` and `npm run dev`.
2. Open the app in a normal browser tab. Choose **Choose folder** to read every history in that folder, including nested folders and a zip stored inside it. **Choose files** still accepts individual histories or a zip.
3. If a preview blocks the folder window, the page says so. Open the same app in a browser tab, or use **Choose files**.
4. Or choose **Load sample fixtures** to plot the checked-in samples.

iPoker histories name the hero in `<nickname>`. PokerStars histories name the hero on the `Dealt to` line. If a file has neither, enter the screen name and the file is read again.

The 3H series uses tournament hand number. Hand 1 is the first hand of the tournament. A 3H point averages the hero stack at the start of that tournament hand, only across tournaments whose hand at that number was 3-handed.

The HU series uses heads-up hand number inside the tournament. HU hand 1 is the first hand dealt with two players left, even if that was a later tournament hand. A HU point averages the hero stack at the start of that heads-up hand, only across tournaments that reached that heads-up hand. The HU line starts at HU hand 1.

Both series share one chart. The same x number is a tournament hand for 3H and a heads-up hand for HU. The default view averages the loaded tournaments. Pick one tournament to see its own stacks.

Two cohort lines sit beside those averages. The 3H cohort keeps every loaded tournament in the average. After a tournament ends or goes heads-up, it carries forward the hero stack from immediately before that exit. The HU cohort keeps every tournament that reached heads-up, and carries forward the stack from before the exit after that tournament ends. A bust carries 0. A win carries the winning stack. The slider uses the cohort size, which does not shrink as hands go on.

The minimum-tournaments slider hides a point when that series has fewer tournaments than the minimum. After filtering, the HU line still starts at HU hand 1 when enough tournaments reached heads-up. Each stack-change figure names whether it describes the 3H series or the HU series. The filtered figure uses only the hand numbers that meet the minimum. The overall figure stays unfiltered. Summary figures also include average tournament length and the average number of 3-handed and heads-up hands.

A separate table shows the average chip movement between hands. For each step, a tournament contributes the change in its own hero stack from the start of one hand to the start of the next, and the step averages those movements. A 3H step includes only tournaments that played both tournament hands 3-handed. A HU step includes only tournaments that played both heads-up hands. A tournament that did not play both hands is left out, not counted as 0. The slider hides a step when fewer tournaments than the minimum contributed.

Files that cannot be parsed are listed and skipped. Cash games and tournaments that are not 3-max Spin or Twister games are not graphed.

## Samples

`public/fixtures` contains short synthetic histories. The iPoker samples follow the Twister XML written by client 26.7: `MM-DD-YYYY` dates, `tablesize` 3, chip counts with thousands separators, and the player attributes in those downloads. They are not copies of a player download.

## Scripts

- `npm run dev` — local app
- `npm test` — parser and average checks
- `npm run build` — production build
