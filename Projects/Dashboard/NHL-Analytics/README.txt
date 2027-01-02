NHL ANALYTICS PROJECT

Current version
0.9.43

Version 0.2.0: Roster Simulation & Admin Model Diagnostics

Adds the existing NHL Shiny simulator directly inside NHL Analytics as the user-facing Roster Simulation view, keeping users inside the Dashboard while they build custom rosters and simulate matchups. Model Diagnostics is now restricted to Main Admin so MSE, Log Loss, team error summaries, and other technical model-development metrics remain available for model review without cluttering the regular-user experience.

Version 0.2.1: Prediction Card & Time Display Polish

Simplifies each current-game prediction card to the predicted winner and confidence only, converts stored New York start times into the viewer’s local time zone using 12-hour AM/PM formatting, and changes Goalies Confirmed to show confirmed goalies over all available goalie slots.

VERSION 0.2.1 CHANGES
=====================
- Prediction cards now show only the predicted winner and confidence percentage.
- Removed the raw outcome/model string from beneath the prediction headline.
- Game start times are converted from the stored America/New_York time into the
  viewer's browser time zone.
- Start times use 12-hour AM/PM formatting.
- Goalies Confirmed now displays confirmed goalies over total goalie slots.
- The denominator is total current games × 2.
- Existing Roster Simulation, Betting, Games, Overview, and Main-Admin-only Model
  Diagnostics behavior remain unchanged.

Version 0.3.0: Per-Game Player Predictions

Adds expandable player-level predictions to each current NHL matchup, using allHomePoints and allAwayPoints to show every player’s model value and point percentage in separate team sections sorted from highest probability to lowest, while preserving the compact game-card view until the user chooses to expand it.

VERSION 0.3.0 FEATURES
======================
- Adds View Player Predictions to every current-game card.
- Keeps the main game card compact until the user chooses to expand it.
- Reads player data directly from allHomePoints and allAwayPoints.
- Displays every stored player, not only players above the scorer threshold.
- Shows each player's model value and point percentage.
- Sorts each team's players from highest point percentage to lowest.
- Away-team and home-team player predictions always appear in separate sections
  on desktop, tablet, and mobile.
- Players present in homeScorers or awayScorers receive an Expected scorer badge
  when that scorer data is available.
- Preserves Roster Simulation, local-time game starts, goalie confirmation
  fractions, Betting, Games, Overview, and Main-Admin-only Model Diagnostics.

Version 0.3.1: GitHub Model Refresh Timing

Changes the Today view’s Last Refresh metric to reflect the newest model run written by the Start Day or Loop for Games GitHub Actions workflow, using timeLastRun from Game Results.json instead of the viewer’s browser refresh time, with local-time conversion and 12-hour formatting.

VERSION 0.3.1 CHANGES
=====================
- Last Refresh now reflects the newest timeLastRun stored in Game Results.json.
- timeLastRun is written by the Start Day and Loop for Games model workflows.
- Pressing the Dashboard Refresh button no longer changes Last Refresh unless
  the underlying prediction JSON was actually updated.
- The stored America/New_York model-run time is converted into the viewer's
  local time zone.
- Last Refresh uses 12-hour AM/PM formatting.
- All Version 0.3.0 player-prediction features remain unchanged.

Version 0.3.2: Model-Driven Selectable Betting Picks

Adds selectable model picks to each current NHL matchup while limiting every choice to predictions the program actually generated: the predicted team’s moneyline and only players the model expects to record a point, with selected picks summarized in the Betting view and no arbitrary sportsbook lines.

VERSION 0.3.2 FEATURES
======================
- Adds a Model Picks section to each current-game card.
- The only team selection offered is the team the model predicts to win, as a
  Moneyline pick.
- The only player selections offered are players present in homeScorers or
  awayScorers, meaning the model expects them to record a point.
- Players who merely appear in allHomePoints/allAwayPoints are not selectable
  unless they also cross the model's expected-point threshold.
- Selected model picks are summarized in the Betting view.
- Selections can be toggled on/off and are stored locally for the current day.
- No opposing team, arbitrary player, spread, total, or sportsbook-generated
  line is offered unless the prediction program itself generates it.
- This feature tracks model selections only; it does not place wagers or connect
  to a sportsbook.

Version 0.3.3: Betting Accuracy Breakdowns

Adds three Betting-page accuracy breakdowns—Moneyline Accuracy, Player Pick Accuracy, and Overall Accuracy—calculated from the model’s historical bettingLines and matching correctBettingLines results, while preserving Selected Model Picks and the detailed betting history.

VERSION 0.3.3 FEATURES
======================
- Adds Moneyline Accuracy to the Betting page.
- Adds Player Pick Accuracy for model-generated +1 Point selections.
- Adds Overall Accuracy across all scored model betting picks.
- Moneyline uses the first bettingLines entry for each game and its matching
  first correctBettingLines result.
- Player Pick Accuracy uses all bettingLines entries after the moneyline and
  their matching correctBettingLines results.
- Historical records without scored betting results are excluded from the
  accuracy denominators.
- Handles both single-value and array-shaped correctBettingLines records.
- Preserves Selected Model Picks and the detailed historical betting table.

Version 0.3.4: Last Model Run Time Formatting

Updates each Today game card’s Last Model Run display to use the same localized 12-hour AM/PM format as game start times, while keeping the underlying model-run timestamp sourced from Game Results.json.

VERSION 0.3.4 CHANGES
=====================
- Last Model Run now displays in 12-hour AM/PM format.
- The stored America/New_York time is converted into the viewer's local time
  zone before display.
- Uses the same time-formatting behavior as the game Start field.
- The timestamp source remains timeLastRun from Game Results.json.
- Version 0.3.3 Betting Accuracy Breakdowns remain unchanged.

Version 0.3.5: Prediction Label Cleanup

Simplifies current-game prediction labels by showing only player names in Expected Point Scorers and keeping Model Picks concise for both moneylines and player point selections, while leaving the detailed Player Predictions section unchanged.

VERSION 0.3.5 CHANGES
=====================
- Expected Point Scorers now displays only each player's name.
- Removes team/model-value/percentage text from the compact scorer chips.
- Model Picks now uses concise labels such as "FLA Moneyline" and
  "Sam Reinhart: FLA 1+ Point".
- Normalizes raw expected-scorer strings before Model Picks uses them, so player pick labels contain only the player name plus "1+ Point".
- Removes extra team tags, explanatory text, and percentages from Model Picks.
- Player Model Picks use the "Player: Team ABV" format before the 1+ Point pick type.
- Player Predictions remains unchanged and continues to show the detailed model
  value and point percentage for every player.
- No prediction logic, thresholds, or betting accuracy calculations changed.

Version 0.3.6: Today-First Navigation

Reorders NHL Analytics navigation to Today, Overview, Games, Betting, and Roster Simulation, and makes Today the default landing view when no specific section is requested.

VERSION 0.3.6 CHANGES
=====================
- Reorders the primary tabs to Today, Overview, Games, Betting, and Roster
  Simulation.
- Today is now the default view when NHL Analytics opens without a section hash.
- Existing section hashes still open their requested views.
- Admin-only Model Diagnostics remains available after the regular navigation
  tabs for administrators.
- No prediction, betting, roster simulation, or model-calculation logic changed.

Version 0.3.7: Season & Personal Performance Views

Adds dynamic season filtering to Overview and Games, saves each user’s selected NHL model picks to their account, limits regular-user Overview stats to their own selections, and lets administrators switch between full model results and their personal pick performance.

VERSION 0.3.7 FEATURES
======================
- Adds a Season selector to both Overview and Games.
- Season choices are generated dynamically from dates stored in All Results.json.
- Uses NHL-style July-to-June season boundaries, so historical dates are grouped
  into labels such as 2025–26 and 2026–27.
- Defaults to the current season when that season exists in the stored history.
- Includes an Everything option to combine all stored seasons.
- The Overview selector recalculates accuracy metrics, prediction days, recent
  windows, the accuracy chart, and latest completed games for the selected season.
- The Games selector filters the historical game list while preserving team,
  search, and date filters.
- Changing the season on either page keeps the other page on the same selection.
- Selected Model Picks are now stored per signed-in user in Supabase so personal
  performance history follows the account across days and devices.
- Regular users see only My Picks performance on Overview.
- Administrators can switch Overview between All Model Results and My Picks.
- The My Picks view calculates accuracy only from selections the signed-in user
  actually chose and shows pending picks separately from scored picks.

Version 0.3.8: Goal-Scaled Expected Difference

Converts the Today page’s Expected Difference from the model’s raw score into an estimated goal margin by dividing by the prediction model’s 0.6 goalValue, while leaving the underlying model output unchanged.

VERSION 0.3.8 CHANGES
=====================
- Today now displays Expected Difference as an estimated goal margin.
- Converts the raw expected-difference model value by dividing by goalValue 0.6.
- Displays the result to two decimal places with a "goals" label.
- The underlying NHL-Predictions output and raw outcome string are unchanged.
- Existing season selectors, personal/admin Overview modes, Model Picks, and
  Player Predictions remain unchanged.

Version 0.3.9: Model vs User Analytics Separation

Finalizes the NHL Analytics split so Overview is entirely model-generated performance for the selected season, while Betting is entirely the signed-in user’s selected-pick performance and history; administrator access and Model Diagnostics remain unchanged.

VERSION 0.3.9 CHANGES
=====================
- Overview is now exclusively model-generated analytics.
- Overview top cards show the model's Moneyline Accuracy, Player Pick Accuracy,
  and Overall Accuracy for the selected season.
- Overview top cards also include Last 7 Days and Last 30 Days for the model's
  scored picks within the selected season.
- Overview's graph shows model-pick accuracy over time for the selected season.
- Overview Recent Windows now uses all scored model betting picks rather than
  the signed-in user's selections.
- Overview Tracked Betting Predictions follows the existing season selector.
- Betting is now exclusively based on the signed-in user's selected picks.
- Betting shows personal Overall Accuracy, Picks, Scored Picks, Last 7 Days,
  and Last 30 Days.
- My Pick Accuracy Over Time, personal Recent Windows, and Latest Selected Picks
  are all shown on Betting.
- The obsolete Overview All Model Results / My Picks selector was removed.
- Admin-only Model Diagnostics and administrator permissions are unchanged.
- Existing Goal-Scaled Expected Difference, Games filters, Roster Simulation,
  model calculations, and prediction data sources are unchanged.

Version 0.3.10: Expected Shots & Overtime Prediction Detail

Adds each player’s expected shots to the expandable player-prediction tables using the third value already supplied by the NHL model, and preserves overtime-win predictions in the Today display without creating separate shot or overtime betting selections.

VERSION 0.3.10 CHANGES
======================
- Expandable player-prediction rows now include Expected Shots.
- Expected Shots is read directly from the third value in each allHomePoints /
  allAwayPoints player array: [Model Value, Point %, Expected Shots].
- Expected Shots is display-only in this release.
- No shot-based selectable picks, bet tracking, result tracking, or shot
  accuracy calculations were added.
- Today predictions now preserve the model's OTW signal by displaying
  "Overtime Win" beside the expected winner.
