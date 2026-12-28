// NHL Analytics: Draft. Each real NHL draft beside the program's own order and a hindsight redraft by NHL stats.
// Reads data/draft/index.json and data/draft/YEAR.json, written by draft/build_draft_page.py in NHL-Predictions (results only).
(() => {
  "use strict";
  const V = "?v=0.9.22", DIR = "./data/draft/", STEP = 32;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const S = { index: null, files: new Map(), year: 0, all: false, mix: 2, view: "players", sort: "re", teams: null, shown: STEP, started: false, seq: 0 };
  const get = f => fetch(DIR + f, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); });
  // the index names its version in full, so the release check can see it change
  const loadIndex = async () => S.index || (S.index = await get("index.json?v=0.9.22"));
  const loadYear = async y => {
    if (!S.files.has(y)) { const [f, x] = await Promise.all([get(y + ".json" + V), S.index.classes.some(c => c.year === y && c.kind === "next") ? get(y + "-extra.json" + V).catch(() => null) : null]); S.files.set(y, x ? join(f, x) : f); }
    return S.files.get(y);
  };
  // The coming draft's players from college and Europe live in YEAR-extra.json, a file of their own that no program data depends on: swap it for
  // other stats, or delete it and the page goes back to the program's order alone. Each player is
  // { from: "Europe" or "College", place (0 when only a range is fair), low, high, name, pos, league, gp, g, a, date, credit, url }.
  function join(f, x) {
    const row = (p, i) => [p.place, p.low, p.high, p.name, p.pos, p.league, 0, "", 0, 0, i + 1, p.gp, p.g, p.a, p], of = w => x.players.map(row).filter(a => a[14].from === w), d = x.players.map(p => p.date).sort();
    return { ...f, est: of("Europe"), rough: of("College"), extra: { from: d[0], to: d[d.length - 1], notes: x.notes || [] } };
  }
  const credit = p => /^https:\/\//.test(p.url) ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.credit) + ", " + day(p.date).replace(/, \d+$/, "") + "</a>" : esc(p.credit);
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const day = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const num = (n, one, many) => n.toLocaleString("en-US") + " " + (n === 1 ? one : many);
  // The NHL's league codes in plain words.
  function league(code) {
    const c = String(code || "").toUpperCase();
    if (!c) return "";
    if (/^(H-EAST|WCHA|CCHA|ECAC|BIG10|NCHC|AHA|HOCKEY EAST|CHA|NCAA)$/.test(c)) return "College";
    if (/^(HIGH|USHS)/.test(c)) return "High school";
    if (/^(NTDP|USDP)/.test(c)) return "US program";
    const land = [["SWEDEN", "Sweden"], ["FINLAND", "Finland"], ["RUS", "Russia"], ["CZ", "Czechia"], ["SLOVAK", "Slovakia"], ["SVK", "Slovakia"], ["SWISS", "Switzerland"], ["GERMANY", "Germany"], ["NORWAY", "Norway"], ["DENMARK", "Denmark"], ["AUSTRIA", "Austria"], ["BELARUS", "Belarus"], ["LATVIA", "Latvia"]].find(([k]) => c.startsWith(k));
    return land ? land[1] + (/JR|U18|U20/.test(c) ? " juniors" : "") : String(code);
  }
  const wide = t => '<span class="dr-w">' + t + "</span>", narrow = t => '<span class="dr-n">' + t + "</span>";
  const games = (gp, made) => '<span class="dr-gp">' + (made ? '<b aria-hidden="true">✓</b><span class="dr-sr">Made it: </span>' : "") + (gp ? wide(num(gp, "NHL game", "NHL games")) + narrow(num(gp, "game", "games")) : wide("No NHL games") + narrow("No games")) + "</span>";
  function gap(real, program, side) {
    const d = real - program; if (!d) return "same spot";
    return Math.abs(d) + (side === "nhl" ? (d > 0 ? " higher" : " lower") : (d > 0 ? " later" : " earlier"));
  }
  const posTag = pos => pos === "G" ? '<span class="dr-tag g">Goalie</span>' : esc(pos);
  // Estimated places: [place, or 0 when only a range is fair, low, high]. They're never part of the program's order or of any score.
  // S.mix is who joins the program's column: 0 nobody, 1 Europe's estimates, 2 the college rough guesses as well.
  const between = e => nth(e[1]) + " to " + nth(e[2]), about = e => e[0] ? nth(e[0]) + " (" + e[1] + " to " + e[2] + ")" : between(e);
  const estTag = '<span class="dr-tag eu">Estimate</span>', roughTag = '<span class="dr-tag rough">Rough guess</span>';
  // The college picks with a rough guess, in the same shape as an estimate: [place, low, high, name, position, league, pick, team, GP, made it].
  // The coming draft has no picks yet, so join() makes them from its own file, with [..., order on a tie, GP, G, A, the player as filed] added.
  const college = f => f.rough || f.picks.filter(p => (f.guess || {})[p[0]]).map(p => [...f.guess[p[0]], p[2], p[3], "College", p[0], p[1], p[7], p[9]]);
  // One player on the NHL side: [pick, team, name, position, league, order among ranked players, program rank, GP, points, made it, why not ranked, earlier rank,
  // a European or college pick's own draft-year stats: [league, GP, goals, assists] each, never a rank, and which of the two he is]
  function nhlCell(p, f) {
    if (!p) return "<td></td>";
    const est = S.mix && (f.est || []).find(e => e[6] === p[0]), guess = (f.guess || {})[p[0]];
    const [pick, team, name, pos, lg, real, rank, gp, , made, why, seen, own, from] = p;
    if (why === "none") return '<td class="dr-hole"><strong>Forfeited pick</strong><small>#' + pick + " " + esc(team) + "</small></td>";
    if (own) return '<td class="dr-eu' + (made ? " dr-made" : "") + '"><strong>' + esc(name) + "</strong><small>#" + pick + " " + esc(team) + " · " + esc(pos) + '</small><small class="dr-own"><span class="dr-tag eu">' + esc(from) + "</span> " + (est ? "estimate" : "no rank") + "</small>" + (est ? "<small>" + (est[0] ? "About " : "Between ") + (est[0] ? about(est) : between(est).replace(" to ", " and ")) + "</small>" : guess ? "<small>Rough guess: " + about(guess) + ", not proven</small>" : "") + own.map(x => "<small>" + (x[0] === from ? "" : "<b>" + esc(x[0]) + "</b> ") + x[1] + "\u00a0GP, " + x[2] + "\u00a0G, " + x[3] + "\u00a0A</small>").join("") + games(gp, made) + "</td>";
    const [long, short] = { league: ["No stats for this league", "No stats"], goalie: ["Goalie without enough stats", "No stats"], own: ["In the goalie list below", "Goalie list"], few: ["Too few games to rank", "Too few games"], older: [seen ? "Older pick, program had " + nth(seen[1]) + " in " + seen[0] : "Older pick, not ranked", "Older pick"] }[why] || [];
    return '<td class="' + (made ? "dr-made" : "") + (why ? " dr-hole" : "") + '"><strong>' + esc(name) + "</strong><small>#" + pick + " " + esc(team) + " · " + posTag(pos) + wide(league(lg) ? ", " + esc(league(lg)) : "") + "</small><small>" +
      (why ? "<em>" + wide(esc(long)) + narrow(short) + "</em>" : wide("Program: ") + narrow("Prog. ") + nth(rank) + wide(", " + gap(real, rank, "nhl"))) + "</small>" + games(gp, made) + "</td>";
  }
  // One player on the program side: [rank, name, position, league, pick, team, order among ranked players, GP, points, made it, taken later]
  function programCell(p, mixed) {
    if (!p) return "<td></td>";
    if (p.est) { const [, , , name, pos, lg, pick, team, gp, made] = p.est; return '<td class="dr-eu dr-est' + (p.rough ? " dr-rough" : "") + (made ? " dr-made" : "") + '"><strong>' + esc(name) + "</strong><small>" + (p.rough ? roughTag : estTag) + " " + about(p.est) + (p.rough ? ", not proven" : "") + "</small><small>" + esc(pos) + wide(lg ? ", " + esc(lg) : "") + " · #" + pick + " " + esc(team) + "</small>" + games(gp, made) + "</td>"; }
    const [rank, name, pos, lg, pick, team, real, gp, , made, later] = p;
    return '<td class="' + (made ? "dr-made" : "") + '"><strong>' + esc(name) + "</strong><small>" + (mixed ? "<b>" + nth(rank) + "</b> · " : "") + posTag(pos) + wide(", " + esc(lg)) + narrow(pick ? " · #" + pick + " " + esc(team) : "") + "</small><small>" +
      (pick ? wide("Went #" + pick + " " + esc(team) + ", ") + gap(real, rank, "program") : later ? wide("Undrafted, then " + later[0] + " #" + later[1]) + narrow("Later, " + later[0]) : "Undrafted") + "</small>" + games(gp, made) + "</td>";
  }
  // One player in the redraft: [name, position, pick, team, GP, points, or wins for a goalie]
  function redraftCell(p, spot) {
    if (!p) return '<td class="dr-re"></td>';
    const [name, pos, pick, team, gp, pts] = p, d = pick - spot;
    return '<td class="dr-re"><strong>' + esc(name) + "</strong><small>" + (pick ? posTag(pos) + wide(", went #") + narrow(" · #") + pick + " " + esc(team) : posTag(pos)) + "</small><small>" +
      (!pick ? "Undrafted" : !d ? "same spot" : Math.abs(d) + (d > 0 ? " higher" : " lower") + wide(" than he went")) + '</small><span class="dr-gp">' + (pos === "G" ? num(pts, "win", "wins") : num(pts, "point", "points")) + "</span><small>" + num(gp, "game", "games") + "</small></td>";
  }
  // Classes before 2012 only: [rank, name, league, pick, team, GP, made it, taken later]
  function goalies(c, f) {
    const g = f.goalies || []; if (!g.length) return "";
    return '<section class="panel dr-panel"><h3>Goalies, in the program’s order</h3><p>From 2012 on, goalies sit in the program’s column. Before that, no earlier class could show where they belong among skaters, so they get their own list: the first 10, and anyone after that who made it.</p><ol class="dr-next dr-goalies">' + g.map(x => "<li" + (x[6] ? ' class="dr-made"' : "") + "><b>" + x[0] + "</b><div><strong>" + esc(x[1]) + "</strong><small>" + esc(x[2]) + ", " + (x[3] ? "went #" + x[3] + " " + esc(x[4]) : x[7] ? "undrafted, then " + x[7][0] + " #" + x[7][1] : "undrafted") + "</small></div><small>" + games(x[5], x[6]) + "</small></li>").join("") + '</ol><p class="panel-note" style="margin-top:10px">✓ means 50 NHL games within seven seasons, a goalie’s bar.</p></section>';
  }
  const old = s => s ? ' <span class="old-tag">Old stats: ' + esc(s) + "</span>" : "";
  function score(c, f) {
    const box = (v, label, cls) => '<div class="dr-score ' + cls + '"><strong>' + v + "</strong><span>" + label + "</span></div>";
    if (c.kind === "next") return '<section class="panel dr-panel"><h3>The ' + c.year + ' draft hasn’t happened yet</h3><p>This is the order the program would pick today, from this season’s junior stats through ' + day(S.index.stats) + '. It isn’t locked. The final order gets saved before the draft and won’t change after.</p><p class="dr-caution"><strong>Small samples.</strong> ' + num(c.few, "skater", "skaters") + " among the skaters in the first 32 " + (c.few === 1 ? "has" : "have") + " under 15 games, so expect this list to move a lot. " + (f.extra ? "Some players from college and Europe are in it, and none from high school." : "College, Europe and high school aren’t in it.") + "</p></section>";
    const early = c.kind === "early", [t, p] = c.same;
    return '<section class="panel dr-panel"><h3>' + (early ? "Too early to score " + c.year : p > t ? "The program picked better in " + c.year : p === t ? "A tie in " + c.year : "NHL teams picked better in " + c.year) + '</h3><div class="dr-scores">' + box(t, "NHL teams", "nhl") + box(p, "Program", "prog") + "</div><p>" +
      (early ? "Skaters who have reached 100 NHL games so far, from each side’s first 32. A class is scored after five seasons." : "Skaters who reached 100 NHL games within five seasons, from each side’s first 32. Both sides choose from the same players: the ones the program has stats on.") + "</p>" +
      (c.withg ? "<p>With goalies in both lists, each by his own bar, it was " + c.withg[0] + " to " + c.withg[1] + (c.withg[0] === c.withg[1] ? "" : " for " + (c.withg[0] > c.withg[1] ? "teams" : "the program")) + ".</p>" : "") + "<p>" +
      "With every league counted, teams’ first 32 picks held " + num(c.skaters32, "skater", "skaters") + ", and " + c.all + (early ? " have reached 100 games so far." : " made it.") + '</p><p class="panel-note">Rebuilt in December 2026 from ' + (c.year - 1) + "-" + String(c.year).slice(2) + " stats only." +
      (early ? "" : c.blind ? " Blind test: this class wasn’t used to choose the program’s rules." : " Not a blind test: the program’s rules were chosen using the 2010 to 2015 drafts.") + "</p></section>";
  }
  const own = c => (c.europe || 0) + (c.college || 0);   // picks with their own stats and no rank
  function holes(c, f) {
    if (c.kind === "next") return "";
    const h = c.hidden, eu = own(c), bare = f.picks.filter(p => p[12] && !p[12].length).length, placed = S.mix ? (f.est || []).length : 0, n = c.picks - c.shown - eu, parts = [[(h.league || 0) - eu, "from leagues without stats"], [h.own, "goalies in their own list below"], [h.goalie, "goalies without enough stats"], [h.older, "older players passed over in an earlier draft"], [h.few, "with too few games"], [h.none, "forfeited"]].filter(x => x[0]).map(x => x[0] + " " + x[1]);
    return '<div class="dr-holes"><p><strong>' + (S.all ? "Showing all " + c.picks + " picks." : "Showing " + (c.shown + eu) + " of " + c.picks + " picks.") + "</strong> The program ranked " + c.shown + "." + (eu ? " It has no rank for " + eu + " more: " + [c.europe && c.europe + " from Europe", c.college && c.college + " from college"].filter(Boolean).join(" and ") + ". " + (bare ? "All but " + bare + " show" : "They show") + " their own stats" + (placed ? ", and " + placed + " from Europe’s men’s leagues " + (placed === 1 ? "has" : "have") + " an estimated place or range" : "") + ". No college place is proven, because too few past college players could be checked. Europeans in junior leagues get no place, because the test put them too high." : "") + " The other " + n + " can’t be ranked: " + parts.join(", ") + '.</p><button type="button" class="fut-btn dr-toggle" data-all aria-pressed="' + S.all + '">' + (S.all ? "Only players with stats" : "Show all " + c.picks + " picks") + "</button></div>";
  }
  // The program's column with the estimated players put in. A place counts skaters only, so a player goes in just before the skater who has that
  // place. On the same place, Europe's estimate goes before a college rough guess, because only Europe's passed a test, and two college picks go
  // in the order they were drafted. Everyone the program ranks keeps his own number and order.
  function mixed(f) {
    const e = (f.est || []).map(x => ({ est: x })).concat(S.mix === 2 ? college(f).map(x => ({ est: x, rough: true })) : []).filter(x => x.est[0]).sort((a, b) => a.est[0] - b.est[0] || (a.est[10] || 0) - (b.est[10] || 0)), out = []; let k = 0, i = 0;
    for (const p of f.board) { if (p[2] !== "G") { k++; while (i < e.length && e[i].est[0] <= k) out.push(e[i++]); } out.push(p); }
    return out;
  }
  function estimates(f) {
    const e = f.est || [], g = college(f); if (!e.length && !g.length) return "";
    // a class with no college guess has two choices, and its first one keeps college on for the other classes
    const ways = [[2, e.length && g.length ? "With Europe and college" : g.length ? "With college, guessed" : "With Europe, estimated"], ...(e.length && g.length ? [[1, "With Europe only"]] : []), [0, "Program order only"]];
    const now = S.mix === 1 && !(e.length && g.length) ? (e.length ? 2 : 0) : S.mix;
    const ranges = l => { const far = l.filter(x => !x[0]); return far.length ? " For " + far.length + (far.length < l.length ? " more" : "") + ", only a range is fair: " + far.slice(0, 12).map(x => esc(x[3]) + " (" + between(x) + ")").join(", ") + (far.length > 12 ? " and " + (far.length - 12) + " others" : "") + "." : ""; };
    const n = e.filter(x => x[0]).length, m = g.filter(x => x[0]).length, why = "The stricter count found 28 past college players to check, and a fair test needs 30.";
    return '<div class="pr-row dr-switch" role="group" aria-label="Who is in the program’s column">' + ways.map(([v, t]) => '<button type="button" data-est="' + v + '" aria-pressed="' + (v === now) + '">' + t + "</button>").join("") + "</div>" +
      (S.mix && e.length ? '<p class="dr-key3">' + estTag + " " + (n ? num(n, "European", "Europeans") + " from men’s leagues " + (n === 1 ? "sits" : "sit") + " in the program’s column at an estimated place, with the range it could be. " : "") + "They aren’t part of the program’s order or the score, and nobody the program ranks moves because of them." + ranges(e) + "</p>" : "") +
      (!g.length ? "" : '<p class="dr-key3">' + roughTag + " " + (S.mix === 2 ? (m ? num(m, "college pick sits", "college picks sit") + " in the program’s column at a place guessed from " + (m === 1 ? "his" : "their") + " own stats. " : "") + "<strong>Not proven, and it could be well off.</strong> " + why + " Rough guesses aren’t part of the program’s order or the score either, and nobody moves because of them." + ranges(g) : "College picks are left out of the program’s column here. Their rough guesses still show beside the actual pick, and they’re not proven. " + why) + "</p>");
  }
  function list(c, f) {
    if (c.kind === "next") return newcomers(c, f) + '<ol class="dr-next">' + column(f).slice(0, S.shown).map(p => p.est ? '<li class="dr-new' + (p.rough ? " dr-rough" : "") + '"><b aria-hidden="true">–</b><div><strong>' + esc(p.est[3]) + "</strong><small>" + (p.rough ? roughTag : estTag) + " " + about(p.est) + (p.rough ? ", not proven" : ", likely, not proven") + "</small><small>" + esc(p.est[4]) + ", " + esc(p.est[5]) + ", stats from " + credit(p.est[14]) + "</small></div><small>" + num(p.est[11], "game", "games") + "<br>" + p.est[12] + "\u00a0G, " + p.est[13] + "\u00a0A</small></li>" : "<li><b>" + p[0] + "</b><div><strong>" + esc(p[1]) + "</strong>" + old(p[12]) + "<small>" + posTag(p[2]) + ", " + esc(p[3]) + "</small></div><small>" + num(p[11], "game", "games") + (p[11] < (p[2] === "G" ? 10 : 15) ? "<em>Few games</em>" : "") + "</small></li>").join("") + "</ol>";
    const g32 = f.board.slice(0, 32).filter(p => p[2] === "G").length;
    const on = !!S.mix && !!((f.est || []).length || (S.mix === 2 && college(f).length)), prog = on ? mixed(f) : f.board, left = S.all ? f.picks : f.picks.filter(p => !p[10] || p[12]), n = Math.min(S.shown, left.length); let rows = "";
    for (let i = 0; i < n; i++) rows += "<tr><th scope=\"row\">" + (i + 1) + "</th>" + nhlCell(left[i], f) + programCell(prog[i], on) + redraftCell((f.redraft || [])[i], i + 1) + "</tr>";
    return estimates(f) + (g32 ? '<p class="dr-key3"><strong>Goalies:</strong> ' + g32 + " of the program’s first 32. Look for " + posTag("G") + ".</p>" : "") + '<table class="dr-table"><thead><tr><th scope="col"><span class="dr-sr">Spot</span></th><th scope="col">NHL draft</th><th scope="col">Program</th><th scope="col" class="dr-re">Redraft' + (c.kind === "early" ? " so far" : "") + '</th></tr></thead><tbody>' + rows + "</tbody></table>";
  }
  // The coming draft: players from college and Europe whose names come from scouts' lists, put in at a place worked out from part of a season.
  function newcomers(c, f) {
    const e = f.est || [], g = f.rough || []; if (!f.extra || !(e.length || g.length)) return "";
    const n = column(f).length - f.board.length, far = e.concat(g).filter(x => !x[0]);
    return '<div class="pr-row dr-switch" role="group" aria-label="Who is in the list">' + [[2, "With Europe and college"], [1, "With Europe only"], [0, "Program order only"]].map(([v, t]) => '<button type="button" data-est="' + v + '" aria-pressed="' + (v === S.mix) + '">' + t + "</button>").join("") + "</div>" +
      (S.mix ? '<p class="dr-key3">' + num(n, "player", "players") + " from " + (S.mix === 2 ? "college and Europe’s men’s leagues sit" : "Europe’s men’s leagues sit") + " in the list where their own stats would put them. They have no program number, and nobody the program ranks moves.</p>" +
        '<p class="dr-key3"><strong>Go by the range, not only the place.</strong> These come from part of a season. The method was tested on 10 past drafts, using part of each season. Of the Europeans it put in the first 10, about 6 in 10 were still there on their full season, and about 9 in 10 were in the first 32. So Europe’s places are likely, not proven. The test couldn’t copy hot or cold starts, injuries or players getting better during a season.</p>' : "") +
      (S.mix === 2 && g.length ? '<p class="dr-key3"><strong>College is still a rough guess.</strong> This test could check only 18 past college players, and that’s too few.</p>' : "") +
      (S.mix && e.concat(S.mix === 2 ? g : []).some((x, i, l) => x[0] && l.some((y, j) => j !== i && y[0] === x[0])) ? '<p class="dr-key3">When players share a place, the one whose own stats rate higher goes first.</p>' : "") +
      '<p class="dr-key3">Their names come from a scout’s list, so others are missing. ' + (far.length ? "Only a range is fair for " + far.map(x => esc(x[3]) + " (" + between(x) + "; stats from " + credit(x[14]) + ")").join(", ") + ". " : "") + f.extra.notes.map(esc).join(" ") + '</p><p class="dr-key3">Their stats were read by hand from the linked articles, dated ' + day(f.extra.from) + (f.extra.to === f.extra.from ? "" : " to " + day(f.extra.to)) + '. They’ll be replaced with full-season totals after the season.</p>';
  }
  const column = f => S.mix ? mixed(f) : f.board;
  const total = (c, f) => c.kind === "next" ? column(f).length : S.all ? c.picks : c.shown + own(c);
  // The Teams view: each NHL team ranked by everyone it drafted that year. data/draft/teams.json holds one row a team:
  // [team, picks, how many reached the NHL, draft-day rank, low, high, redraft rank (0 when it's too early), low, high, best player so far]
  const STATUS = {
    settled: ["Settled", "After seven seasons the order barely changes. The small numbers show how far a team moves if stars count less or more."],
    likely: ["Likely to hold", "After five or six seasons the order is close to final. The small numbers show where a team could still end up."],
    early: ["Early", "After three or four seasons the order can still change a lot. The small numbers show where a team could still end up."],
    tooearly: ["Too early to judge", ""], new: ["Just drafted", ""]
  };
  const span = (lo, hi) => lo === hi ? "stays " + nth(lo) : nth(lo) + " to " + nth(hi);
  function teams(t, y) {
    const c = t.classes[y], name = k => esc(t.names[k] || k);
    if (!c) return '<section class="panel dr-panel"><h3>The ' + y + " draft hasn’t happened yet</h3><p>Teams get a rank once they’ve picked.</p></section>" + together(t);
    const re = !!c.teams[0][6], by = re && S.sort === "re" ? 6 : 3, tied = (r, i) => c.teams.filter(x => x[i] === r[i]).length > 1 ? '<span class="dr-tie">tied</span>' : "";
    const rows = c.teams.slice().sort((a, b) => a[by] - b[by] || a[3] - b[3]), mv = r => r[3] - r[6], up = rows.reduce((m, r) => mv(r) > mv(m) ? r : m, rows[0]), down = rows.reduce((m, r) => mv(r) < mv(m) ? r : m, rows[0]);
    return '<section class="panel dr-panel"><h3>Teams in the ' + y + ' draft <span class="dr-tag">' + STATUS[c.status][0] + "</span></h3><p>Each team is ranked by everyone it drafted, even players it traded later. Extra picks count in full, and stars count for more.</p>" +
      "<p><strong>Defensemen:</strong> their scoring counts for less than a forward’s, because it did less to decide past games. Good defense adds credit for forwards and defensemen, from the 2008-09 season on. The Redraft on Players counts skaters the same way. Goalies go in there by how well they stopped shots. The team ranks count goalies differently, so a team’s best player can be someone else.</p>" +
      "<p><strong>Draft day</strong> uses where each player was picked, plus the program’s view of him for about half of them. It has predicted about as well as pick position alone, so it isn’t proven better. The small numbers show where teams with picks like these usually end up." + (c.hindsight ? " Drafts before 2012 are built with hindsight, because there weren’t enough earlier drafts to learn from." : "") + "</p>" +
      "<p><strong>Redraft</strong> " + (re ? "goes by NHL careers so far. " + STATUS[c.status][1] : c.status === "new" ? "isn’t here yet, because these players have barely started." : "isn’t shown, because " + (c.seasons === 1 ? "one season is" : "two seasons are") + " too few to judge a team’s draft.") + "</p>" +
      (re ? '<p><strong>Biggest rise:</strong> ' + name(up[0]) + ", " + nth(up[3]) + " to " + nth(up[6]) + ". <strong>Biggest fall:</strong> " + name(down[0]) + ", " + nth(down[3]) + " to " + nth(down[6]) + ".</p>" : "") + "</section>" +
      (re ? '<div class="pr-row dr-switch" role="group" aria-label="Order of the teams">' + [["re", "By redraft"], ["day", "By draft day"]].map(([v, l]) => '<button type="button" data-sort="' + v + '" aria-pressed="' + (v === S.sort) + '">' + l + "</button>").join("") + "</div>" : "") +
      '<table class="dr-table dr-teams"><thead><tr><th scope="col">Team</th><th scope="col">Draft day</th>' + (re ? '<th scope="col" class="dr-re">Redraft</th>' : "") + "</tr></thead><tbody>" + rows.map(r => '<tr><th scope="row"><strong>' + name(r[0]) + "</strong><small>" + num(r[1], "pick", "picks") + (c.status === "new" ? "" : ", " + r[2] + " reached the NHL") + "</small>" + (r[9] ? "<small>Best" + (re ? "" : " so far") + ": " + esc(r[9]) + "</small>" : "") + "</th><td><b>" + nth(r[3]) + "</b>" + tied(r, 3) + "<small>" + span(r[4], r[5]) + "</small></td>" +
        (re ? '<td class="dr-re"><b>' + nth(r[6]) + "</b>" + tied(r, 6) + "<small>" + span(r[7], r[8]) + "</small><small>" + (mv(r) ? (mv(r) > 0 ? "Up " : "Down ") + Math.abs(mv(r)) : "Same spot") + "</small></td>" : "") + "</tr>").join("") + "</tbody></table>" + together(t);
  }
  function together(t) {
    return '<section class="panel dr-panel dr-all"><h3>All drafts from 2005 to 2019 together</h3><p>Teams in order of their redrafts, each draft counting the same. Later drafts are left out because they aren’t settled.</p><p><strong>Only the ends are clear.</strong> The small numbers are the range each team could be in, and in the middle they overlap. Colorado, Columbus and Tampa Bay also move about 9 to 12 places with how much stars count.</p><ol class="dr-next">' +
      t.combined.map(r => "<li><b>" + r[2] + "</b><div><strong>" + esc(t.names[r[0]]) + "</strong>" + (r[1] < 10 ? "<small>Only " + num(r[1], "draft", "drafts") + ", too few to judge</small>" : "") + "</div><small>" + span(r[3], r[4]) + "</small></li>").join("") + '</ol><p class="panel-note" style="margin-top:10px">Seattle isn’t in it, because it has only drafted since 2021. Atlanta counts with Winnipeg, and Phoenix and Arizona count with Utah.</p><p class="panel-note dr-credit">The defense part of these ranks uses data from <a href="https://moneypuck.com/" target="_blank" rel="noopener">MoneyPuck.com</a>, which is free for non-commercial use.</p></section>';
  }
  function classes() {
    const all = S.index.classes.filter(c => c.kind === "scored"), avg = i => (all.reduce((s, c) => s + c.same[i], 0) / all.length).toFixed(1);
    const ahead = all.filter(c => c.same[0] > c.same[1]).length, ties = all.filter(c => c.same[0] === c.same[1]).length, blind = all.filter(c => c.blind), b = i => (blind.reduce((s, c) => s + c.same[i], 0) / blind.length).toFixed(1);
    $("drClasses").innerHTML = "<p>Skaters only. From the ones the program has stats on, an average of <strong>" + avg(0) + "</strong> of teams’ first 32 made it, against <strong>" + avg(1) + "</strong> for the program. Teams were ahead in " + ahead + " of " + all.length + " classes" + (ties ? ", with " + num(ties, "tie", "ties") : "") + ". On the " + blind.length + " blind classes it was " + b(0) + " to " + b(1) + ".</p>" +
      '<div class="dr-bars">' + all.map(c => '<button type="button" data-year="' + c.year + '" aria-label="' + c.year + ": NHL teams " + c.same[0] + ", program " + c.same[1] + '"><b>' + c.year + (c.blind ? "" : "*") + '</b><span><i class="nhl" style="width:' + c.same[0] / 20 * 100 + '%">' + c.same[0] + '</i><i class="prog" style="width:' + c.same[1] / 20 * 100 + '%">' + c.same[1] + "</i></span></button>").join("") + '</div><p class="panel-note"><span class="dr-key nhl"></span>NHL teams <span class="dr-key prog"></span>Program. * The program’s rules were chosen using these drafts.</p>';
  }
  async function render() {
    const seq = ++S.seq, t = S.view === "teams";
    $("drPlayers").classList.toggle("hidden", t); $("drClassBox").classList.toggle("hidden", t); $("drTeams").classList.toggle("hidden", !t);
    $("drView").innerHTML = [["players", "Players"], ["teams", "Teams"]].map(([v, l]) => '<button type="button" data-view="' + v + '" aria-pressed="' + (v === S.view) + '">' + l + "</button>").join("");
    try {
      const ix = await loadIndex(), years = ix.classes.map(c => c.year), last = years[years.length - 1];
      if (!years.includes(S.year)) S.year = last - 1;
      const f = await loadYear(S.year); if (seq !== S.seq) return;
      const c = ix.classes.find(x => x.year === S.year), sel = $("drYear");
      if (sel.options.length !== years.length) sel.innerHTML = years.slice().reverse().map(y => '<option value="' + y + '">' + y + (y === last ? " (projected)" : "") + "</option>").join("");
      sel.value = S.year; $("drPrev").disabled = S.year === years[0]; $("drNext").disabled = S.year === last;
      const scored = ix.classes.filter(x => x.kind === "scored").pop().year;
      $("drChips").innerHTML = [[last, "Projection"], [last - 1, "Latest draft"], [scored, "Latest full score"], [2015, "McDavid’s draft"], [2005, "First draft"]].map(([y, l]) => '<button type="button" class="podds-chip' + (y === S.year ? " active" : "") + '" data-year="' + y + '">' + l + "<small>" + y + "</small></button>").join("");
      if (t) { if (!S.teams) S.teams = await get("teams.json" + V); if (seq === S.seq) $("drTeams").innerHTML = teams(S.teams, S.year); return; }
      $("drScore").innerHTML = score(c, f); $("drHoles").innerHTML = holes(c, f); $("drList").innerHTML = (c.kind === "next" ? "" : '<p class="dr-key3"><strong>Redraft</strong> is hindsight, not a prediction: the class in order of what each player’s NHL seasons have been worth so far, counted the same way as the Teams rankings. <strong>It isn’t the order of the points shown.</strong> Scoring counts for less from a defenseman, good defense adds credit from the 2008-09 season on, and star seasons count for more. Goalies go in by how well they stopped shots over their careers, <strong>not by the wins shown</strong>: one near the top of the goalies from those years sits near the top here, and one with many wins can sit low. ' + (c.kind === "early" ? "These careers have barely started, so it will change a lot." : "Any league counts, so it includes players the program couldn’t rank.") + "</p>") + list(c, f); $("drGoalies").innerHTML = goalies(c, f);
      const left = total(c, f) - S.shown; $("drMore").classList.toggle("hidden", left <= 0); $("drMore").textContent = "Show " + Math.min(STEP, left) + " more of " + left + " left";
      $("drNote").innerHTML = c.kind === "next" ? "" : "✓ and green mean 100 NHL games within five seasons of the draft, or 50 within seven for a goalie. “Higher” and “later” in the first two columns compare a player’s spots among the players the program ranks. In the redraft, they compare with where he really went. Undrafted players join the class of their first eligible year. NHL stats run through " + day(ix.through) + ". The defense part of the redraft uses data from <a href=\"https://moneypuck.com/\" target=\"_blank\" rel=\"noopener\">MoneyPuck.com</a>, which is free for non-commercial use." + (own(c) ? ' Stats for European and college picks are from the season before the draft: GP is games, G goals, A assists. They come from the NHL’s player pages and from <a href="https://en.wikipedia.org/" target="_blank" rel="noopener">Wikipedia</a> as saved Dec 24 and 25, 2026 (by its contributors, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>, shortened here). Most of the European tables there don’t name a source, and many of the college ones cite Elite Prospects.' : "");
      classes();
    } catch (e) { if (seq === S.seq) { if (t) return void ($("drTeams").innerHTML = '<div class="panel empty">The team rankings could not load (' + esc(e.message) + ").</div>"); $("drScore").innerHTML = $("drHoles").innerHTML = $("drGoalies").innerHTML = ""; $("drMore").classList.add("hidden"); $("drList").innerHTML = '<div class="panel empty">The draft page could not load (' + esc(e.message) + ").</div>"; } }
  }
  function pick(y) { S.year = +y; S.shown = STEP; render(); }
  function init() {
    if (S.started) return; S.started = true;
    $("drYear").addEventListener("change", e => pick(e.target.value));
    $("drPrev").addEventListener("click", () => pick(S.year - 1)); $("drNext").addEventListener("click", () => pick(S.year + 1));
    $("drMore").addEventListener("click", () => { S.shown += STEP; render(); });
    $("draft").addEventListener("click", e => {
      const b = e.target.closest("[data-year],[data-all],[data-est],[data-view],[data-sort]"); if (!b) return;
      if ("view" in b.dataset || "sort" in b.dataset) { const k = "view" in b.dataset ? "view" : "sort", v = b.dataset[k]; S[k] = v; return void render().then(() => $("draft").querySelector("[data-" + k + '="' + v + '"]')?.focus({ preventScroll: true })); }
      if ("est" in b.dataset) { S.mix = +b.dataset.est; return void render().then(() => document.querySelector('#drList [data-est="' + b.dataset.est + '"]')?.focus({ preventScroll: true })); }
      if ("all" in b.dataset) { S.all = !S.all; S.shown = STEP; return void render().then(() => document.querySelector("#drHoles [data-all]")?.focus({ preventScroll: true })); }
      pick(b.dataset.year); if (b.closest("#drClasses")) $("draft").scrollIntoView();
    });
    $("refreshBtn")?.addEventListener("click", () => { S.index = null; S.teams = null; S.files.clear(); if ($("draft").classList.contains("active")) render(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "draft") { init(); render(); } });
  if ($("draft")?.classList.contains("active")) { init(); render(); }
})();
