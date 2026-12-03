REVIEWS PROJECT

Current version
0.9.0 (Reviews was introduced in My Dashboard 0.9.0 and has not had its own
project version since; the page title reads "Reviews · My Dashboard 0.9.0")

Version 0.9.0: Reviews Library & Streaming Review Queue
Introduces the Reviews project: a personal library of movie, TV season and book
reviews with automatic titles, posters and covers. Movies and TV seasons that are
finished in Streaming appear automatically in a review queue.

Purpose
Reviews lets each signed-in user record what they thought of movies, TV seasons and
books, keeping the opinion questions from the original Google Form, and see all of
their reviews in one library.

Features
- Add Review for a Movie, a TV Season or a Book
- Title search:
  - movies and TV through TMDB (via the Dashboard's tmdb-proxy Edge Function)
  - books through Open Library search, with Open Library cover images
- TV reviews are per season; seasons with a future air date are not offered
- Review questions: stayed focused, would watch/read again, good plot, pace (1 to 5),
  ending, met expectations, favorite characters, short summary, overall rating
  (1 to 10), recommend, spoilers, and optional comma-separated tags
- Saving a review for a title (and season) that already has one updates that
  review instead of making a duplicate
- Your Reviews library with All, Movies, TV and Books filters; TV season reviews
  are grouped under one card per show
- Review detail view with genres and every season's review
- From Streaming queue: finished movies, and TV seasons where every episode has
  aired and been marked watched in Streaming, appear automatically until they are
  reviewed or dismissed
- Review and Dismiss actions on queue cards, and a Refresh button

Architecture
- Single page: Reviews/index.html (inline CSS and JavaScript, no build step)
- Uses the shared Dashboard scripts ../dashboard-config.js,
  ../dashboard-auth.js (data-dashboard-project="reviews") and
  ../dashboard-streaming.js (TMDB lookups through tmdb-proxy)
- Reads and writes go straight from the browser to Supabase through the
  window.DashboardAuth client, filtered to the signed-in user's id

Dependencies
- supabase-js, loaded by dashboard-auth.js from the URL in dashboard-config.js
  (pinned to 2.116.0 there)
- Supabase Edge Function tmdb-proxy (TMDB data and image paths)
- TMDB image CDN (image.tmdb.org) for posters
- Open Library search API and covers (openlibrary.org, covers.openlibrary.org)

Database requirements (Supabase, public schema)
- reviews: one row per review (media type, source and source id, tmdb_id,
  season_number, title and artwork fields, genres, the answers above,
  overall_rating, tags, timestamps)
- review_queue_dismissals: queue items the user dismissed
  (unique per user_id, media_type, tmdb_id, season_number)
- Reads Streaming tables user_title_state and episode_progress to build the queue
Row Level Security is on for reviews and review_queue_dismissals. Their policies
allow a user to select, insert, update and delete only their own rows
(verified 2026-11-30).

Permissions
- Requires a signed-in, approved Dashboard account with access to the reviews
  project (dashboard_project_access, checked by dashboard-auth.js)
- Each user sees and edits only their own reviews and dismissals

Configuration
- Project registry entry in projects.json: id reviews, name Reviews,
  folder Reviews, icon ⭐
- Script tags use the ?v=0.9.0 cache reference

Testing
- No automated tests exist in the repository for Reviews.
- Manual checks after a change: sign in, add a movie, a TV season and a book
  review, edit one by reviewing the same title again, check the library filters
  and TV grouping, finish a movie in Streaming and confirm it appears in the queue,
  then dismiss a queue item. Check on desktop and iPhone.

Known limitations
- There is no way to delete a review from the page.
- The queue checks TMDB season details one season at a time, so it can load
  slowly when there is a lot of Streaming history.
- TMDB terms ask for attribution; no TMDB attribution is shown on the page yet.
- Reviews has no separate project version number yet.

Development plans
- None recorded in the repository.

Status
Version 0.9.0 is on main (commit b4e32f72, 2026-09-12) and served by GitHub Pages.

Files
- index.html: Reviews page
- README.txt: Reviews project notes
