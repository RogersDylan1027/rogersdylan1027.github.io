// NHL Analytics: Prospects. Drafted and undrafted players in one list, by their chance of making the NHL in five seasons:
// 100 games for a skater, 50 for a goalie.
// The ranking is data/prospects/index.json, written by draft/build_prospects_page.py in NHL-Predictions (results only).
// Below it is everyone else on the player list, read from the same table as Player Comparison (window.nhlPlayerList), so both tabs hold
// the same people. They get their own stats and a reason, never a rank, and nobody in the ranking moves because of them.
(() => {
  "use strict";
  const URL_ = "./data/prospects/index.json?v=0.9.11", STEP = 50;
  // A draft year after the latest one is offered only with ENOUGH players first eligible that year, and at most AHEAD drafts out:
  // the furthest that past seasons can check. The page opens on the latest draft.
  const ENOUGH = 100, AHEAD = 2;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const num = (n, one, many) => n.toLocaleString("en-US") + " " + (n === 1 ? one : many);
  const day = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const S = { d: null, order: null, v: 0, st: "", pos: "", lg: "", q: "", yr: 0, years: [], tm: "", old: 0, n: STEP, m: STEP, rest: null, failed: false, started: false };
  // Teams by who drafted a player. Arizona's picks went to Utah with the team.
  const MOVED = { ARI: "UTA" }, TEAMS = { ANA: "Anaheim Ducks", BOS: "Boston Bruins", BUF: "Buffalo Sabres", CGY: "Calgary Flames", CAR: "Carolina Hurricanes", CHI: "Chicago Blackhawks", COL: "Colorado Avalanche", CBJ: "Columbus Blue Jackets", DAL: "Dallas Stars", DET: "Detroit Red Wings", EDM: "Edmonton Oilers", FLA: "Florida Panthers", LAK: "Los Angeles Kings", MIN: "Minnesota Wild", MTL: "Montréal Canadiens", NSH: "Nashville Predators", NJD: "New Jersey Devils", NYI: "New York Islanders", NYR: "New York Rangers", OTT: "Ottawa Senators", PHI: "Philadelphia Flyers", PIT: "Pittsburgh Penguins", SJS: "San Jose Sharks", SEA: "Seattle Kraken", STL: "St. Louis Blues", TBL: "Tampa Bay Lightning", TOR: "Toronto Maple Leafs", UTA: "Utah Mammoth", VAN: "Vancouver Canucks", VGK: "Vegas Golden Knights", WSH: "Washington Capitals", WPG: "Winnipeg Jets" };
  const team = t => MOVED[t] || t, teamOf = r => Array.isArray(r[7]) ? team(r[7][2]) : "";
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  // A player: [name, position, league, age, GP, G, A, status, chance, stats-only rank, stats-only chance, NHL games, old seasons, 1 if his chance is held at a top figure (80% college, 90% last season's junior stats), 2 if it is an estimate and 3 if a rough one (Europe), 4 if he was passed over and is on last season’s stats, player list id, 1 if his age is estimated from his draft year]; his place in the list is his rank when every year is in.
  // A goalie has shots faced and save percentage (932 is .932) in place of G and A. Old seasons: "" when his newest season is this one, else like "2025-26" or "2022-24".
  // Status: [year, pick, team] if drafted, 0 if passed over, or the year of his first draft.
  const kind = r => Array.isArray(r[7]) ? "d" : r[7] ? "n" : "u";
  const status = r => ({ d: () => "Drafted " + r[7][0] + ", #" + r[7][1] + " " + r[7][2], u: () => "Undrafted", n: () => "First draft in " + r[7] })[kind(r)]();
  const pct = x => x < 1 ? "under 1%" : x + "%";
  const chance = r => S.v ? r[10] : r[8];
  // A chance as it reads on screen, and what to say beside it. Both tabs use these two, so one player can't read two ways.
  const shown = (r, v) => r[13] === 2 || r[13] === 3 ? "Est." : pct(v ? r[10] : r[8]) + (r[13] === 1 && !v ? "+" : "");
  const caution = (r, v) => r[13] === 1 && !v ? "Shown as " + pct(r[8]) + " or more. Too few past players like him to say how much more." : r[13] === 4 ? "Passed over and on last season’s stats. Chances like his read about 1.5 times too high in testing." : r[13] > 1 ? (r[13] === 3 ? "Rough estimate" : "Estimate") + " from his " + r[2] + " stats. His chance can’t be checked, and could be half or double." : "";
  // Eligible by the chosen draft: drafted, passed over, or first eligible that year or before.
  const by = (r, y) => kind(r) !== "n" || r[7] <= y;
  const row = (r, place, spot) => '<li><b>' + place + "</b><div><strong>" + esc(r[0]) + "</strong>" + (r[12] ? ' <span class="old-tag">Old stats: ' + esc(r[12]) + "</span>" : "") + "<small>" + r[1] + ", " + esc(r[2]) + ", age " + (r[15] ? "about " : "") + r[3] + " · " + r[4] + " GP, " + (r[1] === "G" ? r[5].toLocaleString("en-US") + " shots, ." + String(r[6]).padStart(3, "0") : r[5] + " G, " + r[6] + " A") + "</small><small><i class=\"" + kind(r) + '">' + esc(status(r)) + "</i>" + (r[11] ? " " + num(r[11], "NHL game", "NHL games") : "") + (r[4] < (r[1] === "G" ? 10 : 15) ? " <em>Few games</em>" : "") + "</small>" + (caution(r, S.v) ? "<small>" + esc(caution(r, S.v)) + "</small>" : "") + (spot ? '<small class="pr-spot">' + spot + "</small>" : "") + '</div><span class="pr-pct"><strong>' + shown(r, S.v) + '</strong><span class="pr-bar" aria-hidden="true"><i style="width:' + Math.max(1, chance(r)) + '%"></i></span></span></li>';
  const why = u => u[5] ? "In the NHL this season, " + num(u[5], "game", "games") : u[6] ? "Has stats, but no birth date" : "No stats this season in the leagues covered";
  const missing = u => "<li><strong>" + esc(u[0]) + "</strong><small>" + u[1] + ", drafted " + u[2] + ", #" + u[3] + " " + esc(u[4]) + "</small><small>" + why(u) + "</small></li>";

  // Everyone else. pr is where the player list puts him: r = in the ranking, anything else is why he isn't.
  const WHY = {
    nhl: p => p.nhl ? "In the NHL, " + num(p.nhl, "career game", "career games") : "In the NHL",
    ex: p => "Played " + num(p.nhl, "NHL game", "NHL games") + " before, so he’s no longer a prospect",
    age: () => "24 or older, and the ranking is for younger players",
    old: (p, season) => "Newest stats are from " + p.own.season + (+p.own.season.slice(0, 4) === +season.slice(0, 4) - 1 ? (p.own.league === "AHL" ? ". Chances from last season’s AHL stats read too high in testing" : ". He wasn’t in the last ranking update") : ", too old to rate fairly"),
    eu: () => "Too few games in Europe to rate",
    bd: () => "No birth date, and the ranking needs his age",
    few: () => "Too few games to rate this season",
    late: () => "Wasn’t in the last ranking update",
    none: () => "No stats for him in the leagues covered" };
  const pstat = p => Array.isArray(p.draft) ? "d" : p.draft ? "n" : "u";
  const ptext = p => pstat(p) === "d" ? "Drafted " + p.draft[0] + ", #" + p.draft[1] + (p.draft[2] ? " " + p.draft[2] : "") : pstat(p) === "n" ? "First draft in " + p.draft : "Undrafted";
  const line = o => o ? (o.gp === 1 ? "1 GP" : o.gp + " GP") + (o.sa ? ", " + o.sa.toLocaleString("en-US") + " shots, ." + String(Math.round(1000 * o.sv / o.sa)).padStart(3, "0") : Number.isFinite(o.g) ? ", " + o.g + " G, " + o.a + " A" : "") : "";
  const other = p => { const lg = p.own?.league || p.league; return "<li><div><strong>" + esc(p.name) + "</strong>" + (p.own && p.own.season !== S.d.season ? ' <span class="old-tag">Old stats: ' + esc(p.own.season) + "</span>" : "") + "<small>" + [p.pos, esc(lg === "NHL" && TEAMS[p.where] ? "NHL " + p.where : lg), p.age ? "age " + p.age : ""].filter(Boolean).join(", ") + (p.own ? " · " + line(p.own) : "") + "</small></div><small>" + (p.pr === "nhl" || p.pr === "ex" ? "" : '<i class="' + pstat(p) + '">' + esc(ptext(p)) + "</i> · ") + esc((WHY[p.pr] || WHY.none)(p, S.d.season)) + "</small></li>"; };
  // Loaded after the ranking is on screen. Before the player list is published with its Prospects field, or signed out, the page falls back to the drafted players in the ranking file.
  async function loadRest(reload) {
    if ((S.rest && !reload) || S.busy || !window.nhlPlayerList) return;
    S.busy = true;
    try {
      const all = await window.nhlPlayerList(reload), ranked = new Set(S.d.rows.map(r => r[14]).filter(Boolean)), taken = new Set(S.d.rows.filter(r => Array.isArray(r[7])).map(r => r[7][0] + "-" + r[7][1]));   // by id, and by pick in case a player got his NHL id since
      if (!ranked.size || !all.some(p => p.pr)) throw new Error("old list");
      const rest = all.filter(p => p.pr && p.pr !== "r" && !ranked.has(p.id) && !(Array.isArray(p.draft) && taken.has(p.draft[0] + "-" + p.draft[1]))); rest.forEach(p => { p.key = fold(p.name); });
      // prospects first, newest picks on top, then NHL players, then everyone past prospect age
      const group = p => ["nhl", "ex", "age"].indexOf(p.pr) + 1, pick = p => Array.isArray(p.draft) ? p.draft[1] - 1000 * p.draft[0] : 0;
      rest.sort((a, b) => group(a) - group(b) || (group(a) ? 0 : pick(a) - pick(b)) || a.key.localeCompare(b.key)); S.rest = rest; S.failed = false;
      for (const l of [...new Set(rest.map(p => p.own?.league || p.league).filter(Boolean))].sort()) if (![...$("prLeague").options].some(o => o.value === l)) $("prLeague").add(new Option(l));
    } catch (e) { S.failed = true; }
    S.busy = false; if (S.rest) gaps();
    if ($("prospects").classList.contains("active")) render();
  }
  // "Who isn't ranked", counted from the player list once it's here.
  function gaps() {
    const c = {}; S.rest.forEach(p => { c[p.pr] = (c[p.pr] || 0) + 1; }); const n = k => (c[k] || 0).toLocaleString("en-US"), last = S.years[S.years.length - 1], far = S.d.rows.filter(r => r[7] > last).length;
    $("prGaps").innerHTML = "<li><strong>Everyone is on the page:</strong> " + S.d.rows.length.toLocaleString("en-US") + " ranked and " + S.rest.length.toLocaleString("en-US") + " below the ranking, the same people as Player Comparison.</li>" +
      "<li><strong>In the NHL, or played there before:</strong> " + n("nhl") + " and " + n("ex") + ". The ranking is a chance of making the NHL, so they’re outside it.</li><li><strong>24 or older:</strong> " + n("age") + ".</li>" +
      "<li><strong>Stats too old to rate:</strong> " + n("old") + ". They’re college players last seen in 2024-25, and players whose last season in a league we cover was a year or more ago.</li><li><strong>Europe:</strong> " + n("eu") + " without a rank. " + (S.d.estimates || 0) + " are in the ranking as estimates, on 10 or more games in a European league this season or last. Most Europeans have no stats in our data.</li>" +
      "<li><strong>No stats:</strong> " + n("none") + ". <strong>No birth date:</strong> " + n("bd") + ". <strong>Too few games:</strong> " + n("few") + ". <strong>Waiting for the next ranking update:</strong> " + n("late") + ".</li>" +
      "<li><strong>Later drafts:</strong> " + (far ? num(far, "player", "players") + " past " + last + " can’t be picked yet. " : "") + "A draft year is offered once " + ENOUGH + " players first eligible that year are rated, and at most two drafts ahead, the furthest that past seasons can check.</li>" +
      "<li><strong>Old stats in the ranking:</strong> " + S.d.old + ", on last season’s stats: college skaters, and players who haven’t played in a league we cover this season. The tag by the name says which season."+(S.d.ages ? " " + S.d.ages + " ages are estimated from the draft year, and say “about”." : "") + "</li>";
  }
  function renderRest(q) {
    const on = !!S.rest; $("prRest").classList.toggle("hidden", !on); if (!on) return false;
    const hit = S.rest.filter(p => (!S.tm || (Array.isArray(p.draft) && team(p.draft[2]) === S.tm)) && (!S.st || pstat(p) === S.st) && (!S.pos || p.pos === S.pos) && (!S.lg || (p.own?.league || p.league) === S.lg) && (!S.old || p.own?.season === S.d.season) && (!q || p.key.includes(q)) && (q || pstat(p) !== "n" || p.draft <= S.yr));
    $("prRestTitle").textContent = "Not ranked (" + hit.length.toLocaleString("en-US") + ")";
    $("prRestNote").textContent = hit.length ? "On the player list, with their own stats and the reason they have no rank. Player Comparison has everyone here too." : "Nobody without a rank matches.";
    $("prRestList").innerHTML = hit.slice(0, S.m).map(other).join("");
    const left = hit.length - S.m; $("prRestMore").classList.toggle("hidden", left <= 0); $("prRestMore").textContent = "Show " + Math.min(STEP, left) + " more of " + left.toLocaleString("en-US") + " left";
    return true;
  }

  let file = null;
  const ranking = () => file ||= (async () => {
    const r = await fetch(URL_, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const d = await r.json(); d.rows.forEach(x => { x.key = fold(x[0]); }); return d;
  })().catch(e => { file = null; throw e; });
  // The one place a player's NHL chance comes from. Player Comparison asks here too, so a new way of working out the chance, for everyone or for
  // one group, only has to change the ranking file. p is his line on the player list: { id, pr, draft, own, nhl }. Matched by id, or by pick in
  // case he got his NHL id since. No rank means a reason and no number.
  window.nhlChance = async p => {
    const d = await ranking(), r = d.rows.find(x => x[14] === p.id) || (Array.isArray(p.draft) ? d.rows.find(x => Array.isArray(x[7]) && x[7][0] === p.draft[0] && x[7][1] === p.draft[1]) : null);
    if (!r) return { why: (WHY[p.pr === "r" ? "late" : p.pr] || WHY.none)(p, d.season) };
    return { text: shown(r), games: r[1] === "G" ? 50 : 100, note: caution(r) || (r[1] !== "G" && r[8] >= 50 ? "Chances this high ran a bit high: past skaters given 50% or more averaged 70%, and 62% made it." : "") };
  };

  async function load() {
    if (S.d) return;
    const d = await ranking();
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
    const rest = renderRest(q); if (!rest && !S.failed) loadRest();
    const un = !rest && (q || S.tm) && !(S.tm && (none || S.lg)) ? S.d.unranked.filter(u => (!S.tm || team(u[4]) === S.tm) && (!q || fold(u[0]).includes(q)) && (!S.tm || !S.pos || u[1] === S.pos)) : [];
    const later = q ? S.order[S.v].filter(r => !by(r, S.yr) && r.key.includes(q)) : [], last = S.years[S.years.length - 1];
    if (S.tm) un.sort((a, b) => b[2] - a[2] || a[3] - b[3]);
    $("prCount").textContent = hit.length ? num(hit.length, "player", "players") + ", ranked among the " + list.length.toLocaleString("en-US") + " eligible by the " + S.yr + " draft. Stats through " + day(S.d.stats) + ", NHL games through " + day(S.d.through) + "." : S.st === "n" && !S.tm && S.yr === S.years[0] ? "Everyone in this list has been through a draft. Pick a later draft year to see players who haven’t." : later.length ? "Not in the list up to the " + S.yr + " draft." : none ? "Undrafted players have no team, so nobody shows. Pick All teams to see them." : S.tm ? "Nobody ranked matches." : "Nobody in the ranking matches." + (rest ? "" : " Players with 26 or more NHL games aren't listed as prospects.");
    $("prList").innerHTML = hit.slice(0, S.n).map(r => row(r, place.get(r), S.tm ? nth(own.indexOf(r) + 1) + " of " + own.length + " for this team" : "")).join("");
    const left = hit.length - S.n; $("prMore").classList.toggle("hidden", left <= 0); $("prMore").textContent = "Show " + Math.min(STEP, left) + " more of " + left.toLocaleString("en-US") + " left";
    $("prMissing").innerHTML = (later.length ? '<h3>In a later draft</h3><ul class="pr-un">' + later.slice(0, 20).map(r => "<li><strong>" + esc(r[0]) + "</strong><small>" + r[1] + ", " + esc(r[2]) + ", age " + r[3] + "</small><small>First draft in " + r[7] + (r[7] <= last ? ", so pick " + r[7] + " to see his rank" + (S.tm ? ", with All teams" : "") : ", too far out to rate fairly") + "</small></li>").join("") + "</ul>" : "") + (un.length ? "<h3>" + (S.tm ? "Not ranked, drafted by the " + name + " since " + S.d.since + " (" + un.length + ")" : "Not ranked") + '</h3><ul class="pr-un">' + un.slice(0, S.tm ? un.length : 20).map(missing).join("") + "</ul>" : "");
    $("prHow").textContent = S.v ? "Draft status isn't used here. It rates undrafted players too high, so use it to see what the numbers alone say." : "This season's stats, age, position and league, then whether he was drafted, how early, or passed over. College skaters are rated on last season's stats. Goalies are rated on save percentage, with up to two earlier seasons.";
    $("prTeamNote").classList.toggle("hidden", !S.tm);
    $("prTeamNote").textContent = S.tm ? "Players the " + name + " drafted" + (S.tm === "UTA" ? ", Arizona’s picks included" : "") + ". A traded player stays under the team that drafted him, because this data doesn’t say who has his rights now. Undrafted players have no team, so they’re left out." : "";
    for (const b of document.querySelectorAll("#prospects [data-pr]")) { const [k, v] = b.dataset.pr.split(":"); b.setAttribute("aria-pressed", String(S[k]) === v); }
  }
  const set = (k, v) => { S[k] = v; S.n = S.m = STEP; render(); };
  function init() {
    if (S.started) return; S.started = true;
    $("prospects").addEventListener("click", e => { const b = e.target.closest("[data-pr]"); if (!b) return; const [k, v] = b.dataset.pr.split(":"); k === "old" ? set(k, S.old ? 0 : 1) : set(k, k === "v" ? +v : v); });
    $("prSearch").addEventListener("input", e => set("q", e.target.value));
    $("prPos").addEventListener("change", e => set("pos", e.target.value));
    $("prLeague").addEventListener("change", e => set("lg", e.target.value));
    $("prYear").addEventListener("change", e => set("yr", +e.target.value));
    $("prTeam").addEventListener("change", e => set("tm", e.target.value));
    $("prMore").addEventListener("click", () => { S.n += STEP; render(); });
    $("prRestMore").addEventListener("click", () => { S.m += STEP; render(); });
    $("refreshBtn")?.addEventListener("click", () => { file = null; S.d = null; S.rest = null; S.failed = false; if ($("prospects").classList.contains("active")) render(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "prospects") { init(); render(); } });
  if ($("prospects")?.classList.contains("active")) { init(); render(); }
})();
