FOOD LOG PROJECT

Current version
0.5.3

Version 0.5.3: Manual Water Entry
Each day's Water card now has a box for typing any amount in fluid ounces, with an
Add button. Pressing Enter in the box also adds the amount. This sits alongside the
existing one-tap size buttons, so an unusual amount no longer needs its own saved
size first.

Purpose
Food Log is a weekly health and activity log inside My Dashboard. Each signed-in
user keeps their own week of meals, water, exercise, notes and optional weigh-ins,
saved to their Dashboard account so it is the same on every device.

Features
- Weekly table with six rows (Meal / Snack 1 to 6) for each day of the week,
  with an optional time for each meal
- Previous week, next week and This Week navigation
- Week start day can be set to any day (Sunday to Saturday); defaults to Monday
- Water tracking per day:
  - default size buttons: 8, 12, 16, 20, 24 and 32 fl oz
  - custom reusable sizes ("Create size amount"), saved to the account
  - manual amount box with Add button (0.5.3)
  - undo the latest water entry, or clear a day's water
- Exercise / activity entry for each day
- Notes for each day
- Optional daily weigh-in (weight in lb and weigh-in time)
- Automatic saving with a status indicator ("Saved to your Dashboard account")
- Clear This Week action
- Download, Share and Print of the current week as a formatted HTML page
  (file name Food-Log-YYYY-MM-DD.html, using the week's start date)

Architecture
- Single page: Food-Log/index.html (inline CSS and JavaScript, no build step)
- Uses the shared Dashboard scripts ../dashboard-config.js and ../dashboard-auth.js
  (data-dashboard-project="food-log"). dashboard-auth.js signs the user in,
  checks account approval and project access, and supplies the Supabase client
  through window.DashboardAuth.
- All reads and writes go straight from the browser to Supabase through that
  client, filtered to the signed-in user's id.
- Cell edits are saved after a short pause (500 ms) instead of on every keystroke.

Dependencies
- supabase-js, loaded by dashboard-auth.js from the URL in dashboard-config.js
  (pinned to 2.116.0 there)
- No other third-party libraries

Database requirements (Supabase, public schema)
- food_logs: meals per day and slot (entry_date, slot_index, food_text, meal_time)
- food_water_log: one row per water entry (entry_date, amount_oz)
- food_water_sizes: the user's custom drink sizes (amount_oz)
- food_exercises: exercise text per day
- food_notes: note text per day
- food_weigh_ins: weight_lb and weigh_time per day
Row Level Security is on for all six tables. Each table's policies allow a user to
select, insert, update and delete only rows where user_id matches their own
account (verified 2026-11-30). Version 0.5.3 needs no database change.

Permissions
- Requires a signed-in, approved Dashboard account with access to the food-log
  project (dashboard_project_access, checked by dashboard-auth.js)
- Each user sees and edits only their own Food Log data

Configuration
- Project registry entry in projects.json: id food-log, name Food Log,
  folder Food-Log, icon 🍽️
- The week start day is stored only in this browser (localStorage key
  food-log-week-start-day)

Testing
- No automated tests exist in the repository for Food Log.
- Manual checks after a change: sign in, open Food Log, add and edit a meal,
  add water with a size button and with the manual box, undo and clear water,
  add exercise, a note and a weigh-in, switch weeks, change the week start day,
  then reload and confirm everything was saved. Check on desktop and iPhone.

Known limitations
- The week start day preference does not sync between devices (it is saved in the
  browser, not in Supabase).
- Earlier Food Log versions (0.1.x to 0.5.2) have no changelog entries; 0.5.3 is
  the first entry in the central Dashboard changelog.

Development plans
- None recorded in the repository.

Status
Version 0.5.3 is on main (commit 75f58ac7, 2026-10-31) and served by GitHub Pages.

Files
- index.html: Food Log 0.5.3 page
- README.txt: Food Log project notes
