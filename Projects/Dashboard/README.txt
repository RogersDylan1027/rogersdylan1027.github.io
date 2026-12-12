Version 0.11.5: AI Account Manager

My Dashboard · Version 0.11.5. Adds the AI Account Manager to Settings, visible
only to Main Admin and enforced again in Supabase.

New features
- AI Account Manager section under Settings > Account Approvals & Roles (Main
  Admin only). Each AI Helper has its own record, unique key and sign-in.
- Per-helper permissions with optional expiry. New AI Helpers start with none.
- Revoke access / Restore access. A revoked helper is locked out of My Dashboard
  and every project at once, even if it still holds permissions.
- Activity history: registrations, permission changes, revocations and actions
  taken by AI Helpers. The history cannot be edited or deleted.

Improvements
- Reviewing job recommendations is now a permission granted per helper instead
  of something every AI Helper account receives automatically. Nova and Codex
  keep it, so nothing they do today changes.

Bug fixes
- Account Roles no longer shows AI Helpers as Regular with a role menu that
  could demote them by mistake.

Important changes and limitations
- AI Helper accounts are created by Main Admin in Supabase Auth and use
  @ai-helper.dashboard addresses; registering one here gives it the AI Helper
  role with no permissions.
- Nova's Jobs application access still uses its existing dedicated check.
- Dashboard application permissions remain separate from GitHub and Supabase
  developer access.
- Requires the Supabase migration ai_account_manager (applied separately, on
  Main Admin approval). Until it is applied the section reads "not available
  yet" and everything else works as before.

Files changed: index.html, login.html, dashboard-config.js, service-worker.js,
manifest.webmanifest, dashboard-pwa.js, dashboard-account-access.js,
Jobs/index.html (version label only), Documents/privacy.html, README.txt.
FILES CHECKED · NO CHANGE REQUIRED: projects.json (no project added),
Documents/tos.html (no new user obligations).

Version 0.11.4: Jobs Supabase Navigation

- Jobs now opens at /Projects/Dashboard/Jobs/ on the public Dashboard origin; removes the Tailscale redirect and private Jobs API dependency from this route.
- Jobs v0.3.1 reuses the Supabase Dashboard session, verifies account approval and project access, and opens the role-appropriate workspace. Main Admin application data remains protected by existing RLS and action RPC checks.
- Employer listing details are read-only. Answers and cover letters can be edited and approved; input markers and outstanding questions require documented review or resolution before Ready to Apply. Edits clear the affected approval and return the application to review.
- Application actions retain optimistic version checks and transactional activity history. The existing submission safety constraint remains in place; manual submission recording is unavailable and the workspace never submits applications.
- Updates Dashboard/login version labels, asset cache references, PWA cache and Jobs documentation/privacy/terms. Preserves existing calendar, connected accounts, files, streaming, scheduler and other project code.
- Preserves the eight private Jobs records and Nova preparation draft without publishing their contents. Nova pipeline replacement, SQL, credentials, runtime databases, Pi configuration and unrelated Jobs development are excluded.

Release scope: public Dashboard and authenticated Jobs browser interface only.
Jobs uses the existing Supabase project; no data or database migration is included.
The project registry points to the same-origin Jobs folder. Existing project
access rules remain in force; this release does not grant AI Helpers or other
accounts additional project access. Account approval and project authorization
are checked before data is loaded. Private jobs/drafts/tokens are never part of
this repository. The separately managed Pi services remain unchanged.

Manual submission recording remains blocked by the existing database CHECK.
Nova's direct-to-Supabase preparation pipeline and PDF export remain pending.
Test authenticated desktop/iPhone/PWA behavior after cache refresh. Keep all
existing integration capabilities and private Pi control access requirements.

PROJECT CHANGELOG · 2026-10-31
==============================
Food Log · Version 0.5.3: Manual Water Entry

Each day's Water card now includes a box for typing any amount in fluid ounces,
with an Add button. Pressing Enter in the box also adds the amount.

New features
- Manual water amount box (fl oz, decimals allowed in 0.1 steps) on every day's
  Water card, beside the existing size buttons.

Improvements
- Manual entries are saved to the same food_water_log records as the size
  buttons, so Undo, Clear and the day's total treat them the same way.
- The box clears after a successful add; empty, zero or invalid amounts are
  ignored and the box is focused again.
- The box keeps its input-and-button layout on narrow (phone) screens.

Important changes or limitations
- No Supabase schema or policy change is required.
- My Dashboard remains Version 0.11.4 because this is a Food Log project update.

PROJECT CHANGELOG · 2026-10-17
==============================
Streaming · Version 0.7.2: .DD Playlist Sharing & Provider Fallback Reliability

Adds portable .DD files for Streaming watchlists. Users can export a collection
and import it into another Dashboard account as a brand-new editable copy.
Repeated imports always create separate copies rather than overwriting or
synchronizing an existing playlist.

The .DD file preserves playlist order, sort mode, cover metadata, TMDB IDs, and
movie/TV type. It intentionally excludes personal watch/completion state,
Continue Watching progress, reactions, provider subscriptions, account IDs,
credentials, and other account-specific data. Imports begin queued/unwatched for
the recipient. Streaming rejects Whiteboard and unsupported .DD file types.

Existing streaming_watchlists and streaming_watchlist_items storage is reused;
no Supabase schema or policy change is required. projects.json,
Documents/privacy.html, and Documents/tos.html were reviewed and do not require
changes for this release.

Dashboard Playback now uses a centralized hidden provider order: vidsrc.sh
primary, vidsrc.mov fallback. The primary provider's documented CORS-enabled
availability endpoint is used for reliable preflight checks. Network failures,
non-success responses, bounded preflight timeouts, iframe load timeouts, and
iframe error events can trigger one fallback attempt. Cross-origin iframe
restrictions remain intact: iframe load does not prove video playback, and a
silent in-player failure after load cannot be detected unless the provider
emits a reliable signal. Ordinary viewers are not shown provider names or
fallback notices. Admin diagnostics record only provider-stage evidence and
avoid title/account identifiers. No Dashboard application version bump is
required. AirPlay remains planned for Streaming 0.7.3.

Earlier release history follows.

My Dashboard · Version 0.11.3
Raspberry Pi Scheduler Runtime Tracking · 2026-10-09

CHANGELOG
=========
Version 0.11.3: Raspberry Pi Scheduler Runtime Tracking

Description:
Adds runtime visibility to the Raspberry Pi Scheduler so slow Pi jobs are easier to monitor. Recent Runs now shows each completed run's duration, while every automation card shows its most recent duration and the average runtime calculated from recorded runs that include duration data.

SCHEDULER RUNTIME TRACKING · 0.11.3
===================================
- Adds Duration beside the timestamp for each Recent Runs entry.
- Adds Last Duration to each automation card.
- Adds Average Runtime to each automation card.
- Average Runtime is calculated from that automation's recorded scheduler history
  entries that contain a valid duration_seconds value.
- Durations are formatted for readability, including seconds, minutes, and hours.
- Existing Run Now, Enable / Disable, schedules, next runs, results, and history
  behavior remain unchanged.
- No Raspberry Pi scheduler service or Pi Control API response changes are
  required because duration_seconds was already recorded in scheduler history.
- Main Admin-only access remains unchanged.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-pi.js
Dashboard/dashboard-pwa.js
Dashboard/dashboard-account-access.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

FILES CHECKED · NO CHANGE REQUIRED
==================================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html

TEST CHECKLIST · 0.11.3
=======================
1. Fully close and reopen My Dashboard and confirm Version 0.11.3.
2. Open Raspberry Pi > Scheduler as Main Admin.
3. Confirm Recent Runs shows a readable Duration when duration_seconds exists.
4. Confirm each automation card shows Last Duration.
5. Confirm each automation card shows Average Runtime after recorded runs exist.
6. Confirm automations without runtime history show an em dash instead of an
   incorrect average.
7. Confirm Run Now, Enable / Disable, schedules, and existing Pi controls remain
   unchanged.

PREVIOUS RELEASE
================
Version 0.11.2: Raspberry Pi Scheduler

Description:
Adds an always-on Raspberry Pi YAML automation scheduler and a Main Admin Dashboard companion for monitoring schedules, starting automations manually, enabling or disabling them, viewing upcoming runs, and reviewing recent run results. Automation execution remains on the Pi even when the Dashboard and user devices are closed.

PI SCHEDULER · 0.11.2
=====================
- Adds dashboard-scheduler.service as an always-on Raspberry Pi systemd service.
- Stores YAML automation definitions under /home/dylan/pi-scheduler/automations.
- Keeps YAML files as the source of truth for automation names, enabled state,
  schedules, and actions.
