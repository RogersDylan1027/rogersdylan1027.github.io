// NHL Analytics: Prospects. Drafted and undrafted players in one list, by their chance of making the NHL in five seasons:
// 100 games for a skater, 50 for a goalie.
// Reads data/prospects/index.json, written by draft/build_prospects_page.py in NHL-Predictions (results only).
(() => {
  "use strict";
  const URL_ = "./data/prospects/index.json?v=0.9.1", STEP = 50;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const num = (n, one, many) => n.toLocaleString("en-US") + " " + (n === 1 ? one : many);
  const day = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const S = { d: null, order: null, v: 0, st: "", pos: "", lg: "", q: "", old: 0, n: STEP, started: false };
  // A player: [name, position, league, age, GP, G, A, status, chance, stats-only rank, stats-only chance, NHL games, old seasons]; his place in the list is his rank.
  // A goalie has shots faced and save percentage (932 is .932) in place of G and A. Old seasons: "" when his newest season is this one, else like "2025-26" or "2022-24".
  // Status: [year, pick, team] if drafted, 0 if passed over, or the year of his first draft.
  const kind = r => Array.isArray(r[7]) ? "d" : r[7] ? "n" : "u";
  const status = r => ({ d: () => "Drafted " + r[7][0] + ", #" + r[7][1] + " " + r[7][2], u: () => "Undrafted", n: () => "First draft in " + r[7] })[kind(r)]();
  const pct = x => x < 1 ? "under 1%" : x + "%";
  const chance = r => S.v ? r[10] : r[8], rank = r => S.v ? r[9] : r.rank;
  const row = r => '<li><b>' + rank(r) + "</b><div><strong>" + esc(r[0]) + "</strong>" + (r[12] ? ' <span class="old-tag">Old stats: ' + esc(r[12]) + "</span>" : "") + "<small>" + r[1] + ", " + esc(r[2]) + ", age " + r[3] + " · " + r[4] + " GP, " + (r[1] === "G" ? r[5].toLocaleString("en-US") + " shots, ." + String(r[6]).padStart(3, "0") : r[5] + " G, " + r[6] + " A") + "</small><small><i class=\"" + kind(r) + '">' + esc(status(r)) + "</i>" + (r[11] ? " " + num(r[11], "NHL game", "NHL games") : "") + (r[4] < (r[1] === "G" ? 10 : 15) ? " <em>Few games</em>" : "") + '</small></div><span class="pr-pct"><strong>' + pct(chance(r)) + '</strong><span class="pr-bar" aria-hidden="true"><i style="width:' + Math.max(1, chance(r)) + '%"></i></span></span></li>';
  const why = u => u[5] ? "In the NHL this season, " + num(u[5], "game", "games") : u[6] ? "Has stats, but no birth date" : "No stats this season in the leagues covered";
  const missing = u => "<li><strong>" + esc(u[0]) + "</strong><small>" + u[1] + ", drafted " + u[2] + ", #" + u[3] + " " + esc(u[4]) + "</small><small>" + why(u) + "</small></li>";

  async function load() {
    if (S.d) return;
    const r = await fetch(URL_, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const d = await r.json(); d.rows.forEach((x, i) => { x.rank = i + 1; x.key = fold(x[0]); });
    S.order = [d.rows, d.rows.slice().sort((a, b) => a[9] - b[9])]; S.d = d;
    $("prLeague").length = 1; for (const l of ["AHL", "ECHL", "OHL", "WHL", "QMJHL", "USHL", "US program", "BCHL"]) $("prLeague").add(new Option(l)); $("prLeague").value = S.lg;
    const c = f => d.unranked.filter(f).length, first = d.unranked.filter(u => u[3] <= 32), years = d.since + " to " + d.season.slice(0, 4);
    $("prGaps").innerHTML = "<li><strong>Drafted players with no stats here:</strong> " + c(u => !u[5] && !u[6]) + " picks from " + years + ". Most are likely in college or Europe, or haven't played.</li><li><strong>In the NHL now:</strong> " + c(u => u[5]) + " picks with under 26 NHL games and no other league stats.</li><li><strong>College and Europe, undrafted:</strong> no count, because the data lists only players who reached the NHL.</li><li><strong>Other gaps:</strong> players with under 5 games, and " + d.nobirth + " with no birth date.</li><li><strong>Old stats:</strong> " + (d.old ? num(d.old, "player is", "players are") + " rated on an earlier season. The tag by the name says which." : "nobody today. Everyone here has stats from this season. A player rated on earlier ones would get a tag naming them.") + "</li>"; $("prOld").classList.toggle("hidden", !d.old);
    $("prFirst").innerHTML = first.map(missing).join(""); $("prFirstTitle").textContent = "First-round picks not ranked (" + first.length + ")";
  }
  async function render() {
    try { await load(); } catch (e) { $("prCount").textContent = ""; $("prList").innerHTML = ""; $("prMissing").innerHTML = '<div class="panel empty">The ranking could not load (' + esc(e.message) + ").</div>"; return; }
    const q = fold(S.q.trim()), hit = S.order[S.v].filter(r => (!S.st || kind(r) === S.st) && (!S.pos || r[1] === S.pos) && (!S.lg || r[2] === S.lg) && (!S.old || !r[12]) && (!q || r.key.includes(q)));
    const un = q ? S.d.unranked.filter(u => fold(u[0]).includes(q)) : [];
    $("prCount").textContent = hit.length ? num(hit.length, "player", "players") + ". Stats through " + day(S.d.stats) + ", NHL games through " + day(S.d.through) + "." : "Nobody in the ranking matches. Players with 26 or more NHL games aren't listed as prospects.";
    $("prList").innerHTML = hit.slice(0, S.n).map(row).join("");
    const left = hit.length - S.n; $("prMore").classList.toggle("hidden", left <= 0); $("prMore").textContent = "Show " + Math.min(STEP, left) + " more of " + left.toLocaleString("en-US") + " left";
    $("prMissing").innerHTML = un.length ? '<h3>Not ranked</h3><ul class="pr-un">' + un.slice(0, 20).map(missing).join("") + "</ul>" : "";
    $("prHow").textContent = S.v ? "Draft status isn't used here. It rates undrafted players too high, so use it to see what the numbers alone say." : "This season's stats, age, position and league, then whether he was drafted, how early, or passed over. Goalies are rated on save percentage, with up to two earlier seasons.";
    for (const b of document.querySelectorAll("#prospects [data-pr]")) { const [k, v] = b.dataset.pr.split(":"); b.setAttribute("aria-pressed", String(S[k]) === v); }
  }
  const set = (k, v) => { S[k] = v; S.n = STEP; render(); };
  function init() {
    if (S.started) return; S.started = true;
    $("prospects").addEventListener("click", e => { const b = e.target.closest("[data-pr]"); if (!b) return; const [k, v] = b.dataset.pr.split(":"); k === "old" ? set(k, S.old ? 0 : 1) : set(k, k === "v" ? +v : v); });
    $("prSearch").addEventListener("input", e => set("q", e.target.value));
    $("prPos").addEventListener("change", e => set("pos", e.target.value));
    $("prLeague").addEventListener("change", e => set("lg", e.target.value));
    $("prMore").addEventListener("click", () => { S.n += STEP; render(); });
    $("refreshBtn")?.addEventListener("click", () => { S.d = null; if ($("prospects").classList.contains("active")) render(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "prospects") { init(); render(); } });
  if ($("prospects")?.classList.contains("active")) { init(); render(); }
})();
