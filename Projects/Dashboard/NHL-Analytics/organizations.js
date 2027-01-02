// NHL Analytics: Organizations. One club at a time: who it has dressed this season, who would likely come in, its draftees elsewhere and its picks.
// The list is data/organizations/index.json, made in the private repository from NHL box scores, our player list and Wikipedia's draft pages (results only).
// clubs.X.players: [NHL id, name, position, games, goals, assists, seconds a game, club games since last dressed, dressed in how many of the last 20, last date, 1 if a regular who
// dropped out]; a goalie has shots faced and saves in place of goals and assists. clubs.X.drafted: [name, position, draft, pick, 1 if he has NHL games].
// picks.years.Y.rows: [round, whose, holder, trade date], traded picks only; open: [round, whose, who may get it, the condition,
// 1 if the holder loses it either way].
// It reads no injury list. You mark who is out, and that stays on this device until he dresses again. Nothing here feeds a pick or a win chance.
(() => {
  "use strict";
  const URL_ = "./data/organizations/index.json?v=0.9.43", OUT_KEY = "nhlAnalyticsOut:v1", CLUB_KEY = "nhlAnalyticsClub:v1";
  const PLACE = { ANA: "Anaheim", BOS: "Boston", BUF: "Buffalo", CAR: "Carolina", CBJ: "Columbus", CGY: "Calgary", CHI: "Chicago", COL: "Colorado", DAL: "Dallas", DET: "Detroit", EDM: "Edmonton",
    FLA: "Florida", LAK: "Los Angeles", MIN: "Minnesota", MTL: "Montreal", NJD: "New Jersey", NSH: "Nashville", NYI: "the Islanders", NYR: "the Rangers", OTT: "Ottawa", PHI: "Philadelphia", PIT: "Pittsburgh",
    SEA: "Seattle", SJS: "San Jose", STL: "St. Louis", TBL: "Tampa Bay", TOR: "Toronto", UTA: "Utah", VAN: "Vancouver", VGK: "Vegas", WPG: "Winnipeg", WSH: "Washington" };
  const ROUND = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th"];
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const day = (d, year) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
  const city = t => /^the /.test(PLACE[t]) ? "New York" : PLACE[t] || t, full = t => city(t) + " " + (window.nhlTeam?.info(t).name || "");
  const own = t => { const p = PLACE[t] || t; return p + "’s"; }, cap = s => s[0].toUpperCase() + s.slice(1), and = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
  const count = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
  const grp = p => p.pos === "D" || p.pos === "G" ? p.pos : "F";
  const S = { d: null, club: "", view: "lineup", out: {}, started: false, seq: 0 };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: it still works for this visit */ } }, saved = k => { try { return localStorage.getItem(k); } catch { return null; } };

  async function load() {
    if (S.d) return;
    const r = await fetch(URL_, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const d = await r.json();
    for (const c of Object.values(d.clubs)) c.players = c.players.map(([id, name, pos, gp, a, b, sec, since, l20, last, gone]) => ({ id: String(id), name, pos, gp, a, b, sec, since, l20, last, gone }));
    try { S.out = JSON.parse(saved(OUT_KEY)) || {}; } catch { S.out = {}; }
    const now = new Map(Object.values(d.clubs).flatMap(c => c.players.map(p => [p.id, p.last])));
    for (const id in S.out) if (now.get(id) !== S.out[id]) delete S.out[id];      // he has dressed since you marked him, so he's back
    const names = Object.keys(d.clubs).sort();      // by letter code, as on the other tabs
    $("ogClub").innerHTML = names.map(t => '<option value="' + t + '">' + t + " · " + esc(full(t)) + "</option>").join("");
    const was = saved(CLUB_KEY); S.club = d.clubs[S.club] ? S.club : d.clubs[was] ? was : names[0]; $("ogClub").value = S.club; S.d = d;
  }

  const time = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const line = p => p.pos === "G" ? p.gp + " GP" + (p.a ? " · " + (p.b / p.a).toFixed(3).replace(/^0/, "") + " save percentage" : "") : p.pos + " · " + p.gp + " GP · " + p.a + " G, " + p.b + " A · " + time(p.sec);
  const outBtn = p => '<button type="button" class="og-out" data-out="' + p.id + '" aria-pressed="' + !!S.out[p.id] + '" aria-label="' + esc(p.name) + (S.out[p.id] ? " is marked out" : ": mark out") + '">Out</button>';
  const when = p => "Last dressed " + day(p.last) + ", " + count(p.since, "game") + " ago";
  const row = (p, ov) => '<li class="og-row' + (S.out[p.id] ? " is-out" : "") + '"><button type="button" class="og-who" data-id="' + p.id + '"><strong>' + esc(p.name) + "</strong><small>" + line(p) + (p.since ? "<br>" + when(p) : "") + "</small></button>" +
    '<span class="og-ov">' + (ov ? "<strong>" + ov.overall + "</strong><small>Overall</small>" : "") + "</span>" + (p.pos === "G" ? "<span></span>" : outBtn(p)) + "</li>";

  // The rule: last to dress at the position, without being in the last lineup. Ties go to the one who dressed more in the last 20. Marked players are passed over.
  const queue = (c, g) => c.players.filter(p => grp(p) === g && p.since > 0 && !S.out[p.id]).sort((a, b) => a.since - b.since || b.l20 - a.l20 || a.id - b.id);
  function next(c, g) {
    const gone = c.players.filter(p => grp(p) === g && S.out[p.id]), holes = gone.filter(p => p.since === 0), q = queue(c, g), what = g === "D" ? "defense" : "forward";
    const head = holes.length ? and(holes.map(p => p.name)) + " out" : g === "D" ? "If a defenseman is out" : "If a forward is out";
    return '<div class="og-next' + (holes.length ? " is-on" : "") + '"><h4>' + esc(head) + "</h4>" + (holes.length > 1 ? "<p>" + cap(["", "", "two", "three", "four", "five"][holes.length] || String(holes.length)) + " spots to fill on " + what + ", so read down the list.</p>" : "") +
      (q.length ? "<ol>" + q.slice(0, Math.max(3, Math.min(holes.length + 1, 6))).map((p, i) => '<li class="' + (i < (holes.length || 1) ? "og-first" : "") + '"><span class="og-n">' + (i + 1) + '</span><div><strong>' + esc(p.name) + "</strong><small>" + when(p) + "</small>" +
        (p.gone ? "<small class=\"og-maybe\">A regular until then, so maybe hurt. Tap Out to skip.</small>" : "") + "</div>" + outBtn(p) + "</li>").join("") + "</ol>" : "<p>Nobody else has dressed at this position this season, so a call-up would come from outside this list.</p>") + "</div>";
  }

  async function lineup(c) {
    const ov = new Map(); let rated = "";
    if (window.nhlOverall) await Promise.all(c.players.map(async p => { const o = await window.nhlOverall(p.id).catch(() => null); if (o) { ov.set(p.id, o); rated = o.day; } }));
    const list = (title, ps) => ps.length ? '<h4 class="og-h">' + title + '</h4><ul class="og-list">' + ps.map(p => row(p, ov.get(p.id))).join("") + "</ul>" : "", last = c.players.filter(p => p.since === 0), rest = c.players.filter(p => p.since > 0).sort((a, b) => a.since - b.since || b.l20 - a.l20);
    const marked = c.players.filter(p => S.out[p.id]).length;
    return '<section class="panel og-panel"><h3>Next man up <span class="og-est">Estimate</span></h3><p>Tap <b>Out</b> beside anyone below to see who would likely come in. This page has no injury list, so you decide who is out.</p>' +
      '<div class="og-two">' + next(c, "F") + next(c, "D") + "</div>" + (marked ? '<button type="button" class="secondary og-clear" data-clear="1">Clear ' + count(marked, "player") + " marked out</button>" : "") +
      "<p class=\"og-fine\">It goes by who dressed most recently at the position. In 5,156 past cases with one skater out, the first name came in 52% of the time, and one of the first three 76%. It wasn’t tested for goalies or for several players out at once.</p></section>" +
      list("Forwards, last game (" + day(c.last) + ")", last.filter(p => grp(p) === "F")) + list("Defense, last game", last.filter(p => grp(p) === "D")) + list("Goalies, last game", last.filter(p => grp(p) === "G")) + list("Also dressed this season", rest) +
      '<p class="og-fine">GP is games, G goals, A assists, and the last number is ice time a game. A player shows under the last club he dressed for, so a trade shows after his first game with the new one. Anyone who hasn’t dressed this season is missing. Tap a name to open Player Comparison.' + (rated ? " Overalls are through " + rated + " and use data from MoneyPuck.com." : "") + "</p>";
  }

  function picksFor(t, y) {
    const d = S.d.picks.years[y], hold = new Map(d.rows.map(([r, o, h, on]) => [r + o, { h, on }])); let html = "", mine = 0, extra = 0, maybe = 0;
    for (let r = 1; r <= 7; r++) {
      const at = o => hold.get(r + o) || { h: o }, has = [], open = d.open.filter(x => x[0] === r), seen = new Set(), me = at(t);
      const terms = o => open.filter(x => x[1].includes(o) && !seen.has(x) && seen.add(x)).map(x => "<small>" + esc(x[3]) + "</small>").join(""), shaky = o => open.some(x => x[1].includes(o)), left = o => [...new Set(open.filter(x => x[4] && x[1].includes(o)).map(x => PLACE[x[2]]))].join(" or ");
      const item = (title, o, sub, kind) => has.push('<div class="og-pick ' + kind + '"><strong>' + title + "</strong>" + (o && shaky(o) ? ' <span class="og-tag">Conditional</span>' : "") + (sub ? "<small>" + sub + "</small>" : "") + (o ? terms(o) : "") + "</div>");
      if (me.h === t && left(t)) item("Traded to " + left(t), t, "", "og-gone"); else if (me.h === t) { shaky(t) ? maybe++ : mine++; item("Own pick", t, me.on ? "Traded away, then bought back " + day(me.on, 1) : "", ""); } else item("Traded to " + PLACE[me.h], t, day(me.on, 1), "og-gone");
      for (const [q, o, h, on] of d.rows) if (q === r && h === t && o !== t) { const on2 = left(o); if (!on2) shaky(o) ? maybe++ : extra++; item(on2 ? cap(own(o)) + ", traded on to " + on2 : "From " + PLACE[o], o, "Came in a trade of " + day(on, 1), on2 ? "og-gone" : "og-in"); }
      for (const x of open) if (x[2] === t && !seen.has(x)) { seen.add(x); maybe++; has.push('<div class="og-pick og-may"><strong>Could get ' + x[1].map(own).join(" or ") + '</strong> <span class="og-tag">Conditional</span><small>' + esc(x[3]) + "</small></div>"); }
      html += '<li><b class="og-round">' + ROUND[r] + "</b><div>" + has.join("") + "</div></li>";
    }
    return '<section class="panel og-panel"><h3>' + y + " draft</h3><p>" + count(mine, "own pick") + (extra ? ", " + extra + " from other clubs" : "") + (maybe ? ", " + maybe + " that " + (maybe === 1 ? "depends" : "depend") + " on a condition" : "") + '.</p><ul class="og-picks">' + html + "</ul></section>";
  }
  function picks(t) {
    const k = S.d.picks, ys = Object.keys(k.years), link = y => '<a href="https://en.wikipedia.org/wiki/' + y + '_NHL_entry_draft" target="_blank" rel="noopener">' + y + "</a> (edited " + day(k.years[y].edited, 1) + ")", old = (Date.now() - new Date(k.read + "T12:00:00Z")) / 864e5 > 7;
    return (old ? '<p class="pr-warn"><strong>These picks were last read ' + day(k.read, 1) + ".</strong> Trades since then are missing.</p>" : "") + '<div class="og-years">' + ys.map(y => picksFor(t, y)).join("") + "</div>" +
      (k.none.length ? '<section class="panel og-panel og-none"><h3>' + k.none.join(" and ") + " draft</h3><p><strong>No source yet.</strong> Wikipedia has no page for " + (k.none.length > 1 ? "those drafts" : "that draft") + " yet, so we can’t say who owns those picks.</p></section>" : "") +
      '<p class="og-fine">Traded picks come from Wikipedia’s draft pages for ' + and(ys.map(link)) + ", by Wikipedia contributors, read " + day(k.read, 1) + '. They and this list of picks are under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Volunteers keep the pages, so a new trade can take days to appear. Conditions are in our own words.</p>';
  }

  function drafted(t, c) {
    const by = new Map(); for (const x of c.drafted) { if (!by.has(x[2])) by.set(x[2], []); by.get(x[2]).push(x); }
    return '<p class="pr-warn"><strong>We know who drafted a player, not who holds his rights now.</strong> Some here may have been traded, and some rights may have run out.</p><p class="og-fine">' + count(c.drafted.length, "player") + " from the last five drafts who " + (c.drafted.length === 1 ? "hasn’t" : "haven’t") + " dressed in the NHL this season.</p>" +
      [...by].map(([y, ps]) => '<h4 class="og-h">' + y + ' draft</h4><ul class="og-list og-drafted">' + ps.map(([name, pos, , pick, nhl]) => "<li><div><strong>" + esc(name) + "</strong><small>" + ({ F: "Forward", D: "Defense", G: "Goalie" }[pos] || "") + (nhl ? " · has NHL games before this season" : "") + "</small></div><span>Pick " + pick + "</span></li>").join("") + "</ul>").join("") +
      '<p class="og-fine">Someone with NHL games is under the last club he played for. The others are under the club that drafted them, and Arizona’s picks are under Utah. Undrafted signings are missing.</p>';
  }

  async function render() {
    const seq = ++S.seq;
    try { await load(); } catch (e) { $("ogBody").innerHTML = '<p class="og-fine">The clubs could not load (' + esc(e.message) + ").</p>"; return; }
    const t = S.club, c = S.d.clubs[t], html = S.view === "picks" ? picks(t) : S.view === "drafted" ? drafted(t, c) : await lineup(c);
    if (seq !== S.seq) return;
    $("ogLogo").innerHTML = window.nhlTeam ? window.nhlTeam.logo(t, 44) : ""; $("ogDate").textContent = day(S.d.through, 1); $("ogRead").textContent = day(S.d.picks.read, 1);
    for (const b of document.querySelectorAll("#organizations [data-og]")) b.setAttribute("aria-pressed", String(b.dataset.og === S.view));
    $("ogBody").innerHTML = html;
  }
  function toggle(id) {
    const p = S.d.clubs[S.club].players.find(x => x.id === id), at = document.querySelector('#organizations [data-out="' + id + '"]')?.getBoundingClientRect().top; if (!p) return;
    if (S.out[id]) delete S.out[id]; else S.out[id] = p.last;
    save(OUT_KEY, JSON.stringify(S.out)); render().then(() => {
      const all = [...document.querySelectorAll('#organizations [data-out="' + id + '"]')]; all.at(-1)?.focus({ preventScroll: true });
      const first = queue(S.d.clubs[S.club], grp(p))[0]; $("ogSay").textContent = p.name + (S.out[id] ? " marked out. " : " back in. ") + (first ? "Next at the position: " + first.name + "." : "");
      $("ogSay").classList.toggle("is-on", !!S.out[id] && at > 420); clearTimeout(S.bye); S.bye = setTimeout(() => $("ogSay").classList.remove("is-on"), 5000);
    });
  }
  function init() {
    if (S.started) return; S.started = true;
    $("organizations").addEventListener("click", e => {
      const b = e.target.closest("[data-out],[data-id],[data-og],[data-clear]"); if (!b || !S.d) return;
      if (b.dataset.out) toggle(b.dataset.out);
      else if (b.dataset.id) window.nhlOpenPlayer?.(b.dataset.id, S.d.clubs[S.club].players.find(p => p.id === b.dataset.id).name);
      else if (b.dataset.og) { S.view = b.dataset.og; render(); }
      else { for (const p of S.d.clubs[S.club].players) delete S.out[p.id]; save(OUT_KEY, JSON.stringify(S.out)); render(); }
    });
    $("ogClub").addEventListener("change", e => { S.club = e.target.value; save(CLUB_KEY, S.club); render(); });
    $("refreshBtn")?.addEventListener("click", () => { S.d = null; if ($("organizations").classList.contains("active")) render(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "organizations") { const first = !S.started; init(); if (first || !S.d) render(); } });
  if ($("organizations")?.classList.contains("active")) { init(); render(); }
})();
