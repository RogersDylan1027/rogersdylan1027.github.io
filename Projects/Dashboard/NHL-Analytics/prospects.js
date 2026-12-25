// NHL Analytics: Prospects. Drafted and undrafted players in one list, by their chance of making the NHL in five seasons:
// 100 games for a skater, 50 for a goalie.
// Reads data/prospects/index.json, written by draft/build_prospects_page.py in NHL-Predictions (results only).
(() => {
  "use strict";
  const URL_ = "./data/prospects/index.json?v=0.9.5", STEP = 50;
  // A draft year after the latest one is offered only with ENOUGH players first eligible that year, and at most AHEAD drafts out:
  // the furthest that past seasons can check. The page opens on the latest draft.
  const ENOUGH = 100, AHEAD = 2;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const num = (n, one, many) => n.toLocaleString("en-US") + " " + (n === 1 ? one : many);
  const day = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const S = { d: null, order: null, v: 0, st: "", pos: "", lg: "", q: "", yr: 0, years: [], tm: "", old: 0, n: STEP, started: false };
  // Teams by who drafted a player. Arizona's picks went to Utah with the team.
  const MOVED = { ARI: "UTA" }, TEAMS = { ANA: "Anaheim Ducks", BOS: "Boston Bruins", BUF: "Buffalo Sabres", CGY: "Calgary Flames", CAR: "Carolina Hurricanes", CHI: "Chicago Blackhawks", COL: "Colorado Avalanche", CBJ: "Columbus Blue Jackets", DAL: "Dallas Stars", DET: "Detroit Red Wings", EDM: "Edmonton Oilers", FLA: "Florida Panthers", LAK: "Los Angeles Kings", MIN: "Minnesota Wild", MTL: "Montréal Canadiens", NSH: "Nashville Predators", NJD: "New Jersey Devils", NYI: "New York Islanders", NYR: "New York Rangers", OTT: "Ottawa Senators", PHI: "Philadelphia Flyers", PIT: "Pittsburgh Penguins", SJS: "San Jose Sharks", SEA: "Seattle Kraken", STL: "St. Louis Blues", TBL: "Tampa Bay Lightning", TOR: "Toronto Maple Leafs", UTA: "Utah Mammoth", VAN: "Vancouver Canucks", VGK: "Vegas Golden Knights", WSH: "Washington Capitals", WPG: "Winnipeg Jets" };
  const team = t => MOVED[t] || t, teamOf = r => Array.isArray(r[7]) ? team(r[7][2]) : "";
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  // A player: [name, position, league, age, GP, G, A, status, chance, stats-only rank, stats-only chance, NHL games, old seasons, 1 if his chance is held at 80%]; his place in the list is his rank when every year is in.
  // A goalie has shots faced and save percentage (932 is .932) in place of G and A. Old seasons: "" when his newest season is this one, else like "2025-26" or "2022-24".
  // Status: [year, pick, team] if drafted, 0 if passed over, or the year of his first draft.
  const kind = r => Array.isArray(r[7]) ? "d" : r[7] ? "n" : "u";
  const status = r => ({ d: () => "Drafted " + r[7][0] + ", #" + r[7][1] + " " + r[7][2], u: () => "Undrafted", n: () => "First draft in " + r[7] })[kind(r)]();
  const pct = x => x < 1 ? "under 1%" : x + "%";
  const chance = r => S.v ? r[10] : r[8];
  // Eligible by the chosen draft: drafted, passed over, or first eligible that year or before.
  const by = (r, y) => kind(r) !== "n" || r[7] <= y;
  const row = (r, place, spot) => '<li><b>' + place + "</b><div><strong>" + esc(r[0]) + "</strong>" + (r[12] ? ' <span class="old-tag">Old stats: ' + esc(r[12]) + "</span>" : "") + "<small>" + r[1] + ", " + esc(r[2]) + ", age " + r[3] + " · " + r[4] + " GP, " + (r[1] === "G" ? r[5].toLocaleString("en-US") + " shots, ." + String(r[6]).padStart(3, "0") : r[5] + " G, " + r[6] + " A") + "</small><small><i class=\"" + kind(r) + '">' + esc(status(r)) + "</i>" + (r[11] ? " " + num(r[11], "NHL game", "NHL games") : "") + (r[4] < (r[1] === "G" ? 10 : 15) ? " <em>Few games</em>" : "") + "</small>" + (r[13] && !S.v ? "<small>Shown as 80% or more. Too few past players like him to say how much more.</small>" : "") + (spot ? '<small class="pr-spot">' + spot + "</small>" : "") + '</div><span class="pr-pct"><strong>' + pct(chance(r)) + (r[13] && !S.v ? "+" : "") + '</strong><span class="pr-bar" aria-hidden="true"><i style="width:' + Math.max(1, chance(r)) + '%"></i></span></span></li>';
  const why = u => u[5] ? "In the NHL this season, " + num(u[5], "game", "games") : u[6] ? "Has stats, but no birth date" : "No stats this season in the leagues covered";
  const missing = u => "<li><strong>" + esc(u[0]) + "</strong><small>" + u[1] + ", drafted " + u[2] + ", #" + u[3] + " " + esc(u[4]) + "</small><small>" + why(u) + "</small></li>";

  async function load() {
    if (S.d) return;
    const r = await fetch(URL_, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const d = await r.json(); d.rows.forEach(x => { x.key = fold(x[0]); });
    S.order = [d.rows, d.rows.slice().sort((a, b) => a[9] - b[9])]; S.d = d;
    $("prLeague").length = 1; for (const l of ["AHL", "ECHL", "OHL", "WHL", "QMJHL", "USHL", "US program", "BCHL", "College"]) $("prLeague").add(new Option(l)); $("prLeague").value = S.lg;
    $("prTeam").length = 1; for (const t in TEAMS) $("prTeam").add(new Option(TEAMS[t], t)); $("prTeam").value = S.tm;
    const latest = +d.season.slice(0, 4), count = y => d.rows.filter(r => r[7] === y).length; S.years = [latest];
    for (let y = latest + 1; y <= latest + AHEAD && count(y) >= ENOUGH; y++) S.years.push(y);
    if (!S.years.includes(S.yr)) S.yr = latest;
    $("prYear").innerHTML = ""; for (const y of S.years) $("prYear").add(new Option("Up to " + y, y)); $("prYear").value = S.yr;
    const c = f => d.unranked.filter(f).length, first = d.unranked.filter(u => u[3] <= 32), last = S.years[S.years.length - 1], years = d.since + " to " + d.season.slice(0, 4);
    $("prGaps").innerHTML = "<li><strong>Drafted players with no stats here:</strong> " + c(u => !u[5] && !u[6]) + " picks from " + years + ". Most are likely in Europe or college, or haven't played.</li><li><strong>In the NHL now:</strong> " + c(u => u[5]) + " picks with under 26 NHL games and no other league stats.</li><li><strong>Europe, undrafted:</strong> no count, because the data only has Europeans a team picked.</li><li><strong>College:</strong> goalies, and skaters whose stats from last season aren’t in our data. Older college stats are left out, because too few past players can test them.</li><li><strong>Other gaps:</strong> players with under 5 games, and " + d.nobirth + " with no birth date.</li><li><strong>Later drafts:</strong> " + (d.rows.some(r => r[7] > last) ? num(d.rows.filter(r => r[7] > last).length, "player", "players") + " past " + last + " can’t be picked yet. " : "") + "A draft year is offered once " + ENOUGH + " players first eligible that year are rated, and at most two drafts ahead, the furthest that past seasons can check.</li><li><strong>Old stats:</strong> " + (d.old ? num(d.old, "player is", "players are") + " rated on an earlier season. The tag by the name says which." + (d.old === d.college ? " All of them are college skaters, because our college stats stop before this season." : "") : "nobody today. Everyone here has stats from this season. A player rated on earlier ones would get a tag naming them.") + "</li>"; $("prOld").classList.toggle("hidden", !d.old);
    $("prFirst").innerHTML = first.map(missing).join(""); $("prFirstTitle").textContent = "First-round picks not ranked (" + first.length + ")";
  }
  async function render() {
    try { await load(); } catch (e) { $("prCount").textContent = ""; $("prList").innerHTML = ""; $("prMissing").innerHTML = '<div class="panel empty">The ranking could not load (' + esc(e.message) + ").</div>"; return; }
    const q = fold(S.q.trim()), list = S.order[S.v].filter(r => by(r, S.yr)), place = new Map(list.map((r, i) => [r, i + 1])), hit = list.filter(r => (!S.tm || teamOf(r) === S.tm) && (!S.st || kind(r) === S.st) && (!S.pos || r[1] === S.pos) && (!S.lg || r[2] === S.lg) && (!S.old || !r[12]) && (!q || r.key.includes(q)));
    const own = S.tm ? list.filter(r => teamOf(r) === S.tm) : [], name = TEAMS[S.tm], none = S.tm && (S.st === "u" || S.st === "n");
    // Picks who can't be ranked: by name, by team, or both. They have no league here, so a league filter leaves them out.
    const un = (q || S.tm) && !(S.tm && (none || S.lg)) ? S.d.unranked.filter(u => (!S.tm || team(u[4]) === S.tm) && (!q || fold(u[0]).includes(q)) && (!S.tm || !S.pos || u[1] === S.pos)) : [];
    const later = q ? S.order[S.v].filter(r => !by(r, S.yr) && r.key.includes(q)) : [], last = S.years[S.years.length - 1];
    if (S.tm) un.sort((a, b) => b[2] - a[2] || a[3] - b[3]);
    $("prCount").textContent = hit.length ? num(hit.length, "player", "players") + ", ranked among the " + list.length.toLocaleString("en-US") + " eligible by the " + S.yr + " draft. Stats through " + day(S.d.stats) + ", NHL games through " + day(S.d.through) + "." : S.st === "n" && !S.tm && S.yr === S.years[0] ? "Everyone in this list has been through a draft. Pick a later draft year to see players who haven’t." : later.length ? "Not in the list up to the " + S.yr + " draft." : none ? "Undrafted players have no team, so nobody shows. Pick All teams to see them." : S.tm ? "Nobody ranked matches." : "Nobody in the ranking matches. Players with 26 or more NHL games aren't listed as prospects.";
    $("prList").innerHTML = hit.slice(0, S.n).map(r => row(r, place.get(r), S.tm ? nth(own.indexOf(r) + 1) + " of " + own.length + " for this team" : "")).join("");
    const left = hit.length - S.n; $("prMore").classList.toggle("hidden", left <= 0); $("prMore").textContent = "Show " + Math.min(STEP, left) + " more of " + left.toLocaleString("en-US") + " left";
    $("prMissing").innerHTML = (later.length ? '<h3>In a later draft</h3><ul class="pr-un">' + later.slice(0, 20).map(r => "<li><strong>" + esc(r[0]) + "</strong><small>" + r[1] + ", " + esc(r[2]) + ", age " + r[3] + "</small><small>First draft in " + r[7] + (r[7] <= last ? ", so pick " + r[7] + " to see his rank" + (S.tm ? ", with All teams" : "") : ", too far out to rate fairly") + "</small></li>").join("") + "</ul>" : "") + (un.length ? "<h3>" + (S.tm ? "Not ranked, drafted by the " + name + " since " + S.d.since + " (" + un.length + ")" : "Not ranked") + '</h3><ul class="pr-un">' + un.slice(0, S.tm ? un.length : 20).map(missing).join("") + "</ul>" : "");
    $("prHow").textContent = S.v ? "Draft status isn't used here. It rates undrafted players too high, so use it to see what the numbers alone say." : "This season's stats, age, position and league, then whether he was drafted, how early, or passed over. College skaters are rated on last season's stats. Goalies are rated on save percentage, with up to two earlier seasons.";
    $("prTeamNote").classList.toggle("hidden", !S.tm);
    $("prTeamNote").textContent = S.tm ? "Players the " + name + " drafted" + (S.tm === "UTA" ? ", Arizona’s picks included" : "") + ". A traded player stays under the team that drafted him, because this data doesn’t say who has his rights now. Undrafted players have no team, so they’re left out." : "";
    for (const b of document.querySelectorAll("#prospects [data-pr]")) { const [k, v] = b.dataset.pr.split(":"); b.setAttribute("aria-pressed", String(S[k]) === v); }
  }
  const set = (k, v) => { S[k] = v; S.n = STEP; render(); };
  function init() {
    if (S.started) return; S.started = true;
    $("prospects").addEventListener("click", e => { const b = e.target.closest("[data-pr]"); if (!b) return; const [k, v] = b.dataset.pr.split(":"); k === "old" ? set(k, S.old ? 0 : 1) : set(k, k === "v" ? +v : v); });
    $("prSearch").addEventListener("input", e => set("q", e.target.value));
    $("prPos").addEventListener("change", e => set("pos", e.target.value));
    $("prLeague").addEventListener("change", e => set("lg", e.target.value));
    $("prYear").addEventListener("change", e => set("yr", +e.target.value));
    $("prTeam").addEventListener("change", e => set("tm", e.target.value));
    $("prMore").addEventListener("click", () => { S.n += STEP; render(); });
    $("refreshBtn")?.addEventListener("click", () => { S.d = null; if ($("prospects").classList.contains("active")) render(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "prospects") { init(); render(); } });
  if ($("prospects")?.classList.contains("active")) { init(); render(); }
})();
