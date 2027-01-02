// NHL Analytics: Trade Builder. Two teams, what each one sends, and which side is worth more.
// Each side is one entry in S.side, and the page draws as many as there are. The question to the server and the answer on top are for two.
// A player can also be marked as leaving this summer, so only this season counts for him. The finder (trade-finder.js) does that.
// This file only draws the page. The values and the sums stay on the server, which answers people signed in to the Dashboard with access to NHL Analytics.
(() => {
  "use strict";
  const KEY = "nhlAnalyticsTrade:v1", SHOW = 6, MOST = 12, WAIT = 350;
  const POS = { F: "forward", D: "defenseman", G: "goalie" };
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const num = n => Math.round(n).toLocaleString("en-US");
  const info = t => window.NHLA?.teamInfo(t) || { name: "" }, logo = (t, n) => window.NHLA ? window.NHLA.teamLogo(t, n) : "";
  const nick = t => info(t).name || t;
  // ids: in the trade. pick: ticked in the open list, not added yet.
  const blank = () => ({ team: "", ids: [], pick: [], q: "", f: "", more: 0, open: false });
  // d: the list everyone picks from. sure: the values on it match the settings. res: the server's last answer. fresh: that answer is for the trade on the page.
  const S = { d: null, sure: false, side: [blank(), blank()], contracts: false, deal: {}, leaves: {}, caps: null, saves: 0, started: false, res: null, fresh: false, error: "", asked: "" };

  // ---- Team colors
  // Every bar with two teams on it uses this. The first team keeps its main color. The second does too, unless the two are hard to tell apart, also for
  // the common kinds of color blindness: then it takes its second color, like a road jersey. [light mode, dark mode]; clubs in white show as silver.
  const SECOND = { ANA: ["#111111", "#DCE2EA"], BOS: ["#111111", "#DCE2EA"], BUF: ["#FFB81C", "#3F74E0"], CAR: ["#111111", "#DCE2EA"], CBJ: ["#9AA3AF", "#DCE2EA"], CGY: ["#F1BE48", "#DCE2EA"], CHI: ["#111111", "#DCE2EA"], COL: ["#4A90C8", "#5FA3D9"], DAL: ["#8F9BA3", "#DCE2EA"], DET: ["#9AA3AF", "#DCE2EA"], EDM: ["#041E42", "#4C7DE0"], FLA: ["#041E42", "#4C7DE0"], LAK: ["#A2AAAD", "#DCE2EA"], MIN: ["#DDB98A", "#DDCBA4"], MTL: ["#192168", "#5B78E0"], NJD: ["#111111", "#DCE2EA"], NSH: ["#041E42", "#5B78E0"], NYI: ["#F47D30", "#F47D30"], NYR: ["#CE1126", "#E8384F"], OTT: ["#111111", "#DCE2EA"], PHI: ["#111111", "#DCE2EA"], PIT: ["#111111", "#DCE2EA"], SEA: ["#68A2B9", "#E9072B"], SJS: ["#EA7200", "#DCE2EA"], STL: ["#FCB514", "#FCB514"], TBL: ["#9AA3AF", "#DCE2EA"], TOR: ["#9AA3AF", "#DCE2EA"], UTA: ["#111111", "#DCE2EA"], VAN: ["#00843D", "#DCE2EA"], VGK: ["#333F42", "#DCE2EA"], WPG: ["#7BAFD4", "#E0455A"], WSH: ["#041E42", "#4C7DE0"] };
  const SPARE = [["#9AA3AF", "#111111"], ["#DCE2EA", "#6E7681"]];
  const light = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  const SIGHT = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [.152286, 1.052583, -.204868, .114503, .786281, .099216, -.003882, -.048116, 1.051998], [.367322, .860646, -.227968, .280085, .672501, .047413, -.01182, .04294, .968881]];
  const seen = (h, m) => { const c = light(h), [r, g, b] = [0, 3, 6].map(i => Math.min(1, Math.max(0, m[i] * c[0] + m[i + 1] * c[1] + m[i + 2] * c[2]))), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), n = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * n - .0040720468 * s, 1.9779984951 * l - 2.428592205 * n + .4505937099 * s, .0259040371 * l + .7827717662 * n - .808675766 * s]; };
  const apart = (x, y) => SIGHT.every((m, k) => { const a = seen(x, m), b = seen(y, m); return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= (k ? 8 : 15); });
  const pairs = new Map();
  function colors(x, y) {
    const k = x + y; if (!pairs.has(k)) pairs.set(k, ["color", "dark"].map((m, d) => { const a = info(x)[m] || "#64748b", b = info(y)[m] || "#94a3b8"; return [a, [b, ...(SECOND[y] ? [SECOND[y][d]] : []), ...SPARE[d]].find(c => apart(a, c)) || b]; }));
    return pairs.get(k);
  }
  // x and y: the teams. n: how often x comes out ahead in 100. The words under the bar say the same as the colors.
  function bar(x, y, n, middle) {
    const [[a, b], [da, db]] = colors(x, y), X = esc(nick(x)), Y = esc(nick(y));
    return '<span class="tb-two" style="--a:' + a + ";--b:" + b + ";--a-dark:" + da + ";--b-dark:" + db + '"><span class="tb-split" aria-hidden="true"><i style="width:' + n + '%"></i><b></b></span><span class="tb-ends"><span><i class="tb-dot"></i><strong>' + n + "%</strong> " + X + "</span>" + (middle ? "<small>" + middle + "</small>" : "") + "<span>" + Y + " <strong>" + (100 - n) + '%</strong><i class="tb-dot"></i></span></span></span>';
  }

  // ---- Asking the server
  const ask = async (name, args) => {
    const client = window.DashboardAuth?.client || window.DashboardEntryAuth?.client || window.supabaseClient; if (!client?.rpc) throw { code: "signin" };
    const { data, error } = await client.rpc(name, args); if (error) throw error; if (!data) throw {}; return data;
  };
  const why = e => ({ "42501": "Your sign-in can’t open the trade values. They’re for accounts with access to NHL Analytics.", P0002: "No trade values are published yet.", PGRST202: "The trade values aren’t switched on yet.", "57014": "The server took too long. Try again in a moment.", signin: "Check your dashboard sign-in, then try again.", PGRST301: "Your sign-in ran out. Open the Dashboard again, then come back.", PGRST303: "Your sign-in ran out. Open the Dashboard again, then come back." })[e?.code] || "Check your connection, then try again.";
  const lists = new Map();
  // Fills a menu without replacing it. On an iPhone, a menu that is rebuilt or given focus right after a pick opens again.
  const filled = new WeakMap();
  const fill = (el, html, value) => { if (filled.get(el) !== html) { el.innerHTML = html; filled.set(el, html); } if (el.value !== String(value)) el.value = value; };
  const setting = () => S.contracts ? JSON.stringify([S.caps, S.saves]) : "off";
  function list(key) {
    if (!lists.has(key)) lists.set(key, ask("nhl_trade_list", key === "off" ? { p_on: false, p_caps: null, p_saves: 0 } : { p_on: true, p_caps: JSON.parse(key)[0], p_saves: JSON.parse(key)[1] }).then(d => {
      d.byId = new Map(d.rows.map(r => [r.id, r]));
      for (const r of d.rows) r.key = fold(r.name + (r.kind === "d" ? " " + r.team + " " + nick(r.team) + " pick" : ""));
      return d;
    }).catch(e => { lists.delete(key); throw e; }));
    return lists.get(key);
  }
  const canDeal = r => r.kind === "s" || r.kind === "g";
  const later = d => S.contracts && canDeal(d) && S.deal[d.id] && S.deal[d.id].hit > 0;
  const seasonName = y => 2026 + y + "-" + String(27 + y);
  // The typed contracts of the players in this trade, as the server takes them.
  const deals = rows => Object.fromEntries(rows.filter(later).map(r => { const d = S.deal[r.id]; return [r.id, { hit: Math.min(40, d.hit), yrs: d.yrs || 0, ...(d.ufa ? { ufa: d.ufa } : {}), ...(d.by ? { by: Array.from({ length: (d.yrs || 0) + 1 }, (_, y) => d.by[y] || 0) } : {}) }]; }));
  // Players marked as leaving this summer. The server hears of it only when someone in the trade has the mark.
  const goes = r => canDeal(r) && S.leaves[r.id] === 1;
  const terms = rows => { const t = S.contracts ? deals(rows) : {}; for (const r of rows.filter(goes)) t[r.id] = { ...t[r.id], now: 1 }; return t; };
  let seq = 0, timer = 0;
  // Asks for the list and the trade again after a change. Typing waits a moment, so each key isn't its own question.
  function refresh(wait) {
    const n = ++seq, a = rowsOf(0), b = rowsOf(1), key = setting(), both = a.concat(b), q = { p_a: a.map(r => r.id), p_b: b.map(r => r.id), p_on: S.contracts, p_deals: terms(both), p_caps: S.caps, p_saves: S.saves }, asked = JSON.stringify(q);
    clearTimeout(timer); S.sure = S.key === key; S.error = ""; if (!both.length) S.res = null; S.fresh = S.sure && (!both.length || (!!S.res && S.asked === asked)); paint(); if (S.fresh) return;
    timer = setTimeout(async () => {
      try {
        const [d, res] = await Promise.all([list(key), both.length ? ask("nhl_trade_compare", q) : null]);
        if (n !== seq) return; const moved = S.key !== key; S.d = d; S.key = key; S.sure = true; S.res = res; S.asked = asked; S.fresh = true; paint(); if (moved) S.side.forEach((_, i) => { if ($("tbFound" + i)) results(i); });
      } catch (e) { if (n === seq) { S.error = why(e); S.res = null; paint(); } }
    }, wait || 0);
  }
  // A number that isn't settled yet shows as dots.
  const DOTS = "…", item = r => S.fresh && S.res?.items[r.id], shown = r => item(r) ? num(item(r).total) : later(r) || goes(r) || !S.sure ? DOTS : num(r.worth);
  const sideSum = i => !S.side[i].ids.length ? "0" : S.fresh && S.res ? num(S.res[i ? "b" : "a"].total) : DOTS;
  function paint() {
    S.side.forEach((_, i) => { if ($("tbSum" + i)) $("tbSum" + i).textContent = sideSum(i); for (const r of rowsOf(i)) { if ($("tbVal-" + r.id)) $("tbVal-" + r.id).textContent = shown(r); if ($("tbNote-" + r.id)) $("tbNote-" + r.id).textContent = dealNote(r); } });
    verdict();
  }

  // ---- The page
  const rowsOf = i => S.side[i].ids.map(id => S.d.byId.get(id)).filter(Boolean);
  const tag = r => (r.likely ? ' <span class="old-tag">Likely, not proven</span>' : "") + (r.few ? ' <span class="old-tag">Few games</span>' : "") + (r.pos === "G" ? ' <span class="old-tag">Uncertain</span>' : "") + (r.untested ? ' <span class="old-tag">Star credit not tested</span>' : "");
  const about = r => r.kind === "d" ? r.note : [r.kind === "p" ? "Prospect, " + POS[r.pos] + (r.lg ? ", " + r.lg : "") : POS[r.pos][0].toUpperCase() + POS[r.pos].slice(1), r.age ? "age " + r.age : ""].filter(Boolean).join(", ");
  const dealNote = r => { const w = item(r); return !later(r) ? "Type his cap hit to count his contract" : !w ? "Working it out" : num(w.play) + " of play, less " + num(w.cost) + " of cap space" + (w.later ? ", plus " + num(w.later) + " from restricted years" : ""); };
  // The summer his deal ends is offered as "when this deal ends", even if he could have left sooner without it.
  const pickFree = r => { const d = S.deal[r.id] || {}, end = 2027 + (d.yrs || 0), own = Math.max(end, r.ufa), is = Math.max(end, d.ufa || r.ufa); return [...Array(Math.max(1, 2035 - end))].map((_, i) => end + i).map(y => '<option value="' + (y === end ? 2027 : y) + '"' + (y === is ? " selected" : "") + ">" + (y === end ? "When this deal ends" : "Summer " + y + (y === 2034 ? " or later" : "")) + (y === own ? " (our count)" : "") + "</option>").join(""); };
  const bySeason = r => { const d = S.deal[r.id] || {}; return !d.open ? "" : [...Array((d.yrs || 0) + 1)].map((_, y) => "<label>" + seasonName(y) + '<input type="number" inputmode="decimal" min="0" max="40" step="0.1" id="tbBy-' + r.id + "-" + y + '" data-by="' + r.id + ":" + y + '" value="' + (d.by?.[y] || "") + '" placeholder="' + (d.hit || "0.0") + '"></label>').join(""); };
  function assetRow(r, i) {
    const d = S.deal[r.id] || {};
    const money = S.contracts && canDeal(r) ? '<div class="tb-deal"><label>Cap hit, $M<input type="number" inputmode="decimal" min="0" max="40" step="0.1" id="tbHit-' + r.id + '" data-hit="' + r.id + '" value="' + (d.hit || "") + '" placeholder="0.0"></label><label>Seasons left after this one<select id="tbYrs-' + r.id + '" data-yrs="' + r.id + '">' + [0,1,2,3,4,5,6,7].map(y => "<option" + (y === (d.yrs ?? 0) ? " selected" : "") + ">" + y + "</option>").join("") + '</select></label><label class="tb-after">Can leave as an unrestricted free agent<select id="tbFree-' + r.id + '" data-free="' + r.id + '">' + pickFree(r) + '</select></label><button type="button" class="tb-each" data-each="' + r.id + '" aria-expanded="' + !!d.open + '">' + (d.open ? "Same cap hit every season" : "Cap hit changes by season") + '</button><div class="tb-by" id="tbByBox-' + r.id + '">' + bySeason(r) + '</div><small id="tbNote-' + r.id + '">' + dealNote(r) + "</small></div>" : S.contracts && !canDeal(r) ? '<p class="tb-hint tb-entry">Counts entry-level seasons' + (S.saves ? ", plus " + 100 * S.saves + "% of the restricted years after" : "") + ".</p>" : "";
    const stay = r.id in S.leaves ? '<div class="tb-leave"><small>' + (goes(r) ? "Leaves this summer: only this season counts" : "Stays: this season and later ones count") + '</small><button type="button" data-leaves="' + r.id + '">' + (goes(r) ? "Count later seasons too" : "Count only this season") + "</button></div>" : "";
    return '<li><div class="tb-asset"><span class="tb-who"><strong>' + esc(r.name) + "</strong>" + tag(r) + "<small>" + esc(about(r)) + '</small></span><strong class="tb-val" id="tbVal-' + r.id + '">' + shown(r) + '</strong><button type="button" class="tb-x" data-drop="' + i + ":" + r.id + '" aria-label="Remove ' + esc(r.name) + '">×</button></div>' + stay + money + "</li>";
  }
  function found(i) {
    const s = S.side[i], q = fold(s.q.trim()), taken = new Set(S.side.flatMap(x => x.ids));
    const words = q.split(/\s+/).filter(Boolean), hit = r => words.every(w => r.key.includes(w));
    // Another team's pick shows only when it's searched for, because a team can hold picks it got from others.
    return S.d.rows.filter(r => !taken.has(r.id) && (r.team === s.team || (r.kind === "d" && q)) && (!s.f || (s.f === "s" ? canDeal(r) : r.kind === s.f)) && (!q || hit(r)))
      .sort((a, b) => (a.team !== s.team) - (b.team !== s.team) || (s.f === "d" ? a.order - b.order : b.worth - a.worth));
  }
  function results(i) {
    const s = S.side[i], hit = found(i), n = SHOW + s.more, left = hit.length - n;
    $("tbFound" + i).innerHTML = hit.slice(0, n).map(r => '<li><button type="button" data-pick="' + i + ":" + r.id + '" aria-pressed="' + s.pick.includes(r.id) + '"><span class="tb-who"><strong>' + esc(r.name) + "</strong>" + tag(r) + "<small>" + esc(about(r)) + '</small></span><strong class="tb-val">' + (S.sure ? num(r.worth) : DOTS) + '</strong><span class="tb-plus" aria-hidden="true"></span></button></li>').join("") + (left > 0 ? '<li><button type="button" class="tb-more" data-more="' + i + '">Show more (' + left + " left)</button></li>" : "") || '<li class="tb-none">Nobody matches. Only players who have played this season, ranked prospects the team drafted, and picks from 2027 to 2029 are here. Drafted goalies in college and Europe aren’t, because we have no goalie stats there.</li>';
  }
  // The line under the open list: who is ticked, and the button that adds them all.
  function picked(i) {
    const s = S.side[i], names = s.pick.map(id => S.d.byId.get(id)?.name).filter(Boolean), n = names.length, full = s.ids.length + n >= MOST;
    $("tbBar" + i).innerHTML = (n ? "<p><strong>" + esc(names.slice(0, 2).join(", ")) + (n > 2 ? " and " + (n - 2) + " more" : "") + "</strong>" + (full ? "<small>That’s the most one side can send: " + MOST + ".</small>" : "") + '</p><button type="button" class="tb-go" data-addall="' + i + '">Add ' + n + "</button>" : "<p><small>Tap everyone you want, then add them together.</small></p>") + (s.ids.length ? '<button type="button" class="secondary" data-open="' + i + '">' + (n ? "Cancel" : "Close") + "</button>" : "");
    $("tbBar" + i).classList.toggle("has", n > 0);
  }
  // By letter code, as on Games, Playoff Odds and Overalls.
  const teams = () => [...new Set(S.d.rows.map(r => r.team))].filter(Boolean).sort();
  const teamOptions = not => '<option value="">Pick a team</option>' + teams().filter(t => !not.includes(t)).map(t => '<option value="' + t + '">' + esc(info(t).name ? t + " " + nick(t) : t) + "</option>").join("");
  // The team menu stays the same one for good; only what's under it is drawn again.
  function side(i) {
    let box = $("tbSide" + i); if (!box) { box = document.createElement("section"); box.className = "panel tb-side"; box.id = "tbSide" + i; $("tbSides").append(box); }
    if (!$("tbTeam" + i)) box.innerHTML = '<div class="tb-top"><span id="tbLogo' + i + '"></span><label class="sr-only" for="tbTeam' + i + '">' + (["First", "Second", "Third"][i]) + ' team</label><select id="tbTeam' + i + '" data-team="' + i + '"></select></div><div id="tbBody' + i + '"></div>';
    fill($("tbTeam" + i), teamOptions(S.side.filter((_, j) => j !== i).map(s => s.team)), S.side[i].team);
    $("tbLogo" + i).innerHTML = S.side[i].team ? logo(S.side[i].team, 34) : ""; $("tbBody" + i).innerHTML = sideHtml(i); if ($("tbFound" + i)) { results(i); picked(i); }
  }
  function sideHtml(i) {
    const s = S.side[i], rows = rowsOf(i);
    return (s.team ? '<p class="tb-sends"><span>The ' + esc(nick(s.team)) + ' send</span><strong id="tbSum' + i + '">' + sideSum(i) + "</strong></p>" + (rows.length ? '<ul class="tb-list">' + rows.map(r => assetRow(r, i)).join("") + "</ul>" : '<p class="tb-hint">Nothing yet.</p>') +
        (rows.length >= MOST ? '<p class="tb-hint">That’s the most one side can send: ' + MOST + ".</p>" : s.open || !rows.length ? '<div class="tb-add"><div class="pr-row" role="group" aria-label="What to add">' + [["", "All"], ["s", "Players"], ["p", "Prospects"], ["d", "Picks"]].map(([k, l]) => '<button type="button" data-f="' + i + ":" + k + '" aria-pressed="' + (s.f === k) + '">' + l + "</button>").join("") + '</div><input id="tbQ' + i + '" data-q="' + i + '" type="search" autocomplete="off" aria-label="Search to add for the ' + esc(nick(s.team)) + '" placeholder="' + (s.f === "d" ? "Type a team for a pick from them" : "Search a name") + '" value="' + esc(s.q) + '"><ul class="tb-found" id="tbFound' + i + '"></ul><div class="tb-bar" id="tbBar' + i + '"></div></div>' : '<button type="button" class="secondary tb-done" data-open="' + i + '">Add players or picks</button>') : '<p class="tb-hint">Pick a team to see its players, prospects and picks.</p>');
  }
  const range = s => num(s.lo) + (num(s.lo) === num(s.hi) ? "" : " to " + num(s.hi));
  function verdict() {
    const [x, y] = S.side, a = rowsOf(0), b = rowsOf(1), box = $("tbResult"), c = S.res; box.classList.toggle("tb-wait", !S.fresh && !S.error && !!(a.length && b.length)); box.setAttribute("aria-busy", String(!S.fresh && !S.error));
    if (S.error) { box.innerHTML = '<h3 aria-live="polite">The trade couldn’t be worked out</h3><p>' + esc(S.error) + '</p><div class="pr-row tb-again"><button type="button" data-again="1">Try again</button></div>'; return; }
    if (!a.length || !b.length) { box.innerHTML = '<h3 aria-live="polite">Add something from each side</h3><p class="tb-hint">The comparison shows up here.</p>'; return; }
    if (!S.fresh && (!c || !c.verdict)) { box.innerHTML = "<h3>Working it out</h3>"; return; }
    if (!S.fresh) return;   // the last answer stays, dimmed, until the new one is in
    const pa = c.pct, X = nick(x.team), Y = nick(y.team);   // pa: how often what X sends turns out worth more, which is good for Y
    const even = c.verdict === "even", win = c.verdict === "a" ? 1 : 0, W = [X, Y][win], share = win ? pa : 100 - pa, gets = [100 - pa, pa];
    box.innerHTML = '<h3 aria-live="polite">' + (even ? "About even" : "The " + esc(W) + " come out ahead") + "</h3><p>" + (even ? "What the " + esc(X) + " get turns out worth more " + gets[0] + " times in 100, and what the " + esc(Y) + " get, " + gets[1] + ". Between 40 and 60 counts as even." : "In " + share + " of 100 ways this could turn out, the " + esc(W) + " get more than they give up.") + "</p>" +
      bar(x.team, y.team, gets[0], "40 to 60 is even") +
      '<table class="tb-table"><thead><tr><th></th><th>The ' + esc(X) + " get</th><th>The " + esc(Y) + " get</th></tr></thead><tbody><tr><th>" + (S.contracts ? "Worth, contracts counted" : "Worth today") + "</th><td>" + num(c.b.total) + "</td><td>" + num(c.a.total) + "</td></tr><tr><th>Likely range</th><td>" + range(c.b) + "</td><td>" + range(c.a) + "</td></tr></tbody></table>" + (S.contracts ? note(a.concat(b)) : "");
  }
  // What to know about the percentage with contracts on.
  function note(all) {
    const free = all.filter(r => canDeal(r) && !later(r) && !goes(r)).map(r => r.name), short = all.some(r => later(r) && S.deal[r.id].yrs < 3);
    return (free.length ? "<p>No cap hit typed yet for " + esc(free.join(", ")) + ", so all seven seasons count at no cost.</p>" : "") + '<p class="tb-hint">With contracts on, the percentage is likely right, not proven.' + (short ? " It reads slightly too sure on deals this short." : "") + "</p>";
  }
  const totals = wait => { refresh(wait); save(); };
  function capsHtml() {
    $("tbCaps").classList.toggle("hidden", !S.contracts); $("tbContracts").setAttribute("aria-pressed", String(S.contracts)); $("tbContracts").textContent = S.contracts ? "Contracts: on" : "Contracts: off";
    $("tbSaves").innerHTML = S.d.saves.map(v => '<button type="button" data-saves="' + v + '" aria-pressed="' + (S.saves === v) + '">' + 100 * v + "%</button>").join("");
    $("tbCapRow").innerHTML = S.d.caps.map((c, i) => "<label>" + esc(c.season) + "<small>" + esc(c.status) + '</small><input id="tbCap' + i + '" data-cap="' + i + '" type="number" inputmode="decimal" min="50" max="400" step="0.5" value="' + S.caps[i] + '"></label>').join("");
  }
  function draw() { S.sure = S.key === setting(); S.fresh = false; S.side.forEach((_, i) => side(i)); capsHtml(); totals(); }
  const state = () => ({ side: S.side.map(s => ({ team: s.team, ids: s.ids })), contracts: S.contracts, deal: S.deal, leaves: S.leaves, caps: S.caps, saves: S.saves });
  function restore(o) {
    try { S.side = o.side.map(s => ({ ...blank(), team: String(s.team || ""), ids: (s.ids || []).filter(id => S.d.byId.has(id)) })); S.contracts = !!o.contracts; S.deal = o.deal || {}; S.leaves = Object.fromEntries(Object.entries(o.leaves || {}).filter(([, v]) => v === 0 || v === 1)); S.saves = S.d.saves.includes(o.saves) ? o.saves : 0; if (Array.isArray(o.caps) && o.caps.length === S.caps.length && o.caps.every(c => c >= 50 && c <= 400)) S.caps = o.caps.map(Number); if (S.side.length !== 2) throw 0; } catch (_) { S.side = [blank(), blank()]; S.contracts = false; S.deal = {}; }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (_) {} };
  // leaves: { id: 1 } for a player who leaves this summer.
  const load = (t0, a, t1, b, leaves) => { S.leaves = leaves || {}; S.side = [{ ...blank(), team: t0, ids: a }, { ...blank(), team: t1, ids: b }]; draw(); };
  window.nhlTrade = { load, state, ask, why, tag, about, fill, bar, colors, list: () => list("off"), contractsOff: () => { S.contracts = false; } };

  async function open() {
    // Opened before the Dashboard has checked the sign-in: its own signal starts this again.
    if (S.d || (window.DashboardAuth && !window.DashboardAuth.user)) return;
    try { S.d = await list("off"); } catch (e) { $("tbResult").innerHTML = '<h3>The trade values didn’t load</h3><p>' + esc(why(e)) + '</p><div class="pr-row tb-again"><button type="button" data-again="1">Try again</button></div>'; return; }
    S.key = "off"; S.sure = true; S.caps = S.d.caps.map(c => c.cap); let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (_) {} if (o) restore(o);
    $("tbDate").textContent = S.d.day;
    $("tbTry").innerHTML = S.d.examples.map((x, i) => '<button type="button" data-try="' + i + '">' + esc(x.label) + "</button>").join("");
    draw();
  }
  function init() {
    if (S.started) return; S.started = true; const root = $("trade");
    const at0 = v => v.slice(0, v.lastIndexOf(":")), pair = v => { const k = v.indexOf(":"); return [+v.slice(0, k), v.slice(k + 1)]; };
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const D = b.dataset; if (D.again) { if (S.d) refresh(); else { $("tbResult").innerHTML = "<h3>Loading the trade values</h3>"; open(); } return; } if (!S.d) return;
      // A tap in the list only ticks or unticks, so the list stays where it is under the finger.
      if (D.pick) { const [i, id] = pair(D.pick), s = S.side[i], on = s.pick.includes(id); if (!on && s.ids.length + s.pick.length >= MOST) return; s.pick = on ? s.pick.filter(x => x !== id) : [...s.pick, id]; b.setAttribute("aria-pressed", String(!on)); picked(i); }
      else if (D.addall) {
        const i = +D.addall, s = S.side[i], taken = new Set(S.side.flatMap(x => x.ids)); S.side[i] = { ...blank(), team: s.team, ids: [...s.ids, ...s.pick.filter(id => !taken.has(id))] }; draw();
        const box = $("tbSide" + i), top = document.querySelector(".topbar")?.offsetHeight || 0; if (box.getBoundingClientRect().top < top) window.scrollTo(0, box.getBoundingClientRect().top + window.scrollY - top - 12); box.querySelector("[data-open]")?.focus({ preventScroll: true });
      }
      else if (D.drop) { const [i, id] = pair(D.drop); S.side[i].ids = S.side[i].ids.filter(x => x !== id); draw(); }
      else if (D.leaves) { S.leaves[D.leaves] = S.leaves[D.leaves] ? 0 : 1; draw(); }
      else if (D.f !== undefined) { const [i, k] = pair(D.f); S.side[i].f = k; S.side[i].more = 0; draw(); }
      else if (D.more) { S.side[+D.more].more += 12; results(+D.more); }
      else if (D.open) { const s = S.side[+D.open]; s.open = !s.open; s.pick = []; s.q = ""; s.more = 0; draw(); }
      else if (D.try) { const x = S.d.examples[+D.try]; load(x.a.team, x.a.ids.slice(), x.b.team, x.b.ids.slice()); $("tbResult").scrollIntoView({ block: "nearest" }); }
      else if (b.id === "tbContracts") { S.contracts = !S.contracts; draw(); }
      else if (D.each) { const d = S.deal[D.each] ||= { hit: 0, yrs: 0 }; d.open = !d.open; if (!d.open) delete d.by; draw(); }
      else if (D.saves) { S.saves = +D.saves; draw(); }
      else if (b.id === "tbClear") { S.side = [blank(), blank()]; S.deal = {}; S.leaves = {}; draw(); }
      else if (b.id === "tbCapReset") { S.caps = S.d.caps.map(c => c.cap); draw(); }
    });
    root.addEventListener("input", e => {
      const D = e.target.dataset; if (!S.d) return;
      if (D.q) { S.side[+D.q].q = e.target.value; S.side[+D.q].more = 0; results(+D.q); }
      else if (D.hit || D.yrs || D.free || D.by) {
        const id = D.hit || D.yrs || D.free || at0(D.by), d = S.deal[id] ||= { hit: 0, yrs: 0 }, r = S.d.byId.get(id), money = Math.min(40, Math.max(0, +e.target.value || 0));
        if (D.hit) { d.hit = money; for (const x of root.querySelectorAll('[data-by^="' + id + ':"]')) x.placeholder = d.hit || "0.0"; } else if (D.yrs) { d.yrs = +e.target.value; $("tbByBox-" + id).innerHTML = bySeason(r); $("tbFree-" + id).innerHTML = pickFree(r); } else if (D.free) d.ufa = +e.target.value;
        else { const y = +D.by.split(":").pop(); (d.by ||= [])[y] = money; if (!d.hit && money) { d.hit = money; $("tbHit-" + id).value = money; } }
        totals(D.hit || D.by ? WAIT : 0);
      }
      else if (D.cap) { const v = +e.target.value; if (v >= 50 && v <= 400) { S.caps[+D.cap] = v; totals(WAIT); } }
    });
    root.addEventListener("change", e => { const i = e.target.dataset.team; if (i === undefined) return; S.side[+i] = { ...blank(), team: e.target.value }; draw(); });
    // Refresh asks for everything again, and keeps the trade.
    $("refreshBtn")?.addEventListener("click", () => { lists.clear(); S.d = null; S.res = null; if (root.classList.contains("active")) open(); });
  }
  const show = () => { init(); if (S.d) draw(); else open(); };
  document.addEventListener("nhla:view", e => { if (e.detail === "trade") show(); });
  window.addEventListener("dashboard-auth-ready", () => { if ($("trade")?.classList.contains("active")) show(); });
  if ($("trade")?.classList.contains("active")) show();
})();