- OTW remains informational only; the selectable team pick stays the same
  Moneyline pick for the predicted winner.
- Existing Overview = model analytics and Betting = user-selected analytics
  separation remains unchanged.

Version 0.3.11: Recent Window Card Cleanup

Removes the redundant Last 7 Days and Last 30 Days metric cards from both Overview and Betting, keeping Recent Windows as the single place for rolling-period performance while preserving the model-versus-user analytics split.

VERSION 0.3.11 CHANGES
======================
- Removed Last 7 Days and Last 30 Days cards from Overview.
- Overview keeps Moneyline Accuracy, Player Pick Accuracy, and Overall Accuracy.
- Model Recent Windows remains the single rolling-period summary on Overview.
- Removed Last 7 Days and Last 30 Days cards from Betting.
- Betting keeps Overall Accuracy, Picks, and Scored Picks.
- User Recent Windows remains the single rolling-period summary on Betting.
- Expected Shots, overtime-win display, model-vs-user analytics separation,
  and all existing tracking behavior remain unchanged.

Version 0.3.12: Grouped Betting History Drilldown

Groups Overview’s Tracked Betting Predictions by day, adds daily model-pick accuracy summaries, and lets each game expand to show every model-selected bet with its Won, Lost, or Pending result while preserving the existing season filter.

VERSION 0.3.12 CHANGES
======================
- Tracked Betting Predictions on Overview is grouped by prediction day.
- Each day shows the model's correct / total scored picks and accuracy.
- Expanding a day shows every stored game from that date.
- Each game shows its own correct / total scored picks and accuracy.
- Expanding a game shows every model-generated betting selection individually.
- Individual picks are labeled Won, Lost, or Pending from correctBettingLines.
- The existing Overview season selector continues to control which days appear.
- Overview remains model-only; Betting remains based only on the signed-in
  user's selected picks.
- Expected Shots, overtime-win detail, Recent Windows, and all existing model
  calculations remain unchanged.

Version 0.3.13: Expandable Game History

Reworks the Games page into expandable per-game history cards, keeping the existing season, search, team, date, and load-more controls while revealing each game’s stored prediction details and model betting results on demand.

VERSION 0.3.13 CHANGES
======================
- Games is no longer a flat historical table.
- Each stored matchup is shown as its own expandable game row/card.
- Collapsed games show date, matchup, predicted winner, and scored model-pick
  accuracy summary.
- Expanding a game shows prediction confidence, overtime-win detail when
  present, expected goal difference, goalies, expected point scorers, and the
  game’s model betting picks with Won / Lost / Pending results.
- Games is intentionally not grouped by day.
- Existing Season, search, Team, From, To, Clear, and Load More behavior is
  preserved.
- Overview’s Day → Game → Pick drilldown from 0.3.12 remains unchanged.
- Betting remains user-selected analytics.

Version 0.3.14: Daily Accuracy Charts

Adds separate Accuracy by Day graphs to Overview and Betting while preserving Accuracy Over Time as a cumulative trend, with each daily point showing the percentage of scored bets that were correct on that calendar day using a fixed 0–100% scale.

VERSION 0.3.14 CHANGES
======================
- Overview keeps Model Pick Accuracy Over Time as a cumulative accuracy trend.
- Overview adds Model Accuracy by Day for each calendar day's standalone model
  betting accuracy.
- Betting keeps My Pick Accuracy Over Time as a cumulative accuracy trend.
- Betting adds My Accuracy by Day for each calendar day's standalone accuracy
  across the signed-in user's scored selected picks.
- Daily and cumulative accuracy charts use a fixed 0–100% Y-axis with percentage
  labels and date-based X-axis ticks.
- The Overview season selector continues to control both model charts.
- Betting charts continue to use the signed-in user's full selected-pick history.
- Recent Windows, grouped betting history, expandable Games, Expected Shots,
  overtime-win display, and existing bet tracking remain unchanged.

Version 0.3.15: Reliability, Accessibility & Model Calibration

Revalidates data instead of re-downloading the 3.7 MB history file, sizes charts to their container (readable on phones), adds tab/ARIA/keyboard accessibility, and adds an admin Moneyline Calibration panel (hit rate vs claimed confidence, Brier score, log loss).

VERSION 0.3.15 CHANGES
======================
- Data fetches use cache:"no-cache" (ETag revalidation) instead of ?t= + no-store.
- Charts are drawn at container width and redrawn on resize and tab switch.
- Charts have aria-label summaries; tabs use tablist/tab/tabpanel roles with arrow-key navigation.
- Status message is an aria-live region; visible focus outlines added.
- Model Diagnostics adds Moneyline Calibration.

Version 0.4.0: Visual Redesign

Makes a full visual design pass on how predictions and results are presented, while keeping the existing vanilla HTML/JS stack, data sources, and betting, overview, and simulation behavior.

VERSION 0.4.0 CHANGES
=====================
- Today's game cards use official NHL team logos and each team's colors.
- Each team row shows the nickname, a Home tag, the confirmed goalie (or that
  the goalie is not confirmed), and a large win-chance percentage.
- A two-color win bar and a confidence label (Toss-up, Lean, Solid, Strong)
  replace the old single "Prediction: TEAM · 54.6%" line.
- Cards show a projected score, expected margin, start time, and Upcoming or
  Started status, plus the top three point chances per team with bars.
- A day heading and compact stat pills replace the five metric cards.
- A stale-data banner appears when Game Results.json carries a gameDate that
  is not today (written by NHL-Predictions). Older files without that field
  behave as before.
- The full player-prediction tables use team-colored headers and point-chance
  bars; opening a table now stays open after you select a model pick.
- The page follows the device light or dark color scheme.
- Game history rows include team logos and won, lost, or split result chips.
- Existing Overview, Betting, Roster Simulation, and Main-Admin Model
  Diagnostics calculations are unchanged.

PURPOSE
=======
NHL Analytics is the Dashboard visualization and analysis layer for the existing
RogersDylan1027/NHL-Predictions project.

The NHL-Predictions repository remains responsible for generating predictions.
This Dashboard project reads the finished JSON outputs and does not duplicate or
recalculate the prediction model.

DATA SOURCES
============
Historical source:
- /All Results.json
- Canonical historical dataset.
- Each stored day contains a date and a games array.
- Used for completed-game analytics, line accuracy, MSE, Log Loss, team
  summaries, and betting analytics.

Current-day source:
- /Game Results.json
- Used for today's/current prediction cards.
- Shows matchup, predicted outcome, starting goalies, expected point scorers,
  betting lines, start time, and the model's most recent run time.

Not used:
- /All Results2.json
- This was a troubleshooting copy and is intentionally not used by NHL
  Analytics 0.1.0.

VERSION 0.1.0 FEATURES
======================
Overview
- Overall correct-line accuracy.
- Total bets/prediction lines tracked.
- Number of historical prediction days.
- Seven-day and 30-day accuracy windows based on the most recent stored date.
- Daily accuracy trend chart.
- Recent completed-game table.

Today
- Current games from Game Results.json.
- Predicted winner and parsed win percentage when available.
- Starting goalies.
- Expected point scorers.
- Betting selections.
- Start time and timeLastRun.
- Expected difference from the model outcome string, displayed as an estimated goal margin using raw difference / 0.6.

Games
- Historical game table.
- Search across teams, goalies, outcome text, scorers, and betting lines.
- Team filter.
- Start-date and end-date filters.
- Incremental rendering for larger history files.

Model
- Average Mean Squared Error.
- Average Log Loss.
- Overall line accuracy.
- Daily MSE and Log Loss trend chart.
- Team-level MSE, Log Loss, games, and line-accuracy summaries.

Betting
- Games containing betting data.
- Recorded betting selections.
- Sum of correctBettingLines.
- Parsed betting-pick accuracy where a pick count can be derived.
- Historical betting table.

DATA NORMALIZATION
==================
Historical NHL data has changed over time. Version 0.1.0 is intentionally
defensive about schema differences:
- homeScorers and awayScorers can be arrays, strings, or empty objects.
- homeGoalie and awayGoalie can be strings or empty objects.
- MSE, Log Loss, bettingLines, and correctBettingLines may be missing from older
  games.
- Missing optional fields are displayed as unavailable instead of causing the
  page to fail.

AUTHENTICATION
==============
- Uses the shared Dashboard authentication guard.
- Project id: nhl-analytics.
- Existing Dashboard visibility/admin rules remain authoritative.
- No NHL-specific Supabase tables are introduced in version 0.1.0.

DASHBOARD INTEGRATION
=====================
Project id: nhl-analytics
Project name: NHL Analytics
Folder: NHL-Analytics
Icon: 🏒

Dashboard/projects.json already contained this project before the 0.1.0 build,
so the project registry did not require a change.

FILES
=====
- index.html — NHL Analytics 0.1.0 interface and responsive styling.
- nhl-analytics.js — JSON loading, normalization, filtering, analytics, charts,
  tables, and current-day rendering.
- README.txt — project architecture, data-source notes, feature list, and
  changelog.

PRIVACY / TERMS CHECK
=====================
Documents/privacy.html and Documents/tos.html do not require a change for this
release. NHL Analytics 0.1.0 reads existing public JSON model outputs and adds no
new user-data collection or NHL-specific database storage.

FUTURE ROADMAP
==============
- Additional player-specific analytics using allHomePoints/allAwayPoints.
- More detailed prediction-type accuracy when historical output exposes a
  reliable per-line type/result structure.
- Season selector when multiple complete seasons are stored.
- Deeper team matchup comparisons.
- Additional visualizations and export options.
- Database-backed analytics only if the JSON history becomes too large for
  practical browser-side analysis.


Dashboard label clarification · 2026-09-18
- The Overview metric previously labeled "Games Analyzed" now displays "Bets".
- Its value is the sum of totalLines across historical results, so it represents
  the number of tracked prediction lines rather than the number of games.


VERSION 0.2.0 FEATURES
======================
Roster Simulation
- Adds a new Roster Simulation tab for all approved NHL Analytics users.
- Embeds the existing deployed NHL Game Simulator directly in NHL Analytics.
- Users remain inside the Dashboard while using the Shiny app.
- Uses responsive iframe sizing for desktop, iPhone, PWA, and app-shell use.
- Shows an in-page loading state while the Shiny session starts.

Admin Model Diagnostics
- Renames the former Model view to Model Diagnostics.
- Restricts the Model Diagnostics navigation tab and view to administrators.
- Uses the Dashboard's existing authenticated Main Admin state, with the existing
  is_admin RPC as a compatibility fallback; in Dashboard 0.10.12 that RPC grants
  privileged access to Main Admin only.
- Regular users do not render the MSE, Log Loss, or team model-error panels.
- Direct navigation to #model falls back to Overview for non-Main-Admin users.

Regular-user navigation
Overview | Today | Games | Betting | Roster Simulation

Main Admin navigation
Overview | Today | Games | Betting | Roster Simulation | Model Diagnostics

Version 0.4.1: Toss-up And Expected Margin Fix