- Supports cron, interval, and one-time date scheduling through APScheduler.
- Writes current scheduler state to data/status.json and run records to
  data/history.jsonl.
- Supports manual Run Now requests through the Pi scheduler request queue.
- Run Now can execute an automation even when its automatic schedule is disabled.
- The scheduler continues running independently of the Dashboard browser, iPhone,
  Mac, or an active SSH connection.

DASHBOARD COMPANION · 0.11.2
============================
- Adds a Scheduler section inside the existing Raspberry Pi popup.
- Shows whether the scheduler is running, its timezone, and automation count.
- Shows each automation's enabled or disabled state, human-readable schedule,
  next run, most recent run, and most recent result.
- Adds Run Now for manual execution.
- Adds Enable / Disable controls for automatic scheduling.
- Adds Recent Runs history for scheduler results.
- Adds a dedicated Refresh Scheduler action.
- Scheduler controls use the existing authenticated Pi Control API and remain
  Main Admin only.

PI CONTROL API · 0.11.2
=======================
- Extends the existing Pi Control API with scheduler status, history, Run Now,
  enable, and disable endpoints.
- Keeps the scheduler as the process that actually executes automations; Flask
  only acts as the authenticated bridge between My Dashboard and the Pi scheduler.
- Reuses the existing Supabase access-token/Main Admin verification.
- No Supabase schema, policy, or authentication changes are required.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-pi.js
Dashboard/dashboard-pwa.js
Dashboard/dashboard-account-access.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

PI FILES CONFIGURED LOCALLY
===========================
/home/dylan/pi-scheduler/scheduler.py
/etc/systemd/system/dashboard-scheduler.service
/home/dylan/pi-control/app.py

FILES CHECKED · NO CHANGE REQUIRED
==================================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html

TEST CHECKLIST · 0.11.2
=======================
1. Fully close and reopen My Dashboard and confirm Version 0.11.2.
2. Connect to Tailscale and sign in as Main Admin.
3. Open Raspberry Pi and confirm the existing Pi status cards still load.
4. Confirm Scheduler shows Running and the Pi timezone.
5. Confirm scheduler-test appears disabled with no automatic next run.
6. Tap Run Now and confirm a new successful run appears in Recent Runs.
7. Enable an automation and confirm its next run appears after the scheduler reloads.
8. Disable it and confirm the next run becomes unavailable/disabled.
9. Confirm Regular and Admin accounts cannot see or use the Raspberry Pi controls.
10. Confirm Update Dashboard, Restart Dashboard, Reboot Pi, and Shut Down Pi are unchanged.

PREVIOUS RELEASE
================
Version 0.11.1: Raspberry Pi Temperature & Load Clarity

Description:
Refines Raspberry Pi status so temperature is easier to read at a glance and CPU load is displayed as percentages instead of raw Linux load-average numbers. Existing Pi controls and Main Admin-only access remain unchanged.

TEMPERATURE DISPLAY · 0.11.1
============================
- Displays CPU temperature in Fahrenheit instead of Celsius.
- Uses 120°F as the Dashboard reference temperature.
- Shows the difference from that reference directly in the main value, for example:
  125°F (+5°F) or 115°F (-5°F).
- Shows a plain-language Normal, Warm, or Hot label under the temperature.
- The 120°F reference is a Dashboard comparison point, not an official Raspberry Pi
  thermal limit. Raspberry Pi thermal throttling begins around 176°F (80°C).

CPU LOAD · 0.11.1
=================
- Renames Load to CPU Load.
- Shows the current 1-minute CPU load as a percentage.
- Shows the 1 / 5 / 15 minute CPU load values as percentages underneath.
- On this single-core Pi, a load average of 1.00 corresponds to 100% load; values
  above 100% mean work is waiting for CPU time.
- No Pi API response format changes are required.

PI CONTROLS · 0.11.1
====================
- Update Dashboard, Restart Dashboard, Reboot Pi, and Shut Down Pi are unchanged.
- Main Admin-only visibility and Tailscale/local-network availability checks are unchanged.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-pi.js
Dashboard/dashboard-pwa.js
Dashboard/dashboard-account-access.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

FILES CHECKED · NO CHANGE REQUIRED
==================================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html

TEST CHECKLIST · 0.11.1
=======================
1. Fully close and reopen My Dashboard and confirm Version 0.11.1.
2. Connect to the Pi as Main Admin and open the Raspberry Pi tile.
3. Confirm Temperature is shown in °F with the signed difference from 120°F.
4. Confirm the temperature note shows Normal, Warm, or Hot plus the 120°F reference.
5. Confirm CPU Load shows a percentage and the 1 / 5 / 15 minute values are also shown as percentages.
6. Confirm Update Dashboard and Restart Dashboard still work.
7. Confirm Reboot Pi and Shut Down Pi still require confirmation.
8. Confirm Regular and Admin accounts still cannot see or use Pi controls.
9. Confirm all other Dashboard behavior is unchanged.

PREVIOUS RELEASE
================
Version 0.11.0: Raspberry Pi Controls

Description:
Adds Raspberry Pi as a first-class Dashboard tile for Main Admins while the Pi is reachable over Tailscale or the local Pi network. The tile opens a built-in Dashboard popup with live Pi health and authenticated control actions.

RASPBERRY PI TILE · 0.11.0
==========================
- Adds Raspberry Pi to the main Dashboard tile area rather than Projects or Settings.
- Uses the Raspberry Pi logo for the tile.
- Only renders for a verified Main Admin.
- Only renders while the authenticated browser can reach the Pi Control API.
- Regular and Admin accounts never render the Raspberry Pi tile.
- If Pi connectivity disappears, the tile is removed on the next availability check.
- The Pi popup uses the Dashboard's existing internal-view/modal styling.

PI STATUS · 0.11.0
==================
- Shows online state, hostname, CPU temperature, uptime, load averages, RAM usage,
  and storage usage.
- Refreshes Pi reachability in the background and supports manual status refresh.

PI CONTROLS · 0.11.0
====================
- Adds Update Dashboard and Restart Dashboard actions.
- Adds Reboot Pi and Shut Down Pi actions with confirmation prompts.
- Uses the existing Supabase session access token for every Pi API request.
- The Pi Control API independently verifies Main Admin status, so hiding the tile
  is not the security boundary.
- Remote access uses the private Tailscale Serve HTTPS endpoint.
- Local Pi-hosted Dashboard sessions can use a local-network API endpoint when
  the Pi API is listening on the LAN.

SECURITY · 0.11.0
=================
- Does not expose a service-role key or shared Pi API secret in browser code.
- Keeps Regular and Admin roles unable to use Pi controls.
- Keeps the public Dashboard usable when the Pi is unavailable; the Pi tile is
  simply omitted.
- Reboot and shutdown require explicit confirmation.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-pi.js
Dashboard/raspberry-pi.svg
Dashboard/dashboard-pwa.js
Dashboard/dashboard-account-access.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

TEST CHECKLIST · 0.11.0
=======================
1. Fully close and reopen My Dashboard and confirm Version 0.11.0.
2. Sign in as Regular and Admin accounts and confirm no Raspberry Pi tile appears.
3. Sign in as Main Admin without Tailscale/local Pi access and confirm the tile stays hidden.
4. Connect Tailscale as Main Admin and confirm the Raspberry Pi tile appears.
5. Open the tile and confirm live Pi status loads.
6. Test Update Dashboard and Restart Dashboard.
7. Confirm Reboot and Shut Down both require confirmation.
8. Confirm Pi API requests fail for non-Main-Admin sessions.
9. Confirm the rest of Dashboard, Projects, Files, Calendar, Streaming, Reviews,
   Budget, notifications, and account management are unchanged.

PREVIOUS RELEASE
================
Version 0.10.12: Three-Tier Account Roles

Description:
Introduces separate Regular, Admin, and Main Admin roles while keeping Regular and Admin permissions identical for now and reserving all existing privileged Dashboard controls for Main Admin only.

ACCOUNT ROLES · 0.10.12
=======================
- Formalizes three account roles: Regular, Admin, and Main Admin.
- Keeps Regular and Admin behavior identical for now so the Admin role can gain
  dedicated permissions later without affecting today's user experience.
- Main Admin is now the only role that satisfies the Dashboard's existing
  privileged admin checks.
- Existing Admin View, account approvals, account-role management, notification
  management, group/project access controls, global Dashboard settings, and
  other current admin-only controls remain Main Admin only.
