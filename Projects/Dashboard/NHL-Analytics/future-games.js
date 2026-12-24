// NHL Analytics: Future. Pick a coming date and see that day's games priced with what is known today.
// Reads data/future/games.json, written by replay/future_games.py in NHL-Predictions (results only: chances and scores). Helpers are on window.NHLA.
(() => {
  "use strict";
  const URL_ = "./data/future/games.json?v=0.7.2";
  const A = () => window.NHLA, $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const S = { doc: null, days: [], date: "", night: null, started: false, seq: 0, day: "" };
  const noon = d => new Date(d + "T12:00:00Z");
  const shift = (d, n) => { const x = noon(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const ahead = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
  const long = d => noon(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const short = d => noon(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const eastern = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const clock = t => t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "Time not set";
  const load = () => S.doc ? Promise.resolve(S.doc) : fetch(URL_, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); })
    .then(j => { S.days = [...new Set(j.games.map(g => g[0]))]; return (S.doc = j); });
  const game = r => ({ start: r[1], away: r[2], home: r[3], p: r[4] / 1000, ga: r[5] / 100, gh: r[6] / 100, b2bA: r[7], b2bH: r[8], neutral: r[9], pa: r[10], ph: r[11] });
  // Same labels and cuts as the Today tab.
  function tier(p) {
    return p < .525 ? ["Toss-up", 0] : p < .55 ? ["Slight edge", 0] : p < .62 ? ["Lean", 1] : p < .70 ? ["Solid", 2] : ["Strong", 3];
  }
  // Past seasons, 2013-14 to 2025-26: how often the pick was right when made 15, 31, 61 and 91 days ahead, and for the same games on game morning.
  // A date gets the nearest of those distances, and the line names it.
  const TESTED = [[46, "about a month", 58.7, 59.3], [76, "about two months", 58.8, 59.5], [Infinity, "about three months", 57.8, 59.5]];
  function trust(n) {
    if (n <= 23) return "In past seasons, picks made up to about two weeks ahead were right 59% of the time, the same as on game morning.";
    const [, when, right, morning] = TESTED.find(t => n <= t[0]);
    return "In past seasons, picks made " + when + " ahead were right " + right + "% of the time, against " + morning + "% on game morning.";
  }
  // One possible night: the winner is drawn from the win chance, overtime from last season's rate, and the score around the projected goals.
  function poisson(m) { let k = 0, p = Math.random(); const L = Math.exp(-m); while (p > L) { k++; p *= Math.random(); } return k; }
  function play(g, ot) {
    const homeWon = Math.random() < g.p, extra = Math.random() < ot;
    for (let i = 0; i < 5000; i++) {
      let h = poisson(g.gh), a = poisson(g.ga);
      if (extra ? h !== a : homeWon ? h <= a : a <= h) continue;
      if (extra) homeWon ? h++ : a++;
      return { h, a, homeWon, extra };
    }
    return { h: homeWon ? 3 : 2, a: homeWon ? 2 : 3, homeWon, extra };
  }

  function teamRow(g, side) {
    const home = side === "home", abv = home ? g.home : g.away, p = home ? g.p : 1 - g.p, pick = home ? g.p >= .5 : g.p < .5, b2b = home ? g.b2bH : g.b2bA;
    return '<div class="gc-team' + (pick ? " is-pick" : "") + '">' + A().teamLogo(abv, 40) + '<div class="gc-team-text"><div class="gc-team-name"><strong>' + esc(abv) + '</strong><span>' + esc(A().teamInfo(abv).name) + '</span>' +
      (home && !g.neutral ? '<em class="home-tag">Home</em>' : "") + '</div>' + (b2b ? '<div class="gc-goalie tbd">Played the day before</div>' : "") + '</div><div class="gc-pct"><strong>' + (home ? Math.round(g.p * 100) : 100 - Math.round(g.p * 100)) + '<small>%</small></strong>' +
      (pick ? '<span class="pick-tag">Model pick</span>' : "") + '</div></div>';
  }
  // Each team's likeliest scorers, the full expected lineup on request, and the lineup and goalies the numbers assume.
  function squad(abv, chances) {
    const t = S.doc.teams[abv], list = t.players.map(([name, d], i) => ({ name, d, c: chances[i] })).sort((a, b) => b.c - a.c), x = A().teamInfo(abv);
    const row = p => '<li><span class="tp-name">' + esc(p.name) + '</span><span class="tp-bar" aria-hidden="true"><i style="width:' + p.c + '%"></i></span><b>' + p.c + "%</b></li>";
    const head = '<div class="tp-head">' + A().teamLogo(abv, 18) + "<span>" + esc(abv) + "</span></div>", wrap = h => '<div class="tp-team" style="--team:' + x.color + ";--team-dark:" + x.dark + '">' + head + h + "</div>";
    return { top: wrap("<ol>" + list.slice(0, 3).map(row).join("") + "</ol>"), all: wrap("<ol>" + list.map(row).join("") + "</ol>"),
      assumes: "<li><strong>" + esc(abv) + ":</strong> skaters from " + short(t.lineup) + "; goalies " + t.goalies.map(([n, k]) => esc(n) + " " + k).join(", ") + "</li>" };
  }
  function card(g, i) {
    const sa = squad(g.away, g.pa), sh = squad(g.home, g.ph);
    const vars = (k, t) => { const x = A().teamInfo(t); return "--" + k + ":" + x.color + ";--" + k + "-dark:" + x.dark + ";"; };
    const fav = Math.max(g.p, 1 - g.p), [label, cls] = tier(fav), w = (1 - g.p) * 100, n = S.night && S.night[i];
    return '<article class="game-card gc" style="' + vars("away", g.away) + vars("home", g.home) + '" aria-label="' + esc(g.away + " at " + g.home) + '">' +
      '<header class="gc-top"><span class="gc-time">' + esc(clock(g.start)) + '</span>' + (g.neutral ? '<span class="gc-status">Neutral site</span>' : "") + '<span class="tier tier-' + cls + '">' + label + '</span></header>' +
      '<div class="gc-teams">' + teamRow(g, "away") + teamRow(g, "home") + '</div>' +
      '<div class="winbar" aria-hidden="true"><span class="wb-away" style="width:' + w.toFixed(1) + '%"></span><span class="wb-home" style="width:' + (100 - w).toFixed(1) + '%"></span></div>' +
      '<dl class="gc-facts fut-facts"><div><dt>Projected score</dt><dd>' + esc(g.away) + ' <b>' + g.ga.toFixed(2) + '</b> – <b>' + g.gh.toFixed(2) + '</b> ' + esc(g.home) + '</dd></div><div><dt>Expected margin</dt><dd>' + Math.abs(g.gh - g.ga).toFixed(2) + ' goals</dd></div></dl>' +
      (n ? '<div class="fut-night"><span>This time</span><strong>' + esc(g.away) + " " + n.a + " – " + n.h + " " + esc(g.home) + (n.extra ? " (OT)" : "") + "</strong><em>" + esc(n.homeWon ? g.home : g.away) + " win" + ((n.homeWon ? g.p : 1 - g.p) < .45 ? ", an upset" : "") + "</em></div>" : "") +
      '<section class="gc-players"><h4>Top point chances, if they play</h4><div class="tp-grid">' + sa.top + sh.top + "</div></section>" +
      '<details class="fut-more"><summary>Full lineups and what this assumes</summary><ul class="fut-assumes">' + sa.assumes + sh.assumes + '</ul><p>The number after a goalie is how many of the team’s last 10 games they started. Nobody is confirmed yet.</p><div class="tp-grid">' + sa.all + sh.all + "</div></details></article>";
  }
  function emptyDay(date, next) {
    const off = A().blackoutFor?.(date);
    return '<div class="panel empty"><p><strong>' + (off && !off.open ? esc(off.name) + ": no NHL games on " + esc(long(date)) + "." : "No NHL games on " + esc(long(date)) + ".") + '</strong></p>' +
      (next ? '<button type="button" class="secondary" data-date="' + next + '">Go to ' + esc(long(next)) + '</button>' : "") + "</div>";
  }

  const openCards = () => [...document.querySelectorAll("#futGames .fut-more")].map(d => d.open);
  async function render(keep) {
    const seq = ++S.seq; if (!keep) S.night = null;
    try {
      const doc = await load(); await A().loadBlackouts?.(); if (seq !== S.seq) return;
      const today = eastern(), days = S.days.filter(d => d > today), last = doc.last; S.day = today;
      if (!days.length) { $("futSummary").innerHTML = ""; $("futChips").innerHTML = ""; $("futGames").innerHTML = '<div class="panel empty">' + (S.days.includes(today) ? "The regular season ends today. Those games are on the Today tab." : "The regular season has no games left to simulate.") + "</div>"; return; }
      if (!S.date || S.date < today || S.date > last) S.date = days[0];
      const next = days.find(d => d > S.date), prev = days.filter(d => d < S.date).pop(), inp = $("futDate");
      inp.min = today; inp.max = last; inp.value = S.date; $("futPrev").disabled = !prev; $("futNext").disabled = !next;
      $("futPrev").dataset.date = prev || ""; $("futNext").dataset.date = next || "";
      const near = d => days.find(x => x >= d), chips = [["Next games", days[0]], ["In a week", near(shift(today, 7))], ["In a month", near(shift(today, 30))], ["In two months", near(shift(today, 60))], ["Last day", last]];
      $("futChips").innerHTML = chips.filter(([, d], i) => d && chips.findIndex(c => c[1] === d) === i).map(([l, d]) => '<button type="button" class="podds-chip' + (d === S.date ? " active" : "") + '" data-date="' + d + '">' + l + "<small>" + short(d) + "</small></button>").join("");
      const n = ahead(today, S.date), games = doc.games.filter(g => g[0] === S.date).map(game).sort((a, b) => String(a.start).localeCompare(String(b.start)));
      $("futNote").textContent = "Uses results through " + short(doc.through) + "." + (doc.postponed.length ? " Postponed, no new date yet: " + doc.postponed.map(g => g[2] + " at " + g[3]).join(", ") + "." : "");
      if (S.date === today && games.length) {
        $("futSummary").innerHTML = ""; $("futGames").innerHTML = '<div class="panel empty"><p><strong>Today’s games are on the Today tab.</strong></p><p>They use today’s lineups and confirmed goalies, so they’re better than a simulation from here.</p><button type="button" class="secondary" data-open="today">Open Today</button></div>'; return;
      }
      if (!games.length) { $("futSummary").innerHTML = ""; $("futGames").innerHTML = emptyDay(S.date, next || prev); return; }
      const pill = (v, l) => '<div class="day-pill"><strong>' + v + "</strong><span>" + l + "</span></div>", toss = games.filter(g => Math.max(g.p, 1 - g.p) < .525).length, tired = games.filter(g => g.b2bA || g.b2bH).length;
      $("futSummary").innerHTML = '<div class="day-head"><div><p class="eyebrow">' + (n === 1 ? "Tomorrow" : n + " days ahead") + "</p><h3>" + esc(long(S.date)) + '</h3></div><div class="day-pills">' + pill(games.length, games.length === 1 ? "game" : "games") +
        pill(toss, toss === 1 ? "toss-up" : "toss-ups") + (tired ? pill(tired, tired === 1 ? "back-to-back" : "back-to-backs") : "") + '</div></div><div class="fut-play"><button type="button" class="fut-btn" data-play>' + (S.night ? "Play it again" : "Play out this night") + "</button><p>" +
        (S.night ? "One possible night. Favorites won " + games.filter((g, i) => (g.p >= .5) === S.night[i].homeWon).length + " of " + games.length + " this time." : "Rolls the dice once per game, weighted by the win chances.") + '</p></div><p class="panel-note podds-note">' + trust(n) + "</p>";
      const open = keep ? openCards() : [];
      $("futGames").innerHTML = games.map(card).join("");
      document.querySelectorAll("#futGames .fut-more").forEach((d, i) => { d.open = !!open[i]; });
    } catch (e) { if (seq === S.seq) $("futGames").innerHTML = '<div class="panel empty">Future games could not load (' + esc(e.message) + ").</div>"; }
  }
  function init() {
    if (S.started) return; S.started = true;
    $("futDate").addEventListener("change", e => { if (e.target.value) { S.date = e.target.value; render(); } });
    $("future").addEventListener("click", e => {
      const b = e.target.closest("[data-date],[data-play],[data-open]"); if (!b) return;
      if (b.dataset.open) return void document.querySelector('.tab[data-view="' + b.dataset.open + '"]')?.click();
      if ("play" in b.dataset) { S.night = S.doc.games.filter(g => g[0] === S.date).map(game).sort((x, y) => String(x.start).localeCompare(String(y.start))).map(g => play(g, S.doc.otRate)); return void render(true); }
      if (b.dataset.date) { S.date = b.dataset.date; render(); }
    });
    const active = () => $("future").classList.contains("active"), again = () => { S.doc = null; if (active()) render(); };
    $("refreshBtn")?.addEventListener("click", again);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && S.day && S.day !== eastern()) again(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "future") { init(); render(); } });
  if ($("future")?.classList.contains("active")) { init(); render(); }
})();