Makes the prediction card agree with the model's pick. A game the model tags "(OTW)", or whose favourite is under 52.5%, is labeled Toss-up, and the Expected margin is read from the same projected score shown beside it, so it can no longer be negative for the picked team.

VERSION 0.4.1 CHANGES
=====================
- Toss-up: a favourite under 52.5% (TOSS_UP_WIN_PCT, the same cut the model uses for its "(OTW)" tag in
  NHL-Predictions) or any game carrying the "(OTW)" tag. The card says "Toss-up · may go to OT"; the Games
  history says "Toss-up, may go to OT" instead of "Overtime Win". The tag no longer claims an overtime win.
- New label "Slight edge" for favourites from 52.5% to 55% (these were all "Toss-up" in 0.4.0).
- Expected margin = the picked team's projected goals minus the other team's, never below 0. The old
  value divided the printed "Expected difference" by 0.6, but the model prints goals with 0.32 and could
  print a negative number for a picked team (MTL v FLA, 2026-12-05: -0.18 goals at 50.01%). The old
  value is only a fallback for a row with no projected score.
- A stored line that is the old "The A v B game is expected to go into overtime..." sentence no longer
  shows that sentence as the winner; it shows "No forecast" with the overtime flag.
- Works with the old and the new Game Results.json (the line format did not change). No Overview, Betting or
  simulation changes.

Version 0.4.2: Games History Expected Margin Fix

Fixes a crash that prevented NHL Analytics from initializing ("Can't find variable: GOAL_VALUE", seen on iPhone Safari). The Games history Expected Difference now uses the same expectedMargin helper as the Today cards.

VERSION 0.4.2 CHANGES
=====================
- Games history Expected Difference uses expectedMargin(): the picked team's projected goals minus the other team's, never below 0. Rows with no projected score still fall back to the printed "Expected difference" divided by LEGACY_GOAL_VALUE (0.6).
- Removes the leftover GOAL_VALUE identifier from 0.4.1, which was undefined and aborted renderAll() on load (renderAll renders the Games list during initialize).
- No model, Overview, Betting, or simulation changes.

Version 0.5.0: Live vs Replay Overview

Rebuilds Overview around one question at a time: pick a record (Live record or Current model replay), a season (or All
seasons) and a month, and every number on the page (moneyline accuracy and record, Brier, log loss, toss-ups, calibration
buckets, month-by-month table, player-point record) is computed from that one selection. Moneyline and player picks are
kept apart; the old mixed "Overall Accuracy" is gone.

VERSION 0.5.0 CHANGES
=====================
- Live record: re-scored from the raw rows of All Results.json (not its stored summary). Pick and win % as published;
  the result is the official final score from the replay box-score files, matched within a day because a few runs were
  filed under the next date. Games with no official result are
  shown as "without an official result" and left out of the rates. Player picks are the expected scorers each row listed
  next to the moneyline (published until March 2026; newer rows carry the moneyline only).
- Current model (replay): the current NHL-Predictions main model re-run walk-forward over every regular-season game
  since 2013-14 (coefficients refit each season on earlier seasons only, every input from games before that date,
  current rules: pick from win %, toss-up under 52.5%, clipping, +1 point pick at a 66.8% chance). Known limits are
  listed on the page.
- Data: data/replay/index.json plus one season-YYYYYYYY.json per season (about 75 KB each), loaded only when a season
  needs it. Generated by replay/refresh_replay.sh in NHL-Predictions; rerun it and commit data/replay to refresh.
- Month filter and a clickable month-by-month table (December 2026 shows on its own).
- Charts: cumulative moneyline accuracy for the whole selection (by month for All seasons).
- Overview's season selector is now separate from Games history's.

Version 0.5.1: Pick Results Restored, September Games Counted

Brings back the pick-by-pick results that 0.5.0 hid (0.4.x showed "Tracked Betting Predictions" on Overview: day, game,
each pick, Correct or Incorrect), now on every record, season and month.

VERSION 0.5.1 CHANGES
=====================
- Pick Results list on Overview (under the charts): one row per game with the date, matchup, final score (OT or SO
  noted), the pick with its win %, a Toss-up or OTW tag, and a Hit or Miss mark. Filter by Hits, Misses, Toss-ups, games
  where the live pick differs from the current model, or games with player picks; newest or oldest first; 40 rows at a time.
- Live record: each game also shows the current model's pick beside the live pick (same pick or different pick, with
  its own hit or miss), so the two are easy to compare.
- Current model (replay): the list covers every game back to 2013-14. Replay files now carry every +1 point pick with the
  player's name, chance and result; live rows show the expected scorers each row listed (per-player results where stored,
  otherwise "x of y listed scorers got a point").
- The 2026-27 regular season started Tuesday, September 29, 2026 (official schedule, gameType 2), not in October. Games
  from September 29 onward are regular season and are counted. They were missing from the replay because the replay
  skipped every team's first game of a season (it had no earlier game in that season to take a lineup from), and from the
  live record because the live games were scored against the replay's box-score list. A team's first game now takes its
  lineup from its last game of the previous season, and live games are scored against official finals from
  api-web.nhle.com (data/results/). September 2026 now appears in the month picker. No game count is assumed (the
  season is 84 games per team).
- Preseason (gameType 1) games are listed as "Preseason, not scored" and never counted in any rate.
- Data: data/results/index.json and season-YYYYYYYY.json (official finals for the live seasons) are new; data/replay grew
  to about 100 KB per season for the per-game player picks. Both are loaded only for the selected seasons.

Version 0.5.2: No Tied Finals or Projected Scores

OT and shootout games no longer display as ties. Official NHL finals already include the deciding goal
(api-web.nhle.com); the replay's box scores omitted the shootout goal, so a 5-5 shootout is now shown as 5-6 SO
for the winner. Projected scores that would display as a tie (including 3.0-3.0 OTW) give the picked team one
extra goal (4.0-3.0 OTW). The 0.525 OTW / toss-up rule is unchanged.

VERSION 0.5.2 CHANGES
=====================
- Final scores: Pick Results, Games history and every other final-score display use official or corrected replay
  totals. A score is never shown as a tie. Shootouts are marked SO (not OT); overtime is marked OT. Hit/Miss still
  follows the true winner.
- 1,406 shootout finals in the replay (every season 2013-14 through 2026-27) were stored as ties and now award the
  extra goal to the winner. 2,336 overtime games already had the deciding goal and were left alone. Live official
  results already had the right scores; the list now labels them SO when they went to a shootout.
- Projected scores: matchupOutcome() in NHL-Predictions (a separate PR) writes no ties in new Game Results.json /
  All Results.json rows. The dashboard applies the same rule to already-published rows, including Today, Games
  history and the expected margin.

Version 0.5.3: Projected Ties Get +0.01

A projected score that would display as a tie is no longer given a full extra goal. The picked team
gets +0.01 instead (3.00–3.00 OTW becomes 3.01–3.00), shown to two decimals so it is not a tie on
screen. Official final scores stay whole numbers: the shootout winner still gets +1.

VERSION 0.5.3 CHANGES
=====================
- matchupOutcome() in NHL-Predictions (a separate PR) writes +0.01 for a two-decimal projected tie in
  new Game Results.json / All Results.json rows. The 0.525 OTW / toss-up rule is unchanged.
- The dashboard applies the same rule to already-published rows (Today, Games history, expected margin),
  including averaging scores that contradict the pick, and displays projected scores to two decimals.
  Official finals and shootout scoring are unchanged.

Version 0.5.4: Neutral Sites, First Games, Postseason Model