- Existing project features that use the shared Dashboard admin check, including
  Streaming admin bypass behavior and NHL Analytics Model Diagnostics, now
  resolve to Main Admin only.
- The Main Admin account-management UI now labels the standard role as Regular,
  keeps Admin as a separate selectable role, and displays Main Admin distinctly.
- The access-state response now exposes the stored role plus explicit Regular,
  Admin-role, and Main Admin state while preserving the legacy privileged
  "admin" flag for compatibility with existing clients.
- dashboard-push-config is updated so push registration remains a Main Admin
  privilege.

SUPABASE · 0.10.12
==================
- user_roles continues to store user, admin, and main_admin.
- is_admin() now intentionally returns true only for main_admin so all existing
  RLS policies and project privilege checks inherit the new permission model.
- is_main_admin() remains the explicit Main Admin check.
- dashboard_account_access_state() now distinguishes role identity from
  privileged access.
- Existing RLS policies for Dashboard groups, project access, and Dashboard
  settings continue to use is_admin(), so they are now Main Admin only without
  needing separate policy rewrites.

HOME SCREEN APP · 0.10.12
=========================
- Advances PWA/service-worker/cache references to Version 0.10.12.
- Preserves all existing Dashboard functionality from Version 0.10.11.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-account-access.js
Dashboard/dashboard-pwa.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt
Dashboard/NHL-Analytics/README.txt
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html
Supabase functions: is_admin, dashboard_account_access_state
Supabase Edge Function: dashboard-push-config (version 4)

LEGAL / CATALOG CHECK
=====================
- Dashboard/projects.json was checked and does not need a role-related change.
- Dashboard/Documents/privacy.html now refers to Main Admin decisions for account
  access requests.
- Dashboard/Documents/tos.html now states that account requests are approved or
  declined by a Dashboard Main Admin.

TEST CHECKLIST · 0.10.12
========================
1. Fully close and reopen My Dashboard and confirm Version 0.10.12.
2. Sign in as Main Admin and confirm Admin View, the notification bell, account
   approvals, role management, group/project controls, and admin-only settings
   still work.
3. Set a test account to Admin and sign in as that account.
4. Confirm the Admin account behaves like a Regular account: no Admin View,
   notification-management controls, account approvals, or privileged settings.
5. Confirm the Admin account still signs in and uses normal Dashboard features.
6. Return to Main Admin and switch the test account between Regular and Admin;
   confirm the selected role persists in Supabase.
7. Confirm Streaming's existing admin bypass and NHL Analytics Model Diagnostics
   are available to Main Admin but not to the Admin test account.
8. Confirm read-notification deletion, account approval/password setup, weather,
   Calendar, Projects, Files, Streaming, Reviews, and Budget continue working.

PREVIOUS RELEASE
================
Version 0.10.11: Runtime Changelog Injector Removal

Description:
Removes the old runtime changelog injector that pinned Dashboard 0.7.0 to the top of the changelog while preserving 0.7.0 in its normal historical position. Bug Fixes: eliminates the legacy runtime override without changing the existing 0.7.0 release entry or its ordering.

CHANGELOG FIX · 0.10.11
=======================
- Removes the legacy Streaming runtime changelog injector that prepended the
  Dashboard 0.7.0 entry whenever the Streaming settings UI initialized.
- Keeps Dashboard 0.7.0 in the canonical Dashboard changelog in its normal
  historical position.
- Does not change Streaming playback, account approval, weather, Projects,
  Supabase data, or any other Dashboard feature behavior.
- Advances Dashboard cache/version references to 0.10.11 so existing installs
  receive the corrected runtime file.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-streaming-ui.js
Dashboard/dashboard-pwa.js
Dashboard/dashboard-account-access.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

CHECKED / NO CHANGE NEEDED
==========================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html
Supabase

TEST CHECKLIST · 0.10.11
========================
1. Fully close and reopen My Dashboard and confirm Version 0.10.11.
2. Open the changelog and confirm 0.10.11 appears at the top.
3. Confirm Dashboard 0.7.0 appears only in its historical position and is not
   prepended above newer releases.
4. Open Streaming settings and reopen the changelog; confirm 0.7.0 does not move
   to the top.

PREVIOUS RELEASE
================
CHANGELOG
=========
Version 0.10.10: Account Approval & Password Setup

Description:
Completes the account-approval flow by creating the approved Supabase Auth account, sending a password-setup link, and giving the Main Admin a resend option when setup email needs to be sent again.

ACCOUNT APPROVAL & PASSWORD SETUP · 0.10.10
==========================================
- Approving a pending request now creates the actual Supabase Auth user if one
  does not already exist.
- The approved user is sent a password-setup/recovery email that returns them to
  Dashboard/login.html, where the existing recovery form lets them choose their
  password.
- Approval and password-email delivery are reported separately, so an approved
  request remains approved even if the setup email has a delivery problem.
- The Notifications popup now includes an Approved Accounts section with a
  Resend Password Setup Link button for each approved account.
- Resend uses the same authenticated Main Admin Edge Function and only works for
  an approved account request.
- dashboard-account-review is now Edge Function version 3.
- The previous test applicant was reset out of the approved state so the next
  Request Access submission starts the new flow from the beginning.

HOME SCREEN APP · 0.10.10
=========================
- Advances the service-worker cache and runtime references to Version 0.10.10.
- Preserves the Version 0.10.9 hourly weather refresh behavior.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-account-access.js
Dashboard/dashboard-pwa.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt
Supabase Edge Function: dashboard-account-review (version 3)

CHECKED / NO CHANGE NEEDED
==========================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html

TEST CHECKLIST · 0.10.10
========================
1. Fully close and reopen My Dashboard and confirm Version 0.10.10.
2. Have a new email submit Request Access and confirm the Main Admin receives the
   request notification.
3. Open the bell and confirm the email appears under Pending Account Requests.
4. Tap Approve and confirm the request moves to Approved Accounts.
5. Confirm the approved user receives a password-setup email.
6. Open the password-setup link, create a password, and sign in successfully.
7. From Approved Accounts, use Resend Password Setup Link and confirm another
   setup email is received.
8. Confirm Decline and declined-user support behavior remain available.
9. Confirm read-notification deletion still works.
10. Confirm Version 0.10.9 hourly weather refresh still works at the top of the
    hour and after returning from a suspended Home Screen app.

PREVIOUS RELEASE
================
Version 0.10.9: Hourly Weather Refresh

Description:
Adds automatic weather refresh at the top of every hour while preserving refresh on dashboard open and manual refresh.

WEATHER REFRESH · 0.10.9
========================
- Keeps the existing weather refresh whenever the Dashboard opens.
- Automatically refreshes weather at the top of each clock hour while the
  Dashboard remains open.
- Uses the next real hour boundary rather than a 60-minute interval from page
  load, so opening at 10:28 refreshes again at 11:00.
- When an installed iPhone/Home Screen app is suspended across an hour boundary,
  returning to the Dashboard refreshes weather immediately and reschedules the
  next top-of-hour update.
- Preserves the manual weather refresh button, Open-Meteo weather source, and
  existing location-permission behavior.

HOME SCREEN APP · 0.10.9
========================
- Advances the service-worker cache to Version 0.10.9 so installed Dashboard
  copies receive the hourly weather behavior.
- Refreshes versioned Dashboard runtime and manifest references for this release.

CHECKED / NO CHANGE NEEDED
==========================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html
Supabase database, policies, and Edge Functions

FILES UPDATED
=============
Dashboard/index.html
Dashboard/dashboard-config.js
Dashboard/dashboard-pwa.js
Dashboard/dashboard-account-access.js
Dashboard/login.html
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

TEST CHECKLIST · 0.10.9
=======================
1. Open My Dashboard and confirm weather refreshes immediately.
2. Leave the Dashboard open across the next clock-hour boundary and confirm the
   weather status updates at :00.
3. On iPhone/Home Screen, background the Dashboard across an hour boundary,
   reopen it, and confirm weather refreshes immediately.
4. Press the manual weather refresh button and confirm it still works.
5. Confirm Calendar, notifications, account approval, Projects, Files, Streaming,
   Reviews, Budget, and login behavior remain unchanged.

PREVIOUS RELEASE
================
Version 0.10.8: Notification Management & Account Review Reliability

Description:
Adds manual deletion for read notifications while protecting unread alerts, and improves account-request review feedback so approvals and declines remain saved even when email delivery is delayed or fails.

NOTIFICATION MANAGEMENT · 0.10.8
================================
- Adds a manual Delete control to notifications only after they have been read.
- Unread notifications cannot be deleted from the interface.
- Supabase Row Level Security independently enforces that users can delete only
  their own notifications and only when read_at is already set.
