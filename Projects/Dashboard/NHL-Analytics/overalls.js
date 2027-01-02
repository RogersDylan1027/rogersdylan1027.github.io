// NHL Analytics: Overalls. One 0 to 99 rating for every NHL player who has played this season.
// The list is data/overalls/index.json, made in the private repository (results only): { through, updates, defense, rows: [[NHL id, name, team, position, overall, 1 if few games]] },
// highest first. updates is "weekly" once the weekly job writes the file; without it the page says it is a snapshot. defense is the last day the MoneyPuck numbers cover. The id is the
// player's id on the shared player list, so a row opens his Player Comparison entry, and that entry shows his overall. No rank, chance or pick reads it.
(() => {
  "use strict";
  const URL_ = "./data/overalls/index.json?v=0.9.18", STEP = 50;
  const POS = { F: "forward", D: "defenseman", G: "goalie" }, MANY = { F: "forwards", D: "defensemen", G: "goalies" };
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const S = { d: null, tm: "", pos: "", q: "", few: 1, n: STEP, started: false };

  const date = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  let file = null;
  const ratings = () => file ||= (async () => {
    const r = await fetch(URL_, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const d = await r.json(), count = {}, by = {};
    d.players = d.rows.map(([id, name, team, pos, overall, few]) => ({ id: String(id), name, team, pos, overall, few, key: fold(name) }));
    for (const p of d.players) (by[p.pos] ||= []).push(p);
    // His place is among everyone at his position, whatever the filters. Equal ratings share it.
    for (const pos in by) { count[pos] = by[pos].length; for (const p of by[pos]) { p.place = 1 + by[pos].filter(o => o.overall > p.overall).length; p.tied = by[pos].some(o => o !== p && o.overall === p.overall); } }
    d.count = count; d.byId = new Map(d.players.map(p => [p.id, p])); d.day = date(d.through); return d;
  })().catch(e => { file = null; throw e; });
  const place = (d, p) => (p.tied ? "Tied " : "") + nth(p.place) + " of " + d.count[p.pos] + " " + MANY[p.pos];
  // The one place a player's overall comes from. Player Comparison asks here with his id on the player list. Not rated means null: nothing is shown, never a 0.
  window.nhlOverall = async id => { const d = await ratings(), p = d.byId.get(String(id)); return p ? { overall: p.overall, place: place(d, p), few: !!p.few, day: d.day, weekly: d.updates === "weekly" } : null; };

  // The Trade Builder’s values come from the same weekly run, so it asks here how they are kept up to date.
  window.nhlRatingsWeekly = async () => (await ratings()).updates === "weekly";

  async function load() {
    if (S.d) return;
    const d = await ratings(); S.d = d;
    $("olTeam").length = 1; for (const t of [...new Set(d.players.map(p => p.team))].sort()) $("olTeam").add(new Option((t + " " + (window.nhlTeam?.info(t).name || "")).trim(), t)); $("olTeam").value = S.tm;
    $("olDate").textContent = d.day;
    if (d.updates === "weekly") $("olHow").textContent = "Updated every week during the season.";
    if (d.defense) $("olDefense").textContent = " It covers games through " + date(d.defense) + ".";
  }
  // The track runs from 60 to 100, so its middle mark is 80, the middle regular.
  const row = p => '<li><button type="button" data-id="' + p.id + '">' + (window.nhlTeam ? window.nhlTeam.logo(p.team, 34) : "<span></span>") + '<span class="ol-who"><strong>' + esc(p.name) + "</strong>" + (p.few ? ' <span class="old-tag">Few games</span>' : "") + "<small>" + esc(p.team) + " · " + place(S.d, p) + '</small></span><span class="ol-num"><strong>' + p.overall + '</strong><span class="ol-line" aria-hidden="true"><i style="left:' + Math.min(100, Math.max(0, (p.overall - 60) * 2.5)) + '%"></i></span></span></button></li>';
  async function render() {
    try { await load(); } catch (e) { $("olCount").textContent = ""; $("olMore").classList.add("hidden"); $("olList").innerHTML = '<li class="ol-empty">The ratings could not load (' + esc(e.message) + ").</li>"; return; }
    const q = fold(S.q.trim()), hit = S.d.players.filter(p => (!S.tm || p.team === S.tm) && (!S.pos || p.pos === S.pos) && (S.few || !p.few) && (!q || p.key.includes(q)));
    $("olCount").textContent = hit.length ? hit.length.toLocaleString("en-US") + " " + (hit.length === 1 ? (S.pos ? POS[S.pos] : "player") : S.pos ? MANY[S.pos] : "players") + ", highest first. Tap one to open him in Player Comparison." : "";
    $("olList").innerHTML = hit.slice(0, S.n).map(row).join("") || '<li class="ol-empty">Nobody matches. Only players who have played an NHL game this season are rated.</li>';
    const left = hit.length - S.n; $("olMore").classList.toggle("hidden", left <= 0); $("olMore").textContent = "Show " + Math.min(STEP, left) + " more of " + left.toLocaleString("en-US") + " left";
    for (const b of document.querySelectorAll("#overalls [data-ol]")) b.setAttribute("aria-pressed", String(b.dataset.ol === "few" ? !S.few : b.dataset.ol === "pos:" + S.pos));
  }
  const set = (k, v) => { S[k] = v; S.n = STEP; render(); };
  function init() {
    if (S.started) return; S.started = true;
    $("overalls").addEventListener("click", e => { const p = e.target.closest("[data-id]"); if (p) { window.nhlOpenPlayer?.(p.dataset.id, S.d.byId.get(p.dataset.id).name); return; } const b = e.target.closest("[data-ol]"); if (!b) return; b.dataset.ol === "few" ? set("few", S.few ? 0 : 1) : set("pos", b.dataset.ol.slice(4)); });
    $("olSearch").addEventListener("input", e => set("q", e.target.value));
    $("olTeam").addEventListener("change", e => set("tm", e.target.value));
    $("olMore").addEventListener("click", () => { S.n += STEP; render(); });
    $("refreshBtn")?.addEventListener("click", () => { file = null; S.d = null; if ($("overalls").classList.contains("active")) render(); });
  }
  document.addEventListener("nhla:view", e => { if (e.detail === "overalls") { init(); render(); } });
  if ($("overalls")?.classList.contains("active")) { init(); render(); }
})();
