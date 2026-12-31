// NHL Analytics: Trade Builder. Two teams, what each one sends, and which side is worth more.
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
  const blank = () => ({ team: "", ids: [], q: "", f: "", more: 0, open: false });
  // d: the list everyone picks from. sure: the values on it match the settings. res: the server's last answer. fresh: that answer is for the trade on the page.
  const S = { d: null, sure: false, side: [blank(), blank()], contracts: false, deal: {}, leaves: {}, caps: null, saves: 0, started: false, res: null, fresh: false, error: "", asked: "" };

  // ---- Asking the server
  const ask = async (name, args) => {
    const client = window.DashboardAuth?.client || window.DashboardEntryAuth?.client || window.supabaseClient; if (!client?.rpc) throw { code: "signin" };
    const { data, error } = await client.rpc(name, args); if (error) throw error; if (!data) throw {}; return data;
  };
  const why = e => ({ "42501": "Your sign-in can’t open the trade values. They’re for accounts with access to NHL Analytics.", P0002: "No trade values are published yet.", PGRST202: "The trade values aren’t switched on yet.", "57014": "The server took too long. Try again in a moment.", signin: "Check your dashboard sign-in, then try again.", PGRST301: "Your sign-in ran out. Open the Dashboard again, then come back.", PGRST303: "Your sign-in ran out. Open the Dashboard again, then come back." })[e?.code] || "Check your connection, then try again.";
  const lists = new Map();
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
        if (n !== seq) return; const moved = S.key !== key; S.d = d; S.key = key; S.sure = true; S.res = res; S.asked = asked; S.fresh = true; paint(); if (moved) for (const i of [0, 1]) if ($("tbFound" + i)) results(i);
      } catch (e) { if (n === seq) { S.error = why(e); S.res = null; paint(); } }
    }, wait || 0);
  }
  // A number that isn't settled yet shows as dots.
  const DOTS = "…", item = r => S.fresh && S.res?.items[r.id], shown = r => item(r) ? num(item(r).total) : later(r) || goes(r) || !S.sure ? DOTS : num(r.worth);
  const sideSum = i => !S.side[i].ids.length ? "0" : S.fresh && S.res ? num(S.res[i ? "b" : "a"].total) : DOTS;
  function paint() {
    for (const i of [0, 1]) { if ($("tbSum" + i)) $("tbSum" + i).textContent = sideSum(i); for (const r of rowsOf(i)) { if ($("tbVal-" + r.id)) $("tbVal-" + r.id).textContent = shown(r); if ($("tbNote-" + r.id)) $("tbNote-" + r.id).textContent = dealNote(r); } }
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
    const s = S.side[i], q = fold(s.q.trim()), taken = new Set([...S.side[0].ids, ...S.side[1].ids]);
    const words = q.split(/\s+/).filter(Boolean), hit = r => words.every(w => r.key.includes(w));
    // Another team's pick shows only when it's searched for, because a team can hold picks it got from others.
    return S.d.rows.filter(r => !taken.has(r.id) && (r.team === s.team || (r.kind === "d" && q)) && (!s.f || (s.f === "s" ? canDeal(r) : r.kind === s.f)) && (!q || hit(r)))
      .sort((a, b) => (a.team !== s.team) - (b.team !== s.team) || (s.f === "d" ? a.order - b.order : b.worth - a.worth));
  }
  function results(i) {
    const s = S.side[i], hit = found(i), n = SHOW + s.more, left = hit.length - n;
    $("tbFound" + i).innerHTML = hit.slice(0, n).map(r => '<li><button type="button" data-add="' + i + ":" + r.id + '"><span class="tb-who"><strong>' + esc(r.name) + "</strong>" + tag(r) + "<small>" + esc(about(r)) + '</small></span><strong class="tb-val">' + (S.sure ? num(r.worth) : DOTS) + '</strong><span class="tb-plus" aria-hidden="true">+</span></button></li>').join("") + (left > 0 ? '<li><button type="button" class="tb-more" data-more="' + i + '">Show more (' + left + " left)</button></li>" : "") || '<li class="tb-none">Nobody matches. Only players who have played this season, ranked prospects the team drafted, and picks from 2027 to 2029 are here. Drafted goalies in college and Europe aren’t, because we have no goalie stats there.</li>';
  }
  const teams = () => [...new Set(S.d.rows.map(r => r.team))].filter(Boolean).sort((a, b) => nick(a).localeCompare(nick(b)));
  function sideHtml(i) {
    const s = S.side[i], other = S.side[1 - i].team, rows = rowsOf(i);
    return '<div class="tb-top">' + (s.team ? logo(s.team, 34) : "") + '<label class="sr-only" for="tbTeam' + i + '">' + (i ? "Second" : "First") + ' team</label><select id="tbTeam' + i + '" data-team="' + i + '"><option value="">Pick a team</option>' + teams().filter(t => t !== other).map(t => '<option value="' + t + '"' + (t === s.team ? " selected" : "") + ">" + esc(info(t).name ? t + " " + nick(t) : t) + "</option>").join("") + "</select></div>" +
      (s.team ? '<p class="tb-sends"><span>The ' + esc(nick(s.team)) + ' send</span><strong id="tbSum' + i + '">' + sideSum(i) + "</strong></p>" + (rows.length ? '<ul class="tb-list">' + rows.map(r => assetRow(r, i)).join("") + "</ul>" : '<p class="tb-hint">Nothing yet.</p>') +
        (rows.length >= MOST ? '<p class="tb-hint">That’s the most one side can send: ' + MOST + ".</p>" : s.open || !rows.length ? '<div class="tb-add"><div class="pr-row" role="group" aria-label="What to add">' + [["", "All"], ["s", "Players"], ["p", "Prospects"], ["d", "Picks"]].map(([k, l]) => '<button type="button" data-f="' + i + ":" + k + '" aria-pressed="' + (s.f === k) + '">' + l + "</button>").join("") + '</div><input id="tbQ' + i + '" data-q="' + i + '" type="search" autocomplete="off" aria-label="Search to add for the ' + esc(nick(s.team)) + '" placeholder="' + (s.f === "d" ? "Type a team for a pick from them" : "Search a name") + '" value="' + esc(s.q) + '"><ul class="tb-found" id="tbFound' + i + '"></ul>' + (rows.length ? '<button type="button" class="secondary tb-done" data-open="' + i + '">Done adding</button>' : "") + "</div>" : '<button type="button" class="secondary tb-done" data-open="' + i + '">Add another</button>') : '<p class="tb-hint">Pick a team to see its players, prospects and picks.</p>');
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
      '<div class="tb-split" role="img" aria-label="' + esc(X) + " ahead " + gets[0] + " in 100, " + esc(Y) + " ahead " + gets[1] + ' in 100"><i style="width:' + gets[0] + '%"></i><b></b></div><div class="tb-ends"><span><strong>' + gets[0] + "%</strong> " + esc(X) + '</span><small>40 to 60 is even</small><span>' + esc(Y) + " <strong>" + gets[1] + "%</strong></span></div>" +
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
  function draw() { S.sure = S.key === setting(); S.fresh = false; for (const i of [0, 1]) { $("tbSide" + i).innerHTML = sideHtml(i); if ($("tbFound" + i)) results(i); } capsHtml(); totals(); }
  const state = () => ({ side: S.side.map(s => ({ team: s.team, ids: s.ids })), contracts: S.contracts, deal: S.deal, leaves: S.leaves, caps: S.caps, saves: S.saves });
  function restore(o) {
    try { S.side = o.side.map(s => ({ ...blank(), team: String(s.team || ""), ids: (s.ids || []).filter(id => S.d.byId.has(id)) })); S.contracts = !!o.contracts; S.deal = o.deal || {}; S.leaves = Object.fromEntries(Object.entries(o.leaves || {}).filter(([, v]) => v === 0 || v === 1)); S.saves = S.d.saves.includes(o.saves) ? o.saves : 0; if (Array.isArray(o.caps) && o.caps.length === S.caps.length && o.caps.every(c => c >= 50 && c <= 400)) S.caps = o.caps.map(Number); if (S.side.length !== 2) throw 0; } catch (_) { S.side = [blank(), blank()]; S.contracts = false; S.deal = {}; }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (_) {} };
  // leaves: { id: 1 } for a player who leaves this summer.
  const load = (t0, a, t1, b, leaves) => { S.leaves = leaves || {}; S.side = [{ ...blank(), team: t0, ids: a }, { ...blank(), team: t1, ids: b }]; draw(); };
  window.nhlTrade = { load, state, ask, why, tag, about, list: () => list("off"), contractsOff: () => { S.contracts = false; } };

  async function open() {
    // Opened before the Dashboard has checked the sign-in: its own signal starts this again.
    if (S.d || (window.DashboardAuth && !window.DashboardAuth.user)) return;
    try { S.d = await list("off"); } catch (e) { $("tbResult").innerHTML = '<h3>The trade values didn’t load</h3><p>' + esc(why(e)) + '</p><div class="pr-row tb-again"><button type="button" data-again="1">Try again</button></div>'; return; }
    S.key = "off"; S.sure = true; S.caps = S.d.caps.map(c => c.cap); let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (_) {} if (o) restore(o);
    $("tbDate").textContent = S.d.day;
    window.nhlRatingsWeekly?.().then(on => { if (on) $("tbHow").textContent = "NHL players, picks and offers are updated every week during the season. Prospects change only when the Prospects tab gets new stats."; }).catch(() => {});
    $("tbTry").innerHTML = S.d.examples.map((x, i) => '<button type="button" data-try="' + i + '">' + esc(x.label) + "</button>").join("");
    draw();
  }
  function init() {
    if (S.started) return; S.started = true; const root = $("trade");
    const at0 = v => v.slice(0, v.lastIndexOf(":")), pair = v => { const k = v.indexOf(":"); return [+v.slice(0, k), v.slice(k + 1)]; };
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const D = b.dataset; if (D.again) { if (S.d) refresh(); else { $("tbResult").innerHTML = "<h3>Loading the trade values</h3>"; open(); } return; } if (!S.d) return;
      if (D.add) { const [i, id] = pair(D.add); S.side[i].ids.push(id); S.side[i].open = true; S.side[i].q = ""; S.side[i].more = 0; draw(); }
      else if (D.drop) { const [i, id] = pair(D.drop); S.side[i].ids = S.side[i].ids.filter(x => x !== id); draw(); }
      else if (D.leaves) { S.leaves[D.leaves] = S.leaves[D.leaves] ? 0 : 1; draw(); }
      else if (D.f !== undefined) { const [i, k] = pair(D.f); S.side[i].f = k; S.side[i].more = 0; draw(); }
      else if (D.more) { S.side[+D.more].more += 12; results(+D.more); }
      else if (D.open) { S.side[+D.open].open = !S.side[+D.open].open; draw(); }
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