- Deletion is never automatic; the user chooses the notification and confirms
  before it is permanently removed.
- Preserves the centered notification popup, unread badge, Mark all read,
  pending-account-request section, and Main Admin approval controls.

ACCOUNT REVIEW RELIABILITY · 0.10.8
===================================
- Account approval/decline is treated separately from transactional email
  delivery so a saved review does not falsely appear to fail when Supabase Auth
  email delivery times out.
- dashboard-account-review retries the email path when an invite request times
  out after the user may already have been created.
- The notification popup reports whether the account review was saved and
  whether its follow-up email was successfully sent.


NOTIFICATION BELL
=================
- Account-review delivery status: Approve/Decline now reports the review result
  separately from email delivery. A saved review no longer appears to fail just
  because Supabase Auth email delivery times out, and the popup shows whether
  the email was sent or needs attention.
- Dedicated pending-request controls: the notification popup now has a
  "Pending Account Requests" section at the top. It loads pending requests
  directly from the Main Admin approval RPC and shows Approve/Decline there,
  independently of notification read state, duplicates, or request-link matching.
- Centered notification modal: tapping the admin bell now opens a Dashboard-style
  centered popup instead of an edge-anchored dropdown. The modal uses the same
  dimmed/blurred backdrop pattern as other Dashboard dialogs, stays within safe
  mobile margins, scrolls internally, closes with ×, backdrop tap, or Escape,
  and keeps account-request Approve/Decline actions inside the popup.
- Core bell wiring hotfix: the main Dashboard now owns the notification bell
  click handler and notification rendering directly. It no longer depends on the
  separate account-access runtime to make the bell interactive.
- Pending account-request notifications can now be approved or declined directly
  inside the bell panel by the Main Admin.
- Push server-auth hotfix: dashboard-push-config now verifies the authenticated
  user's role through the service-role lookup of user_roles after validating the
  signed-in user, avoiding a second auth-context RPC mismatch.
- Register This Device no longer overwrites a failed registration message with
  the generic "Notifications are enabled" permission status.
- Admin push-auth hotfix: Register This Device and Test Notification no longer
  depend on the cached DashboardEntryAuth.access.admin flag. They verify the
  current signed-in user directly through Supabase is_admin before registering,
  so Main Admin devices work even when the cached access object is unavailable.
- Bell-hydration hotfix: the static bell is no longer treated as "already
  initialized." The notification runtime now hydrates it, attaches its click
  handler, loads unread notifications, and opens the notification panel.
- Account-approval controls now retry until the authenticated admin session is
  available, so pending requests remain approvable after slower page loads.
- Push registration now retries automatically after Dashboard auth is ready when
  notification permission is already granted, restoring the server-side device
  subscription needed for real account-request push notifications.
- Login-startup hotfix: shared PWA/account runtimes now wait until the document
  is parsed before loading, preventing Request Access from replacing the legacy
  signup form while login.html is still attaching startup listeners.
- Login event binding now tolerates an already-replaced legacy signup element,
  eliminating the "could not start secure sign in" startup failure.
- Auth-timing hotfix: the bell now retries while the Dashboard session and admin
  access state are still loading, and it also listens for the Dashboard auth-ready
- Static-bell reliability fix: the bell now exists directly in Dashboard/index.html
  and the existing verified admin permission check controls its visibility. The
  notification runtime hydrates the existing bell instead of being responsible
  for creating it, so web and Home Screen admin sessions always have the control.
  event. This fixes the iPhone Home Screen case where the first check could run
  before the admin role was available and permanently skip the bell.
- Keeps the admin notification bell visible at all times, including when the
  unread count is zero.
- The red badge remains hidden when there are no unread notifications and
  appears only when an unread count exists.
- The bell remains usable with an empty notification list, which displays
  "No notifications yet."
- Restricts the persistent notification control to administrator accounts.
- Uses the normal Dashboard account bar when available.
- Adds a safe fixed-position fallback so the bell still appears for admins in
  the installed iPhone Home Screen app if the account bar is not available at
  the moment the notification runtime initializes.
- Preserves the Version 0.10.6 notification center, account-request routing,
  mark-read behavior, realtime/polling refresh, and push notifications.

HOME SCREEN APP
===============
- Refreshes PWA/service-worker/cache references to Version 0.10.8.
- dashboard-pwa.js and dashboard-account-access.js are loaded with Version
  0.10.8 cache-busting references so the installed Home Screen app receives
  notification-management and review-reliability updates.
- Supabase adds a DELETE RLS policy for read notifications only.
- dashboard-account-review is updated to separate saved review state from
  follow-up email delivery and retry the email path when appropriate.

FILES UPDATED
=============
Dashboard/index.html
Dashboard/login.html
Dashboard/dashboard-config.js
Dashboard/dashboard-account-access.js
Dashboard/dashboard-pwa.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt

CHECKED / NO CHANGE NEEDED
==========================
Dashboard/projects.json
Dashboard/Documents/privacy.html
Dashboard/Documents/tos.html

TEST CHECKLIST · 0.10.8
=======================
1. Fully close and reopen the installed My Dashboard Home Screen app.
2. Confirm Version 0.10.8 is shown.
3. Sign in as an administrator and open the notification bell.
4. Confirm unread notifications do not show a Delete control.
5. Open/read a notification and confirm a Delete control appears afterward.
6. Delete a read notification, confirm the deletion, and verify it disappears.
7. Submit a new account request and confirm it appears under Pending Account
   Requests with Approve and Decline actions.
8. Approve or decline a request and confirm the popup reports the saved review
   separately from email-delivery status.
9. Confirm the same notification behavior in a normal browser session.

BRANDING
========
- logo-app.png: Personal Logo 2. Used for app/PWA identity, favicon, login,
  loading, and notifications.
- logo-dashboard.png: Personal Logo 1. Used for primary Dashboard/header
  branding.
- logo-professional.png: Professional DR logo. Used on formal/legal surfaces,
  including Privacy Policy and Terms of Service.
- dashboard-config.js applies the shared logo placement rules across Dashboard
  surfaces and version-busts the logo URLs for this release.
- manifest.webmanifest points installed app icons to the versioned app logo.
- service-worker.js uses the 0.10.8 cache and the app logo for notifications.
- The legacy logo.svg asset is removed because current Dashboard code no longer
  references it.

ACCOUNT ACCESS / ADMIN SYSTEM
=============================
- Version 0.10.0 introduced approval-only account creation.
- The Main Admin controls account approvals, declines, and administrator roles.
- Declined applicants can use a secure support conversation assigned to the
  admin who declined them.
- Support access uses a rolling 24-hour expiration from the most recent message
  sent by either participant.
- These behaviors remain preserved.

LEGAL PAGES
===========
- Documents/privacy.html and Documents/tos.html were checked for this release.
- Both continue to reference ../logo-professional.png for formal branding.
- No legal-text changes are required for Version 0.10.8 because notification
  deletion and account-review reliability do not change the categories of user
  data collected or the connected-service terms already described.

PROJECT REGISTRY
================
- projects.json was checked and does not require a change for this release.

FILES UPDATED
=============
Dashboard/dashboard-config.js
Dashboard/service-worker.js
Dashboard/manifest.webmanifest
Dashboard/README.txt
Dashboard/logo-app.png
Dashboard/logo-dashboard.png
Dashboard/logo-professional.png

FILE REMOVED
============
Dashboard/logo.svg

UNCHANGED BUT INCLUDED IN RELEASE ZIP
=====================================
Dashboard/index.html

TEST CHECKLIST
==============
1. Open My Dashboard in a normal browser tab and confirm Version 0.10.4 appears.
2. Confirm Personal Logo 1 appears with the main Dashboard header.
3. Open login and loading surfaces and confirm Personal Logo 2 is used.
4. Confirm the browser favicon and installed PWA/Home Screen icon use Personal
   Logo 2 after the app cache refreshes.
5. Send a test notification and confirm the Personal Logo 2 notification icon.
6. Open Documents/privacy.html and Documents/tos.html and confirm the
   Professional DR logo remains in place.
7. Confirm there are no remaining code references to legacy logo.svg.
8. Confirm account approval, decline, support messaging, Calendar, Projects,
   Streaming, Reviews, Budget, Files, and other existing Dashboard behavior are
   unchanged.


PROJECT CHANGELOG · 2026-10-03
==============================
Budget · Version 0.6.5: Odometer-Only MPG Calculation

Corrects Estimated MPG so only fill-ups that include odometer readings are used
for MPG.

