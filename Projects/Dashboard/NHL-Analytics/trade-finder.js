// NHL Analytics: the trade finder on the Trade Builder tab. Pick one player and see what each of the other teams could offer for him.
// This file only draws the page. The offers and their order come from the server, for people signed in with access to NHL Analytics.
(() => {
  "use strict";
  const KEY = "nhlAnalyticsFinder:v1", SHOW = 10, SMALLEST = 30;
  const T = window.nhlTrade, $ = id => document.getElementById(id); if (!T || !$("tfPane")) return;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch])), num = n => Math.round(n).toLocaleString("en-US");
  const info = t => window.NHLA?.teamInfo(t) || { name: "" }, nick = t => info(t).name || t, logo = (t, n) => window.NHLA ? window.NHLA.teamLogo(t, n) : "";
  // Where a team plays, as people say it. The two in New York go by name.
  const PLACE = { ANA: "Anaheim", BOS: "Boston", BUF: "Buffalo", CAR: "Carolina", CBJ: "Columbus", CGY: "Calgary", CHI: "Chicago", COL: "Colorado", DAL: "Dallas", DET: "Detroit", EDM: "Edmonton", FLA: "Florida", LAK: "Los Angeles", MIN: "Minnesota", MTL: "Montreal", NJD: "New Jersey", NSH: "Nashville", NYI: "the Islanders", NYR: "the Rangers", OTT: "Ottawa", PHI: "Philadelphia", PIT: "Pittsburgh", SEA: "Seattle", SJS: "San Jose", STL: "St. Louis", TBL: "Tampa", TOR: "Toronto", UTA: "Utah", VAN: "Vancouver", VGK: "Vegas", WPG: "Winnipeg", WSH: "Washington" }, place = t => PLACE[t] || t;
  const VIEWS = ["Usual price", "Even on our values", "With a piece added"], SORTS = { past: "Most like past trades", even: "Closest to even", most: "Most back", team: "By team" };
  const clear = () => { F.teams = []; F.pieces = 0; F.when = ""; F.show = SHOW; };
  // leaves: players set to leave this summer. sort: the views with a price, and the one with a piece added, which has no past trades to go by.
  const F = { on: false, d: null, team: "", id: "", leaves: {}, view: 0, sort: ["past", "even"], teams: [], pick: false, pieces: 0, when: "", show: SHOW, res: null, error: "", from: null };
  const got = new Map(), row = id => F.d.byId.get(id), first = () => row(F.id).name, gone = () => F.leaves[F.id] === 1, sortAt = () => F.view === 2 ? 1 : 0;
  const why = e => e.code === "P0002" ? "No offers are published yet." : e.code === "PGRST202" ? "The trade finder isn’t switched on yet." : T.why(e);

  function fetchOffers(id) {
    if (!got.has(id)) got.set(id, T.ask("nhl_trade_find", { p_id: id }).then(x => { if (x.state !== "ok") got.delete(id); return x; }, e => { got.delete(id); throw e; }));
    return got.get(id);
  }
  let seq = 0;
  async function pickPlayer(id) {
    const n = ++seq; F.id = id; F.res = null; F.error = ""; clear(); draw(); if (!id) return;
    try { const x = await fetchOffers(id); if (n === seq) F.res = x; } catch (e) { if (n === seq) F.error = why(e); }
    if (n === seq) draw();
  }

  // One offer: [0 leaves / 1 stays, view, team, ids back, ids added, worth back, worth back this season, place in the past-trades order, how often his team comes out ahead in 100]
  const his = () => gone() ? F.res.leaves : F.res.stays, sent = o => his() + o[4].reduce((n, id) => n + row(id).worth, 0), soon = o => o[6] >= .1 * o[5];
  const inView = () => F.res.rows.filter(o => o[0] === (gone() ? 0 : 1) && o[1] === F.view && o[3] && [...o[3], ...o[4]].every(id => row(id)));
  function offers() {
    const past = (a, b) => (a[7] ?? 1e9) - (b[7] ?? 1e9), off = o => Math.abs(o[5] - sent(o));
    const by = { past, even: (a, b) => off(a) - off(b) || past(a, b), most: (a, b) => b[5] - a[5] || past(a, b), team: (a, b) => (a[2] > b[2]) - (a[2] < b[2]) || past(a, b) }[F.sort[sortAt()]];
    return inView().filter(o => (!F.teams.length || F.teams.includes(o[2])) && (!F.pieces || o[3].length === F.pieces) && (!F.when || soon(o) === (F.when === "now"))).sort(by);
  }

  const option = (v, l) => '<option value="' + esc(v) + '">' + esc(l) + "</option>";
  const covered = r => (r.kind === "s" || r.kind === "g") && r.worth >= SMALLEST;
  // The menus are made once and stay. On an iPhone, a menu that is rebuilt or given focus right after a pick opens again.
  const PANE = '<section class="panel tf-pick"><h3 class="sr-only">Find trades for a player</h3><div class="tf-two"><label>His team<select id="tfTeam"></select></label><label>Player<select id="tfPlayer"></select></label></div><div id="tfSwitch"></div></section><div id="tfAbove"></div><div class="tf-filters hidden" id="tfFilters"><label>Sort by<select id="tfSort"></select></label><label>Pieces back<select id="tfPieces"></select></label><label><span id="tfWhenName"></span><select id="tfWhen"></select></label><button type="button" class="secondary" id="tfTeams"></button></div><div id="tfBelow"></div>';
  function pickMenus() {
    const teams = [...new Set(F.d.rows.map(r => r.team))].filter(Boolean).sort(), men = F.d.rows.filter(r => r.team === F.team && covered(r)).sort((a, b) => b.worth - a.worth);
    T.fill($("tfTeam"), option("", "Pick a team") + teams.map(t => option(t, info(t).name ? t + " " + nick(t) : t)).join(""), F.team);
    T.fill($("tfPlayer"), option("", F.team ? "Pick a player" : "Pick a team first") + men.map(r => option(r.id, r.name + ", " + num(r.worth))).join(""), F.id); $("tfPlayer").disabled = !F.team;
    $("tfSwitch").innerHTML = F.id ? switchHtml() : '<p class="tb-hint">Covers NHL players worth ' + SMALLEST + " or more. For anyone else, use Build a trade.</p>";
  }
  function switchHtml() {
    const g = gone(), ok = F.res?.state === "ok";
    return '<div class="tf-switch" role="group" aria-label="After this season"><button type="button" data-tf-leaves="1" aria-pressed="' + g + '"><strong>Leaves this summer</strong><small>Only this season counts</small></button><button type="button" data-tf-leaves="0" aria-pressed="' + !g + '"><strong>Stays</strong><small>Later seasons count too</small></button></div>' +
      (ok ? '<p class="tf-worth"><span>' + esc(first()) + (row(F.id).pos === "G" ? ' <span class="old-tag">Uncertain</span>' : "") + "<small>" + (g ? "What the rest of this season is worth to the " : "What he’s worth to the ") + esc(nick(F.team)) + "</small></span><strong>" + num(his()) + "</strong></p>" : "");
  }
  const ABOUT = [
    () => gone() ? "In past trades, teams paid about a quarter of a player’s full worth, even for one about to leave. So offers for a star who leaves can look high beside this season’s number. These prices are likely right, not proven." : "In past trades, teams paid about a third of what our values say a player is worth. That’s why these offers look low beside his number.",
    () => "These come close to his full worth on our values. Past trades usually brought back much less, so they’re harder to get." + (gone() ? " Worth is an average. Picks and later seasons usually turn out below it and sometimes far above, so a side can match on worth and still be behind here." : ""),
    () => "The " + nick(F.team) + " add one piece of their own to get a better main piece back. Prices for these haven’t been tested against past trades, so take them as ideas."];
  // The same number the builder shows when the offer is opened. Offers loaded before it was added go without.
  function aheadHtml(o) {
    return Number.isInteger(o[8]) ? '<span class="tf-ahead"><span>Comes out ahead</span>' + T.bar(F.team, o[2], o[8]) + "</span>" : "";
  }
  function offerHtml(o, i) {
    const plus = o[4].map(row), piece = r => "<li><span>" + esc(r.name) + T.tag(r) + "<small>" + esc(T.about(r)) + "</small></span><b>" + num(r.worth) + "</b></li>";
    return '<li><button type="button" class="tf-offer" data-tf-offer="' + i + '"><span class="tf-top">' + logo(o[2], 28) + "<strong>" + esc(nick(o[2])) + '</strong><span class="tf-when">' + esc("Helps " + place(F.team) + (soon(o) ? " now" : " later")) + '</span></span><ul class="tf-get">' + o[3].map(id => piece(row(id))).join("") + "</ul>" +
      (plus.length ? '<span class="tf-plus">The ' + esc(nick(F.team)) + ' also send</span><ul class="tf-get">' + plus.map(piece).join("") + "</ul>" : "") + aheadHtml(o) + '<span class="tf-sum"><span>Get <strong>' + num(o[5]) + "</strong>, send <strong>" + num(sent(o)) + '</strong></span><span class="tf-go">Open in the builder ›</span></span></button></li>';
  }
  // What's above the filters, the filters, and what's below them.
  function drawOffers() {
    const ready = F.id && !F.error && F.res?.state === "ok"; $("tfFilters").classList.toggle("hidden", !ready);
    if (!ready) { $("tfAbove").innerHTML = F.id ? waitHtml() : ""; $("tfBelow").innerHTML = ""; return; }
    const all = inView(), list = offers();
    $("tfAbove").innerHTML = '<p class="pr-warn tf-note">These offers don’t check cap space, trade clauses or picks that have already been traded. Every pick is treated as the team’s own.</p>' +
      '<div class="tf-mode tf-views" role="group" aria-label="Kind of offer">' + VIEWS.map((v, i) => '<button type="button" data-tf-view="' + i + '" aria-pressed="' + (F.view === i) + '">' + v + "</button>").join("") + '</div><p class="tb-hint">' + esc(ABOUT[F.view]()) + "</p>";
    T.fill($("tfSort"), Object.entries(SORTS).filter(([k]) => F.view !== 2 || k !== "past").map(([k, l]) => option(k, l)).join(""), F.sort[sortAt()]);
    T.fill($("tfPieces"), [[0, "Any number"], [1, "1 piece"], [2, "2 pieces"], [3, "3 pieces"]].map(([k, l]) => option(k, l)).join(""), F.pieces);
    T.fill($("tfWhen"), [["", "Now or later"], ["now", "Now"], ["later", "Later"]].map(([k, l]) => option(k, l)).join(""), F.when); $("tfWhenName").textContent = "Helps " + place(F.team);
    $("tfTeams").setAttribute("aria-expanded", String(F.pick)); $("tfTeams").textContent = !F.teams.length ? "All teams" : F.teams.length === 1 ? "The " + nick(F.teams[0]) + " only" : F.teams.length + " teams";
    $("tfBelow").innerHTML = listHtml(all, list);
  }
  function waitHtml() {
    const again = '<div class="pr-row tb-again"><button type="button" data-tf-again="1">Try again</button></div>';
    if (F.error) return '<section class="panel tb-result"><h3>The offers didn’t load</h3><p>' + esc(F.error) + "</p>" + again + "</section>";
    if (!F.res) return '<section class="panel tb-result" aria-busy="true"><h3>Finding trades</h3></section>';
    if (F.res.state === "updating") return '<section class="panel tb-result"><h3>The offers are being updated</h3><p>The trade values just changed, and the offers for them aren’t in yet. The builder works as usual.</p>' + again + "</section>";
    return '<section class="panel tb-result"><h3>No offers for ' + esc(first()) + "</h3><p>The finder covers NHL players worth " + SMALLEST + " or more. You can still use Build a trade.</p></section>";
  }
  function listHtml(all, list) {
    const short = F.res.buyers.length - new Set(all.map(o => o[2])).size;
    return (F.pick ? '<div class="tf-teams" role="group" aria-label="Teams to show">' + F.res.buyers.slice().sort().map(t => '<button type="button" data-tf-team="' + t + '" aria-pressed="' + F.teams.includes(t) + '" aria-label="' + esc(nick(t)) + '">' + logo(t, 22) + t + "</button>").join("") + "</div>" : "") +
      '<p class="tf-count" aria-live="polite">' + (list.length ? num(list.length) + (list.length === 1 ? " offer" : " offers") : "No offers fit") + (F.teams.length || F.pieces || F.when ? ' <button type="button" class="link-btn" data-tf-clear="1">Clear filters</button>' : "") + "</p>" +
      (all.some(o => Number.isInteger(o[8])) ? '<p class="tb-hint">“Comes out ahead” is how often each side ends up with more on our values. It isn’t the chance the trade happens. Between 40 and 60 is about even.</p>' : "") + '<p class="tb-hint">' + esc("“Helps " + place(F.team) + " now” means at least a tenth of what " + (/^the /.test(place(F.team)) ? place(F.team) + " get" : place(F.team) + " gets") + " back comes this season.") + "</p>" +
      '<ul class="tf-list">' + list.slice(0, F.show).map(offerHtml).join("") + "</ul>" + (list.length > F.show ? '<button type="button" class="secondary tb-done" data-tf-more="1">Show ' + Math.min(20, list.length - F.show) + " more of " + num(list.length - F.show) + "</button>" : "") +
      (short > 0 ? '<p class="tb-hint">' + short + (short === 1 ? " team has" : " teams have") + (F.view === 1 ? " nothing that comes out about even.</p>" : " no offer like this.</p>") : "") +
      (F.view === 2 ? "" : '<p class="tb-hint">The team order comes from past trades. The real buyer was in the top five a quarter of the time.</p>');
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (_) {} };
  const state = () => ({ on: F.on, team: F.team, id: F.id, leaves: F.leaves, view: F.view, sort: F.sort });
  function draw() {
    const root = $("trade"); root.classList.toggle("tf-on", F.on); root.classList.toggle("tf-from", !F.on && !!F.from); $("tfBuild").setAttribute("aria-pressed", String(!F.on)); $("tfFind").setAttribute("aria-pressed", String(F.on));
    $("tfBack").classList.toggle("hidden", F.on || !F.from); if (F.from) $("tfBack").textContent = "‹ Back to " + F.from.name + "’s offers";
    const held = document.activeElement, key = held && $("tfPane").contains(held) && Object.entries(held.dataset).find(([k]) => k.startsWith("tf"));
    if (F.on && F.d) { if (!$("tfTeam")) $("tfPane").innerHTML = PANE; pickMenus(); drawOffers(); }
    else $("tfPane").innerHTML = !F.on ? "" : '<section class="panel tb-result"><h3>' + (F.error ? "The trade values didn’t load" : "Loading the trade values") + "</h3>" + (F.error ? "<p>" + esc(F.error) + '</p><div class="pr-row tb-again"><button type="button" data-tf-again="1">Try again</button></div>' : "") + "</section>";
    // keep the keyboard on the button that was pressed: the buttons are drawn again, the menus aren't
    if (key) $("tfPane").querySelector("[data-" + key[0].replace(/[A-Z]/g, c => "-" + c.toLowerCase()) + '="' + key[1] + '"]')?.focus({ preventScroll: true });
    save();
  }
  async function open(fresh) {
    if (!F.on || (window.DashboardAuth && !window.DashboardAuth.user)) return draw();
    if (!F.d || fresh) { F.error = ""; draw(); try { F.d = await T.list(); } catch (e) { F.d = null; F.error = why(e); return draw(); } F.error = ""; }
    if (F.id && (!row(F.id) || row(F.id).team !== F.team)) F.id = "";
    if (F.id && !F.res) pickPlayer(F.id); else draw();
  }
  function use(o) {
    const r = row(F.id); F.from = { name: r.name, y: window.scrollY }; F.on = F.pick = false; T.contractsOff();
    T.load(F.team, [F.id, ...o[4]], o[2], o[3].slice(), gone() ? { [F.id]: 1 } : {}); draw(); window.scrollTo(0, $("tfBack").getBoundingClientRect().top + window.scrollY - (document.querySelector(".topbar")?.offsetHeight || 0) - 12);
  }
  const start = o => { Object.assign(F, { on: !!o.on, team: String(o.team || ""), id: String(o.id || ""), leaves: o.leaves && typeof o.leaves === "object" ? o.leaves : {}, view: [0, 1, 2].includes(o.view) ? o.view : 0, sort: Array.isArray(o.sort) && SORTS[o.sort[0]] && SORTS[o.sort[1]] && o.sort[1] !== "past" ? o.sort.slice(0, 2) : F.sort, res: null }); };
  window.nhlFinder = { state, start: o => { start(o); open(); } };
  try { start(JSON.parse(localStorage.getItem(KEY)) || {}); } catch (_) {}

  const root = $("trade");
  root.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const D = b.dataset;
    if (b.id === "tfFind" || b.id === "tfBack") { const y = F.from?.y; F.on = true; open().then(() => { if (b.id === "tfBack" && y) window.scrollTo(0, y); }); }
    else if (b.id === "tfBuild") { F.on = false; F.from = null; draw(); }
    else if (!$("tfPane").contains(b)) return;
    else if (D.tfAgain) { F.res = null; F.error = ""; open(!F.d); }
    else if (D.tfLeaves) { F.leaves[F.id] = +D.tfLeaves; F.show = SHOW; draw(); }
    else if (D.tfView) { F.view = +D.tfView; F.show = SHOW; draw(); }
    else if (b.id === "tfTeams") { F.pick = !F.pick; draw(); }
    else if (D.tfTeam) { F.teams = F.teams.includes(D.tfTeam) ? F.teams.filter(t => t !== D.tfTeam) : [...F.teams, D.tfTeam]; F.show = SHOW; draw(); }
    else if (D.tfClear) { clear(); draw(); }
    else if (D.tfMore) { F.show += 20; draw(); }
    else if (D.tfOffer) use(offers()[+D.tfOffer]);
  });
  root.addEventListener("change", e => {
    const t = e.target; if (!$("tfPane").contains(t)) return; F.show = SHOW;
    if (t.id === "tfTeam") { F.team = t.value; pickPlayer(""); } else if (t.id === "tfPlayer") pickPlayer(t.value);
    else if (t.id === "tfSort") { F.sort[sortAt()] = t.value; draw(); } else if (t.id === "tfPieces") { F.pieces = +t.value; draw(); } else if (t.id === "tfWhen") { F.when = t.value; draw(); }
  });
  const shown = () => root.classList.contains("active");
  $("refreshBtn")?.addEventListener("click", () => { got.clear(); F.res = null; if (F.on && shown()) open(true); else F.d = null; });
  document.addEventListener("nhla:view", e => { if (e.detail === "trade") open(); });
  window.addEventListener("dashboard-auth-ready", () => { if (shown()) open(); });
  if (shown()) open(); else draw();
})();
