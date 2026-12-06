// NHL Analytics 0.6.0: Playoff Odds by date. Reads data/playoff-odds/ (written by replay/playoff_odds.py in NHL-Predictions).
// Every number is from a walk-forward simulation: standings before the chosen date plus the current model's win % for each
// remaining game with its inputs frozen on that date. Uses helpers exported by nhl-analytics.js as window.NHLA.
(() => {
  "use strict";
  const BASE = "./data/playoff-odds/";
  const A = () => window.NHLA;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const DIV_NAMES = { A: "Atlantic", M: "Metropolitan", C: "Central", P: "Pacific", NTH: "North", EST: "East", CEN: "Central", WST: "West" };
  const CONF_NAMES = { E: "Eastern Conference", W: "Western Conference" };
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const S = { index: null, files: new Map(), season: "", date: "", team: "", metric: "brier", seq: 0, started: false };
  const fetchJson = url => fetch(url, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); });
  const idx = () => S.index ? Promise.resolve(S.index) : fetchJson(BASE + "index.json").then(j => (S.index = j));
  function seasonFile(key) {
    if (!S.files.has(key)) S.files.set(key, fetchJson(BASE + "season-" + key + ".json").catch(e => { S.files.delete(key); throw e; }));
    return S.files.get(key);
  }
  const shift = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const niceDate = d => { const x = new Date(d + "T12:00:00Z"); return MONTHS[x.getUTCMonth()] + " " + x.getUTCDate() + ", " + x.getUTCFullYear(); };
  const shortDate = d => { const x = new Date(d + "T12:00:00Z"); return MONTHS[x.getUTCMonth()] + " " + x.getUTCDate(); };
  const pct = m => m >= 1000 ? "100%" : m >= 995 ? ">99%" : m <= 0 ? "0%" : m < 5 ? "<1%" : Math.round(m / 10) + "%";
  const logo = (t, s) => A()?.teamLogo ? A().teamLogo(t, s) : "";
  const teamName = t => (A()?.teamInfo ? A().teamInfo(t).name : "") || t;
  // The stored date that applies to a chosen date: the latest one on or before it (days without games change nothing).
  function rowFor(doc, date) {
    let lo = 0, hi = doc.dates.length - 1, best = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (doc.dates[m][0] <= date) { best = m; lo = m + 1; } else hi = m - 1; }
    return best;
  }
  function lastDate(doc, entry) { return entry.complete ? doc.dates[doc.dates.length - 1][0] : entry.last; }

  async function render() {
    const seq = ++S.seq, host = $("poddsBody");
    try {
      const index = await idx();
      if (!S.season) S.season = index.seasons[index.seasons.length - 1].season;
      const entry = index.seasons.find(s => s.season === S.season) || index.seasons[index.seasons.length - 1];
      $("poddsSeason").innerHTML = index.seasons.slice().reverse().map(s => '<option value="' + s.season + '"' + (s.season === entry.season ? " selected" : "") + ">" + esc(s.label) + (s.complete ? "" : " (in progress)") + "</option>").join("");
      $("poddsLoading").classList.remove("hidden");
      const doc = await seasonFile(entry.season);
      if (seq !== S.seq) return;
      $("poddsLoading").classList.add("hidden");
      const first = doc.dates[0][0], last = lastDate(doc, entry);
      if (!S.date || S.date < first || S.date > last) S.date = defaultDate(doc, entry);
      const di = rowFor(doc, S.date), row = doc.dates[di];
      const inp = $("poddsDate"); inp.min = first; inp.max = last; inp.value = S.date;
      $("poddsPrev").disabled = S.date <= first; $("poddsNext").disabled = S.date >= last;
      renderChips(doc, entry);
      if (!S.team || !doc.teams.includes(S.team)) S.team = doc.teams[row.slice(1).map((x, i) => [x[2], i]).sort((a, b) => b[0] - a[0])[0][1]];
      $("poddsNote").innerHTML = esc(doc.label) + " · standings before games on " + esc(niceDate(S.date)) + " · " + Number(doc.sims).toLocaleString() + " simulations of the rest of the season" + (entry.complete ? "" : " · results through " + esc(niceDate(shift(entry.last, -1))));
      $("poddsFormat").textContent = doc.formatText;
      host.innerHTML = tables(doc, row);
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
    // a finished season opens on the same calendar day as today, so "where were things at this point" is one tap
    const today = new Date(), md = String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    const y0 = Number(doc.season.slice(0, 4)), cand = (md >= "08" ? y0 : y0 + 1) + "-" + md;
    return cand < doc.dates[0][0] ? doc.dates[0][0] : cand > last ? last : cand;
  }
  function renderChips(doc, entry) {
    const cps = Object.entries(doc.checkpoints || {}), last = lastDate(doc, entry);
    const chips = [["Opening night", doc.dates[0][0]], ...cps, [entry.complete ? "Final" : "Latest", last]];
    $("poddsChips").innerHTML = chips.map(([l, d]) => '<button type="button" class="podds-chip' + (d === S.date ? " active" : "") + '" data-date="' + d + '">' + esc(l) + '<small>' + esc(shortDate(d)) + '</small></button>').join("");
  }
  function tables(doc, row) {
    const made = doc.made, dw = doc.divWin, complete = !!made;
    const groups = new Map();
    doc.teams.forEach((t, i) => { const k = doc.conf[i] + "|" + doc.div[i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const confs = [...new Set(doc.conf)];
    const head = '<thead><tr><th>Team</th><th class="num">PTS</th><th class="num">Projected</th><th class="num">Playoffs</th><th class="num">Division</th>' + (complete ? '<th class="num">Result</th>' : "") + "</tr></thead>";
    const tr = i => {
      const x = row[i + 1], t = doc.teams[i], po = x[2], dv = x[3];
      const res = complete ? '<td class="num"><span class="podds-res ' + (made[i] ? "made" : "missed") + '">' + (made[i] ? (dw[i] ? "Won div" : "Made") : "Missed") + "</span></td>" : "";
      return '<tr class="' + (t === S.team ? "sel" : "") + '" data-team="' + t + '"><td><button type="button" class="podds-team" data-team="' + t + '" aria-label="Chart ' + esc(teamName(t)) + '">' + logo(t, 22) + "<strong>" + esc(t) + '</strong></button></td><td class="num">' + x[0] + '<small>' + x[1] + ' GP</small></td><td class="num">' + (x[4] / 10).toFixed(1) + "<small>" + x[5] + "–" + x[6] + '</small></td><td class="num"><span class="podds-p" style="--p:' + (po / 10) + '%">' + pct(po) + '</span></td><td class="num">' + pct(dv) + "</td>" + res + "</tr>";
    };
    return confs.map(c => {
      const divs = [...groups.entries()].filter(([k]) => k.startsWith(c + "|"));
      return '<section class="panel podds-conf"><div class="panel-head"><h3>' + esc(CONF_NAMES[c] || "Divisions") + '</h3>' + (c === confs[0] ? '<span class="panel-note">Sorted by projected points · tap a team to chart it</span>' : "") + "</div>" +
        divs.map(([k, ids]) => { ids.sort((a, b) => row[b + 1][4] - row[a + 1][4] || row[b + 1][2] - row[a + 1][2]); return '<h4 class="podds-div">' + esc(DIV_NAMES[k.split("|")[1]] || k.split("|")[1]) + '</h4><div class="podds-table-wrap"><table class="podds-table">' + head + "<tbody>" + ids.map(tr).join("") + "</tbody></table></div>"; }).join("") + "</section>";
    }).join("");
  }
  function renderChart(doc) {
    const host = $("poddsChart"), ti = doc.teams.indexOf(S.team);
    $("poddsTeam").innerHTML = doc.teams.slice().sort().map(t => '<option value="' + t + '"' + (t === S.team ? " selected" : "") + ">" + esc(t) + " · " + esc(teamName(t)) + "</option>").join("");
    if (ti < 0) { host.innerHTML = ""; return; }
    const pts = doc.dates.map(r => ({ d: r[0], po: r[ti + 1][2] / 10, dv: r[ti + 1][3] / 10 }));
    const W = Math.max(300, Math.round(host.clientWidth || 800)), H = 250, pad = { l: 40, r: 12, t: 14, b: 30 };
    const t0 = Date.parse(pts[0].d), t1 = Math.max(Date.parse(pts[pts.length - 1].d), t0 + 864e5);
    const x = d => pad.l + (Date.parse(d) - t0) / (t1 - t0) * (W - pad.l - pad.r), y = v => pad.t + (100 - v) / 100 * (H - pad.t - pad.b);
    const path = k => pts.map((p, i) => (i ? "L" : "M") + x(p.d).toFixed(1) + "," + y(p[k]).toFixed(1)).join(" ");
    const cur = pts[rowFor(doc, S.date)];
    let s = '<svg class="chart podds-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(S.team + " playoff odds by date: " + cur.po.toFixed(0) + "% on " + niceDate(S.date)) + '">';
    [0, 25, 50, 75, 100].forEach(v => { s += '<line class="chart-grid" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="chart-label" text-anchor="end" x="' + (pad.l - 6) + '" y="' + (y(v) + 4) + '">' + v + "%</text>"; });
    const m0 = new Date(t0); m0.setUTCDate(1);
    for (let m = new Date(m0); m.getTime() <= t1; m.setUTCMonth(m.getUTCMonth() + 1)) { const d = m.toISOString().slice(0, 10); if (Date.parse(d) < t0) continue; s += '<text class="chart-label" text-anchor="middle" x="' + x(d) + '" y="' + (H - 9) + '">' + MONTHS[m.getUTCMonth()] + "</text>"; }
    s += '<line class="podds-now" x1="' + x(S.date > pts[pts.length - 1].d ? pts[pts.length - 1].d : S.date) + '" x2="' + x(S.date > pts[pts.length - 1].d ? pts[pts.length - 1].d : S.date) + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '"/>';
    s += '<path d="' + path("dv") + '" fill="none" style="stroke:var(--chart2)" stroke-width="2" stroke-dasharray="5 4"/><path d="' + path("po") + '" fill="none" style="stroke:var(--chart1)" stroke-width="3" stroke-linejoin="round"/>';
    s += '<circle cx="' + x(cur.d) + '" cy="' + y(cur.po) + '" r="5" style="fill:var(--chart1)"/><rect class="podds-hit" x="' + pad.l + '" y="0" width="' + (W - pad.l - pad.r) + '" height="' + H + '" fill="transparent"/></svg>';
    const res = doc.made ? (doc.made[ti] ? " · made the playoffs" : " · missed the playoffs") : "";
    host.innerHTML = s + '<div class="panel-note"><b style="color:var(--chart1)">●</b> Make playoffs ' + pct(cur.po * 10) + ' <b style="color:var(--chart2);margin-left:10px">●</b> Win division ' + pct(cur.dv * 10) + " on " + esc(shortDate(S.date)) + esc(res) + " · tap the chart to pick a date</div>";
    host.querySelector(".podds-hit").addEventListener("click", ev => {
      const r = ev.currentTarget.ownerSVGElement.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width * W;
      const t = t0 + (fx - pad.l) / (W - pad.l - pad.r) * (t1 - t0); S.date = new Date(Math.min(Math.max(t, t0), t1)).toISOString().slice(0, 10); render();
    });
  }
  function renderAccuracy(index, doc) {
    const ev = index.evaluation, host = $("poddsAccuracy");
    if (!ev) { host.innerHTML = '<div class="empty">No evaluation in this data file.</div>'; return; }
    const M = ["model", "pace", "coin", "spot"], key = S.metric, lowerBetter = key !== "acc";
    const fmt = v => key === "acc" ? (v * 100).toFixed(1) + "%" : v.toFixed(3);
    const rowsHtml = [...ev.checkpoints, { checkpoint: "All checkpoints", teams: ev.checkpoints.reduce((a, c) => a + c.teams, 0), ...ev.all }].map(c => {
      const vals = M.map(m => c[m][key]), best = lowerBetter ? Math.min(...vals) : Math.max(...vals);
      return "<tr" + (c.checkpoint === "All checkpoints" ? ' class="podds-total"' : "") + "><td>" + esc(c.checkpoint) + (c.seasons ? '<small>' + c.seasons + " seasons</small>" : "") + "</td>" + M.map((m, i) => '<td class="num' + (vals[i] === best ? " best" : "") + '">' + fmt(vals[i]) + "</td>").join("") + "</tr>";
    }).join("");
    const cal = (ev.calibration.model || []).map(b => "<tr><td>" + (b[0] * 10) + "–" + (b[0] * 10 + 10) + "%</td><td class=\"num\">" + b[1] + '</td><td class="num">' + (b[2] * 100).toFixed(0) + '%</td><td class="num">' + (b[3] * 100).toFixed(0) + "%</td></tr>").join("");
    const miss = (ev.misses || []).slice(0, 12).map(m => '<li><button type="button" class="podds-miss" data-season="' + m.season + '" data-date="' + m.date + '" data-team="' + m.team + '">' + logo(m.team, 18) + "<span><strong>" + esc(m.team) + " " + esc(m.label) + "</strong> · " + esc(m.checkpoint) + ": model " + pct(m.model * 1000) + " · " + (m.made ? "made it" : "missed") + '<small>' + m.pts + " pts in " + m.gp + " GP · points-% pace " + pct(m.pace * 1000) + "</small></span></button></li>").join("");
    host.innerHTML = '<div class="podds-acc-grid"><div><div class="podds-table-wrap"><table class="podds-table podds-acc"><thead><tr><th>Checkpoint</th>' + M.map(m => '<th class="num">' + esc(ev.methods[m]) + "</th>").join("") + "</tr></thead><tbody>" + rowsHtml + "</tbody></table></div>" +
      '<p class="panel-note">' + (key === "brier" ? "Brier score: mean squared error of P(playoffs) against what happened, lower is better (0.25 = always 50%)." : key === "logLoss" ? "Log loss, lower is better. \"In a playoff spot today\" is a yes/no call, scored as 98% / 2%." : "Share of teams on the right side of 50%.") + " Every completed season since 2013-14; checkpoints before a season started or after it ended are skipped. Best in each row is highlighted.</p></div>" +
      '<div><h4 class="podds-div">Calibration (your model, all checkpoints)</h4><div class="podds-table-wrap"><table class="podds-table"><thead><tr><th>Model said</th><th class="num">Teams</th><th class="num">Average</th><th class="num">Made it</th></tr></thead><tbody>' + cal + "</tbody></table></div></div></div>" +
      '<h4 class="podds-div">Biggest misses</h4><ul class="podds-misses">' + miss + "</ul>";
  }
  function init() {
    if (S.started) return; S.started = true;
    $("poddsSeason").addEventListener("change", e => { S.season = e.target.value; S.date = ""; render(); });
    $("poddsDate").addEventListener("change", e => { if (e.target.value) { S.date = e.target.value; render(); } });
    $("poddsTeam").addEventListener("change", e => { S.team = e.target.value; render(); });
    const step = async n => { const doc = await seasonFile(S.season); const i = rowFor(doc, S.date), j = Math.min(Math.max(i + n, 0), doc.dates.length - 1); S.date = j === i && n > 0 ? $("poddsDate").max : doc.dates[j][0]; render(); };
    $("poddsPrev").addEventListener("click", () => step(-1)); $("poddsNext").addEventListener("click", () => step(1));
    $("poddsChips").addEventListener("click", e => { const b = e.target.closest("[data-date]"); if (b) { S.date = b.dataset.date; render(); } });
    $("poddsBody").addEventListener("click", e => { const b = e.target.closest("[data-team]"); if (b) { S.team = b.dataset.team; render(); $("poddsChartPanel").scrollIntoView({ behavior: "smooth", block: "nearest" }); } });
    $("poddsMetric").addEventListener("click", e => { const b = e.target.closest("[data-metric]"); if (!b) return; S.metric = b.dataset.metric; document.querySelectorAll("#poddsMetric [data-metric]").forEach(x => { const on = x === b; x.classList.toggle("active", on); x.setAttribute("aria-checked", on ? "true" : "false"); }); render(); });
    $("poddsAccuracy").addEventListener("click", e => { const b = e.target.closest(".podds-miss"); if (!b) return; S.season = b.dataset.season; S.date = b.dataset.date; S.team = b.dataset.team; render().then(() => $("poddsPanelTop").scrollIntoView({ behavior: "smooth" })); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "podds") { init(); render(); } });
  if ($("podds")?.classList.contains("active")) { init(); render(); }
})();