- Mileage is measured between consecutive valid odometer entries.
- Gallons for each MPG segment come only from the later odometer-linked fill-up.
- Fill-ups without odometer readings remain included in normal gas cost, price,
  and spending averages but are excluded from MPG.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked and do not require
  changes because this release only corrects an existing calculation.
- My Dashboard remains Version 0.10.11 because this is a Budget project update
  plus a Dashboard changelog entry only.


PROJECT CHANGELOG · 2026-10-02
==============================
Budget · Version 0.6.4: Main Budget Layout Refinement

Reorders the Budget page so Budgets Included in Main appears above Budget Items,
making included-budget context visible before the item list.

- Swapped the display order of Budgets Included in Main and Budget Items.
- No Budget calculations, toggles, Car tracking, or Supabase sync behavior changed.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked and do not require
  changes because this release is presentation-only.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only receives
  this project changelog entry.


PROJECT CHANGELOG · 2026-09-24
==============================
Budget · Version 0.6.3: Estimated MPG Tracking

Adds optional odometer readings to Car fill-ups and estimates MPG from saved
odometer checkpoints while allowing odometer entry to be skipped whenever it is
not convenient.

- Budget uses miles between valid odometer checkpoints and all gallons purchased
  between those checkpoints to calculate the estimate.
- Existing receipt-date, 2-of-3 fuel entry, average-duration, and managed
  Average Gas Cost behavior remain unchanged.
- Added Dashboard/Budget/README.txt and documented the current Budget feature set.
- Dashboard/projects.json was checked conceptually; the Budget project path and
  registry metadata do not change for this release.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release adds no new external service or
  sharing behavior.
- My Dashboard remains Version 0.10.8. This project changelog entry alone does
  not increment the Dashboard version.


PROJECT CHANGELOG · 2026-09-18
==============================
NHL Analytics · Version 0.1.0: NHL Analytics Foundation & Data Insights

Introduces the NHL Analytics project with live current-day predictions from Game Results.json and historical performance analysis from All Results.json, including overall line accuracy, game history, MSE/Log Loss trends, team filters, and tracked betting-line performance, while keeping the NHL-Predictions workflow as the single source of truth.

- Added Dashboard/NHL-Analytics/index.html.
- Added Dashboard/NHL-Analytics/nhl-analytics.js.
- Added Dashboard/NHL-Analytics/README.txt.
- Dashboard/projects.json was checked; NHL Analytics was already registered and
  did not require a registry change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this project reads existing public JSON output and
  adds no new user-data collection.
- My Dashboard remains Version 0.10.4. This project changelog entry alone does
  not increment the Dashboard version.


NHL Analytics metric clarification · 2026-09-18
- Changed the NHL Analytics Overview card from "Games Analyzed" to "Bets".
- The displayed value now uses totalLines, representing all tracked prediction
  lines instead of counting only games.
- NHL Analytics remains Version 0.1.0; My Dashboard remains Version 0.10.4.


PROJECT CHANGELOG · 2026-09-18
==============================
NHL Analytics · Version 0.2.0: Roster Simulation & Admin Model Diagnostics

Adds the existing NHL Shiny simulator directly inside NHL Analytics as Roster Simulation so users can build custom rosters and simulate matchups without leaving the Dashboard, while restricting MSE, Log Loss, team error summaries, and other Model Diagnostics to administrators through the existing Dashboard admin system.

- Added embedded Roster Simulation using the existing deployed NHL Shiny app.
- Renamed Model to Model Diagnostics and restricted it to administrators.
- Reused the existing Dashboard admin/authentication system; no new Supabase
  tables or permission model were added.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release adds no new user-data collection.
- My Dashboard remains Version 0.10.4 because the Dashboard page itself only
  received this project changelog entry.


PROJECT CHANGELOG · 2026-09-29
==============================
NHL Analytics · Version 0.2.1: Prediction Card & Time Display Polish

Simplifies each current-game prediction card to the predicted winner and confidence only, converts stored New York start times into the viewer’s local time zone using 12-hour AM/PM formatting, and changes Goalies Confirmed to show confirmed goalies over all available goalie slots.

- Simplified current-game prediction cards.
- Converted game start times to each viewer's local time zone in 12-hour format.
- Updated Goalies Confirmed to show confirmed / total goalie slots.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked conceptually; no
  legal-text change is required because this release changes presentation only.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-09-29
==============================
NHL Analytics · Version 0.3.0: Per-Game Player Predictions

Adds expandable player-level predictions to each current NHL matchup, using allHomePoints and allAwayPoints to show every player’s model value and point percentage in separate team sections sorted from highest probability to lowest, while preserving the compact game-card view until the user chooses to expand it.

- Added expandable player-level predictions to every current matchup.
- Player predictions remain separated by away team and home team on all screen
  sizes.
- Uses allHomePoints and allAwayPoints directly from Game Results.json.
- Displays model value and point percentage, sorted highest percentage first.
- Highlights expected scorers when scorer-threshold data is available.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release exposes additional existing public
  model output without adding user-data collection.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-09-29
==============================
NHL Analytics · Version 0.3.1: GitHub Model Refresh Timing

Changes the Today view’s Last Refresh metric to reflect the newest model run written by the Start Day or Loop for Games GitHub Actions workflow, using timeLastRun from Game Results.json instead of the viewer’s browser refresh time, with local-time conversion and 12-hour formatting.

- Last Refresh now uses the newest model-run time from Game Results.json.
- Start Day / Loop for Games workflow output is the source of that timestamp.
- Browser refresh time no longer affects the displayed Last Refresh value.
- Model-run time is converted to the viewer's local time zone and 12-hour format.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release changes display behavior only.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-09-29
==============================
NHL Analytics · Version 0.3.2: Model-Driven Selectable Betting Picks

Adds selectable model picks to each current NHL matchup while limiting every choice to predictions the program actually generated: the predicted team’s moneyline and only players the model expects to record a point, with selected picks summarized in the Betting view and no arbitrary sportsbook lines.

- Users can select only model-generated picks.
- Moneyline selection is limited to the model-predicted winning team.
- Player point selections are limited to players the model expects to record a
  point.
- Selected model picks appear in the Betting view.
- No sportsbook integration or wager placement was added.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked. No legal-text
  change is required because selections remain local model-tracking controls and
  the Dashboard does not place wagers or transmit bets to a sportsbook.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-09-29
==============================
NHL Analytics · Version 0.3.3: Betting Accuracy Breakdowns

Adds three Betting-page accuracy breakdowns—Moneyline Accuracy, Player Pick Accuracy, and Overall Accuracy—calculated from the model’s historical bettingLines and matching correctBettingLines results, while preserving Selected Model Picks and the detailed betting history.

- Added Moneyline Accuracy, Player Pick Accuracy, and Overall Accuracy cards.
- Accuracy is calculated from historical bettingLines aligned with
  correctBettingLines.
- Single-value and array-shaped betting results are both supported.
- Records without scored betting results are excluded from denominators.
- Selected Model Picks and detailed betting history remain unchanged.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release only summarizes existing model-result
  data and does not add data collection or sportsbook integration.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-09-30
==============================
NHL Analytics · Version 0.3.4: Last Model Run Time Formatting

Updates each Today game card’s Last Model Run display to use the same localized 12-hour AM/PM format as game start times, while keeping the underlying model-run timestamp sourced from Game Results.json.

- Last Model Run now uses localized 12-hour AM/PM formatting.
- Reuses the same viewer-local conversion used for game start times.
- timeLastRun from Game Results.json remains the source of truth.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release changes presentation only.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-01
==============================
NHL Analytics · Version 0.3.5: Prediction Label Cleanup

Simplifies current-game prediction labels by showing only player names in Expected Point Scorers and keeping Model Picks concise for both moneylines and player point selections, while leaving the detailed Player Predictions section unchanged.

- Expected Point Scorers now shows player names only.
- Model Picks now uses concise labels for both moneylines and 1+ Point picks.
- Detailed Player Predictions remains unchanged.
- No model logic, prediction thresholds, or betting accuracy calculations were
  changed.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release changes presentation only.
- My Dashboard remains Version 0.10.10 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-01
==============================
NHL Analytics · Version 0.3.6: Today-First Navigation

Reorders NHL Analytics navigation to Today, Overview, Games, Betting, and Roster Simulation, and makes Today the default landing view when no specific section is requested.

- Reordered the primary navigation to Today, Overview, Games, Betting, and
  Roster Simulation.
