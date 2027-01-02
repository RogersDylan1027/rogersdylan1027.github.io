// NHL Analytics 0.7.0: Playoff Odds by date, with conference wild-card standings and a walk-forward History-says probability.
// Standings and every input use only games before the chosen date. Helpers from nhl-analytics.js are on window.NHLA.
(() => {
  "use strict";
  const BASE = "./data/playoff-odds/";
  const DATA_V = "?v=0.9.42";  // a new address skips copies an older service worker kept
  const A = () => window.NHLA;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const DIV_NAMES = { A: "Atlantic", M: "Metropolitan", C: "Central", P: "Pacific", NTH: "North", EST: "East", CEN: "Central", WST: "West" };
  const CONF_NAMES = { E: "Eastern Conference", W: "Western Conference" };
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const S = { index: null, files: new Map(), cases: null, season: "", date: "", team: "", metric: "brier", view: "wildcard", sort: "standings", seq: 0, started: false, latest: false, day: "" };
  const fetchJson = url => fetch(url, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); });
  const idx = () => S.index ? Promise.resolve(S.index) : fetchJson(BASE + "index.json?v=0.9.42").then(j => (S.index = j));
  const casesFile = () => S.cases ? Promise.resolve(S.cases) : fetchJson(BASE + "history-cases.json" + DATA_V).then(j => (S.cases = j)).catch(() => (S.cases = { rows: [] }));
  function seasonFile(key) {
    if (!S.files.has(key)) S.files.set(key, fetchJson(BASE + "season-" + key + ".json" + DATA_V).catch(e => { S.files.delete(key); throw e; }));
    return S.files.get(key);
  }
  const shift = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const niceDate = d => { const x = new Date(d + "T12:00:00Z"); return MONTHS[x.getUTCMonth()] + " " + x.getUTCDate() + ", " + x.getUTCFullYear(); };
  const shortDate = d => { const x = new Date(d + "T12:00:00Z"); return MONTHS[x.getUTCMonth()] + " " + x.getUTCDate(); };
  const pct = m => m == null || !Number.isFinite(m) ? "—" : m >= 1000 ? "100%" : m >= 995 ? ">99%" : m <= 0 ? "0%" : m < 5 ? "<1%" : Math.round(m / 10) + "%";
  const logo = (t, s) => A()?.teamLogo ? A().teamLogo(t, s) : "";
  const teamName = t => (A()?.teamInfo ? A().teamInfo(t).name : "") || t;
  function rowFor(doc, date) {
    let lo = 0, hi = doc.dates.length - 1, best = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (doc.dates[m][0] <= date) { best = m; lo = m + 1; } else hi = m - 1; }
    return best;
  }
  const today = () => { const x = new Date(); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  // entry.last is the day after the newest results; entry.next is the next day with games. Nothing changes in between, so on
  // days without games (the holiday break, the All-Star break) today's odds are the newest row and the tab can open on today.
  function lastDate(doc, entry) {
    if (entry.complete) return doc.dates[doc.dates.length - 1][0];
    const t = today();
    return entry.next && entry.next > entry.last && t > entry.last ? (t < entry.next ? t : entry.next) : entry.last;
  }
  // Forget loaded files so the next render reads the newest ones. A tab sitting on the latest date moves to the new latest date.
  function forget() {
    S.index = null; S.cases = null; S.files.clear();
    if (S.latest) S.date = "";
  }
  // A named break in the schedule is called by its name; every other day keeps the plain wording.
  function dayText(date) {
    const off = A()?.blackoutFor?.(date);
    return off && !off.open ? esc(off.name) + ": no NHL games on " + esc(niceDate(date)) : (off ? esc(off.name) + " · " : "") + "standings before games on " + esc(niceDate(date));
  }
  const tip = (label, text) => '<button type="button" class="podds-tip" aria-label="' + esc(label) + ': ' + esc(text) + '" data-tip="' + esc(text) + '">?</button>';

  function rec(x, games) {
    const pts = x[0], gp = x[1], po = x[2], dv = x[3], proj = x[4], p10 = x[5], p90 = x[6];
    const w = x.length > 7 ? x[7] : null, rw = x.length > 8 ? x[8] : null, rem = x.length > 9 ? x[9] : null;
    const sos = x.length > 10 ? x[10] : null, hist = x.length > 11 ? x[11] : null;
    const otl = w != null ? Math.max(0, pts - 2 * w) : null;
    const l = w != null && gp != null ? Math.max(0, gp - w - otl) : null;
    const ppct = gp > 0 ? pts / (2 * gp) : null;
    const pace = gp > 0 && games ? pts / gp * games : null;
    return { pts, gp, po, dv, proj, p10, p90, w, rw, rem, sos, hist, otl, l, ppct, pace };
  }

  function standingsSort(A, B) {
    return B.r.pts - A.r.pts || (B.r.rw ?? 0) - (A.r.rw ?? 0) || (B.r.w ?? 0) - (A.r.w ?? 0) || A.r.gp - B.r.gp;
  }

  function teamsOf(doc, row) {
    return doc.teams.map((t, i) => ({ i, t, conf: doc.conf[i], div: doc.div[i], r: rec(row[i + 1], doc.games), made: doc.made ? doc.made[i] : null, dw: doc.divWin ? doc.divWin[i] : null }));
  }

  function cutInfo(doc, list) {
    // last qualifier and first team out, by group
    const fmt = doc.format, groups = new Map();
    list.forEach(tm => {
      const g = fmt === "div2021" ? tm.div : tm.conf;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(tm);
    });
    const lastIn = new Map(), firstOut = new Map(), inSpot = new Set();
    groups.forEach((arr, g) => {
      const ranked = arr.slice().sort(standingsSort);
      const n = fmt === "rtp2020" ? 12 : fmt === "div2021" ? 4 : 8;
      ranked.forEach((tm, k) => { if (k < n) inSpot.add(tm.t); });
      const inn = ranked.filter(tm => inSpot.has(tm.t)), out = ranked.filter(tm => !inSpot.has(tm.t));
      lastIn.set(g, inn.length ? inn[inn.length - 1] : null);
      firstOut.set(g, out[0] || inn[inn.length - 1] || null);
    });
    return { lastIn, firstOut, inSpot, groups };
  }

  function clinchMark(tm, list, doc) {
    if (tm.r.rem == null) return "";
    const fmt = doc.format, groupOf = t => fmt === "div2021" ? t.div : t.conf;
    const nSpot = fmt === "rtp2020" ? 12 : fmt === "div2021" ? 4 : 8;
    const maxP = t => t.r.pts + 2 * (t.r.rem ?? 0);
    const pool = fmt === "div2021" ? list.filter(x => x.div === tm.div) : list.filter(x => x.conf === tm.conf);
    const others = pool.filter(x => x.t !== tm.t);
    const elim = others.filter(x => x.r.pts > maxP(tm)).length >= nSpot;
    const x = others.filter(x => maxP(x) < tm.r.pts).length >= (pool.length - nSpot);
    const y = list.filter(x => x.div === tm.div && x.t !== tm.t).every(x => maxP(x) < tm.r.pts);
    const z = fmt !== "div2021" && list.filter(x => x.conf === tm.conf && x.t !== tm.t).every(x => maxP(x) < tm.r.pts);
    const p = list.filter(x => x.t !== tm.t).every(x => maxP(x) < tm.r.pts);
    if (elim) return { code: "e", label: "Eliminated" };
    if (p) return { code: "p", label: "Clinched Presidents' Trophy" };
    if (z) return { code: "z", label: "Clinched conference" };
    if (y) return { code: "y", label: "Clinched division" };
    if (x) return { code: "x", label: "Clinched playoff spot" };
    return "";
  }

  function sosRank(list) {
    const withSos = list.filter(t => t.r.sos != null && t.r.rem > 0).slice().sort((a, b) => b.r.sos - a.r.sos);
    const map = new Map();
    withSos.forEach((t, i) => map.set(t.t, i + 1));
    return map;
  }

  async function render() {
    const seq = ++S.seq, host = $("poddsBody");
    try {
      const index = await idx();
      if (!S.season) S.season = index.seasons[index.seasons.length - 1].season;
      const entry = index.seasons.find(s => s.season === S.season) || index.seasons[index.seasons.length - 1];
      $("poddsSeason").innerHTML = index.seasons.slice().reverse().map(s => '<option value="' + s.season + '"' + (s.season === entry.season ? " selected" : "") + ">" + esc(s.label) + (s.complete ? "" : " (in progress)") + "</option>").join("");
      $("poddsLoading").classList.remove("hidden");
      const doc = await seasonFile(entry.season);
      await A()?.loadBlackouts?.();
      if (seq !== S.seq) return;
      $("poddsLoading").classList.add("hidden");
      const first = doc.dates[0][0], last = lastDate(doc, entry);
      if (!S.date || S.date < first || S.date > last) S.date = defaultDate(doc, entry);
      const di = rowFor(doc, S.date), row = doc.dates[di];
      S.latest = !entry.complete && S.date === last; S.day = today();
      const inp = $("poddsDate"); inp.min = first; inp.max = last; inp.value = S.date;
      $("poddsPrev").disabled = S.date <= first; $("poddsNext").disabled = S.date >= last;
      renderChips(doc, entry);
      const list = teamsOf(doc, row);
      if (!S.team || !doc.teams.includes(S.team)) S.team = list.slice().sort((a, b) => b.r.po - a.r.po)[0].t;
      $("poddsNote").innerHTML = esc(doc.label) + " · " + dayText(S.date) + " · " + Number(doc.sims).toLocaleString() + " simulations of the rest of the season" + (entry.complete ? "" : " · results through " + esc(niceDate(shift(entry.last, -1))));
      $("poddsFormat").textContent = doc.formatText;
      const formatNote = $("poddsFormatBanner");
      if (formatNote) {
        const unusual = doc.format === "rtp2020" || doc.format === "div2021";
        formatNote.classList.toggle("hidden", !unusual);
        formatNote.textContent = unusual ? doc.formatText : "";
      }
      document.querySelectorAll("#poddsView [data-view]").forEach(b => { const on = b.dataset.view === S.view; b.classList.toggle("active", on); b.setAttribute("aria-checked", on ? "true" : "false"); });
      host.innerHTML = standingsView(doc, list);
      similarSpot(doc, list);
      renderChart(doc);
      renderAccuracy(index, doc);
    } catch (e) {
      if (seq !== S.seq) return;
      $("poddsLoading").classList.add("hidden");
      host.innerHTML = '<div class="empty">Playoff odds could not load (' + esc(e.message) + ').</div>';
    }
  }
  function defaultDate(doc, entry) {
    const last = lastDate(doc, entry);
    if (!entry.complete) return last;
    const today = new Date(), md = String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    const y0 = Number(doc.season.slice(0, 4)), cand = (md >= "08" ? y0 : y0 + 1) + "-" + md;
    return cand < doc.dates[0][0] ? doc.dates[0][0] : cand > last ? last : cand;
  }
  function renderChips(doc, entry) {
    const cps = Object.entries(doc.checkpoints || {}), last = lastDate(doc, entry);
    const chips = [["Opening night", doc.dates[0][0]], ...cps, [entry.complete ? "Final" : "Latest", last]];
    $("poddsChips").innerHTML = chips.map(([l, d]) => '<button type="button" class="podds-chip' + (d === S.date ? " active" : "") + '" data-date="' + d + '">' + esc(l) + '<small>' + esc(shortDate(d)) + '</small></button>').join("");
  }

  function recordLine(r) {
    if (r.w == null) return "—";
    return r.w + "–" + r.l + "–" + r.otl;
  }
  function gapHtml(tm, cuts) {
    const g = tm._gap, gih = tm._gih;
    if (g == null) return '<td class="num podds-extra">—</td><td class="num">—</td>';
    const sign = g > 0 ? "+" + g : String(g);
    const cls = g > 0 ? "ahead" : g < 0 ? "behind" : "even";
    const gihTxt = gih == null || gih === 0 ? "—" : (gih > 0 ? "+" + gih : String(gih));
    return '<td class="num podds-gap ' + cls + '">' + sign + '</td><td class="num podds-extra" title="Games in hand vs the team on the other side of the cut line">' + gihTxt + "</td>";
  }

  function annotate(doc, list) {
    const cuts = cutInfo(doc, list), ranks = sosRank(list);
    list.forEach(tm => {
      const gkey = doc.format === "div2021" ? tm.div : tm.conf;
      const inSpot = cuts.inSpot.has(tm.t);
      const line = inSpot ? cuts.firstOut.get(gkey) : cuts.lastIn.get(gkey);
      tm._in = inSpot;
      tm._gap = line ? tm.r.pts - line.r.pts : null;
      tm._gih = line ? line.r.gp - tm.r.gp : null;
      tm._sosr = ranks.get(tm.t) || null;
      tm._cl = clinchMark(tm, list, doc);
    });
    return cuts;
  }

  const COLS = [
    ["Team", "", false],
    ["Record", "Wins–losses–overtime losses. The overtime loser gets a point.", true],
    ["GP", "Games played before this date.", true],
    ["PTS", "Points before this date (2 for a win, 1 for an overtime or shootout loss).", false],
    ["P%", "Points percentage: points divided by two times games played.", true],
    ["Pace", "Points paced over a full season at the current points percentage.", true],
    ["RW", "Regulation wins, the first tiebreaker from 2019-20 on.", true],
    ["Gap", "Points above the first team out of a playoff spot, or points behind the last team in.", false],
    ["GIH", "Games in hand vs the team on the other side of the cut line. Positive means this team has games in hand.", true],
    ["SOS", "Remaining strength of schedule: average points % of remaining opponents, using their records before this date. Rank 1 is the hardest remaining schedule.", true],
    ["Model", "The current model's chance of making the playoffs, from 10,000 simulations of the rest of the season using only what was known on this date. Each one lets every team's strength drift a little as the season goes on.", false],
    ["History", "What happened to teams in earlier seasons of the same playoff format who had a similar points %, gap to the cut line, games remaining, remaining SOS and goal differential.", false]
  ];

  function head(complete) {
    return "<thead><tr>" + COLS.map(([l, t, extra]) => '<th class="num ' + (l === "Team" ? "podds-th-team" : "") + (extra ? " podds-extra" : "") + '">' + (l === "Team" ? '<span class="podds-th-team-label">Team</span>' : esc(l)) + (t ? tip(l, t) : "") + "</th>").join("") + (complete ? '<th class="num podds-extra">Result</th>' : "") + "</tr></thead>";
  }

  function tr(tm, complete) {
    const r = tm.r, cl = tm._cl;
    const mark = cl ? '<span class="podds-clinch ' + cl.code + '" title="' + esc(cl.label) + '">' + cl.code + "</span>" : "";
    const res = complete ? '<td class="num podds-extra"><span class="podds-res ' + (tm.made ? "made" : "missed") + '">' + (tm.made ? (tm.dw ? "Won div" : "Made") : "Missed") + "</span></td>" : "";
    const sos = r.sos != null ? (r.sos / 1000).toFixed(3) + (tm._sosr ? '<small>#' + tm._sosr + '</small>' : "") : "—";
    return '<tr class="' + (tm.t === S.team ? "sel" : "") + (tm._in ? " in" : " out") + '" data-team="' + tm.t + '">' +
      '<td><button type="button" class="podds-team" data-team="' + tm.t + '" aria-label="Chart ' + esc(teamName(tm.t)) + '">' + logo(tm.t, 22) + "<strong>" + esc(tm.t) + "</strong>" + mark + "</button></td>" +
      '<td class="num podds-extra">' + recordLine(r) + "</td>" +
      '<td class="num podds-extra">' + r.gp + "</td>" +
      '<td class="num"><strong>' + r.pts + "</strong></td>" +
      '<td class="num podds-extra">' + (r.ppct != null ? r.ppct.toFixed(3).replace(/^0/, "") : "—") + "</td>" +
      '<td class="num podds-extra">' + (r.pace != null ? r.pace.toFixed(0) : "—") + "</td>" +
      '<td class="num podds-extra">' + (r.rw != null ? r.rw : "—") + "</td>" +
      gapHtml(tm) +
      '<td class="num podds-extra">' + sos + "</td>" +
      '<td class="num"><span class="podds-p" style="--p:' + (r.po / 10) + '%">' + pct(r.po) + "</span></td>" +
      '<td class="num"><span class="podds-p podds-hist">' + pct(r.hist) + "</span></td>" +
      res + "</tr>";
  }

  function sectionTable(title, note, rows, complete, cutAfter) {
    if (!rows.length) return "";
    const body = rows.map((tm, i) => (cutAfter != null && i === cutAfter ? '<tr class="podds-cut" aria-hidden="true"><td colspan="20"><span>Playoff cut line</span></td></tr>' : "") + tr(tm, complete)).join("");
    return '<div class="podds-block"><h4 class="podds-div">' + esc(title) + (note ? ' <span>' + esc(note) + '</span>' : '') + '</h4><div class="podds-table-wrap"><table class="podds-table podds-standings">' + head(complete) + '<tbody>' + body + '</tbody></table></div></div>';
  }

  function standingsView(doc, list) {
    annotate(doc, list);
    const complete = !!doc.made;
    const fmt = doc.format;
    if (S.view === "league") {
      const ranked = list.slice().sort(standingsSort);
      return '<section class="panel podds-conf podds-full">' + sectionTable("League standings", "Sorted by points, then regulation wins", ranked, complete, null) + "</section>";
    }
    if (S.view === "division" || fmt === "div2021") {
      const confs = [...new Set(doc.conf)];
      const cut = fmt === "div2021" ? 4 : null;
      return confs.map(c => {
        const divs = [...new Set(list.filter(t => t.conf === c).map(t => t.div))];
        return '<section class="panel podds-conf"><div class="panel-head"><h3>' + esc(CONF_NAMES[c] || "Divisions") + "</h3></div>" +
          divs.map(d => {
            const rows = list.filter(t => t.div === d).sort(standingsSort);
            return sectionTable(DIV_NAMES[d] || d, fmt === "div2021" ? "Top 4 in the division made it" : "Top 3 are automatic", rows, complete, cut);
          }).join("") + "</section>";
      }).join("");
    }
    // Wild card (or 2019-20 field of 12)
    if (fmt === "rtp2020") {
      return [...new Set(doc.conf)].map(c => {
        const rows = list.filter(t => t.conf === c).sort(standingsSort);
        return '<section class="panel podds-conf"><div class="panel-head"><h3>' + esc(CONF_NAMES[c] || c) + '</h3><span class="panel-note">Top 12 by points % made the 24-team field</span></div>' +
          sectionTable("Conference", "", rows, complete, 12) + "</section>";
      }).join("");
    }
    return [...new Set(doc.conf)].map(c => {
      const inConf = list.filter(t => t.conf === c);
      const divs = [...new Set(inConf.map(t => t.div))];
      const auto = [];
      const used = new Set();
      const divBlocks = divs.map(d => {
        const top = inConf.filter(t => t.div === d).sort(standingsSort).slice(0, 3);
        top.forEach(t => used.add(t.t));
        return { name: DIV_NAMES[d] || d, rows: top };
      });
      const rest = inConf.filter(t => !used.has(t.t)).sort(standingsSort);
      const wc = rest.slice(0, 2), hunt = rest.slice(2);
      return '<section class="panel podds-conf"><div class="panel-head"><h3>' + esc(CONF_NAMES[c] || c) + '</h3><span class="panel-note">Top 3 in each division, then two wild cards · tap a team to chart it</span></div>' +
        divBlocks.map(b => sectionTable(b.name, "Automatic berths", b.rows, complete, null)).join("") +
        sectionTable("Wild card", "WC1 and WC2 are in; the cut is under WC2", rest, complete, 2) +
        "</section>";
    }).join("");
  }

  async function similarSpot(doc, list) {
    const el = $("poddsSimilar");
    if (!el) return;
    const tm = list.find(t => t.t === S.team);
    if (!tm || tm.r.hist == null) { el.innerHTML = tm && doc.format !== "wildcard" ? '<p class="panel-note">History says is not available for this format: it is only fit on earlier seasons that used the same playoff rules, and 2019-20 and 2020-21 have no earlier match.</p>' : '<p class="panel-note">History says needs earlier seasons with the same playoff format, so 2013-14 has no number.</p>'; return; }
    const data = await casesFile();
    const fmt = doc.format, rows = (data.rows || []).filter(r => r[3] === fmt && r[0] < Number(doc.season.slice(4)));
    const progress = tm.r.gp / (doc.games || 82);
    const cutPts = tm.r.pts - (tm._gap || 0); // line team points ≈ pts - gap
    const rel = tm._gap;
    const close = rows.filter(r => {
      const pr = r[10] / 1000, rrel = r[4] - r[6], rsos = r[8];
      const progOk = Math.abs(pr - progress) <= 0.08;
      const gapOk = rel == null || Math.abs(rrel - rel) <= 2;
      const sosOk = tm.r.sos == null || Math.abs(rsos - tm.r.sos) <= 30;
      return progOk && gapOk && sosOk;
    });
    const n = close.length, made = close.filter(r => r[9] === 1).length;
    const sosBit = tm._sosr ? (tm._sosr <= 10 ? "a top-10-hardest remaining schedule" : tm._sosr >= (list.length - 9) ? "one of the 10 easiest remaining schedules" : "a similarly hard remaining schedule") : "a similar remaining schedule";
    const gapBit = rel == null ? "in a similar points spot" : (Math.abs(rel) <= 2 ? "within 2 pts of the cut line" : (rel > 0 ? rel + " pts above the cut line" : Math.abs(rel) + " pts below the cut line"));
    if (n >= 8) {
      el.innerHTML = '<p><strong>History says ' + pct(tm.r.hist) + '</strong> that ' + esc(tm.t) + " makes it. Of " + n + " teams " + gapBit + " around this point in earlier seasons with " + sosBit + ", <strong>" + Math.round(100 * made / n) + "% made it</strong> (" + made + " of " + n + ").</p>";
    } else {
      el.innerHTML = '<p><strong>History says ' + pct(tm.r.hist) + '</strong> that ' + esc(tm.t) + " makes it. Not enough earlier teams were in a closely matching spot to quote a smaller sample.</p>";
    }
  }

  function renderChart(doc) {
    const host = $("poddsChart"), ti = doc.teams.indexOf(S.team);
    $("poddsTeam").innerHTML = doc.teams.slice().sort().map(t => '<option value="' + t + '"' + (t === S.team ? " selected" : "") + ">" + esc(t) + " · " + esc(teamName(t)) + "</option>").join("");
    if (ti < 0) { host.innerHTML = ""; return; }
    const hasHist = doc.dates.some(r => r[ti + 1][11] != null);
    const pts = doc.dates.map(r => ({ d: r[0], po: r[ti + 1][2] / 10, dv: r[ti + 1][3] / 10, hist: r[ti + 1][11] != null ? r[ti + 1][11] / 10 : null }));
    const W = Math.max(300, Math.round(host.clientWidth || 800)), H = 250, pad = { l: 40, r: 12, t: 14, b: 30 };
    const t0 = Date.parse(pts[0].d), t1 = Math.max(Date.parse(pts[pts.length - 1].d), t0 + 864e5);
    const x = d => pad.l + (Date.parse(d) - t0) / (t1 - t0) * (W - pad.l - pad.r), y = v => pad.t + (100 - v) / 100 * (H - pad.t - pad.b);
    const path = (k, skipNull) => {
      let d = "", last = false;
      pts.forEach(p => { const v = p[k]; if (v == null && skipNull) { last = false; return; } d += (last ? "L" : "M") + x(p.d).toFixed(1) + "," + y(v).toFixed(1); last = true; });
      return d;
    };
    const cur = pts[rowFor(doc, S.date)];
    let s = '<svg class="chart podds-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(S.team + " playoff odds by date: " + cur.po.toFixed(0) + "% on " + niceDate(S.date)) + '">';
    [0, 25, 50, 75, 100].forEach(v => { s += '<line class="chart-grid" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="chart-label" text-anchor="end" x="' + (pad.l - 6) + '" y="' + (y(v) + 4) + '">' + v + "%</text>"; });
    const m0 = new Date(t0); m0.setUTCDate(1);
    for (let m = new Date(m0); m.getTime() <= t1; m.setUTCMonth(m.getUTCMonth() + 1)) { const d = m.toISOString().slice(0, 10); if (Date.parse(d) < t0) continue; s += '<text class="chart-label" text-anchor="middle" x="' + x(d) + '" y="' + (H - 9) + '">' + MONTHS[m.getUTCMonth()] + "</text>"; }
    s += '<line class="podds-now" x1="' + x(S.date > pts[pts.length - 1].d ? pts[pts.length - 1].d : S.date) + '" x2="' + x(S.date > pts[pts.length - 1].d ? pts[pts.length - 1].d : S.date) + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '"/>';
    s += '<path d="' + path("dv") + '" fill="none" style="stroke:var(--chart2)" stroke-width="2" stroke-dasharray="5 4"/>';
    if (hasHist) s += '<path d="' + path("hist", true) + '" fill="none" style="stroke:var(--muted)" stroke-width="2"/>';
    s += '<path d="' + path("po") + '" fill="none" style="stroke:var(--chart1)" stroke-width="3" stroke-linejoin="round"/>';
    s += '<circle cx="' + x(cur.d) + '" cy="' + y(cur.po) + '" r="5" style="fill:var(--chart1)"/><rect class="podds-hit" x="' + pad.l + '" y="0" width="' + (W - pad.l - pad.r) + '" height="' + H + '" fill="transparent"/></svg>';
    const res = doc.made ? (doc.made[ti] ? " · made the playoffs" : " · missed the playoffs") : "";
    host.innerHTML = s + '<div class="panel-note"><b style="color:var(--chart1)">●</b> Model ' + pct(cur.po * 10) + (hasHist && cur.hist != null ? ' <b style="color:var(--muted);margin-left:10px">●</b> History says ' + pct(cur.hist * 10) : "") + ' <b style="color:var(--chart2);margin-left:10px">●</b> Win division ' + pct(cur.dv * 10) + " on " + esc(shortDate(S.date)) + esc(res) + " · tap the chart to pick a date</div>";
    host.querySelector(".podds-hit").addEventListener("click", ev => {
      const r = ev.currentTarget.ownerSVGElement.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width * W;
      const t = t0 + (fx - pad.l) / (W - pad.l - pad.r) * (t1 - t0); S.date = new Date(Math.min(Math.max(t, t0), t1)).toISOString().slice(0, 10); render();
    });
  }

  function renderAccuracy(index, doc) {
    const ev = index.evaluation, host = $("poddsAccuracy");
    if (!ev) { host.innerHTML = '<div class="empty">No evaluation in this data file.</div>'; return; }
    const hasHist = !!(ev.histSubset || ev.methods.hist);
    const M = hasHist ? ["model", "hist", "pace", "coin", "spot"] : ["model", "pace", "coin", "spot"];
    const key = S.metric, lowerBetter = key !== "acc";
    const fmt = v => v == null ? "—" : key === "acc" ? (v * 100).toFixed(1) + "%" : v.toFixed(3);
    const scoreOf = (c, m) => (c.histCompare && c.histCompare[m] ? c.histCompare[m][key] : (c[m] ? c[m][key] : null));
    const rows = ev.checkpoints.map(c => {
      const use = c.histCompare || c;
      const vals = M.map(m => scoreOf(c, m));
      const finite = vals.filter(v => v != null);
      const best = finite.length ? (lowerBetter ? Math.min(...finite) : Math.max(...finite)) : null;
      return "<tr><td>" + esc(c.checkpoint) + (c.histCompare ? '<small>' + c.histCompare.teams + " teams</small>" : (c.seasons ? '<small>' + c.seasons + " seasons</small>" : "")) + "</td>" + M.map((m, i) => '<td class="num' + (vals[i] != null && vals[i] === best ? " best" : "") + '">' + fmt(vals[i]) + "</td>").join("") + "</tr>";
    }).join("");
    const all = ev.histSubset || ev.all;
    const allVals = M.map(m => all[m] ? all[m][key] : null);
    const allBest = allVals.filter(v => v != null);
    const bestAll = allBest.length ? (lowerBetter ? Math.min(...allBest) : Math.max(...allBest)) : null;
    const allRow = '<tr class="podds-total"><td>All checkpoints' + (ev.histSubset ? "<small>" + ev.histSubset.teams + " teams, same seasons as History says</small>" : "") + "</td>" + M.map((m, i) => '<td class="num' + (allVals[i] != null && allVals[i] === bestAll ? " best" : "") + '">' + fmt(allVals[i]) + "</td>").join("") + "</tr>";
    const calSrc = ev.calibration.model || [];
    const calH = ev.calibration.hist || [];
    const cal = calSrc.map(b => {
      const h = calH.find(x => x[0] === b[0]);
      return "<tr><td>" + (b[0] * 10) + "–" + (b[0] * 10 + 10) + "%</td><td class=\"num\">" + b[1] + '</td><td class="num">' + (b[2] * 100).toFixed(0) + '%</td><td class="num">' + (b[3] * 100).toFixed(0) + "%</td>" + (h ? '<td class="num">' + h[1] + '</td><td class="num">' + (h[3] * 100).toFixed(0) + "%</td>" : "<td></td><td></td>") + "</tr>";
    }).join("");
    const miss = (ev.misses || []).slice(0, 12).map(m => '<li><button type="button" class="podds-miss" data-season="' + m.season + '" data-date="' + m.date + '" data-team="' + m.team + '">' + logo(m.team, 18) + "<span><strong>" + esc(m.team) + " " + esc(m.label) + "</strong> · " + esc(m.checkpoint) + ": model " + pct(m.model * 1000) + " · " + (m.made ? "made it" : "missed") + '<small>' + m.pts + " pts in " + m.gp + " GP · points-% pace " + pct(m.pace * 1000) + "</small></span></button></li>").join("");
    const expl = key === "brier" ? "Brier score: mean squared error of P(playoffs) against what happened, lower is better (0.25 = always 50%)." : key === "logLoss" ? "Log loss, lower is better. \"In a playoff spot today\" is a yes/no call, scored as 98% / 2%." : "Share of teams on the right side of 50%.";
    host.innerHTML = '<div class="podds-acc-grid"><div><div class="podds-table-wrap"><table class="podds-table podds-acc"><thead><tr><th>Checkpoint</th>' + M.map(m => '<th class="num">' + esc(ev.methods[m] || m) + "</th>").join("") + "</tr></thead><tbody>" + rows + allRow + "</tbody></table></div>" +
      '<p class="panel-note">' + expl + " " + esc(ev.histNote || "Every completed season since 2013-14; checkpoints before a season started or after it ended are skipped.") + " Best in each row is highlighted.</p></div>" +
      '<div><h4 class="podds-div">Calibration</h4><div class="podds-table-wrap"><table class="podds-table"><thead><tr><th>Said</th><th class="num">Model n</th><th class="num">Avg</th><th class="num">Made</th><th class="num">Hist n</th><th class="num">Made</th></tr></thead><tbody>' + cal + "</tbody></table></div></div></div>" +
      '<h4 class="podds-div">Biggest misses (your model)</h4><ul class="podds-misses">' + miss + "</ul>";
  }

  function init() {
    if (S.started) return; S.started = true;
    $("poddsSeason").addEventListener("change", e => { S.season = e.target.value; S.date = ""; render(); });
    $("poddsDate").addEventListener("change", e => { if (e.target.value) { S.date = e.target.value; render(); } });
    $("poddsTeam").addEventListener("change", e => { S.team = e.target.value; render(); });
    const step = async n => { const doc = await seasonFile(S.season); const i = rowFor(doc, S.date), j = Math.min(Math.max(i + n, 0), doc.dates.length - 1); S.date = j === i && n > 0 ? $("poddsDate").max : doc.dates[j][0]; render(); };
    $("poddsPrev").addEventListener("click", () => step(-1)); $("poddsNext").addEventListener("click", () => step(1));
    $("poddsChips").addEventListener("click", e => { const b = e.target.closest("[data-date]"); if (b) { S.date = b.dataset.date; render(); } });
    $("poddsBody").addEventListener("click", e => { const b = e.target.closest("[data-team]"); if (b) { S.team = b.dataset.team; render().then(() => $("poddsChartPanel").scrollIntoView({ behavior: "smooth", block: "nearest" })); } });
    $("poddsMetric").addEventListener("click", e => { const b = e.target.closest("[data-metric]"); if (!b) return; S.metric = b.dataset.metric; document.querySelectorAll("#poddsMetric [data-metric]").forEach(x => { const on = x === b; x.classList.toggle("active", on); x.setAttribute("aria-checked", on ? "true" : "false"); }); render(); });
    $("poddsAccuracy").addEventListener("click", e => { const b = e.target.closest(".podds-miss"); if (!b) return; S.season = b.dataset.season; S.date = b.dataset.date; S.team = b.dataset.team; render().then(() => $("poddsPanelTop").scrollIntoView({ behavior: "smooth" })); });
    const det=$("poddsDetails");
    if(det) det.addEventListener("click",()=>{const on=$("podds").classList.toggle("podds-show-extra");det.setAttribute("aria-pressed",on?"true":"false");det.textContent=on?"Show fewer columns":"Show more columns";});
    const view = $("poddsView");
    if (view) view.addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (!b) return; S.view = b.dataset.view; render(); });
    const active = () => $("podds").classList.contains("active");
    const refresh = $("refreshBtn");
    if (refresh) refresh.addEventListener("click", () => { forget(); if (active()) render(); });
    // An app left open overnight: reload on the first look of a new day.
    document.addEventListener("visibilitychange", () => { if (!document.hidden && S.day && S.day !== today()) { forget(); if (active()) render(); } });
    document.addEventListener("click", e => {
      const b = e.target.closest(".podds-tip");
      document.querySelectorAll(".podds-tip.open").forEach(x => { if (x !== b) x.classList.remove("open"); });
      if (b) { b.classList.toggle("open"); e.stopPropagation(); }
    });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "podds") { init(); render(); } });
  if ($("podds")?.classList.contains("active")) { init(); render(); }
})();