The current-model replay now matches the postseason-ready model in NHL-Predictions (PR #37). The replay files under
data/replay/ were regenerated; nothing else on the dashboard changes.

VERSION 0.5.4 CHANGES
=====================
- No home ice at neutral-site games: every game the NHL schedule API flags neutralSite (the 2020 bubble, regular-season
  Global Series and outdoor games). Neutral games also stay out of the coefficient refits.
- A team's first game of the season (and first playoff game) uses its top 12 forwards and 6 defencemen by ice time over its
  last 5 games, so opening night no longer uses last season's final lineup.
- Per season file: generated, coefficients, limits, games, pointDays and playerPicks change. The median change in a game's home
  win % is 0.04 to 0.09 points; 6 to 17 games per season move by more than one point (opening games and neutral games mostly);
  2 to 10 picks per season flip; no games added or dropped. Regular-season Brier moves from 0.23699 to 0.23696.
- The replay still covers the regular season only (playoff games are evaluated in the playoff analysis, not shown here).

Version 0.6.0: Playoff Odds By Date

New "Playoff Odds" tab. Pick a season (2013-14 on) and any date in it: every team's chance of making the
playoffs and of winning its division, its points so far and its projected points (10th-90th percentile range),
and for finished seasons whether it actually made it. A team chart shows its odds across the season, and an
accuracy panel scores the odds at Nov 1, Dec 1, Jan 1, Feb 1, the trade deadline, Mar 1 and Apr 1 (Brier, log
loss, right side of 50%) against three baselines, with a calibration table and the biggest misses.

VERSION 0.6.0 CHANGES
=====================
- Data: data/playoff-odds/index.json (formats, caveats, evaluation) and one season-YYYYYYYY.json per season,
  lazy-loaded. Written by replay/playoff_odds.py in NHL-Predictions (walk-forward: standings before the date,
  10,000 simulations of the remaining schedule with the current model's win % and every input frozen on that
  date; nothing after the date is used).
- New file playoff-odds.js (cache-bust ?v=0.6.0). nhl-analytics.js only exports its team-logo helpers and
  announces tab changes.
- Caveats: head-to-head and goal-differential tiebreakers are not simulated (ties split at random); overtime and
  shootout rates are the previous season's league rates; 2019-20 counts the 24-team return-to-play field;
  2020-21 is the 56-game four-division season (top 4 per division).

Version 0.6.1: Playoff Standings, Strength of Schedule, and History Says

The Playoff Odds tab now leads with a conference wild-card standings view (automatic
division berths, then WC1 and WC2, a cut line, then the teams chasing). Division and
league views are a toggle. Each row has the record, points, points %, pace, regulation
wins, the gap to the cut line, games in hand, remaining strength of schedule, the
model's P(playoffs) and a walk-forward "History says" probability, plus clinch (x/y/z/p)
and elimination (e) markers. On a phone the key columns are team, points, gap, Model %
and History %; the rest is behind "Show more columns". 2019-20 and 2020-21 use the
formats those seasons actually used.

VERSION 0.6.1 CHANGES
=====================
- Standings are built from games before the chosen date (same walk-forward rule as the odds).
- Remaining SOS is the average points % of remaining opponents, using their records before
  that date; rank 1 is the hardest remaining schedule. Pace is the current points % over a
  full season.
- History says is a logistic regression of who made the playoffs, fit only on earlier seasons
  of the same playoff format (points %, gap to the cut line, games remaining, remaining SOS,
  goal differential per game). 2013-14 has no earlier wild-card season, and 2019-20 / 2020-21
  are not mixed with the other years. A "teams in a similar spot" line uses those earlier seasons.
- The accuracy panel compares History says with the model and the baselines on the seasons
  where History says has a forecast.
- Data: season files gain wins, regulation wins, remaining games, SOS and History says; plus
  history-cases.json for the similar-spot line. Written by replay/enrich_standings.py after
  playoff_odds.py. No MoneyPuck (or other third-party odds) data is included.

Version 0.6.2: Overview Always Uses The Current Model

Removes the Live record / Current model (replay) switch from Overview. The tab always shows the
current NHL-Predictions model re-run walk-forward over every regular-season game, for the selected
season and month. Pick Results on Overview uses that same current-model record. Season and month
pickers stay. Live All Results.json files are unchanged; other tabs are unchanged.

VERSION 0.6.2 CHANGES
=====================
- Overview no longer has a record switch, Live labels, or live-mode copy. Every Overview stat,
  chart, calibration table, month/season table, method note, and Pick Results row comes from the
  current-model replay.
- Season and month selectors still filter the page.
- Official final scores on Games / Pick Results (from data/results/) and the rest of the dashboard
  (Today, Games, Playoff Odds, Betting, Roster, Model Diagnostics) are unchanged.

Version 0.6.3: Adjustable +1 Point Pick Cut-off

The Overview "+1 Point Picks" card used a hard-coded 66.8% chance cut. The default is now 68%, and each
visitor can save their own cut-off (60% to 90%, one decimal) in a box above the card.

VERSION 0.6.3 CHANGES
=====================
- Default cut-off 68%. Chosen by sweeping the cut from 50% to 90% over every replayed player-game
  (2013-14 to 2026-12-05, 554,358 skater games, base rate of a 1+ point game 34.3%). Accuracy rises with
  every step up and picks fall, so hits, net hits and hits above base all peak at the lowest cut; the choice
  is the knee of accuracy vs volume, the peak of (accuracy - 50%) x ln(picks). That peak is 67.8%; a day-level
  bootstrap puts the median optimum at 68.0% (middle half 67.8% to 69.5%), so the round 68% is used.
  At 68%: 2,336 of 3,010 picks hit (77.6%) vs 3,014 of 3,964 at 67% and 3,898 of 5,211 at 66%.
  Re-run with replay/sweep_pick_cut.py in NHL-Predictions.
- Save stores the value in this browser (localStorage key nhlAnalytics.plusOnePointCutoff). It stays until a
  different value is saved or Reset to default is pressed. Out-of-range or non-numeric input is refused with a
  message and nothing is saved. Typing alone changes nothing until Save (or Enter).
- The card, its "chance >= X%" caption, the "+1 point picks" column of the Season by Season / Month by Month
  table, the "How These Numbers Are Made" note, and the +1 Point pick chips in Pick Results all follow the
  active value. Player Brier, log loss, calibration and player games do not depend on it.
- Data: each data/replay/season-*.json gains pointBins (per game day, flat [chance x1000, games, hits] triples
  for chances of 60% and up), pointFloor, and playerPicks now lists every skater at 60% and up instead of 66.8%
  and up. A cut is "chance rounded to 0.1% is at least X". The stored pointDays picks/hits (66.8%) are kept as
  the fallback for a file without pointBins. Written by replay/replay.py; replay/refresh_replay.sh output
  matches the previous files for every field except these.
- The live model's own cut (pointPickChanceMin 0.668 in Set Up.R) and everything outside the Overview tab are
  unchanged. No MoneyPuck data.

Version 0.6.4: Target Accuracy For +1 Point Picks

The Overview box above the "+1 Point Picks" card now asks for a target accuracy, not a raw chance
cut-off. The dashboard inverts that target against the all-seasons current-model replay and uses
the resulting cut-off for every +1 point stat.

VERSION 0.6.4 CHANGES
=====================
- You enter the accuracy you want on 1+ point picks (one decimal). The cut-off is the lowest chance,
  at or above the 60% floor, with at least 50 historical picks whose all-seasons accuracy meets or
  exceeds that target. The 50-pick floor keeps a tiny sample at the very top of the curve (a 2-pick
  100% blip) from counting as reachable. A later 0.1-point dip in the curve is ignored: the first
  cut that already meets the target is used, so the default stays at the 0.6.3 knee.
- Default target 77.6%, which is the historical accuracy at the 68% cut (2,336 of 3,010, 77.61%)
  rounded to one decimal. The inversion maps 77.6% back to a 68.0% cut-off, about 0.18 picks per
  game (3,010 picks over 16,442 regular-season games, 2013-14 to 2026-12-05). A 77.5% target would
  map to 67.8%, so 77.6% is the clean value that restores 68%.
- Reachable targets run from 68.2% (the 60% floor's historical accuracy, 19,807 picks, 1.20 per
  game) to 91.7% (76.9% cut-off, 72 picks, 0.00 per game). Values outside that range, or non-numeric
  input, are refused with a message and nothing is saved. Typing alone changes nothing until Save
  (or Enter). Reset to default restores 77.6%.
- The note under the box shows the resulting cut-off, the historical accuracy actually achieved at
  that cut, and estimated picks per game (picks at the cut divided by the 16,442 team games in the
  replay), plus the total pick count. Those estimates always use the all-seasons replay, even when
  the page is filtered to one season or month; the cards and tables still follow the filter.
- Save stores the target accuracy (localStorage key nhlAnalytics.plusOnePointTargetAccuracy). A
  raw cut-off saved under the 0.6.3 key (nhlAnalytics.plusOnePointCutoff) is ignored, not treated
  as a target, and is cleared on Save or Reset.
- The card, its "chance >= X%" caption, the "+1 point picks" column of the Season by Season /
  Month by Month table, the "How These Numbers Are Made" note, and the +1 Point pick chips in Pick
  Results all follow the derived cut-off.
- Data: data/replay/index.json gains games, pointFloor, and pointCuts (cumulative picks and hits
  at every 0.1% cut from 60% up) so the inversion does not have to reread every season file.
  Written by replay/replay.py. Season files are unchanged. The live model's own cut
  (pointPickChanceMin 0.668 in Set Up.R) and everything outside the Overview tab are unchanged.
  No MoneyPuck data.

Version 0.6.5: Season Pick Estimates And Range Fix

The target-accuracy note now also estimates +1 point picks for the full current regular season and
for the games still left. This release also fixes a live bug where a signed-in phone could show
"Enter a target from 0% to 0%" and refuse a value such as 77.

VERSION 0.6.5 CHANGES
=====================
- Expected picks for the full season = historical picks per game x regular-season games on the
  current season's schedule. Expected picks remaining = the same rate x regular-season games not
  yet played. Both are rounded to a whole number and shown next to picks per game, along with the
  game counts and how many +1 point picks have already hit that cut-off this season.
- Game counts come from the latest date in data/playoff-odds/season-YYYYYYYY.json (the same
  schedule the Playoff Odds tab uses). Each team's games played and remaining are team-games, so
  they are divided by 2. The latest date is a morning snapshot: that day's games are still in
  remaining, not played. In-progress and later games count as remaining. Preseason and playoffs
  are not included. As of 2026-12-06 that is 1,344 games in 2026-27 (84 per team, not 82) with
  869 left and 475 played. These numbers update when the playoff-odds files are refreshed.
- At the default 77.6% target (68% cut-off, 0.18 picks per game): about 246 picks over the full
  2026-27 season and 159 over the 869 games left (120 of 154 so far this season).
- Fixes the 0% to 0% target range on a signed-in phone. The dashboard service worker is cache-first
  for every GET under /Projects/Dashboard/, including data/replay/index.json. fetch({cache:"no-cache"})
  does not bypass it, so a device that opened the app before 0.6.4 could still be served a cached
  index without pointCuts and season files without pointBins. The page then built a 0-0 range and
  set the number input's max to 0, which is why 77 was refused. Replay, official, and playoff-odds
  JSON fetches now append ?v= so they miss the stale cache. A table with no usable cuts is treated
  as not ready: the box shows that data is still loading instead of a 0-0 range, and it never sets
  the input min/max to 0. The range is computed after the data loads.
- The live model's own cut (pointPickChanceMin 0.668 in Set Up.R) and everything outside the
  Overview tab are unchanged. No MoneyPuck data.

Version 0.6.6: Accuracy And Cut-Off Conversion Table

The Overview +1 point box now converts a target accuracy to a cut-off, and the other way, from a
precomputed table shipped in data/replay/index.json. The curve is monotonically smoothed so the
inverse is unique, and an expandable table under the box lets you read either value off the other.

VERSION 0.6.6 CHANGES
=====================
- data/replay/index.json now includes accuracyCuts: a 0.1-point grid from 60% up to the last
  cut-off with at least 50 historical picks, with raw cumulative accuracy, smoothed accuracy,
  picks, and picks per game. The table is built by replay/accuracy_cutoff_table.py in
  NHL-Predictions (also hooked into replay.py).
- Smoothing is weighted isotonic regression (pool-adjacent-violators, weights = pick counts)
  plus a tiny strictly increasing tilt so the inverse is unique. Conversion both ways uses
  linear interpolation on the smoothed curve, then the applied cut-off is rounded to 0.1%.
- The dashboard uses the shipped table (and can rebuild the same smooth from pointCuts if the
  new field is missing). The reachable target range is the smoothed endpoints (about 68.2% to
  89.9%), not a raw blip at the top of the curve.
- The default target stays 77.6%. After smoothing it still maps to 67.975%, which rounds to the
  68.0% cut-off (smoothed accuracy at 68% is 77.608%).
- An expandable "Accuracy ↔ cutoff conversion table" under the box lists every 0.5 points of
  cut-off (plus the active setting if it is off that grid): target accuracy, cut-off, picks per
  game, and expected full-season and remaining picks. The active row is highlighted. A small
  chart shows smoothed versus raw accuracy against the cut-off.
- Replay JSON still loads with ?v=VERSION so a cached older index cannot drop the table.


Version 0.6.7: Fresh Overview Scores
- Refresh now reloads the replay index and season data; replay JSON is network-first with an offline cache fallback.
- This does not alter the prediction model, live Game History, or the Pi scheduler.

Version 0.6.10: Playoff Odds On Today's Date

The Playoff Odds tab now opens on today's date and always reads the newest odds file.

VERSION 0.6.10 CHANGES
======================
- data/playoff-odds/index.json carries "next" for the season in progress: the next day with games. Standings and
  odds do not change on days without games, so the tab can show today's date up to that day. When results are
  missing for a day that had games, the tab stops at that day, as before.
- Refresh now reloads the Playoff Odds files too, and an app left open overnight reloads them on the first look
  of a new day.
- The dashboard service worker was cache-first for data/playoff-odds, so a phone that had opened the tab kept
  showing the copy from its previous visit. These files are now network-first with the saved copy as the offline
  fallback, like the replay files since 0.6.7. History-cases.json is included.
- Odds for 2026-27 run through the games of 2026-12-22 (dates 2026-12-07 to 2026-12-23 added). Every date already
  published keeps its exact numbers. The Overview's games-left counts read the same file.
- The prediction model, the live picks and the Pi scheduler are unchanged. 0.6.9 is reserved by an open draft.

Version 0.6.11: Blackout Days By Name

On a break in the NHL schedule the page names it instead of using the generic wording.

VERSION 0.6.11 CHANGES
======================
- New data/blackouts.json: every named break since 2013-14 (name, start, end). This season's come from Blackouts.json
  in NHL-Predictions, past seasons from replay/past_blackouts.json there, with sources. It is built by
  replay/build_blackouts.py, which leaves out any day that has a game.
- Today: "Christmas: no NHL games today. Games are back Saturday, December 26." in place of "Not today's predictions".
- Games: when the date filter falls inside one break, the empty message names it.
- Playoff Odds: the line under the date names the break. The standings and odds are the same numbers.
- "Regular Season Over" is shown by name only: playoff games can still be on.
- Game days, off days without a name, and a missing blackouts.json all keep the earlier wording.

Version 0.7.0: Future Games

A Future tab for the games still to come: pick a game day and see each matchup played out by the model, teams and players.

VERSION 0.7.0 CHANGES
=====================
- New Future tab (#future), next to Today, with the same date controls as Playoff Odds. Only days with games left can be picked.
- Each game: win chance, projected score, overtime chance, back-to-backs, and every expected skater's chance of 1+ point.
- Play Out This Night rolls each game once, weighted by its win chance. It changes nothing that is saved.
- Each game names what it assumes: the team's last lineup, and its goalies weighted by their last 10 starts. Later injuries,
  trades and goalie changes are not known.
- Breaks are named as on the other tabs, and the current day points to Today.
- New future-games.js and data/future/games.json. The file holds results only and is built by replay/future_games.py in
  NHL-Predictions. The service worker reads it from the network first, like the replay and playoff odds.
- How far ahead to trust the numbers is not measured yet, and the tab says so.
- Player shots are left out.
- Today, Games, Overview, Playoff Odds and the other tabs are unchanged.

Version 0.7.2: How Far Ahead To Trust Future Games

The Future tab shows how well picks made that far ahead did in past seasons.

VERSION 0.7.2 CHANGES
=====================
- Under the picked date: how often picks made about that far ahead were right, next to the same games on game morning. It changes with the date.
- How Far Ahead Can You Trust This? lists the tested distances (about 15, 31, 61 and 91 days), how many listed skaters played,
  and how the 1+ point chances held up.
- The figures come from a test on 2013-14 to 2025-26 with only what was known at the time. They are written in the page and don't change daily.
- No forecast, data file or other tab changes. 0.7.1 is kept for the Player Comparison tab.

Version 0.7.3: Player Comparison

Search published NHL player and prospect comparisons from a new Player Comparison tab.

VERSION 0.7.3 CHANGES
======================
- New Player Comparison tab between Betting and Roster Simulation. It searches nhl_player_comparisons by name for
  signed-in NHL Analytics users (the same Supabase rules as before) and shows a player's own seasons, the most similar
  players, blends, and the expected next season. Prospect rows work even with no NHL games.
- Search: the light name list (no comparison data) is read once per visit, 1,000 rows at a time, and filtered on each
  keystroke. From the first letter every match can be picked from a scrollable list with the count. First or last
  names that start with the typed text come first, then names containing it, then team or league matches.
- While no comparisons are published, the tab says so and the search box stays off.
- Display only: the prediction model, Roster Simulation, the Pi scheduler and the database are unchanged.
- Brought onto 0.7.2 from the December 10 draft (PR 26). 0.6.9 and then 0.7.1 were held for it, but both ended up below the live version, so it ships as 0.7.3.

Version 0.8.0: Draft

Each real NHL draft beside the program's own order for the same class, and what the players became.

VERSION 0.8.0 CHANGES
=====================
- New Draft tab (#draft) after Player Comparison. Pick any draft from 2005 to 2026, or the 2027 projection.
- Two columns, on a phone too: the real picks and the program's order. Each player shows the real pick and team, the
  program's spot, the gap between them, and NHL games so far. Green with a check means 100 NHL games within five seasons.
- It opens on the players the program has stats on. A box above the list says how many picks are missing and why (leagues
  without stats, goalies, older players, too few games), and one tap shows every pick with its reason.
- Each class from 2005 to 2021 is scored on the first 32 from each side. Later classes say it is too early.
- It says which classes are a blind test (2005-09, 2016-21) and that every past order was rebuilt in December 2026.
- 2027 warns about small samples and is not locked.
- New draft.js and data/draft (index.json plus one file per year, about 25 KB each, loaded only when picked). The files hold
  results only and are built by draft/build_draft_page.py in NHL-Predictions. The service worker reads them from the
  network first, like the replay and playoff odds.
- 0.7.4 is held for Roster Simulation (PR 3). No other tab, forecast or database change.

Version 0.8.1: Draft games fixed

NHL games on the Draft tab were missing for players who made their debut this season.

VERSION 0.8.1 CHANGES
=====================
- 36 drafted players who debuted in 2026-27 showed "No NHL games", Gavin McKenna (28 games) among them. They now show their games.
- 18 players picked a year or more after their first draft said "Undrafted" in the program's column. They now say when they went.
- No order, score or class count changed. Data and version only.

Version 0.8.2: Redraft column

A third column on the Draft tab: each class in order of what its players did in the NHL.

VERSION 0.8.2 CHANGES
=====================
- New Redraft column beside NHL draft and Program. It is hindsight, and says so: career NHL points through the data date, with
  defensemen's points raised because forwards score more. Each player shows where he really went, points and games.
- Any league counts, so players the program couldn't rank, like Jack Eichel, are in it. Undrafted players join the class of their
  first eligible year. Classes from 2022 on say "so far".
- Goalies have their own list under the table, by NHL wins.
- Phone wording is shorter so three columns fit at 320 px and up.
- NHL games added for 7 drafted players whose names or numbers didn't link, TJ Galiardi and Frederik Andersen among them.

Version 0.9.0: Prospects

One ranking of drafted and undrafted skaters.

VERSION 0.9.0 CHANGES
=====================
- New Prospects tab (#prospects) after Draft: 2,540 skaters by their chance of playing 100 NHL games in the next five seasons.
- Two orders to switch between: stats with draft status (the tested one) and stats only.
- Filters for drafted, undrafted and not eligible yet, position and league, and a name search that also finds drafted skaters who
  aren't ranked, with the reason.
- A warning says chances near the top run high, with the past figures. A panel shows how the list did against draft order.
- It lists who can't be ranked: most college and European players, goalies, players under 5 games or with no birth date.
- New prospects.js and data/prospects/index.json (about 165 KB, loaded when the tab opens). Results only, chances in whole
  percents, built by draft/build_prospects_page.py in NHL-Predictions.
- Draft tab: five forfeited picks (2009, 2011, 2020, 2021, 2026) showed as a player called "nan Forfeited". They now say
  "Forfeited pick". No order or score changed; 2021's first 32 picks now count one skater fewer.
- No other tab, forecast or database change.

Version 0.9.1: Goalies and old stats

Goalies join the Draft and Prospects tabs, and players rated on earlier seasons get a tag.

VERSION 0.9.1 CHANGES
=====================
- Draft tab, Program column: goalies from the junior leagues are ranked with the skaters from 2012 on. A goalie goes beside skaters
  with about the same chance of making it. A goalie's bar is 50 NHL games in seven seasons. Likely better, not proven. Classes 2005 to
  2011 show goalies in their own list. No skater moved past another, and each class's skater score is unchanged.
- 2012 to 2019 also show the score with goalies in both lists.
- Draft tab, Redraft column: goalies are in it, placed by wins among goalies of nearby classes. The separate wins list is gone.
- Prospects tab: 232 goalies join, with shots and save percentage, their own bar (50 NHL games in five seasons) and a position filter.
  The page says which parts are proven and which are likely.
- Prospects tab: past skaters who were entered twice in the data are joined, and Sam Lipkin now reads as drafted. 25 skaters' chances
  changed, all by one point.
- A tag, "Old stats: 2025-26" or "Old stats: 2022-24", marks a player whose newest season isn't the current one, with a button to
  hide them on Prospects. Nobody has old stats today, so neither shows.
- No other tab, forecast or database change.

Version 0.9.2: Prospects by team and draft year

Two new menus on the Prospects tab.

VERSION 0.9.2 CHANGES
=====================
- New team menu on Prospects, 32 teams by full name. It goes by the team that drafted each player and works with the drafted, position,
  league, name and old stats filters. Each player keeps his rank and also shows his place within the team.
- Arizona's picks count under Utah. A traded player stays under the team that drafted him, and the page says so.
- Undrafted players have no team, so they're left out when a team is picked. The page says that too.
- With a team picked, its picks since 2021 that can't be ranked are listed with the reason, newest first.
- New draft year menu. A year shows everyone eligible by that draft: drafted, passed over, and first eligible that year or before. It opens
  on the latest draft, 2026. Skaters and goalies follow the same rule.
- Later years come from the data: a year needs 100 rated players first eligible then, and can be at most two drafts ahead, the furthest
  past seasons can check. Today that gives 2027 and 2028.
- A player's rank is now his place among players eligible by the chosen draft. The team, position and league menus don't change it.
- Searching a name also finds players from a later draft and says which year to pick.
- No data file, chance, order between players, other tab, forecast or database changed.

Version 0.9.3: European and college picks on the Draft tab

European and college picks show their own stats, and goalies are easier to spot.

VERSION 0.9.3 CHANGES
=====================
- Draft tab, NHL draft column: 711 skaters picked in 2005 to 2026 show their own stats from the season before the draft, 584 from
  European leagues and 127 from college. They're in the list without pressing the button that shows every pick, with a "Europe" or
  "College" tag and "no rank".
- They have no program rank. The data only has Europeans a team picked, and how much a college point is worth isn't settled, so
  ranking them wouldn't be fair. The program's order, the redraft and every score are unchanged: teams 14.2, program 11.3.
- A pick needs 10 games in one league. Picks without that keep "No stats for this league". Goalies have no line.
- Sources: the NHL's player pages, already used by Player Comparison (235 picks), and Wikipedia as saved on December 24, 2026 (476
  picks, CC BY-SA 4.0). The page credits both and says that many college tables cite Elite Prospects.
- Goalies carry a "Goalie" tag in every column, and a line says how many are in the program's first 32.
- No other tab, forecast or database change.

Version 0.9.4: College skaters on Prospects

333 college skaters join the Prospects list.

VERSION 0.9.4 CHANGES
=====================
- Prospects tab: 333 skaters whose newest stats are from college last season, 36 drafted and 297 not. Each has an old stats tag, and the
  "Hide old stats" button takes them off the list. Another 367 whose newest stats are two seasons old stay out: too few past players can
  test them.
- Likely, not proven, and the page says so. The test most like this list used stats one season old: 11.3 were expected to play 100 NHL
  games and 18 did, so most college chances likely read low.
- No college chance goes above 80%, because the test has too little data at the top. Three players show "80%+", which means 80% or more,
  and keep their order.
- Nobody else's chance changed, and no two of the others swapped order. Places move down where a college skater comes in ahead.
- New College choice in the league menu. 36 college picks leave the not-ranked lists.
- College stats are from Wikipedia as saved on December 24, 2026 (CC BY-SA 4.0), credited on the page, which says that nearly all of
  those tables cite Elite Prospects.
- No other tab, forecast or database change.

Version 0.9.7: One player list on Player Comparison and Prospects

Player Comparison and Prospects hold the same people, everyone who played college included.

VERSION 0.9.7 CHANGES
=====================
- Player Comparison: 11,485 people, up from 4,244. 6,217 of them played college. 6,451 have a comparison, 1,136 of those on college stats.
- A player who wasn't on the list before is compared on stats from last season or this one. Last season's get an "Old stats" tag that says so. Everyone's college
  seasons are listed on his page.
- College stats from 2024-25, one season older, show his own stats and "Expected to become", and nothing else. Older college stats show his own stats alone.
  Nothing has tested older junior, AHL, ECHL or European stats, so those have no comparison either.
- Each part of a college comparison says how far to trust it. "If he jumped to the NHL now": the order is proven (.653 against .468 for an average player of the
  same age, position and league), the numbers aren't (17% high for players who started in the AHL or ECHL, 22% low for those who went straight to the NHL).
  Similar players: not proven. "Expected to become": likely, better than the average player in 10 of 10 seasons, on 98 players who reached 50 or more later NHL
  games, so it describes players who made it.
- No chance of making the NHL is shown for them here, and no look-alike prospects: read as a chance, those said twice too many. Prospects has its own chance.
- Someone who can't be compared fairly can still be found. He has his own stats and the reason: goalies, no stats, old stats, no birth date, too few
  games, or a league whose stats can't be read as NHL stats yet.
- Prospects: everyone who isn't ranked is in a "Not ranked" list below the ranking, with his own stats and the reason. Search and every
  menu work on both. NHL players are marked and stay outside the order, because the ranking is a chance of making the NHL.
- No rank, chance or existing comparison changed.
- Both tabs read the same table, so they can't drift apart. New players join both in the weekly update.
- The Draft tab stays a history of draft classes, Future stays each team's lineup, and Roster Simulation keeps NHL rosters and drafted
  prospects.
- College stats are from Wikipedia as saved on December 24, 2026 (CC BY-SA 4.0), credited on both pages, which say that nearly all of
  those tables cite Elite Prospects.
- Until the new table is published, both tabs work as in 0.9.4.
- Versions 0.9.5 and 0.9.6 are other changes that wait for approval. No database change.

Version 0.9.8: 1,023 more players in the Prospects ranking

Players on last season's stats, drafted and undrafted, three Europeans and two more college picks join the ranking.

VERSION 0.9.8 CHANGES
=====================
- Prospects tab: 992 players whose newest stats are from last season, like Caleb Malhotra and Carson Carels: 110 drafted, 859 passed over and 23 not eligible
  yet. Each has an old stats tag. Likely, not proven: with such players in past lists the top 200 held 1,141 who made the NHL, against 1,126 without them. None
  shows more than "90%+".
- For players passed over in the draft the order is likely and the chance isn't proven: 27.6 said, 14 made it. Each says that chances like his read about twice too high.
- Many of the 992 have probably moved to US college, which Canadian juniors couldn't do before 2025-26, so past players are a weaker guide for them.
- 20 drafted AHL players who were left out because their birth date was missing. 13 ages are estimated from the draft year and say "about".
- Chase Reid, Ethan Belchetz, Tommy Bleyl, Jack Hextall, Mason West and Brady Peddle are rated on this season's college stats at Michigan State, the one team we have.
- Alexander Command, Gleb Pugachyov and Stanislav Svozil are ranked on their European stats. A point in each league counts for what it's worth in the NHL,
  learned from everyone who changed leagues. The order is likely: among Europeans who reached the NHL it scored .717, against .592 for raw points and .739 for
  the leagues already ranked (.5 is a coin flip, 1 is perfect). The chance could be half or double, so the page shows "Est." and no number.
- Ilia Morozov and Adam Valentini, 2026 college picks, join the college skaters. Their team pages weren't saved, so they were missed before.
- Last season's AHL stats aren't used: their chances read high in the test. Players in the NHL with no other stats this season stay outside the order.
- The 3,105 already ranked keep their chance and their order among themselves, but many places move down, because new players come in ahead: Brady Martin goes
  from 4th to 11th.
- Player Comparison: 11,782 people, up from 11,485 in 0.9.7. The other 297 are last season's BCHL players, who join with their ranks. They have no
  comparison, because we can't yet tell what BCHL stats are worth in the NHL.
- No other tab, forecast or database change.

Version 0.9.9: Fairer junior chances on Prospects

Junior players' chances come down a little, because past ones added up too high.

VERSION 0.9.9 CHANGES
=====================
- Prospects tab: junior skaters come down by up to 5 points, ECHL skaters to almost zero and AHL skaters by half a point or less. Goalies,
  college skaters, Europeans and the "Stats only" list stay as they were. No junior passes another because of it.
- This season's stats, proven on 2016-17 to 2021-22: more accurate chances in 6 of 6 seasons. The order is no better, and the page says so.
- Juniors on last season's stats, likely but not proven: theirs added up to 68.6 and 52 made it, and now that would be 62.0. More accurate in 5 of 5
  seasons, by very little in one, and in 1 of the 4 seasons before those. A little less accurate for the few not eligible for a draft yet.
- Players passed over in the draft and on last season's stats: their chances now read about 1.5 times too high in testing, not twice.
- "How well it has done" has the new numbers for each list.
- Draft tab: five players with a wrong birth date in the junior data are linked to their own NHL games: Tyson Jost, Jamie Benn, Curtis
  McKenzie, Domenick Fensore and Casey Bailey. Cameron Hughes leaves the 2014 class, because his first draft was 2015.
- Jost was 27th in the program's 2016 order and made it, so the program's average goes from 11.3 to 11.4. Teams stay at 14.2.
- No other tab, forecast or database change.

Version 0.9.11: One NHL chance per player

Player Comparison shows the same NHL chance as Prospects, in place of an older one of its own.

VERSION 0.9.11 CHANGES
======================
- The two tabs could show very different chances for one player: Braeden Cootes was 91% on Prospects and 18% on Player Comparison. The old
  one didn't use draft status, and in his case it used last season's junior stats.
- Now both show the Prospects chance. On 12,543 past players, 2016-17 to 2021-22, it was more accurate in 6 of 6 seasons (error .0400 against
  .0462, lower is better). Where the two were 30 or more points apart, Prospects was closer.
- It still reads high at the top, and a player given 50% or more says so.
- Ranked goalies and ranked players with no comparison show their chance too.
- Players who aren't ranked show the reason, the same one as on Prospects, and no number.
- NHL players keep "Before his NHL career" as it was: a look back at what an older method said then, not a chance now.
- The chance comes from one place, the ranking file, so any later correction shows on both tabs by itself.
- No rank, chance on Prospects or comparison changed. No other tab, forecast or database change.
- 0.9.10 is the Roster Simulation update, which waits for approval.

Version 0.9.12: Estimated places for Europe on the Draft tab

Picks from Europe's men's leagues get an estimated place in the program's column, with the range it could be.

VERSION 0.9.12 CHANGES
======================
- 187 picks from 2006 to 2026 get an estimate: 80 a place in the program's column, like Ivar Stenberg 2nd (1st to 7th) in 2026, and 107
  a range only, because past the 32nd place a single number would look surer than it is.
- They're marked as estimates and have a switch. "Program order only" shows the column as it was.
- The program's order, everyone's number in it and every score against NHL teams are unchanged. No estimate counts in a score.
- Each place comes from the player's own stats, adjusted for how hard each league is to score in, using only seasons that had ended by that draft.
- Likely, not proven. In the 2005 to 2021 drafts, 62 of these players landed in the first 32 and 43 made it (69%), against 16 of the 62 juniors
  they came in ahead of (26%). Our data is missing many Europeans who never made it; allowing for that, it's about 60%.
- College players get no place: only 22 past ones could be tested. 42 college picks show a rough guess beside the actual pick instead,
  marked not proven, like Gavin McKenna 1st (1st to 4th). It's never in the program's column, the order or a score. Europeans in junior leagues get none either: the test put them too high.
- No other tab, forecast or database change. 0.9.10 is the Roster Simulation update, which waits for approval.

Version 0.9.13: More Europeans on the Draft tab

Europeans who had no stats here, like Viggo Bjorck, now show their own, and those from men's leagues get an estimated place or range.

VERSION 0.9.13 CHANGES
======================
- 27 more picks from Europe's men's leagues get an estimate: 6 a place, like Bjorck 4th (1st to 14th) in 2026, and 21 a range only. That makes
  214 in all, 86 with a place and 128 with a range.
- 93 European picks show their own draft-year stats, from Wikipedia as saved on December 25, 2026 (CC BY-SA 4.0). No line is guessed.
- No estimate that was already here changed its place. 176 of those 187 ranges got a little wider: 5 places in the typical case,
  and 9 at most for players with a place. That's because the new players also teach how wide a range should be. Alberts Smits, 27th in 2026, goes from 8th to 66th to 7th to 67th.
- Likely, not proven, as before. The whole test was rerun with the new players: in the 2005 to 2021 drafts, 65 players from men's leagues landed
  in the first 32 and 43 made it (66%), against 16 of the 65 juniors they came in ahead of (25%). Allowing for missing players, it's about 60%.
- The new players alone are too few to tell. 56 past ones could be checked, 23 from men's leagues and 33 from junior leagues, and none made it.
  At most about one was expected, because the Europeans who made it were nearly all in our data already.
- Europeans in junior leagues still get no place: the rerun again put them too high.
- The program's order, the redraft, goalies, the college guesses and every score against NHL teams are unchanged. No other tab, forecast or
  database change.

Version 0.9.14: College players counted once

College players who reached the NHL were in our data twice, which put the estimated places a little off. They now count once.

VERSION 0.9.14 CHANGES
======================
- What was wrong: the data behind the estimates listed college twice, once by team and once for the players who reached the NHL. A player in both
  looked like he had changed leagues, so what a point is worth in each league came out a little off, by about 1% in the typical case.
- Europe on the Draft tab: 34 of the 86 estimated places move up, by 1 to 4, like Alberts Smits, 27th to 25th in 2026. 177 of the 214 estimates
  change in a place or a range. Ivar Stenberg stays 2nd and Viggo Bjorck 4th. Nobody gains or loses an estimate.
- Still likely, not proven. The whole test was rerun: in the 2005 to 2021 drafts, 67 players from men's leagues landed in the first 32 and 43 made
  it (64%), against 18 of the 67 juniors they came in ahead of (27%). Allowing for missing players, it's about 58%. Europeans in junior leagues
  still get no place.
- College rough guesses: 10 of the 22 shown as one place move down, by 1 to 7, like Tage Thompson, 24th to 31st in 2016. Ilia Morozov, 29th in 2026,
  now shows only a range. Gavin McKenna stays 1st. The ranges were worked out again, and 32 of the 42 guesses change.
- Prospects: Gleb Pugachyov goes from 167th to 161st, and the six players he passes go down one. Stanislav Svozil goes from 209th to 210th, behind
  Emil Hemming. Alexander Command keeps his place. All three still show "Est." and no number, and nobody else's chance changes.
- The program's order, the redraft, goalies, juniors and every score against NHL teams are unchanged. No forecast or database change.

Version 0.9.15: College rough guesses in the program's column

Gavin McKenna and 20 other college picks now show in the program's column on the Draft tab, tagged "Rough guess".

VERSION 0.9.15 CHANGES
======================
- The 21 college picks whose rough guess is one place sit in the program's column, the way Europe's estimates do: just before the skater who
  has that place. McKenna is first in 2026. Each has a "Rough guess" tag, his range and "not proven". On the same place, Europe's estimate
  goes first, and two college picks go in the order they were drafted.
- College picks where only a range is fair stay out of the column and are listed above the table. Three of them have no stats on the page
  (William Horcoff, Landon Nycz and Lincoln Kuehne), so their ranges weren't shown before.
- The switch above the table has three choices: with Europe and college, with Europe only, or the program's order only. It opens with both.
- Why they aren't proven: the stricter count found 28 past college players to check, and a fair test needs 30. The page said 22 before.
- Everyone the program ranks keeps his number and order. The data files, every score, the redraft, goalies, Prospects and the other tabs are
  unchanged.

Version 0.9.16: College and Europe in the 2027 projection

Five players from college and Europe's men's leagues now sit in the 2027 projection on the Draft tab, each with a range.

VERSION 0.9.16 CHANGES
======================
- Landon DuPont, Milan Sundström and Petr Tomek share 1st, Bosse Meijer is 4th and Jonah Neuenschwander is 5th. Sammy Nelson has only a range,
  16th to 102nd. They have no program number, and nobody the program ranks moves.
- When players share a place, the one whose own stats rate higher goes first.
- Europe's places are tagged "Estimate" and "likely, not proven". The method was tested on 10 past drafts using part of each season. Of the
  Europeans it put in the first 10, about 6 in 10 were still there on their full season, and about 9 in 10 were in the first 32.
- College is tagged "Rough guess" and "not proven", because only 18 past college players could be checked.
- Three buttons show the list with Europe and college, with Europe only, or in the program's order only. It opens with both.
- Their stats were read by hand from NHL.com articles, and each has the date and a link. They sit in data/draft/2027-extra.json, a file of their
  own. They'll be replaced with full-season totals after the season. Without that file the page shows the program's order alone.
- Names come from a scout's list, so others are missing. High school isn't in it.
- The other drafts, every score, the redraft, goalies, Prospects and the other tabs are unchanged. No forecast or database change.

Version 0.9.17: Teams ranked in every draft

The Draft tab has a Teams view: every team's draft-day rank beside its redraft rank, for each draft since 2005.

VERSION 0.9.17 CHANGES
======================
- Two buttons under the draft year switch between Players and Teams. It opens on Players, which is unchanged.
- Teams are ranked by everyone they drafted, even players traded later. Extra picks count in full, and stars count for more.
- A defenseman's scoring counts for less than a forward's, because it did less to decide past games. Good defense adds credit, from 2008-09 on.
  That part uses data from MoneyPuck.com, credited on the page. Its data is free for non-commercial use only.
- The Redraft on Players is unchanged. It gives defensemen's points extra, so a team's best player can differ between the two views.
- Each rank has a range, and the page says what it means. Each draft has a label: settled (2005 to 2019), likely to hold (2020 and 2021),
  early (2022 and 2023), or too early to judge (2024 and 2025, where only draft day has a rank). 2026 has draft day only.
- Draft day has predicted about as well as pick position alone, so it isn't proven better. Drafts before 2012 are built with hindsight.
- One list puts the 2005 to 2019 drafts together. Only its ends are clearly apart. Vegas has too few drafts to judge, and Seattle isn't in it.
- The ranks sit in data/draft/teams.json, a new file. The other draft files, every score and the other tabs are unchanged.
- Fixed a note that said college picks joined the program's column in 0.9.16. It was 0.9.15.

Version 0.9.18: Player overalls

A new Overalls tab rates every NHL player who has played this season from 0 to 99.

VERSION 0.9.18 CHANGES
======================
- 917 players: 551 forwards, 282 defensemen and 84 goalies, highest first. Search by name, or filter by position and team.
- 80 is the middle NHL regular at his position. 90 beats about 95% of them, and 70 beats about 5%.
- 211 players have a "Few games" tag, because there isn't much NHL play behind their number yet. One button hides them.
- Linked to the shared player list by NHL id. Tap a player to open him in Player Comparison, and his entry there shows the same overall, with
  the date and credit. All 917 are on the list. Everyone else shows no overall, because it needs NHL games.
- It's a snapshot of games through December 22, 2026, and doesn't update by itself. The date is on the page.
- The defense part uses data from MoneyPuck.com, credited on the page. Its data is free for non-commercial use only.
- Known limits, stated on the page: players beside stars can read high, and goalies are the shakiest.
- The list sits in data/overalls/index.json, a file of its own, with NHL ids, names, teams, positions, ratings and
  the tag only.
- The picks, win chances, Prospects chances, draft orders and the comparisons themselves are unchanged. No forecast or database change.

Version 0.9.19: Trade Builder

A new Trade Builder tab compares what two teams would send each other.

VERSION 0.9.19 CHANGES
======================
- Pick two teams, then add players, prospects and 2027 to 2029 picks to each side. It shows what each side is worth, a likely range, and how
  often each team would come out ahead. Between 40 and 60 times in 100 counts as about even.
- Only accounts with access to NHL Analytics can use it, the same rule as Player Comparison. The values and the sums stay on the server, and
  this repository holds none of them. The page asks for the list and for each trade, and gets back whole numbers.
- A contracts switch, off until it's pressed. Cap hits and seasons are typed in, because there's no contract data here. The salary caps for
  2027-28 and 2028-29 are projected and can be changed.
- Up to 12 on each side. The trade being built is remembered on the device, without its values.
- What the page can't see: who owns a pick, protections, signing bonuses, retained salary and no-trade clauses. It says so.
- New draftees are marked likely, not proven, and goalies uncertain.
- It's a snapshot of games through the date on the page, and doesn't update by itself.
- Defense uses data from MoneyPuck.com, credited on the page. Its data is free for non-commercial use only.
- Needs the Trade Builder's database change first. Until then the tab says the trade values aren't switched on yet, and nothing else is affected.
- The picks, win chances, comparisons, overalls and draft orders are unchanged.

Version 0.9.20: Redraft counts defensemen the new way

The Redraft column on the Draft tab now uses the same count as the team draft rankings.

VERSION 0.9.20 CHANGES
======================
- A defenseman's points used to count extra. Now his scoring counts for less than a forward's, good defense adds credit from 2008-09 on, and
  star seasons count for more. Goalies still go in by wins.
- In a test on past NHL games it did better than the old order in 11 of 13 seasons. Nearly all of that comes from how defensemen are counted.
- Fewer defensemen are near the top: 25 of the 220 top 10 spots from 2005 to 2026, down from 60.
- The points and games shown are still NHL totals. They aren't the order, and the page says so.
- Corrected names and games: pick 68 of 2005 is Evan Brophey, not Jeremy Williams. Niclas Bergfors, Vladimir Mihalik, Ray Macias and
  Oskar Osala were each listed twice and are now one player each. Andre Petersson's one NHL game counts for Ottawa's 2008 draft. Pascal
  Pelletier and Darren Haydar are out, because they were too old for the classes they were in.
- Oskar Osala was already 72nd in the program's column for 2006, but as undrafted. He now shows as Washington's pick 97, which moves some
  "higher" and "later" notes in that draft by one spot. No program order or class score changes.
- Defense uses data from MoneyPuck.com, credited on the page. Its data is free for non-commercial use only.
- Team ranks, Prospects, picks, win chances, overalls and trade values are unchanged.

Version 0.9.21: Corrected player history on the Draft tab

The player history behind the Draft tab had some players mixed up and some wrong birth dates. Both are corrected. The way players are counted hasn't changed.

VERSION 0.9.21 CHANGES
======================
- Birth dates now match the NHL's. An undrafted player joins the class of his first eligible year, so seven change class in the Redraft column:
  Eric Robinson and Ryan Lomberg are now in 2013, Buddy Robinson 2010, David Wolf 2007, Vojtech Mozik and Mike Vecchione 2011,
  and Mitch Reinke 2014. Brayden Irwin is new, in 2005.
- The players around them move by a place or two. Two move further, both in 2005: Mikko Lehtonen up nine and Vladimir Mihalik down five.
- Bobby Ryan and Carey Price swap 10th and 11th in 2005.
- Teams: Columbus is now 14th and Chicago 15th in the 2005 redraft. Four pairs of neighbors swap on draft day: Chicago and the Islanders,
  and Boston and the Rangers in 2012, Anaheim and Detroit in 2014, Florida and Montreal in 2017. No team's combined 2005 to 2019 rank changes.
- Some of the small ranges beside team ranks move, mostly by one place.
- This is a data correction. It doesn't predict past games better than before.
- No class score, program order, pick or win chance changes. Overalls and trade values stay as they are until their next update.

Version 0.9.22: Redraft ranks goalies by stopping shots

In the Redraft column, goalies now go in by how well they stopped shots over their careers. Before, it was wins, which also depend on the team in front of them.

VERSION 0.9.22 CHANGES
======================
- 230 of the 237 goalies move, half of them by 13 places or fewer. In 2005, Carey Price goes from 11th to 3rd and Jonathan Quick from 6th
  to 16th. In 2012, Connor Hellebuyck goes from 3rd to 1st and Joonas Korpisalo from 22nd to 52nd.
- In a test on 13 past NHL seasons, each using only the seasons before it, it explained game results better than wins in 9 of them.
- Skaters keep their order. They move only where a goalie goes in above or below them.
- The page still shows each goalie's wins, and says that they don't set the order.
- It doesn't know how hard each shot was. How goalies are lined up with skaters hasn't changed and hasn't been tested.
- Team ranks, class scores, the program's order, Prospects, picks, win chances, overalls and trade values are unchanged.

Version 0.9.23: Redraft: 28 missing goalie seasons added

The Redraft column was missing 28 goalie seasons, 855 games in all, because the NHL's stats list was cut off at 100 goalies in three seasons: 2021-22, 2022-23 and 2024-25. They are in now.

VERSION 0.9.23 CHANGES
======================
- 22 goalies show more NHL games, and most of them more wins. 111 of the 237 goalies change place, half of them by 3 places or fewer.
- In 2017, Jake Oettinger goes from 5th to 1st and Jeremy Swayman from 1st to 5th. In 2014, Igor Shesterkin goes from 16th to 13th and
  Thatcher Demko from 41st to 23rd.
- The added seasons match the public box scores on games, shots and wins.
- Skaters keep their order. They move only where a goalie goes in above or below them, by 2 places at most.
- The same goalies' games are corrected in the pick list and the program's list. No place moves there.
- Team ranks, class scores, the program's order, Prospects, picks, win chances, overalls and trade values are unchanged.

Version 0.9.24: Team draft rankings count goalies by stopping shots

The Teams rankings on the Draft tab now count goalies by how well they stopped shots, the same measure the Redraft uses. Before, it was games played. They also get the 28 goalie seasons that were missing from 2021-22, 2022-23 and 2024-25.

VERSION 0.9.24 CHANGES
======================
- 153 of the 676 team ranks in the redraft move, usually by one place and never by more than 10. 70 draft-day ranks move, by 4 places at most.
- For 2005 to 2019 together, Vegas, Edmonton and St. Louis stay the top three. Toronto goes from 11th to 7th, Los Angeles from 4th to 6th,
  Boston from 16th to 14th and Nashville from 17th to 22nd.
- The missing seasons alone move 39 team ranks, by 3 places at most. The rest comes from the new measure.
- In a test on past NHL seasons, the goalie measure explained game results better than games played in 11 of 13. The team order itself
  has no test of its own.
- In a weak draft, a goalie with only a game or two can show as a team's best player.
- Picks, players who reached the NHL, the player lists, class scores, Prospects, win chances, overalls and trade values are unchanged.

Version 0.9.25: Goalies in the Trade Builder

Goalie prospects join the Trade Builder, and NHL goalies get new values that count their age.

VERSION 0.9.25 CHANGES
======================
- 55 drafted goalies in the AHL, ECHL, Canadian juniors, USHL and BCHL can be added to a trade. Drafted goalies in college and Europe
  can't, because we have no goalie stats for those leagues.
- All 84 NHL goalies have new values. Before, a goalie's age didn't count. In general, younger goalies go up and older ones go down.
- Checked on past seasons, the new values came closer to what goalies turned out to be worth, for NHL goalies and for prospects, in
  every season tested.
- Goalies are still hard to call. Every goalie has an "Uncertain" tag, prospects included, and the very best ones still read about a
  fifth too high.
- The values stay on the server and load separately from this page. Skaters, skater prospects and picks keep their values.
- No pick, win chance, rank or other tab changes.

Version 0.9.26: Goalies in Player Comparison

313 goalies have a comparison page. Before, every goalie showed only his own stats.

VERSION 0.9.26 CHANGES
======================
- 84 NHL goalies: this season beside the NHL average, games and save percentage expected next season, games over the next five, and the ten most
  similar goalies with how many games each went on to play. Games come with a likely range.
- Three NHL goalies are also ranked on Prospects. They show that chance and no five-season games, so nobody has two answers to one question.
- 229 goalies in the AHL, ECHL, OHL, WHL, QMJHL, USHL and BCHL: this season beside their league's average, their chance of 50 NHL games, and the
  ten goalies who looked most like them at their age, with what came next. The chance is the one on Prospects, read from the same file.
- Every page also lists the goalie's own seasons.
- Games are the part to trust. In testing, the games expected beat a goalie's recent games in 15 of 15 past seasons. Save percentage is close to the
  NHL average for nearly everyone, because past seasons say little about the next one. The page says so.
- It's a snapshot, NHL games through December 22 and other leagues through December 1, 2026. The date is on every page. The weekly update keeps the
  goalies but doesn't change their numbers.
- 619 college goalies say "No goalie stats for college yet". The others without a comparison say why.
- Skaters, Prospects, overalls, drafts, picks and win chances are unchanged.
- Needs the next player table. Until it's published, goalies show their own stats as before.

Version 0.9.27: Trade finder in the Trade Builder

Pick one player and see what every other team could offer for him. Before, you had to think of each trade yourself.

VERSION 0.9.27 CHANGES
======================
- New choice at the top of the Trade Builder: "Build a trade" (as before) or "Find trades for a player".
- Pick a team and a player, then say whether he leaves this summer or stays. Covers the 608 NHL players worth 30 or more.
- Three kinds of offers: the usual price in past trades, even on our values, and with a piece added by his own team.
- Sort by most like past trades, closest to even, most back, or team. Filter by team, by number of pieces, and by help now or later.
- Tap an offer to open both sides in the builder and change anything. A player who leaves counts for this season only, and a tap undoes that.
- The page says it above every list: the offers don't check cap space, trade clauses or picks that have already been traded.
- The order is not a chance that a trade happens. Prices for players who leave are likely right, not proven, and offers with a piece added have
  not been tested against past trades.
- The offers and their order stay on the server, for signed-in people with access to NHL Analytics, and load separately from this page.
- Past trades come from Wikipedia's yearly "NHL transactions" lists (CC BY-SA 4.0).
- Trades you build yourself give the same numbers as before. No pick, win chance, rank or other tab changes.

Version 0.9.28: Who comes out ahead, on every offer card

Each offer in the trade finder shows how often each side comes out ahead. Before, you had to open the offer to see it.

VERSION 0.9.28 CHANGES
======================
- Every card shows both teams' numbers and the same bar as the builder. It is the number the builder shows when you open the offer.
- It is how often each side ends up with more on our values, not the chance that the trade happens. The page says so above the list.
- If you change the trade in the builder, the builder's number moves and the card's stays.
- The tag names the team it is about: "Helps Tampa now" or "Helps Tampa later", for whichever team the picked player is on. So does the filter.
  Now means at least a tenth of what that team gets back comes this season, as before.
- "Even on our values" explains why a side can match on worth and still be behind when the player leaves this summer.
- The numbers load separately from this page. Until they're in, cards look as before.
- Offers, their order, the trade values and every other tab are unchanged.

Version 0.9.33: An easier Trade Builder

Choosing teams, players and picks takes fewer taps, and the percent bars are in the teams' own colors.

VERSION 0.9.33 CHANGES
======================
- Every team list on the Trade Builder goes by letter code, ANA to WSH, as on Games, Playoff Odds and Overalls.
- On an iPhone, a menu could open again right after a pick. The page was making the menu again and putting the keyboard focus back on it.
  The menus now stay in place, and the page never puts focus on one.
- In the builder's list, a tap ticks a player, prospect or pick. Ticks stay while you search or switch between Players and Picks, and one button
  adds them all. One side can still send 12 at most.
- "Comes out ahead" bars, in the builder and on the offer cards, use the two teams' own colors, with a dot of the same color by each name.
  When two teams look alike, the second one takes its second color. All 992 pairings were measured, in light and dark mode and for color blindness.
- No value, percent, offer, pick, win chance or other tab changes.

Version 0.9.34: Three-team trades

A third team can join a trade in the Trade Builder, behind a switch that is off by default.

VERSION 0.9.34 CHANGES
======================
- "Three-team trade" adds a third team. Each piece then asks where it goes, and nothing is worked out until every piece has a team.
- Each team is judged on its own, on what it gets against what it sends, so each has its own number and its own bar. They don't add up to 100.
  A team that only gets or only gives pieces has no number.
- With the switch off, or with the third team empty, the page asks the server the same question as before and shows the same answer.
- Turning the switch off keeps the third team and its pieces for the next time.
- Third teams usually join to keep part of a player's salary. We don't have salaries, so that help doesn't show, and the page says so.
- The finder stays with two teams. An offer opened from it can still get a third team by hand.
- The sums stay on the server, for people signed in with access to NHL Analytics. No value, percent or other tab changes.

Version 0.9.37: Skaters' trade values corrected

NHL skaters in the Trade Builder read too low, most by about a tenth. They now have the right values, and the trade finder's offers match.

VERSION 0.9.37 CHANGES
======================
- A mistake made skaters lose value too fast as they get older. It was there since the Trade Builder opened on December 26, 2026.
- Among skaters worth 30 or more, half go up by more than 10.7%. Connor McDavid goes from 1,528 to 1,699 and Nikita Kucherov from 794 to 859.
  Players with few NHL games move less, and a handful fall by 1 to 3.
- Goalies, prospects and picks keep their values, so next to skaters they're worth a little less than before.
- Checked on six past seasons, the corrected values came closer to what players turned out to be worth in all six.
- The trade finder's offers and percents are made again from these values. About a third of the offers change, and it now covers 619 players.
- Games still run through December 22, 2026. The values load separately from this page, and the page itself works as before.
- No pick, win chance, overall, rank or other tab changes.

Version 0.9.38: More accurate trade percents

The Trade Builder's percents now count past players and picks the same way the values do, and miss by less.

VERSION 0.9.38 CHANGES
======================
- Checked on 425 past trades, the new percents missed by less in all six seasons.
- The average offer's percent moves 4.7 points, some up and some down. About 1 offer in 8 changes between ahead, about even and behind.
- Of the surest offers, 90 or more for one side, 3 in 4 come down.
- The ranges beside each side's worth are wider.
- A player shown as 0 can still move a percent a little, because some players like him turned out to be worth something.
- The surest percents still read about 10 points too sure, because teams know things this doesn't. None of them is the chance that a trade happens.
- What players and picks are worth, the finder's offers and their order stay the same. Goalies' own ranges do too.
- The percents load separately from this page, and the page itself works as before.
- No pick, win chance, overall, rank or other tab changes.

Version 0.9.42: Playoff odds that leave room for change

The Playoff Odds tab used to treat every team's strength as fixed until April. Now each simulated season lets it drift, because injuries, trades
and form change teams.

VERSION 0.9.42 CHANGES
======================
- Odds far from the end of the season are less sure of themselves: favorites come down a little and long shots go up a little.
- Every date since 2013-14 is made again the same way, and so is the accuracy panel. Teams, dates, standings and History says are unchanged.
- Tested on 12 past seasons. The range the simulation expects for a team's final points held the real total more often in all 12. That range is
  in the data and not shown on the page yet.
- The playoff odds themselves scored a little better, in 7 of the 12 seasons, so that part is likely and not proven. The gain is early in the
  season. From February on it's level.
- The baselines in the accuracy panel don't get the drift.
- Daily win chances, picks, Future games and every other tab are unchanged.

Version 0.9.43: Skaters' trade values read again

A skater's trade value now also counts his ice time, the games he's missed and where he was drafted. Young skaters go up and older ones go down.

VERSION 0.9.43 CHANGES
======================
- Checked on past seasons, the new values were closer on who came out ahead: in 5 of 6 on 425 real trades over seven seasons, and in 8 of 10 on 507
  real trades over three.
- Skaters 24 and under go up 22% as a group. Those aged 30 to 32 go down 12%, and those 33 and over 31%. 806 of 827 skaters show a new number.
- Anton Frondell goes from 269 to 471 and Connor Bedard from 488 to 665. Nikolaj Ehlers goes from 448 to 255 and Mark Stone from 479 to 307.
- The very best skaters stay where they were, because the old way was closest for them. Goalies, prospects and picks keep their values too.
- The trade finder's offers are made again from these values, with new prices: about a third of a player's worth if he stays and a quarter if he
  leaves. It now covers 690 players. About 1 in 5 of the offers shown before is still there.
- The first offer's price was closer to the real one in 10 of 11 past seasons. Its mix of pieces was not: right 25% of the time, against 28% before.
- For a star who leaves this summer, the usual offers now often bring back more than the rest of this season is worth. Those prices are likely right,
  not proven.
- Games still run through December 22, 2026. The values load separately from this page.
- No pick, win chance, overall, rank or other tab changes.