- Today is now the default landing view when no section hash is present.
- Existing deep links to specific NHL Analytics sections remain supported.
- Admin-only Model Diagnostics remains available after the regular user tabs.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release changes navigation/presentation only.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-01
==============================
NHL Analytics · Version 0.3.7: Season & Personal Performance Views

Adds dynamic season filtering to Overview and Games, saves each user’s selected NHL model picks to their account, limits regular-user Overview stats to their own selections, and lets administrators switch between full model results and their personal pick performance.

- Added synchronized season selectors to Overview and Games.
- Season options are generated dynamically from All Results.json.
- Current season is selected by default when available; Everything combines all
  stored seasons.
- Overview metrics/charts and Games history now respect the selected season.
- Existing search, team, and date filters remain available within the season.
- Selected Model Picks now sync to the signed-in user's Supabase account.
- Regular-user Overview is limited to the signed-in user's selected model picks.
- Administrators can switch Overview between All Model Results and My Picks.
- My Picks history persists across days and devices and separates pending from
  scored selections.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html was updated to disclose account-linked NHL model-pick
  history. Documents/tos.html was checked and requires no change because NHL
  Analytics still does not place wagers or connect to a sportsbook.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-01
==============================
NHL Analytics · Version 0.3.8: Goal-Scaled Expected Difference

Converts the Today page’s Expected Difference from the model’s raw score into an estimated goal margin by dividing by the prediction model’s 0.6 goalValue, while leaving the underlying model output unchanged.

- Expected Difference now displays as a goal-scaled margin.
- Uses the current NHL-Predictions goalValue of 0.6.
- Conversion is display-only: raw expected difference / 0.6.
- Underlying prediction output and model calculations are unchanged.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release changes numerical presentation only.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-02
==============================
NHL Analytics · Version 0.3.9: Model vs User Analytics Separation

Finalizes the NHL Analytics split so Overview is entirely model-generated performance for the selected season—including overall, moneyline, player-pick, 7-day, and 30-day accuracy—while Betting is entirely the signed-in user’s selected-pick performance and history; administrator access and Model Diagnostics remain unchanged.

- Overview is now entirely model-generated analytics for the selected season:
  model accuracy cards, model-pick graph, model Recent Windows, and tracked
  model betting predictions.
- Overview top cards also show Last 7 Days and Last 30 Days model-pick accuracy,
  while the Recent Windows table continues to show 7 / 14 / 30 / 60 days.
- Betting is now entirely user-selected analytics: personal performance cards,
  My Pick Accuracy Over Time, personal Recent Windows, and Latest Selected Picks.
- Removed the obsolete Overview All Model Results / My Picks selector because
  user-selected analytics now live entirely on Betting.
- Admin-only Model Diagnostics and administrator permissions remain unchanged.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this only reorganizes existing NHL analytics.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-02
==============================
NHL Analytics · Version 0.3.10: Expected Shots & Overtime Prediction Detail

Adds each player’s expected shots to the expandable player-prediction tables using the third value already supplied by the NHL model, and preserves overtime-win predictions in the Today display without creating separate shot or overtime betting selections.

- Player Prediction rows now show Expected Shots from the third value exported
  for each player by the NHL prediction model.
- Expected Shots is display-only; no shot pick selection, bet tracking, result
  tracking, or accuracy calculations were added.
- OTW predictions now display "Overtime Win" next to the predicted winner while
  keeping the selectable team pick as the same Moneyline selection.
- Overview remains model-only analytics and Betting remains user-selected
  analytics.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release displays additional existing model
  output and does not introduce new data collection or wagering integration.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-02
==============================
NHL Analytics · Version 0.3.11: Recent Window Card Cleanup

Removes the redundant Last 7 Days and Last 30 Days metric cards from both Overview and Betting, keeping Recent Windows as the single place for rolling-period performance while preserving the model-versus-user analytics split.

- Overview now shows only Moneyline Accuracy, Player Pick Accuracy, and Overall
  Accuracy as top metric cards.
- Betting now shows only Overall Accuracy, Picks, and Scored Picks as top metric
  cards.
- Last 7 Days and Last 30 Days cards were removed from both pages because the
  Recent Windows tables already provide rolling-period performance.
- Model Recent Windows on Overview and user Recent Windows on Betting remain
  unchanged.
- Expected Shots and overtime prediction detail from 0.3.10 remain unchanged.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release only removes redundant presentation.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-05
==============================
NHL Analytics · Version 0.3.12: Grouped Betting History Drilldown

Groups Overview’s Tracked Betting Predictions by day, adds daily model-pick accuracy summaries, and lets each game expand to show every model-selected bet with its Won, Lost, or Pending result while preserving the existing season filter.

- Overview Tracked Betting Predictions is now grouped by day.
- Each day displays correct / total model picks and daily accuracy.
- Days expand into games, and each game displays its own correct / total picks
  and accuracy.
- Games expand into individual model picks labeled Won, Lost, or Pending.
- The Overview season selector continues to filter the grouped history.
- Overview remains model-only and Betting remains user-selected analytics.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release reorganizes existing model-result
  presentation only.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-05
==============================
NHL Analytics · Version 0.3.13: Expandable Game History

Reworks the Games page into expandable per-game history cards, keeping the existing season, search, team, date, and load-more controls while revealing each game’s stored prediction details and model betting results on demand.

- Games now uses expandable per-game history instead of a flat table.
- Each collapsed game shows its date, matchup, predicted winner, and model-pick
  accuracy summary.
- Opening a game shows prediction details, expected goal difference, goalies,
  expected point scorers, and each model betting pick with Won / Lost / Pending.
- Games is not grouped by day.
- Existing season/search/team/date filters and Load More remain unchanged.
- Overview’s grouped betting history and Betting’s user-specific analytics remain
  unchanged.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release only reorganizes existing model-result
  presentation.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG · 2026-10-06
==============================
NHL Analytics · Version 0.3.14: Daily Accuracy Charts

Adds separate Accuracy by Day graphs to Overview and Betting while preserving Accuracy Over Time as a cumulative trend, with each daily point showing the percentage of scored bets that were correct on that calendar day using a fixed 0–100% scale.

- Overview now has separate cumulative Model Pick Accuracy Over Time and
  standalone Model Accuracy by Day graphs.
- Betting now has separate cumulative My Pick Accuracy Over Time and standalone
  My Accuracy by Day graphs for the signed-in user's selected picks.
- Accuracy graphs use date-based X-axis ticks and a fixed 0–100% percentage
  Y-axis.
- Overview's selected season controls both model graphs.
- Recent Windows and all existing history/detail views remain unchanged.
- Dashboard/projects.json was checked and does not require a change.
- Documents/privacy.html and Documents/tos.html were checked; no legal-text
  change is required because this release only adds visualizations of already
  stored accuracy results.
- My Dashboard remains Version 0.10.11 because the Dashboard itself only
  receives this project changelog entry.


PROJECT CHANGELOG
=================
Version 0.4.0: Nova-Assisted Job Applications
- Enables the authenticated application review workspace at /Projects/Dashboard/Jobs/ using Supabase; no Tailscale or private Pi Jobs API required.
- Main Admin explicitly assigns eligible jobs and immutable application requirements to the verified Nova account, requests corrections, approves the exact final revision and revokes assignments.
- Nova reads and prepares only her authorized assignments. Other AI Helpers do not inherit application access. Employer listing snapshots remain read-only.
- Required answers, sources, documents, cover letters, unresolved questions/input markers, consent and attestation review gate final approval. Optional questions explicitly choose Answer or Skip.
- Saved edits invalidate final approval; optimistic version checks reject stale edits. Approval is bound to content, version and expiry. Assignment, edits, corrections, approvals and revocation are recorded in activity history.
- Preserves the Main Admin legacy Jobs workspace, all eight existing jobs and Nova's existing preparation draft. No automatic draft import or status synchronization between legacy and new application tables.
- Real submissions, employer-site automation and recurring preparation tasks remain disabled. No submission controls or mock execution controls are exposed in the authenticated interface.
- Dashboard stays 0.11.4 and Streaming stays 0.7.2. No new database migration, permission grant, credentials or private records are part of this static release.


PROJECT CHANGELOG
Version 0.4.0: Main Admin Listing Availability Review
- Adds Main Admin-only Check listing availability controls at the public Jobs route. Saved jobs are explicitly not labeled as confirmed-closed listings; on-hold jobs remain unchanged.
- Requires review of the exact original employer/authorized ATS closure notice, a recent timestamp, explicit confirmations and typed job ID before removal. Open listings are kept; inaccessible, ambiguous or contradictory evidence cannot authorize removal.
- Uses the already-installed Main Admin-guarded RPC to create a private full-record/history recovery backup and remove only that selected listing atomically. Stale versions, non-admin callers and application-linked jobs stop the operation.
- Adds frozen in-flight controls, no automatic retry after unknown outcomes, explicit reload/reconciliation, and immediate clearing on account/session changes.
- Preserves Horizon Media on hold, its original preparation draft, revoked assignment and audit. Nova cannot delete jobs or read recovery backups. No synthetic listing is deployed.
- Documents private backup/evidence retention, operator recovery and the distinction between active-list removal and complete data erasure.
- Keeps Dashboard 0.11.4, Jobs 0.4.0 and Streaming 0.7.2. No new migration or permission change needed for this static release. No automatic search, preparation schedule or employer submission enabled.


PROJECT CHANGELOG
=================
Version 0.4.1: Clearer Jobs Workspace
- Adds direct navigation between Applications, Recommendations, Saved jobs and listing availability, with sections staying on one page instead of nested overlays.
- Adds searchable recommendation cards, friendly status filters and a mobile saved-job picker; preserves accepted decisions and prompts before discarding unsaved recommendation edits.
- Replaces pipe-separated assignment syntax with a guided form for the actual employer questions/documents. No practice defaults or preselected job; explicit requirement review and selected-company confirmation are required before assignment.
- Shows company/job names, plain-language application status, next steps and readiness checks. Employer information stays read-only under expandable job details; history uses readable dates and action names.
- Hides revoked assignments by default while keeping past assignments/history available. Jobs with application records show a clear protection message instead of an unusable removal form.
- Improves touch targets, input sizing, keyboard focus, narrow-screen wrapping, sticky navigation and desktop layouts; keeps unsaved work when switching sections or receiving same-account sign-in notifications.
- Retains existing Supabase RPCs, version conflicts, approval invalidation, Main Admin/Nova boundaries, private data and disabled real submissions. No database migration, new permission, recurring task or automated search is added.
- Keeps Dashboard at 0.11.4 and Streaming at 0.7.2. Updates Jobs and Dashboard documentation/changelog; projects.json and privacy/terms reviewed without changing their behavior or data-processing scope.


PROJECT CHANGELOG
Version 0.5.0: Quick Decisions and Nova Preparation
- Adds Approve and Decline directly to recommendation cards; no expanded decision form is needed.
- Approve atomically records the Main Admin decision and a request assigned only to verified Nova. Decline withdraws pending preparation; started applications require explicit application revocation instead.
- Nova records a fresh exact-listing open check and discovers actual requirements before creating draft fields. Main Admin no longer has to transcribe those requirements to start preparation.
- Preserves existing final review, required-input gates, approval invalidation, optimistic revisions and disabled real submissions. Approval of preparation is never approval of submission.
- Adds a disabled-by-default private queue and guarded RPC prototype with audit history, same-request replay handling and duplicate-source protection. The additive migration is installed with its feature off; existing policies and function grants are preserved.
- Shows honest queue status: Nova sees work on opening/refreshing Jobs. Automatic wake-up, scheduled work, a custom connector and employer-site submission are not implemented or enabled.
- Keeps Dashboard 0.11.4 and Streaming 0.7.2; existing Jobs records, drafts and recommendations remain untouched in production.


PROJECT CHANGELOG
Version 0.5.1: Verified Application Requirements
- Replaces null/untitled application labels with a safe source-host fallback and a visible application reference; employer snapshots remain read-only and are not guessed from URL paths.
- Separates listing-based preliminary research from requirements actually observed in the employer application form. New Nova queue drafts cannot pass final approval solely by clearing outstanding questions.
- Adds explicit actual-form evidence and version-checked requirement reconciliation. Earlier requirements and research drafts are retained in private application history before revision, with approvals cleared.
- Requires Main Admin review of full document text rather than treating a nonblank resume summary as a complete document. Text editing does not upload a resume file; any later content edit invalidates document review and final approval.
- Keeps unverified cover-letter, question, consent and attestation requirements visibly unknown. Blocks final approval and mock dispatch server-side until the new verification gates pass.
- Preserves the existing Mets draft and legacy Main Admin-defined workflow. No new table/RLS policy, real submission, automatic wake-up, recurring task or Pi service change.
- Keeps Dashboard 0.11.4 and Streaming 0.7.2. Matching function updates installed and public publication approved; existing draft records are not rewritten.

Version 0.6.0: Employer Account Setup
- Adds an account-setup attention list for Main Admin and per-application guidance to use Muse’s secure credential card.
- Nova can record an employer-account blocker; Dylan can report setup completed; only Nova’s access-confirmation control removes that blocker after an explicit successful-sign-in confirmation.
- Account blockers use existing outstanding questions, preserving server-side final-approval gates, revision checks and activity history. Saving any account update clears previous approval.
- Preserves application answers, documents, other outstanding questions and employer snapshots. No passwords, credential relay, automatic wake-up, account creation or real submission is implemented.
- No database migration or permission change. Dashboard stays 0.11.4; Streaming stays 0.7.2. Publication approved; authenticated handoff testing remains pending.

Version 0.6.1: Reliable Account Setup Confirmation
- Replaces native browser pop-ups for account updates with visible on-page Confirm account update / Cancel account update controls.
- Request secure account setup now opens a review panel; only confirmation saves. Shows saving, cancellation, version-conflict and uncertain-save feedback instead of silently returning.
- Protects pending account edits during navigation and prevents a separate draft save from overwriting a pending request. Cancelling clears the unsaved URL; failed saves preserve it.
- Preserves existing questions, application content, version checks, approval invalidation and server-side access controls. No database, credential, permission, wake-up or submission change.
- Keeps Dashboard 0.11.4 and Streaming 0.7.2. Publication approved; authenticated Muse/iPhone verification pending.

Version 0.6.2: Partial Application Form Inspections
- Separates partial observations from complete inspection. Partial is the default and stores observed fields in private history without replacing active requirements or draft content.
- Requires explicit complete coverage, inspected/total step counts, all-question/document confirmation and no unknown sections before a new form inspection can satisfy verification.
- Adds protocol-checked, server-side verification. Older clients can no longer silently certify a partial form through the legacy recording RPC. Existing Nova-discovered form proofs require explicit reinspection; legacy Main Admin-defined assignments retain their workflow.
- Adds a Main Admin-only, version-checked correction action that labels earlier incomplete coverage as partial, preserves current fields and all draft/research text, clears approval and records the reason and snapshots in history.
- Shows partial observations and unknown sections separately, retains earlier research, and fails closed when the matching backend is unavailable.
- Keeps Dashboard 0.11.4, Streaming 0.7.2, disabled submissions and existing RLS boundaries. Matching function update installed; static publication approved. The revision-7 application correction remains a separate Main Admin action.

EARLIER RELEASE HISTORY FROM THE IN-APP CHANGELOG
=================================================
These releases were in the Dashboard changelog (Dashboard/index.html) but not in this file.
Copied word for word from the in-app changelog on 2026-12-03, newest first.
From 2026-12-03 the in-app changelog (Dashboard/index.html) is the source of truth.
This file copies it; if the two ever differ, the in-app changelog wins.

Streaming · Version 0.7.1: Streaming Loading Reliability

Introduces a full-screen branded loading experience with percentage progress calculated from completed tracked startup operations rather than a timer. Prevents partially built carousels from showing during initial load, adds a stalled-load retry path, and ensures search loading is dismissed after completion or failure. AirPlay is not included; cross-origin embedded players do not guarantee direct video AirPlay access.

Version 0.1.1: Jobs · Private Jobs Interface

Jobs project: Adds a private Pi-hosted job review interface with job creation, accept/decline decisions, and application tracking. The job records stay on the Raspberry Pi behind Tailscale; the Jobs tile links to the private HTTPS service. The Pi still needs the 0.1.1 source pulled and the dashboard-jobs service restarted. Nova integration and full Dashboard-account authentication remain future work.

Version 0.10.7: Persistent Admin Notification Bell

Keeps the notification bell permanently visible for administrators, preserves unread counts, uses a centered Dashboard-style notification popup on web and the installed Home Screen app, and keeps account-request approval and decline actions accessible inside the notification experience.

Version 0.10.6: Reliable Admin Notifications & Notification Center

Fixes admin push-device registration so enabled devices are saved and verified in Supabase, adds a visible Dashboard notification bell with unread counts and account-request links, and keeps approval requests accessible in-app even when a push notification is missed.

Version 0.10.5: Account Request & Signup Initialization Fix

Fixes the account request and signup initialization issue that could prevent the login flow from initializing correctly.

Version 0.9.1: Connected Account Recovery & Account Selection

Adds a Refresh Connected Accounts action in Settings to reload saved Google and Microsoft connections, re-fetch available account data, and repopulate Calendar-related account state after cache clears or stale sessions. OAuth account connections now request explicit account selection where supported so linking Google, Microsoft, and future providers is less likely to auto-sign into the wrong account. Also refreshes the PWA cache path so Home Screen installs pick up the corrected authentication files.

Version 0.9.0: Reviews Library & Streaming Review Queue

Introduces the Reviews project with automatic movie, TV, and book metadata, poster and cover artwork, and a personal review library backed by Supabase. Finished Streaming movies and completed TV seasons automatically appear in a review queue, while season reviews remain grouped under their parent show. Review data is private to each signed-in user and the original Google Form questions are retained as the opinion-focused review fields.

Version 0.7.0: Dashboard Performance Optimization

Optimizes My Dashboard without changing its existing features or workflows. Reduces startup and Streaming wait time with browser caching, shared in-flight request reuse, fewer duplicate Supabase/TMDB calls, batched availability processing, and smarter TV refresh checks while preserving current Dashboard, Streaming, Projects, Settings, account, and playback behavior.

Version 0.5.5: Project Access Enforcement & Shared Auth Alignment

Aligns protected Dashboard projects with the shared authentication layer introduced in 0.5.4. Project pages now use the centralized Dashboard session and project-access checks consistently, and accounts without permission for a requested project are returned to the Dashboard. Bug Fixes: sends project-access denials back to Dashboard/index.html, preserves same-origin login return routing, aligns protected projects with the shared auth/config files, keeps projects.json as the single project catalog, and corrects Login path wording.

Version 0.5.4: Centralized Login & Shared Authentication

Introduces a dedicated My Dashboard login screen and reusable authentication layer for the Dashboard and protected projects. Signed-in sessions are shared across Dashboard projects, direct project URLs send unauthenticated users to the centralized Login page and return them to the original same-origin page after login, and the shared authentication layer exposes the current Supabase user plus reusable project-access verification for future account-backed projects. Bug Fixes: replaces the Dashboard homepage as the primary login screen for protected projects, blocks external authentication return URLs, preserves existing Supabase sessions, and keeps projects.json as the single project catalog.

Version 0.5.3: Projects JSON as Single Source

Bug Fixes: Removes the hard-coded Projects fallback and makes Dashboard/projects.json the only source for project definitions. The Projects Hub loads ./projects.json directly, resolves project folders relative to the Dashboard directory, and shows a clear error if the JSON file is missing or invalid instead of silently recreating stale project tiles.

Version 0.5.2: Project Groups & Access Controls

Adds administrator-managed project permissions to the Projects Hub. Admin Settings includes group creation, account membership management, and per-project visibility controls for Everyone, Admins Only, or selected groups. Project visibility is stored in Supabase and the Projects launcher filters its tiles for the signed-in account while Admin View continues to show all projects for management and testing.

Version 0.5.1: Dashboard Folder Migration Fix

Bug Fixes: Updates My Dashboard for the live folder rename from Projects/Custom-UI to Projects/Dashboard while preserving the immutable 0.4.2 historical source path required by the Projects Hub loader. Live OAuth redirects derive from the current Dashboard URL and project loading resolves from Dashboard/projects.json.

Version 0.5.0: Projects Hub & Project Launcher

Introduces the Projects feature cycle with a new Projects dashboard tile and an in-dashboard project launcher while preserving the 0.4.2 Automatic Admin View behavior.

Version 0.4.2: Automatic Admin View

Automatically opens verified administrator accounts in Admin View after secure Supabase role verification, while keeping the Regular/Admin toggle available for previewing the standard-user experience. Also aligns shared tile-visibility reads and saves with the dashboard_settings table schema so Admin tile controls use the existing Supabase configuration correctly.

Version 0.4.1: Admin Tile Visibility Controls

Adds an Admin section to Settings for managing dashboard tile access without editing code. Verified administrators in Admin View can set each tile to Visible to All or Admin Only, with the shared visibility rules saved in Supabase so they apply consistently across users and devices. Admin-only tiles remain hidden in Regular View and for non-admin accounts.

Version 0.4.0: Admin Controls & Role-Based Views

Adds the first My Dashboard administrator system using secure Supabase account roles. Administrators can switch between Regular View and Admin View from the account bar to preview the dashboard as a standard user or reveal administrator-only tiles and controls. Admin status is verified through the authenticated Supabase account rather than trusted browser state, establishing the foundation for protected administrative features and future user management.

Version 0.3.15: Floating File Selection Controls

Moves the Services and Combined file-selection controls into a floating bottom overlay so selecting a file or folder no longer changes the height or shifts the Files layout, while keeping Open, Rename, Move, and Delete/Remove actions immediately available.

Version 0.3.14: Combined Provider Folder Navigation

Keeps provider-folder browsing inside Combined instead of switching to Services, and lets any folder shown in Combined be deleted virtually. Deleting a Google Drive, iCloud Drive, or Dashboard-created folder promotes its contents into the parent Combined layer while leaving the original provider folder and files untouched.

Version 0.3.13: Persistent iCloud Device Connections

Keeps iCloud Drive visible across My Dashboard devices by saving account-level iCloud connection state to the Dashboard account while keeping each browser’s actual folder permission local. New devices now show Connect on This Device and clear permission status instead of hiding iCloud, preserving live local access without copying iCloud files into Supabase.

Version 0.3.12: Dashboard Performance Optimization

Optimizes My Dashboard without changing its existing features or workflows. Adds cached static DOM lookups for frequently reused elements, reduces repeated Google Drive account filtering during Combined rendering, warms the Supabase CDN connection earlier, and removes overridden duplicate CSS to make the single-file dashboard cleaner and more efficient while preserving current Files, Calendar, Settings, and account behavior.

Version 0.3.11: Services File Actions & Selection

Brings the Combined click-to-select workflow into Services with Open, Rename, Move, and Delete controls for provider files and folders. Google Drive actions now support real provider changes through the dashboard backend, while iCloud uses Chrome file-system permissions where supported.

Version 0.3.10: Combined Undo History

Adds Command-Z undo plus universal click-to-select actions for Combined files and folders. Selecting any Google Drive, iCloud, or Dashboard-created item reveals Open, Rename, Move, and Remove/Delete controls, while Move supports the full virtual Combined hierarchy without changing real cloud paths.

Version 0.3.9: Combined File System & Organization

Adds a persistent virtual file system to Combined with Dashboard folders, working drag-and-drop movement and reordering for files and folders, nested folders, file-on-file folder creation, folder deletion, and Remove from Combined controls that never delete or move the original Google Drive or iCloud Drive items.

Version 0.3.8: Services & Combined Files Views

Simplifies Files navigation to two modes by renaming Provider to Services, renaming Unified: Mixed to Combined, and removing the separate Unified: Services view while preserving provider/account browsing and the cross-provider combined file view.

Version 0.3.7: Connected Files Navigation

Redesigns Files around connected provider accounts with per-account toggles, provider-level combined browsing, and Unified Mixed filtering so only enabled Google Drive, iCloud Drive, and future OneDrive sources contribute to the combined file system.

Version 0.3.6: Persistent Multi-Account Google Drive

Adds persistent Google Drive access through the existing Supabase Google backend, per-account Drive browsing, an All Google Drives combined view, automatic token refresh, and Unified Mixed loading across all connected Google Drive accounts while preserving live iCloud Drive behavior.

Version 0.3.5: Built-in Changelog & Version Cleanup

Adds the Changelog directly to My Dashboard with a reusable release table, version downloads, historical Run buttons, and synchronized version references throughout the dashboard.

Version 0.3.4: Live iCloud Drive Integration

Adds a working local iCloud Drive provider for supported Mac browsers, saved folder access, automatic live rescanning, iCloud folder navigation, and iCloud content in the Unified Mixed view.

Version 0.3.3: Unified Files & Google Drive Integration

Introduces the Files feature cycle with the temporary file manager, provider navigation, read-only Google Drive access, and the first Unified Services and Unified Mixed views.

Version 0.2.1: Apple Music Access & Amazon Music Handling

Improves provider-specific Music behavior by opening Apple Music web access and adding dedicated unsupported handling and clearer messaging for Amazon Music.

Version 0.2.0: Music Integration & Dashboard Settings

Begins the Music integration cycle with the Music sidebar proof of concept, provider settings, internal Settings, Microsoft beta account linking, Calendar account controls, and Calendar navigation improvements.
