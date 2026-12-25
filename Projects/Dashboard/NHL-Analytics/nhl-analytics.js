(() => {
  "use strict";
  const VERSION = "0.9.10";
  const HISTORY_URL = "/All%20Results.json";
  const TODAY_URL = "/Game%20Results.json";
  const PICKS_STORAGE_KEY = "nhlAnalyticsModelPicks:v1";
  // Goals per unit of the old printed "Expected difference" (xG / 0.6). Only a fallback now: the margin is read from the projected score.
  const LEGACY_GOAL_VALUE = 0.6;
  // Same cut as otwWinPctThreshold in NHL-Predictions (Set Up.R): a favourite under 52.5% is a toss-up (the model tags it "(OTW)").
  const TOSS_UP_WIN_PCT = 0.525;
  // Official finals never tie. Box-score totals omit the shootout goal; if a stored score is still tied, the winner gets +1 and the period is SO.
  function noTieFinal(homeGoals, awayGoals, homeWon, lastPeriod) {
    let h = homeGoals, a = awayGoals, p = lastPeriod || "REG";
    if (Number.isFinite(h) && Number.isFinite(a) && h === a && (homeWon === true || homeWon === false)) {
      if (homeWon) h += 1; else a += 1;
      if (p === "REG") p = "SO";
    }
    return { homeGoals: h, awayGoals: a, lastPeriod: p, ot: p !== "REG" };
  }
  // Projected scores follow matchupOutcome(): if they contradict the pick they are averaged, and if they would still display as a tie at two decimals the picked team gets +0.01. Official finals stay whole numbers and still give the shootout winner +1.
  function projectedShown(g) {
    const o = g.outcome || {};
    let h = num(o.homeShown), a = num(o.awayShown);
    const pickHome = o.winner === g.home, pickAway = o.winner === g.away;
    if (Number.isFinite(h) && Number.isFinite(a) && (pickHome || pickAway)) {
      const pick = pickHome ? h : a, other = pickHome ? a : h;
      if (pick < other) h = a = (h + a) / 2;
      if (Math.round(h * 100) === Math.round(a * 100)) {
        if (pickHome) h += 0.01; else a += 0.01;
      }
    }
    return { home: h, away: a };
  }
  const fmtProj = v => Number.isFinite(v) ? v.toFixed(2) : "—";
  const $ = id => document.getElementById(id);
  const state = { history: [], games: [], today: [], filtered: [], shown: 100, loadedAt: null, isAdmin: false, selectedPicks: new Map(), selectedSeason: "", pickHistory: [], openPlayerPanels: new Set() };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const num = value => { const n = Number(value); return Number.isFinite(n) ? n : null; };
  const pct = value => Number.isFinite(value) ? (value * 100).toFixed(1) + "%" : "—";
  const fixed = (value, digits=3) => Number.isFinite(value) ? value.toFixed(digits) : "—";
  const sum = values => values.reduce((a,b) => a + (Number.isFinite(b) ? b : 0), 0);
  const avg = values => { const valid = values.filter(Number.isFinite); return valid.length ? sum(valid)/valid.length : null; };
  const formatDate = value => { if (!value) return "Unknown"; const d = new Date(value + "T12:00:00"); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}); };
  const normalizeList = value => {
    if (Array.isArray(value)) return value.filter(v => v != null && String(v).trim()).map(String);
    if (typeof value === "string" && value.trim()) return [value.trim()];
    if (value && typeof value === "object") return Object.keys(value).length ? Object.values(value).flatMap(normalizeList) : [];
    return [];
  };
  const normalizeGoalie = value => typeof value === "string" && value.trim() ? value.trim() : "Not confirmed";
  const bettingSelections = value => {
    if (Array.isArray(value)) return value.map(String).filter(Boolean);
    if (typeof value !== "string" || !value.trim()) return [];
    return value.split(/\s*;\s*|\s*\|\s*/).map(s=>s.trim()).filter(Boolean);
  };
  function normalizeCorrectBettingLines(value) {
    if (Array.isArray(value)) return value.map(num);
    const single=num(value);
    if (Number.isFinite(single)) return [single];
    if (value && typeof value==="object") return Object.values(value).map(num);
    return [];
  }
  function bettingAccuracyBreakdown(games) {
    const result={
      moneyline:{correct:0,total:0},
      player:{correct:0,total:0},
      overall:{correct:0,total:0}
    };
    games.forEach(g=>{
      const lines=Array.isArray(g.bets)?g.bets:[];
      const scored=Array.isArray(g.correctBettingResults)?g.correctBettingResults:[];
      lines.forEach((line,index)=>{
        const correct=scored[index];
        if(!Number.isFinite(correct)) return;
        const bucket=index===0?result.moneyline:result.player;
        bucket.total+=1;
        bucket.correct+=correct===1?1:0;
        result.overall.total+=1;
        result.overall.correct+=correct===1?1:0;
      });
    });
    [result.moneyline,result.player,result.overall].forEach(row=>row.accuracy=row.total?row.correct/row.total:null);
    return result;
  }

  function escapeReg(value){ return String(value||"").replace(/[-/\\^$*+?.()|[\]{}]/g,"\\$&"); }
  function parseOutcome(text, home, away) {
    const raw = typeof text === "string" ? text : "";
    const overtimeWin = /\(OTW\)/i.test(raw.split(",")[0]||"") || /^The .* game is expected to go into overtime/i.test(raw);
    // Old files could hold an exact-tie sentence ("The A v B game is expected to go into overtime ...") with no picked team.
    const noPick = /^The .* game is expected to go into overtime/i.test(raw);
    const winner = raw.includes(",") && !noPick ? raw.split(",")[0].trim().replace(/\s*\(OTW\)\s*/i,"") : "";
    const diff = raw.match(/Expected difference:\s*([-+]?\d*\.?\d+)/i);
    const first = raw.match(new RegExp(escapeReg(home)+":\\s*([-+]?\\d*\\.?\\d+)\\s*v\\s*"+escapeReg(away)+":\\s*([-+]?\\d*\\.?\\d+)","i"));
    // Shown (projected) goals, the second "(HOME: x v AWAY: y)" group: what the model prints as the game score.
    const shown = raw.match(new RegExp("\\("+escapeReg(home)+":\\s*([-+]?\\d*\\.?\\d+)\\s*v\\s*"+escapeReg(away)+":\\s*([-+]?\\d*\\.?\\d+)\\)","i"));
    const perc = raw.match(new RegExp("\\("+escapeReg(home)+":\\s*([\\d.]+)%\\s*,\\s*"+escapeReg(away)+":\\s*([\\d.]+)%\\)","i"));
    return { raw, winner, overtimeWin, expectedDifference: diff ? Number(diff[1]) : null, homeExpected: first ? Number(first[1]) : null, awayExpected: first ? Number(first[2]) : null, homeShown: shown ? Number(shown[1]) : null, awayShown: shown ? Number(shown[2]) : null, homeWinPct: perc ? Number(perc[1])/100 : null, awayWinPct: perc ? Number(perc[2])/100 : null };
  }
  function easternDateKey() {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const get = type => parts.find(p => p.type === type)?.value || "";
    return get("year") + "-" + get("month") + "-" + get("day");
  }
  function zonedLocalToUtc(dateKey, timeText, timeZone) {
    const match = String(timeText || "").match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match || !dateKey) return null;
    const [year, month, day] = dateKey.split("-").map(Number);
    const target = { year, month, day, hour: Number(match[1]), minute: Number(match[2]), second: Number(match[3] || 0) };
    let guess = Date.UTC(year, month - 1, day, target.hour, target.minute, target.second);
    const formatter = new Intl.DateTimeFormat("en-US", { timeZone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    for (let i = 0; i < 3; i++) {
      const parts = formatter.formatToParts(new Date(guess));
      const value = type => Number(parts.find(p => p.type === type)?.value || 0);
      const seen = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour") % 24, value("minute"), value("second"));
      const wanted = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute, target.second);
      guess += wanted - seen;
    }
    return new Date(guess);
  }
  function formatStartTimeForViewer(timeText, dateKey="") {
    const instant = zonedLocalToUtc(dateKey || easternDateKey(), timeText, "America/New_York");
    if (!instant || Number.isNaN(instant.getTime())) return timeText || "—";
    return instant.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
  }

  function latestModelRunForViewer(games) {
    const dateKey=easternDateKey();
    const runs=(games||[]).map(g=>zonedLocalToUtc(dateKey,g.timeLastRun,"America/New_York")).filter(d=>d && !Number.isNaN(d.getTime()));
    if(!runs.length) return "—";
    const latest=new Date(Math.max(...runs.map(d=>d.getTime())));
    return latest.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit",hour12:true});
  }

  function dashboardSupabaseClient() {
    return window.DashboardEntryAuth?.client || window.DashboardAuth?.client || window.supabaseClient || null;
  }
  function normalizeStoredPick(row) {
    if(!row) return null;
    const id=String(row.pick_id||row.id||"");
    const date=String(row.pick_date||row.date||"");
    const type=String(row.pick_type||row.type||"");
    const label=String(row.label||"");
    let target=String(row.target||"");
    let teamAbv=String(row.team_abv||row.teamAbv||"");
    if(!target && type==="Moneyline") target=label.split(/\s+/)[0]||"";
    if(!target && type==="Player Point") target=label.split(":")[0].trim();
    if(!teamAbv && type==="Moneyline") teamAbv=target;
    if(!teamAbv && type==="Player Point"){
      const after=label.split(":")[1]||"";
      teamAbv=after.trim().split(/\s+/)[0]||"";
    }
    return {id,date,matchup:String(row.matchup||""),type,target,label,teamAbv,detail:""};
  }
  async function currentDashboardUser() {
    const client=dashboardSupabaseClient();
    if(!client?.auth?.getUser) return null;
    try {
      const {data,error}=await client.auth.getUser();
      if(error) throw error;
      return data?.user||null;
    } catch(error) {
      console.warn("NHL Analytics user lookup failed.",error);
      return null;
    }
  }
  async function persistModelPick(pick) {
    const client=dashboardSupabaseClient(),user=await currentDashboardUser();
    if(!client?.from||!user||!pick) return;
    const row={
      user_id:user.id,
      pick_id:pick.id,
      pick_date:pick.date,
      matchup:pick.matchup,
      pick_type:pick.type,
      target:pick.target||"",
      label:pick.label,
      team_abv:pick.teamAbv||null
    };
    const {error}=await client.from("nhl_model_picks").upsert(row,{onConflict:"user_id,pick_id"});
    if(error) throw error;
  }
  async function deleteModelPickFromAccount(pickId) {
    const client=dashboardSupabaseClient(),user=await currentDashboardUser();
    if(!client?.from||!user) return;
    const {error}=await client.from("nhl_model_picks").delete().eq("user_id",user.id).eq("pick_id",pickId);
    if(error) throw error;
  }
  async function loadAccountPickHistory() {
    const client=dashboardSupabaseClient(),user=await currentDashboardUser();
    if(!client?.from||!user){state.pickHistory=[...state.selectedPicks.values()];return;}
    try {
      const {data,error}=await client.from("nhl_model_picks").select("pick_id,pick_date,matchup,pick_type,target,label,team_abv,created_at").order("pick_date",{ascending:true});
      if(error) throw error;
      let rows=(data||[]).map(normalizeStoredPick).filter(Boolean);
      const local=[...state.selectedPicks.values()].map(normalizeStoredPick).filter(Boolean);
      for(const pick of local){
        if(!rows.some(row=>row.id===pick.id)){
          try{await persistModelPick(pick);rows.push(pick);}catch(error){console.warn("NHL Analytics local pick migration failed.",error);}
        }
      }
      state.pickHistory=rows;
      const today=easternDateKey();
      state.selectedPicks=new Map(rows.filter(p=>p.date===today).map(p=>[p.id,p]));
      saveSelectedPicks();
    } catch(error) {
      console.warn("NHL Analytics pick history load failed.",error);
      state.pickHistory=[...state.selectedPicks.values()];
    }
  }

  function loadSelectedPicks() {
    try {
      const raw=JSON.parse(localStorage.getItem(PICKS_STORAGE_KEY)||"[]");
      const today=easternDateKey();
      state.selectedPicks=new Map((Array.isArray(raw)?raw:[]).filter(p=>p?.date===today&&p?.id).map(p=>[p.id,p]));
    } catch { state.selectedPicks=new Map(); }
  }
  function saveSelectedPicks() {
    try { localStorage.setItem(PICKS_STORAGE_KEY,JSON.stringify([...state.selectedPicks.values()])); } catch {}
  }
  function playerPercentForName(g,name,side) {
    const list=side==="home"?g.homePlayerPredictions:g.awayPlayerPredictions;
    return list.find(p=>p.name===name)?.percentText||"";
  }
  function modelPicksForGame(g,index) {
    const date=g.gameDate||easternDateKey(),matchup=g.away+" @ "+g.home,picks=[];
    if(g.outcome.winner){
      const id=[date,matchup,"moneyline",g.outcome.winner].join("|");
      picks.push({id,date,matchup,type:"Moneyline",target:g.outcome.winner,teamAbv:g.outcome.winner,label:g.outcome.winner+" Moneyline",detail:""});
    }
    [...g.awayScorerNames].forEach(name=>{
      const id=[date,matchup,"point",name].join("|");
      picks.push({id,date,matchup,type:"Player Point",target:name,teamAbv:g.away,label:name+": "+g.away+" 1+ Point",detail:""});
    });
    [...g.homeScorerNames].forEach(name=>{
      const id=[date,matchup,"point",name].join("|");
      picks.push({id,date,matchup,type:"Player Point",target:name,teamAbv:g.home,label:name+": "+g.home+" 1+ Point",detail:""});
    });
    return picks;
  }
  async function toggleModelPick(pick) {
    const removing=state.selectedPicks.has(pick.id);
    if(removing) state.selectedPicks.delete(pick.id);
    else state.selectedPicks.set(pick.id,pick);
    saveSelectedPicks();
    if(removing) state.pickHistory=state.pickHistory.filter(p=>p.id!==pick.id);
    else if(!state.pickHistory.some(p=>p.id===pick.id)) state.pickHistory.push(pick);
    renderToday();
    renderSelectedModelPicks();
    renderBetting();
    renderOverview();
    try {
      if(removing) await deleteModelPickFromAccount(pick.id);
      else await persistModelPick(pick);
    } catch(error) {
      console.warn("NHL Analytics pick sync failed.",error);
    }
  }
  function renderModelPicks(g,index) {
    const picks=modelPicksForGame(g,index);
    if(!picks.length) return '<div class="model-picks"><div class="model-picks-head"><strong>Model Picks</strong><span>No selectable predictions</span></div></div>';
    return '<div class="model-picks"><div class="model-picks-head"><strong>Model Picks</strong><span>Select only what the model predicted</span></div><div class="pick-options">'+picks.map(p=>'<button type="button" class="pick-option'+(state.selectedPicks.has(p.id)?" selected":"")+'" data-model-pick="'+esc(p.id)+'">'+esc(p.label)+'</button>').join("")+'</div></div>';
  }
  function bindModelPickButtons() {
    document.querySelectorAll("[data-model-pick]").forEach(button=>{
      button.addEventListener("click",()=>{
        const id=button.dataset.modelPick;
        const pick=state.today.flatMap((g,i)=>modelPicksForGame(g,i)).find(p=>p.id===id);
        if(pick) toggleModelPick(pick).catch(error=>console.warn("NHL Analytics pick update failed.",error));
      });
    });
  }
  function renderSelectedModelPicks() {
    const host=$("selectedModelPicks"); if(!host) return;
    const picks=[...state.selectedPicks.values()];
    if(!picks.length){host.innerHTML='<div class="selected-picks-empty">No model picks selected yet.</div>';return;}
    host.innerHTML='<div class="selected-picks-list">'+picks.map(p=>'<div class="selected-pick-row"><div><strong>'+esc(p.label)+'</strong><span>'+esc(p.matchup)+' · '+esc(p.type)+(p.detail?' · '+esc(p.detail):'')+'</span></div><button type="button" class="selected-pick-remove" data-remove-pick="'+esc(p.id)+'">Remove</button></div>').join("")+'</div>';
    host.querySelectorAll("[data-remove-pick]").forEach(button=>button.addEventListener("click",()=>{
      const id=button.dataset.removePick; state.selectedPicks.delete(id); state.pickHistory=state.pickHistory.filter(p=>p.id!==id); saveSelectedPicks(); renderSelectedModelPicks(); renderToday(); renderBetting(); renderOverview(); deleteModelPickFromAccount(id).catch(error=>console.warn("NHL Analytics pick removal sync failed.",error));
    }));
  }

  function expectedScorerDisplayName(value) {
    const text=String(value||"").trim();
    if(!text) return "";
    return text.split(",")[0].trim();
  }

  function normalizePlayerPredictions(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    return Object.entries(value).map(([name, raw]) => {
      const parts = Array.isArray(raw) ? raw : [raw];
      const modelValue = num(parts[0]);
      const percentText = typeof parts[1] === "string" ? parts[1].trim() : "";
      const percentValue = percentText ? Number(percentText.replace("%","")) : null;
      const expectedShots = num(parts[2]);
      return { name, modelValue, percentText: percentText || (Number.isFinite(percentValue) ? percentValue.toFixed(2)+"%" : "—"), percentValue: Number.isFinite(percentValue) ? percentValue : null, expectedShots };
    }).sort((a,b) => (b.percentValue ?? -1) - (a.percentValue ?? -1) || a.name.localeCompare(b.name));
  }
  function scorerNameSet(value) {
    if (!value) return new Set();
    const clean = item => expectedScorerDisplayName(item);
    if (Array.isArray(value)) return new Set(value.map(clean).filter(Boolean));
    if (typeof value === "string") return new Set([clean(value)].filter(Boolean));
    if (typeof value === "object") {
      const keys=Object.keys(value);
      const source=keys.length ? keys : Object.values(value).flatMap(normalizeList);
      return new Set(source.map(clean).filter(Boolean));
    }
    return new Set();
  }

  function normalizeGame(game={}, date="") {
    const home = String(game.homeABV || "?"), away = String(game.awayABV || "?"), outcome = parseOutcome(game.outcome, home, away);
    const correct = num(game.correctLines), total = num(game.totalLines), bets = bettingSelections(game.bettingLines);
    return {...game,date,home,away,outcome,homeGoalie:normalizeGoalie(game.homeGoalie),awayGoalie:normalizeGoalie(game.awayGoalie),homeScorersList:normalizeList(game.homeScorers),awayScorersList:normalizeList(game.awayScorers),homeScorerNames:scorerNameSet(game.homeScorers),awayScorerNames:scorerNameSet(game.awayScorers),homePlayerPredictions:normalizePlayerPredictions(game.allHomePoints),awayPlayerPredictions:normalizePlayerPredictions(game.allAwayPoints),correct,total,lineAccuracy:Number.isFinite(correct)&&Number.isFinite(total)&&total>0?correct/total:null,homeMSE:num(game.homeMeanSquaredError),awayMSE:num(game.awayMeanSquaredError),homeLL:num(game.homeLogLoss),awayLL:num(game.awayLogLoss),bets,correctBettingResults:normalizeCorrectBettingLines(game.correctBettingLines),correctBets:sum(normalizeCorrectBettingLines(game.correctBettingLines))};
  }

  async function resolveAdminAccess() {
    const access = window.DashboardEntryAuth?.access;
    if (typeof access?.admin === "boolean") return access.admin;
    const client = window.DashboardEntryAuth?.client || window.DashboardAuth?.client || window.supabaseClient || null;
    if (!client?.rpc) return false;
    try {
      const { data, error } = await client.rpc("is_admin");
      if (error) throw error;
      return data === true;
    } catch (error) {
      console.warn("NHL Analytics admin check failed.", error);
      return false;
    }
  }
  function applyAdminAccess() {
    document.querySelectorAll("[data-admin-only='true']").forEach(el => el.classList.toggle("hidden", !state.isAdmin));
    if (!state.isAdmin && location.hash === "#model") switchView("overview");
  }
  // Roster Simulation: reads the matchups the NHL model pre-runs and publishes to Supabase
  // (nhl_sim_teams, nhl_matchup_sims). Signed-in NHL Analytics users only, enforced by RLS, which
  // also shows only the live run. The page displays published results; it does no model math.
  const TEAM_CODE = /^[A-Z]{2,4}$/;
  const sim = { teams: null, error: null, loading: null, games: new Map(), lastKey: "", generatedAt: null, opened: false };
  const SIM_EMPTY = "Matchups haven't been published yet. They will show here once the pre-run matchups are published.";
  function simDate(value) {
    const d = new Date(value || "");
    return Number.isNaN(d.getTime()) ? "unknown" : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
  }
  function simTeams() { return (Array.isArray(sim.teams) ? sim.teams : []).filter(t => t && TEAM_CODE.test(String(t.abv || ""))).sort((a, b) => a.abv.localeCompare(b.abv)); }
  async function loadMatchupIndex(force=false) {
    if (sim.loading && !force) return sim.loading;
    if (force) sim.games.clear();
    sim.loading = (async () => {
      $("simResult").innerHTML = '<div class="panel empty">Loading the published matchups…</div>';
      const client = dashboardSupabaseClient();
      if (!client?.from) { sim.teams = null; sim.error = "signed-out"; return; }
      const { data, error } = await client.from("nhl_sim_teams").select("abv,name,generated_at").order("abv", { ascending: true });
      if (error) { sim.teams = null; sim.error = String(error.message || error); return; }
      sim.teams = Array.isArray(data) && data.length ? data : null;
      const times = (data || []).map(r => new Date(r?.generated_at || 0).getTime()).filter(t => t > 0);
      sim.generatedAt = times.length ? new Date(Math.max(...times)).toISOString() : null;
      sim.error = sim.teams ? null : "empty";
    })().catch(error => { sim.teams = null; sim.error = String(error?.message || error); });
    await sim.loading; renderSimControls(); return runSimulation();
  }
  function renderSimControls() {
    const teams = simTeams(), away = $("simAway"), home = $("simHome");
    const options = teams.map(t => '<option value="' + esc(t.abv) + '">' + esc(t.abv + (t.name ? " · " + t.name : "")) + '</option>').join("");
    const keepAway = away.value, keepHome = home.value, codes = teams.map(t => t.abv);
    away.innerHTML = options; home.innerHTML = options;
    away.value = codes.includes(keepAway) ? keepAway : (codes[0] || "");
    home.value = codes.includes(keepHome) && keepHome !== away.value ? keepHome : (codes.find(c => c !== away.value) || "");
    away.disabled = home.disabled = $("simSwap").disabled = !teams.length;
    $("simSourceNote").textContent = sim.generatedAt ? "Model run: " + simDate(sim.generatedAt) : "Source: published matchups";
    $("simTeamsNote").textContent = teams.length ? teams.length + " teams, every home and away pairing" : "";
    // Say how old the run is: rosters and goalies are the ones the model used then.
    const age = $("simAge"), days = sim.generatedAt ? Math.floor((Date.now() - new Date(sim.generatedAt).getTime()) / 864e5) : null;
    age.classList.toggle("hidden", !teams.length || days == null);
    age.classList.toggle("stale", days != null && days >= 2);
    age.textContent = days == null ? "" : days >= 2
      ? "These matchups were published " + days + " days ago (" + simDate(sim.generatedAt) + "). Rosters, goalies and form are as of then, so recent trades and injuries are not included."
      : "Published " + simDate(sim.generatedAt) + ", with each team's roster and likely goalies at that time.";
  }
  async function runSimulation() {
    const target = $("simResult"), summary = $("simSummary");
    summary.innerHTML = ""; summary.classList.add("hidden");
    if (!sim.teams) {
      target.innerHTML = '<div class="panel empty">' + (sim.error === "signed-out" ? "Sign in to your dashboard account to see Roster Simulation." : sim.error && sim.error !== "empty" ? "Matchups could not be loaded (" + esc(sim.error) + ")." : SIM_EMPTY) + '</div>';
      return;
    }
    const away = $("simAway").value, home = $("simHome").value;
    if (!TEAM_CODE.test(away) || !TEAM_CODE.test(home)) { target.innerHTML = '<div class="panel empty">No teams are listed in the published matchups.</div>'; return; }
    if (away === home) { target.innerHTML = '<div class="panel empty">Pick two different teams.</div>'; return; }
    const key = away + "@" + home; sim.lastKey = key;
    let row = sim.games.get(key);
    if (row === undefined) {
      target.innerHTML = '<div class="panel empty">Loading ' + esc(away) + ' at ' + esc(home) + '…</div>';
      try {
        const client = dashboardSupabaseClient();
        if (!client?.from) throw new Error("not signed in");
        const { data, error } = await client.from("nhl_matchup_sims").select("game,generated_at").eq("home_abv", home).eq("away_abv", away).maybeSingle();
        if (error) throw error;
        row = data || null; sim.games.set(key, row);
      } catch (error) { if (sim.lastKey === key) target.innerHTML = '<div class="panel empty">The ' + esc(away) + ' at ' + esc(home) + ' matchup could not be loaded (' + esc(error.message || error) + ').</div>'; return; }
    }
    if (sim.lastKey !== key) return;
    const raw = row && row.game && typeof row.game === "object" ? row.game : null;
    if (!raw) { target.innerHTML = '<div class="panel empty">No published prediction for ' + esc(away) + ' at ' + esc(home) + '.</div>'; return; }
    const g = normalizeGame(raw, ""), runAt = row.generated_at || sim.generatedAt;
    const pill = (value, label) => '<div class="day-pill"><strong>' + esc(value) + '</strong><span>' + esc(label) + '</span></div>';
    summary.innerHTML = '<div class="day-head"><div><p class="eyebrow">Simulated matchup</p><h3>' + esc(teamInfo(g.away).name + " at " + teamInfo(g.home).name) + '</h3></div><div class="day-pills">' + pill(String(simTeams().length), "teams") + pill(simDate(runAt), "model run") + '</div></div>';
    summary.classList.remove("hidden");
    target.innerHTML = simCard(g);
    setupPlayerPredictionToggles();
  }
  // The same card as Today, so a published matchup reads like tonight's games. No picks are tracked here.
  function simCard(g) {
    const away=g.outcome.awayWinPct,home=g.outcome.homeWinPct,winnerPct=g.outcome.winner===g.home?home:g.outcome.winner===g.away?away:null,tier=gameTier(g,winnerPct);
    const hasBar=Number.isFinite(away)&&Number.isFinite(home)&&away+home>0,awayW=hasBar?away/(away+home)*100:50;
    const barLabel=hasBar?"Win chance: "+g.away+" "+Math.round(away*100)+"%, "+g.home+" "+Math.round(home*100)+"%":"No win chance stored";
    const shown=projectedShown(g),projected=Number.isFinite(shown.away)&&Number.isFinite(shown.home)?esc(g.away)+' <b>'+fmtProj(shown.away)+'</b> – <b>'+fmtProj(shown.home)+'</b> '+esc(g.home):"—";
    const margin=expectedMargin(g),diff=Number.isFinite(margin)?fixed(margin,2)+" goals":"—";
    return '<article class="game-card gc sim-card" style="'+teamVars("away",g.away)+teamVars("home",g.home)+'" aria-label="'+esc(g.away+" at "+g.home+", simulated")+'">'+
      '<header class="gc-top"><span class="gc-time">Simulation</span><span class="gc-status status-muted">Published rosters</span>'+(g.outcome.winner?'<span class="tier '+tier.cls+'">'+esc(tier.label)+(g.outcome.overtimeWin?" · may go to OT":"")+'</span>':'')+'</header>'+
      '<div class="gc-teams">'+teamRow(g,"away")+teamRow(g,"home")+'</div>'+
      '<div class="winbar'+(hasBar?"":" empty")+'" role="img" aria-label="'+esc(barLabel)+'"><span class="wb-away" style="width:'+awayW.toFixed(1)+'%"></span><span class="wb-home" style="width:'+(100-awayW).toFixed(1)+'%"></span></div>'+
      '<dl class="gc-facts"><div><dt>Projected score</dt><dd>'+projected+'</dd></div><div><dt>Expected margin</dt><dd>'+esc(diff)+'</dd></div><div><dt>Win chance</dt><dd>'+esc(g.outcome.winner&&Number.isFinite(winnerPct)?g.outcome.winner+" "+pct(winnerPct):"—")+'</dd></div></dl>'+
      '<section class="gc-players" aria-label="Top point chances"><h4>Top point chances</h4><div class="tp-grid">'+topPlayerList(g.away,g.awayPlayerPredictions,g.awayScorerNames)+topPlayerList(g.home,g.homePlayerPredictions,g.homeScorerNames)+'</div></section>'+
      playerPredictionsBlock(g,"sim","sim:")+'<p class="sim-meta">From the NHL model\'s published run, with each team\'s roster and likely goalies at that time. No betting picks are tracked here.</p></article>';
  }
  // Custom rosters: the page builds a lineup and asks the nhl-custom-sim function to run it. The real model runs
  // privately on GitHub (about 3 minutes) and the result comes back to nhl_custom_sims, which each person reads
  // only for their own runs. The page holds no model math. Rosters are saved on this device only.
  const CR_STORE = "nhlCustomRosters:v1", CR_PENDING = "nhlCustomSimPending:v1", CR_POLL_MS = 8000, CR_GIVE_UP_MS = 15 * 60000;
  const CR_SLOTS = [...Array.from({ length: 12 }, (_, i) => ["F", i + 1]), ...Array.from({ length: 6 }, (_, i) => ["D", i + 1]), ["G", 1], ["G", 2]];
  const CR_GROUP = { F: ["C", "L", "R", "F"], D: ["D"], G: ["G"] }, CR_WORD = { F: "forward", D: "defenceman", G: "goalie" };
  const cr = { opened: false, players: null, byId: new Map(), teams: [], off: "", draft: { name: "", slots: {} }, editing: "", slot: "", pickMode: "build", lineups: new Map(), swap: { team: "", list: [] }, pollTimer: 0, tickTimer: 0, current: null };
  // A swapped NHL team keeps its home ice (Dylan, Dec 25: "Keep home ice"); against a built roster there is none.
  // The database switch nhl_custom_sim_limits.swap_home_ice decides it for the run; change this line with it.
  const CR_SWAP_NEUTRAL = false;
  function crSaved() { try { const v = JSON.parse(localStorage.getItem(CR_STORE) || "[]"); return Array.isArray(v) ? v.filter(r => r && typeof r.name === "string" && r.slots && typeof r.slots === "object") : []; } catch (_) { return []; } }
  function crSaveAll(list) { try { localStorage.setItem(CR_STORE, JSON.stringify(list.slice(0, 20))); } catch (_) {} }
  function crSay(id, text, warn) { const el = $(id); el.textContent = text || ""; el.classList.toggle("hidden", !text); el.classList.toggle("stale", !!warn); }
  async function crOpen(force=false) {
    if (cr.opened && !force) return; cr.opened = true;
    const client = dashboardSupabaseClient();
    if (!client?.from) return crOff("Sign in to your dashboard account to build custom rosters.");
    crSay("crOff", "Loading players…");
    try {
      const rows = [];
      for (let from = 0; from < 10000; from += 1000) {
        const { data, error } = await client.from("nhl_sim_players").select("*").order("player_id").range(from, from + 999);
        if (error) throw error;
        rows.push(...(data || [])); if (!data || data.length < 1000) break;
      }
      if (!rows.length) return crOff("The player list for custom rosters isn't published yet, so rosters can't be built. The team matchups above still work.");
      cr.players = crPlayers(rows);
      cr.byId = new Map(cr.players.map(p => [p.id, p])); cr.teams = [...new Set(cr.players.filter(p => p.nhl).map(p => p.team))].sort();
      cr.off = ""; crSay("crOff", ""); $("crRunBox").classList.remove("hidden");
      crRenderPickers(); crRenderSlots(); crRenderSaved(); await crLoadLineups(client); await crLoadRecent();
    } catch (error) {
      const missing = /PGRST205|42P01|does not exist|schema cache/i.test(String(error?.code || "") + " " + String(error?.message || ""));
      crOff(missing ? "Custom rosters aren't switched on yet." : "Players could not be loaded (" + String(error?.message || error) + ").");
    }
  }
  // NHL players come under their team code. Off a roster (team null), drafted prospects come under their league
  // (OHL, KHL, Czechia…), perhaps with no NHL id (ohl:8963) and position F; an off-roster player with NHL games this
  // season has league NHL. Players who share a name and a place get the end of their id too.
  function crPlayers(rows) {
    const list = rows.filter(p => p && p.player_id != null && p.name).map(p => {
      const name = String(p.name), team = String(p.team || ""), league = String(p.league || "").trim();
      const nhl = TEAM_CODE.test(team) && !!teamInfo(team).name && (!league || /^nhl$/i.test(league));
      const where = nhl ? team : (league || team || "Prospect"), n = compareSearchValue(name);
      const prospect = !nhl && !/^nhl$/i.test(league);
      return { id: String(p.player_id), name, pos: String(p.pos || ""), team: nhl ? team : "", league, nhl, prospect, where, n, words: n.split(/[ .'-]+/).filter(Boolean), place: compareSearchValue(where + " " + team + " " + league) };
    });
    const seen = new Map();
    for (const p of list) { p.meta = (p.nhl ? p.where : p.prospect ? p.where + " prospect" : "NHL, no team") + " · " + p.pos; const k = p.n + "|" + p.meta; seen.set(k, (seen.get(k) || 0) + 1); }
    for (const p of list) if (seen.get(p.n + "|" + p.meta) > 1) p.meta += " · #" + p.id.replace(/^.*:/, "").slice(-4);
    return list;
  }
  // Swap path: each NHL team's current lineup, as the model would dress it, in slot order. null = the model fills it.
  async function crLoadLineups(client) {
    try {
      const { data, error } = await client.from("nhl_sim_lineups").select("team,forwards,defence,goalies,run_at");
      if (error) throw error;
      cr.lineups = new Map((data || []).filter(r => r && cr.teams.includes(r.team)).map(r => [r.team, r]));
      if (!cr.lineups.size) return crSwapOff("Team lineups aren't published yet, so swaps aren't available. You can still play a roster you built below.");
      crSay("crSwapOff", ""); $("crSwapBox").classList.remove("hidden");
      const teams = [...cr.lineups.keys()].sort(), sel = $("crSwapTeam"), keep = sel.value;
      sel.innerHTML = teams.map(t => '<option value="' + esc(t) + '">' + esc(t + (teamInfo(t).name ? " · " + teamInfo(t).name : "")) + '</option>').join("");
      sel.value = teams.includes(keep) ? keep : teams[0];
      if (cr.swap.team !== sel.value) cr.swap = { team: sel.value, list: [] };
      crRenderSwap();
    } catch (error) {
      const missing = /PGRST205|42P01|does not exist|schema cache/i.test(String(error?.code || "") + " " + String(error?.message || ""));
      crSwapOff(missing ? "Team lineups aren't published yet, so swaps aren't available. You can still play a roster you built below." : "Team lineups could not be loaded (" + String(error?.message || error) + ").");
    }
  }
  function crSwapOff(text) { crSay("crSwapOff", text, true); $("crSwapBox").classList.add("hidden"); }
  // Swaps: each is { grp: F, D or G, out: the player out (null for a model-filled spot), outIdx, in, at }.
  // Where the player coming in lands (nhl-project's design note, from 1,930 real debuts): a call-up, meaning anyone
  // not on an NHL roster today, goes to the last slot of his position and the rest move up, because half of
  // debuting forwards played in the last two slots and 58% of defencemen in the last one. A player who is on an NHL
  // roster today takes the slot of the player he replaces (our default; the note doesn't cover it). Goalies swap in
  // place. Dylan can move anyone he swapped in to another slot ("at").
  function crBaseGroups(team) {
    const r = cr.lineups.get(team), ids = arr => (Array.isArray(arr) ? arr : []).map(id => id == null ? null : String(id));
    return r ? { F: ids(r.forwards), D: ids(r.defence), G: ids(r.goalies).slice(0, 2) } : { F: [], D: [], G: [] };
  }
  function crIsCallUp(id) { const p = cr.byId.get(id); return !p || !p.nhl; }
  function crSwapGroups() {
    const g = crBaseGroups(cr.swap.team);
    for (const s of cr.swap.list) {
      const arr = g[s.grp]; let i = s.out ? arr.indexOf(s.out) : (arr[s.outIdx] === null ? s.outIdx : arr.lastIndexOf(null));
      if (i < 0) continue;
      if (s.grp === "G" || (s.at == null && !crIsCallUp(s.in))) { arr[i] = s.in; continue; }
      arr.splice(i, 1);
      if (s.at == null) arr.push(s.in); else arr.splice(Math.max(0, Math.min(s.at, arr.length)), 0, s.in);
    }
    return g;
  }
  function crSwapLineup() { const g = crSwapGroups(), out = {}; for (const k of ["F", "D", "G"]) g[k].forEach((id, i) => { out[k + (i + 1)] = id; }); return out; }
  function crSlotLabel(id, fallback) { const p = id ? cr.byId.get(id) : null; return p ? esc(p.name) + '<span>' + esc(p.meta) + '</span>' : id ? 'No longer listed<span>' + esc(fallback) + '</span>' : 'Open place<span>' + esc(fallback) + '</span>'; }
  function crSwapName(id, none) { const p = id ? cr.byId.get(id) : null; return p ? p.name : id || none; }
  function crRenderSwap() {
    const team = cr.swap.team, now = crSwapLineup(), r = cr.lineups.get(team), byIn = new Map(cr.swap.list.map(s => [s.in, s]));
    $("crSwapAge").textContent = r ? "Lineup as the model would dress it, " + simDate(r.run_at) + ". Tap a player to swap him. A call-up starts in the last spot of his position." : "";
    const groups = [["Line 1", ["F1","F2","F3"]], ["Line 2", ["F4","F5","F6"]], ["Line 3", ["F7","F8","F9"]], ["Line 4", ["F10","F11","F12"]], ["Pair 1", ["D1","D2"]], ["Pair 2", ["D3","D4"]], ["Pair 3", ["D5","D6"]], ["Goalies", ["G1","G2"]]];
    $("crLineup").innerHTML = groups.map(([label, keys]) => '<div class="cr-line' + (keys.length === 2 ? " two" : "") + '"><b>' + label + '</b>' + keys.map(k => {
      const sw = now[k] ? byIn.get(now[k]) : null;
      return '<button type="button" class="cr-slot' + (sw ? " swapped" : "") + (cr.pickMode === "swap" && cr.slot === k ? " active" : "") + '" data-cr-swap="' + k + '">' + crSlotLabel(now[k], k) + (sw ? (sw.out ? '<em>In for ' + esc(crSwapName(sw.out, "")) + '</em>' : '<em>In an open place</em>') : "") + '</button>';
    }).join("") + '</div>').join("");
    $("crLineup").querySelectorAll("[data-cr-swap]").forEach(b => b.addEventListener("click", () => crOpenPicker(b.dataset.crSwap, "swap")));
    // Your swaps, each with the spot it plays in, so a swapped-in player can be moved
    const list = $("crSwapList");
    list.innerHTML = cr.swap.list.length ? '<h4>Your swaps</h4>' + cr.swap.list.map((s, n) => {
      const here = Object.keys(now).find(k => now[k] === s.in) || "", size = s.grp === "F" ? 12 : s.grp === "D" ? 6 : 0;
      return '<div class="cr-row"><div>' + esc(crSwapName(s.in, "?") + (s.out ? " in for " + crSwapName(s.out, "") : " in an open place")) + '</div>' + (size ? '<label class="cr-move">Spot <select data-cr-move="' + n + '">' + Array.from({ length: size }, (_, i) => s.grp + (i + 1)).map(k => '<option value="' + k + '"' + (k === here ? " selected" : "") + '>' + k + '</option>').join("") + '</select></label>' : '<span>' + esc(here) + '</span>') + '</div>';
    }).join("") : "";
    list.querySelectorAll("[data-cr-move]").forEach(sel => sel.addEventListener("change", () => { const s = cr.swap.list[Number(sel.dataset.crMove)]; if (s) { s.at = Number(sel.value.slice(1)) - 1; crRenderSwap(); } }));
    const opp = $("crSwapOpp"), keepO = opp.value, saved = crSaved();
    opp.innerHTML = '<optgroup label="NHL teams">' + cr.teams.filter(t => t !== team).map(t => '<option value="team:' + esc(t) + '">' + esc(t + (teamInfo(t).name ? " · " + teamInfo(t).name : "")) + '</option>').join("") + '</optgroup>' + (saved.length ? '<optgroup label="Your rosters">' + saved.map((x, i) => '<option value="custom:' + i + '">' + esc(x.name) + '</option>').join("") + '</optgroup>' : "");
    const vals = [...opp.options].map(o => o.value); opp.value = vals.includes(keepO) ? keepO : (vals[0] || "");
    const g = $("crSwapGoalie"), keepG = g.value;
    // Default: the model's usual choice (today's confirmed starter, or its mix until one is confirmed), as the daily game.
    g.innerHTML = '<option value="">Model\'s usual choice</option>' + ["G1", "G2"].map(k => { const p = cr.byId.get(now[k]); return p ? '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>' : ""; }).join("");
    if ([...g.options].some(o => o.value === keepG)) g.value = keepG;
    crRenderSwapIce();
    const n = cr.swap.list.length; $("crSwapRun").disabled = !!cr.current || !n; $("crSwapReset").disabled = !n;
  }
  function crRenderSwapIce() {
    const vsBuilt = String($("crSwapOpp").value).startsWith("custom:"), team = cr.swap.team, road = $("crSwapSide").value === "away";
    // Against a roster you built there is no home ice, so Home or Road changes nothing and the choice is greyed out.
    $("crSwapSide").disabled = vsBuilt;
    $("crSwapNeutral").textContent = CR_SWAP_NEUTRAL || vsBuilt ? (vsBuilt ? "No home ice against a roster you built, so it doesn't matter which side is which." : "No home ice in a game with swapped players, so it doesn't matter which side is which.") : road ? team + " plays on the road, as in a real road game." : team + " plays at home, as in a real home game.";
    $("crSwapNeutral").classList.remove("hidden");
  }
  function crOff(text) { cr.off = text; crSay("crOff", text, true); $("crRunBox").classList.add("hidden"); }
  function crSideOptions() {
    const saved = crSaved();
    return '<optgroup label="NHL teams">' + cr.teams.map(t => '<option value="team:' + esc(t) + '">' + esc(t + (teamInfo(t).name ? " · " + teamInfo(t).name : "")) + '</option>').join("") + '</optgroup>' +
      (saved.length ? '<optgroup label="Your rosters">' + saved.map((r, i) => '<option value="custom:' + i + '">' + esc(r.name) + '</option>').join("") + '</optgroup>' : "");
  }
  function crRenderPickers() {
    const away = $("crAway"), home = $("crHome"), keepA = away.value, keepH = home.value, opts = crSideOptions();
    away.innerHTML = opts; home.innerHTML = opts;
    const values = [...away.options].map(o => o.value);
    away.value = values.includes(keepA) ? keepA : (values[0] || "");
    home.value = values.includes(keepH) && keepH !== away.value ? keepH : (values.find(v => v !== away.value) || "");
    crRenderGoalies();
  }
  function crSide(value) {
    const [kind, key] = String(value || "").split(":");
    if (kind === "team") return { kind, team: key };
    const r = crSaved()[Number(key)]; return r ? { kind: "custom", roster: r } : null;
  }
  function crGoalieOptions(side) {
    if (!side) return "";
    if (side.kind === "team") return '<option value="">Model\'s pick</option>' + cr.players.filter(p => p.team === side.team && p.pos === "G").map(p => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join("");
    return ["G1", "G2"].map(k => { const p = cr.byId.get(side.roster.slots[k]); return p ? '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>' : ""; }).join("");
  }
  function crRenderGoalies() { $("crAwayGoalie").innerHTML = crGoalieOptions(crSide($("crAway").value)); $("crHomeGoalie").innerHTML = crGoalieOptions(crSide($("crHome").value)); crRenderNeutral(); }
  // A game with a custom roster has no home ice (Dylan's call), so the two sides get neutral names there.
  function crNeutral() { return [$("crAway").value, $("crHome").value].some(v => String(v).startsWith("custom:")); }
  function crRenderNeutral() {
    const n = crNeutral();
    $("crAwayLabel").textContent = n ? "Team 1" : "Away"; $("crHomeLabel").textContent = n ? "Team 2" : "Home";
    $("crAwayGoalieLabel").textContent = n ? "Team 1 goalie" : "Away goalie"; $("crHomeGoalieLabel").textContent = n ? "Team 2 goalie" : "Home goalie";
    $("crNeutral").classList.toggle("hidden", !n);
  }
  function crRequestSide(value, goalie) {
    const side = crSide(value); if (!side) return null;
    if (side.kind === "team") return { kind: "team", team: side.team, goalie: goalie || null };
    const ids = g => CR_SLOTS.filter(([x]) => x === g).map(([x, i]) => side.roster.slots[x + i]);
    return { kind: "custom", name: side.roster.name, forwards: ids("F"), defence: ids("D"), goalies: ids("G"), goalie: goalie || side.roster.slots.G1 };
  }
  // Builder: 12 forwards, 6 defencemen, 2 goalies from any team, every slot filled, no one twice.
  function crRenderSlots() {
    const box = $("crSlots"), d = cr.draft.slots;
    box.innerHTML = ["F", "D", "G"].map(g => '<h4>' + (g === "F" ? "Forwards" : g === "D" ? "Defencemen" : "Goalies") + '</h4>' + CR_SLOTS.filter(([x]) => x === g).map(([x, i]) => {
      const key = x + i, p = cr.byId.get(d[key]);
      return '<button type="button" class="cr-slot' + (p ? "" : " empty") + (cr.slot === key ? " active" : "") + '" data-cr-slot="' + key + '">' + (p ? esc(p.name) + '<span>' + esc(p.meta) + '</span>' : 'Pick a ' + CR_WORD[x] + '<span>' + key + '</span>') + '</button>';
    }).join("")).join("");
    box.querySelectorAll("[data-cr-slot]").forEach(b => b.addEventListener("click", () => crOpenPicker(b.dataset.crSlot)));
  }
  function crOpenPicker(key, mode = "build") {
    cr.slot = key; cr.pickMode = mode;
    const host = mode === "swap" ? $("crSwapPickerHost") : $("crSlots"), picker = $("crPicker");
    if (mode === "swap") host.append(picker); else host.after(picker);
    crRenderSlots(); if (cr.lineups.size) crRenderSwap();
    $("crPicker").classList.remove("hidden"); $("crPickerLabel").textContent = "Find a " + CR_WORD[key[0]] + " for " + key;
    $("crSearch").value = ""; crFilter(); $("crSearch").focus();
  }
  function crClosePicker() { cr.slot = ""; $("crPicker").classList.add("hidden"); crRenderSlots(); if (cr.lineups.size) crRenderSwap(); }
  function crFilter() {
    const key = cr.slot; if (!key) return;
    const taken = new Set(Object.entries(cr.pickMode === "swap" ? crSwapLineup() : cr.draft.slots).filter(([k, v]) => k !== key && v).map(([, v]) => v));
    const pool = cr.players.filter(p => CR_GROUP[key[0]].includes(p.pos) && (key[0] !== "G" || p.nhl) && !taken.has(p.id)); // goalies: NHL teams only
    const q = compareSearchValue($("crSearch").value), hits = q ? rankComparisonMatches(pool, q) : pool, list = hits.slice(0, 200);
    $("crPickerStatus").textContent = hits.length ? hits.length.toLocaleString() + (q ? " matching" : " to choose from") + (hits.length > list.length ? ", first 200 shown. Keep typing to narrow it." : ".") : "No " + CR_WORD[key[0]] + " matches that name.";
    const box = $("crMatches"); box.replaceChildren();
    for (const p of list) {
      const b = document.createElement("button"), who = document.createElement("strong"), meta = document.createElement("span");
      b.type = "button"; b.className = "compare-pick"; who.textContent = p.name; meta.textContent = p.meta; b.append(who, meta);
      b.addEventListener("click", () => {
        if (cr.pickMode === "swap") {
          const now = crSwapLineup(), cur = now[key], at = cr.swap.list.findIndex(s => s.in === cur);
          if (at >= 0) { if (cr.swap.list[at].out === p.id) cr.swap.list.splice(at, 1); else cr.swap.list[at] = { ...cr.swap.list[at], in: p.id, at: null }; }
          else if (cur !== p.id) cr.swap.list.push({ grp: key[0], out: cur || null, outIdx: Number(key.slice(1)) - 1, in: p.id, at: null });
          return crClosePicker();
        }
        cr.draft.slots[key] = p.id; const next = CR_SLOTS.map(([x, i]) => x + i).find(k => !cr.draft.slots[k]); if (next) crOpenPicker(next); else crClosePicker(); });
      box.append(b);
    }
  }
  function crSaveDraft() {
    const name = $("crName").value.trim().replace(/[<>"&\\]/g, "");
    if (!name) return crSay("crBuilderMsg", "Give the roster a name first.", true);
    if (cr.teams.includes(name.toUpperCase())) return crSay("crBuilderMsg", "That name is an NHL team code. Pick another.", true);
    const missing = CR_SLOTS.filter(([x, i]) => !cr.byId.get(cr.draft.slots[x + i])).length;
    if (missing) return crSay("crBuilderMsg", "Fill every spot first: " + missing + " left.", true);
    const list = crSaved(), clash = list.findIndex(r => r.name.toLowerCase() === name.toLowerCase());
    if (clash >= 0 && list[clash].name !== cr.editing) return crSay("crBuilderMsg", "You already have a roster with that name.", true);
    const at = cr.editing ? list.findIndex(r => r.name === cr.editing) : -1, entry = { name, slots: { ...cr.draft.slots } };
    if (at >= 0) list[at] = entry; else { if (list.length >= 20) return crSay("crBuilderMsg", "You can keep up to 20 rosters. Delete one first.", true); list.push(entry); }
    crSaveAll(list); cr.editing = ""; cr.draft = { name: "", slots: {} }; $("crName").value = ""; crClosePicker();
    crSay("crBuilderMsg", name + " is saved on this device and is now in both team lists.");
    crRenderPickers(); crRenderSaved();
  }
  function crRenderSaved() {
    const list = crSaved(), box = $("crSaved");
    box.innerHTML = list.length ? '<div class="cr-list"><h4>Your rosters</h4>' + list.map((r, i) => '<div class="cr-row"><div>' + esc(r.name) + ' <span>' + (CR_SLOTS.every(([x, n]) => cr.byId.has(r.slots[x + n])) ? "ready" : "a player left the league list: edit it") + '</span></div><div><button type="button" class="secondary" data-cr-edit="' + i + '">Edit</button> <button type="button" class="secondary" data-cr-del="' + i + '">Delete</button></div></div>').join("") + '</div>' : "";
    box.querySelectorAll("[data-cr-edit]").forEach(b => b.addEventListener("click", () => { const r = crSaved()[Number(b.dataset.crEdit)]; if (!r) return; cr.editing = r.name; cr.draft = { name: r.name, slots: { ...r.slots } }; $("crName").value = r.name; $("crBuilder").open = true; crRenderSlots(); crSay("crBuilderMsg", "Editing " + r.name + ". Save to keep the changes."); }));
    box.querySelectorAll("[data-cr-del]").forEach(b => b.addEventListener("click", () => { const l = crSaved(); l.splice(Number(b.dataset.crDel), 1); crSaveAll(l); crRenderPickers(); crRenderSaved(); }));
  }
  // Runs: ask, then watch the row until it is done or failed. Leaving the page is fine: the run carries on,
  // and coming back shows it (the id is kept on this device, and the last runs are listed).
  async function crRun() {
    const client = dashboardSupabaseClient(); if (!client?.functions) return crSay("crStatus", "Sign in to your dashboard account first.", true);
    const away = crRequestSide($("crAway").value, $("crAwayGoalie").value), home = crRequestSide($("crHome").value, $("crHomeGoalie").value);
    if (!away || !home) return crSay("crStatus", crNeutral() ? "Pick both teams." : "Pick an away and a home side.", true);
    if (away.kind === "team" && home.kind === "team" && away.team === home.team) return crSay("crStatus", "Pick two different teams.", true);
    if ([away, home].some(s => s.kind === "custom" && [...s.forwards, ...s.defence, ...s.goalies].some(id => !cr.byId.has(id)))) return crSay("crStatus", "A saved roster has a player who is no longer listed. Edit it first.", true);
    await crStart(client, { home, away });
  }
  // A run with a swapped team reports under the swap panel; any other run under the built-roster panel.
  function crOut(request) { const swap = ["home", "away"].some(k => request?.[k]?.kind === "swap"); return swap ? { status: "crSwapStatus", result: "crSwapResult", run: "crSwapRun" } : { status: "crStatus", result: "crResult", run: "crRun" }; }
  async function crSwapRun() {
    const client = dashboardSupabaseClient(); if (!client?.functions) return crSay("crSwapStatus", "Sign in to your dashboard account first.", true);
    const swaps = cr.swap.list.map(s => ({ out: s.out, in: s.in })), g = crSwapGroups();
    if (!swaps.length) return crSay("crSwapStatus", "Swap at least one player first.", true);
    const opp = crRequestSide($("crSwapOpp").value, null); if (!opp) return crSay("crSwapStatus", "Pick who they play.", true);
    // Home or Road: the swapped team takes the side picked; before and after both play on it.
    const mine = { kind: "swap", team: cr.swap.team, forwards: g.F, defence: g.D, goalies: g.G, swaps, goalie: $("crSwapGoalie").value || null };
    const request = $("crSwapSide").value === "away" && !String($("crSwapOpp").value).startsWith("custom:") ? { home: opp, away: mine } : { home: mine, away: opp };
    await crStart(client, request);
  }
  async function crStart(client, request) {
    const o = crOut(request);
    $(o.run).disabled = true; crSay(o.status, "Starting the run…"); $(o.result).replaceChildren();
    let id = "";
    try {
      const { data, error } = await client.functions.invoke("nhl-custom-sim", { body: { request } });
      if (error) { let msg = "The run could not be started."; try { const b = await error.context?.json?.(); if (b?.message) msg = b.message; } catch (_) {} throw new Error(msg); }
      id = String(data?.id || ""); if (!id) throw new Error("The run could not be started.");
    } catch (error) { $(o.run).disabled = false; return crSay(o.status, String(error.message || error), true); }
    try { localStorage.setItem(CR_PENDING, JSON.stringify({ id, at: Date.now() })); } catch (_) {}
    crWatch(id, Date.now(), request);
  }
  function crWatch(id, startedAt, request) {
    const o = crOut(request);
    clearTimeout(cr.pollTimer); clearInterval(cr.tickTimer); cr.current = id; $(o.run).disabled = true;
    const tick = () => { const s = Math.max(0, Math.round((Date.now() - startedAt) / 1000)); crSay(o.status, "Simulating with your real model… " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " so far. It usually takes about 3 minutes. You can leave this page: the result will be here when you come back."); };
    tick(); cr.tickTimer = setInterval(tick, 1000);
    const poll = async () => {
      if (cr.current !== id) return;
      const client = dashboardSupabaseClient();
      try {
        const { data, error } = await client.from("nhl_custom_sims").select("id,status,request,result,error,created_at").eq("id", id).maybeSingle();
        if (error) throw error;
        if (data?.status === "done" || data?.status === "failed") return crFinish(data);
      } catch (_) { /* keep watching; a dropped connection on a phone is normal */ }
      if (Date.now() - startedAt > CR_GIVE_UP_MS) return crFinish({ id, status: "failed", request, error: "No answer after 15 minutes. Try again." });
      cr.pollTimer = setTimeout(poll, CR_POLL_MS);
    };
    cr.pollTimer = setTimeout(poll, 1500);
  }
  // The model labels a custom side HOM or AWY (a code no NHL team uses) and sends its roster name as homeName or
  // awayName. Put the name back everywhere the code appears, so the card reads "Bandits" and the outcome still parses.
  function crRelabel(result) {
    let r = JSON.parse(JSON.stringify(result));
    for (const [code, key, nameKey] of [["HOM", "homeABV", "homeName"], ["AWY", "awayABV", "awayName"]]) {
      const name = typeof r[nameKey] === "string" ? r[nameKey].replace(/[<>"&\\]/g, "").trim().slice(0, 30) : "";
      if (r[key] !== code || !name) continue;
      const swap = v => typeof v === "string" ? v.replace(new RegExp("\\b" + code + "\\b", "g"), () => name) : v;
      r[key] = name; r.outcome = swap(r.outcome);
      for (const k of ["homeScorers", "awayScorers"]) r[k] = Array.isArray(r[k]) ? r[k].map(swap) : swap(r[k]);
    }
    return r;
  }
  // One result card. neutral: a custom side, or a swapped team while swaps have no home ice (the request says).
  function crCard(result, request, label) {
    const neutral = ["home", "away"].some(k => request?.[k]?.kind === "custom" || (request?.[k]?.kind === "swap" && request[k].home_ice !== true)) || ["homeName", "awayName"].some(k => k in result);
    let card = simCard(normalizeGame(crRelabel(result), ""));
    if (neutral) card = card.replace(/<em class="home-tag">Home<\/em>/g, "").replace(/aria-label="([^"]*?) at ([^"]*?), simulated"/, 'aria-label="$1 vs $2, simulated, neutral ice"');
    return card.replace("Published rosters", label + (neutral ? " · neutral ice" : "")).replace(/<p class="sim-meta">[\s\S]*?<\/p>/, '<p class="sim-meta">Run by your real model on today\'s data for this lineup. No betting picks are tracked here.</p>');
  }
  function crNotes(result, request) {
    // lopsided comes from the model run (its own test, kept private); a missing field means false.
    let html = result.lopsided === true ? '<p class="sim-age stale cr-lopsided-note" role="note">This matchup is more lopsided than any real game the model has learned from, so treat the win % as a rough guess.</p>' : "";
    const pros = crProspectCount(request);
    if (pros) html += '<p class="sim-age stale cr-prospect-note" role="note">Prospects are rated as if they made their NHL debut in this game.' + (pros >= 9 ? " This team is far from anything the model was tested on." : "") + '</p>';
    return html;
  }
  // The swapped team's win chance before and after, read off the two results the model returned (no math of its own).
  function crDelta(before, after, team) {
    const chance = g => g.home === team ? g.outcome.homeWinPct : g.away === team ? g.outcome.awayWinPct : null;
    const pb = chance(normalizeGame(crRelabel(before), "")), pa = chance(normalizeGame(crRelabel(after), ""));
    if (!Number.isFinite(pb) || !Number.isFinite(pa)) return "";
    const d = Math.round(pa * 100) - Math.round(pb * 100);
    return '<p class="cr-delta">' + esc(team) + ' win chance: ' + pct(pb) + ' before, ' + pct(pa) + ' after (' + (d > 0 ? "up " + d : d < 0 ? "down " + (-d) : "no change in") + ' point' + (Math.abs(d) === 1 ? "" : "s") + ').</p>';
  }
  function crSwapList(side) {
    return (side?.swaps || []).map(x => { const i = cr.byId.get(String(x.in)), o = x.out ? cr.byId.get(String(x.out)) : null; return esc((x.slot ? x.slot + ": " : "") + (i ? i.name : x.in) + (x.out ? " in for " + (o ? o.name : x.out) : " in an open place")); }).join("; ");
  }
  function crFinish(row) {
    const o = crOut(row.request);
    clearTimeout(cr.pollTimer); clearInterval(cr.tickTimer); cr.current = null; $("crRun").disabled = false; if (cr.lineups.size) crRenderSwap();
    try { localStorage.removeItem(CR_PENDING); } catch (_) {}
    if (row.status === "done" && row.result && typeof row.result === "object") {
      crSay(o.status, "Done: simulated by your real model.");
      const swapSide = ["home", "away"].map(k => row.request?.[k]).find(x => x?.kind === "swap");
      if (swapSide && row.result.before && typeof row.result.before === "object") {
        $(o.result).innerHTML = crDelta(row.result.before, row.result, swapSide.team) + '<p class="panel-note">Swaps: ' + crSwapList(swapSide) + '.</p><div class="cr-pair">' +
          crCard(row.result.before, row.request, "Before: as dressed") + crCard(row.result, row.request, "After: with your swaps") + '</div>';
        if ((swapSide.swaps || []).some(x => x.out == null)) $(o.result).insertAdjacentHTML("beforeend", '<p class="sim-age stale cr-short-note" role="note">Before is your model\'s daily game, which plays a man short here.</p>');
      } else $(o.result).innerHTML = crCard(row.result, row.request, swapSide ? "With your swaps" : "Your lineup");
      $(o.result).insertAdjacentHTML("beforeend", crNotes(row.result, row.request));
      setupPlayerPredictionToggles();
    } else crSay(o.status, "The run didn't finish: " + String(row.error || "unknown error") + " Tap Simulate to try again.", true);
    crLoadRecent();
  }
  // Prospects in a run's lineup: from the list, or by an id without an NHL number if the list has changed since.
  function crProspectCount(request) {
    let n = 0;
    for (const k of ["home", "away"]) {
      const s = request?.[k]; if (!s || (s.kind !== "custom" && s.kind !== "swap")) continue;
      // a swapped team's own lineup is NHL players; only the players swapped in can be prospects
      for (const id of s.kind === "swap" ? (s.swaps || []).map(x => x.in) : [...(s.forwards || []), ...(s.defence || []), ...(s.goalies || [])]) { const p = cr.byId.get(String(id)); if (p ? p.prospect : String(id).includes(":")) n++; }
    }
    return n;
  }
  function crSideLabel(s) { return !s ? "?" : s.kind === "team" ? s.team : s.kind === "swap" ? s.team + " with swaps" : s.name; }
  async function crLoadRecent() {
    const client = dashboardSupabaseClient(); if (!client?.from) return;
    try {
      const { data, error } = await client.from("nhl_custom_sims").select("id,status,request,result,error,created_at").order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      const rows = data || [], box = $("crRecent");
      box.innerHTML = rows.length ? '<div class="cr-list"><h4>Your last runs</h4>' + rows.map(r => '<div class="cr-row"><div>' + esc(crSideLabel(r.request?.away) + ([r.request?.away, r.request?.home].some(x => x?.kind === "custom" || (x?.kind === "swap" && x.home_ice !== true)) ? " vs " : " at ") + crSideLabel(r.request?.home)) + ' <span>' + esc(simDate(r.created_at)) + ' · ' + esc(r.status === "done" ? "done" : r.status === "failed" ? "didn't finish" : "running") + '</span></div>' + (r.status === "done" ? '<button type="button" class="secondary" data-cr-show="' + esc(r.id) + '">Show</button>' : "") + '</div>').join("") + '</div>' : "";
      box.querySelectorAll("[data-cr-show]").forEach(b => b.addEventListener("click", () => { const r = rows.find(x => x.id === b.dataset.crShow); if (r) crFinish(r); }));
      const open = rows.find(r => r.status === "queued" || r.status === "running");
      if (open && !cr.current) crWatch(open.id, new Date(open.created_at).getTime(), open.request);
    } catch (_) { /* the list is a convenience */ }
  }
  function setupRosterSimulation() {
    $("simAway").addEventListener("change", runSimulation);
    $("simHome").addEventListener("change", runSimulation);
    $("simSwap").addEventListener("click", () => { const a = $("simAway"), h = $("simHome"), v = a.value; a.value = h.value; h.value = v; runSimulation(); });
    $("crAway").addEventListener("change", crRenderGoalies); $("crHome").addEventListener("change", crRenderGoalies);
    $("crRun").addEventListener("click", crRun); $("crSave").addEventListener("click", crSaveDraft);
    $("crClear").addEventListener("click", () => { cr.editing = ""; cr.draft = { name: "", slots: {} }; $("crName").value = ""; crClosePicker(); crSay("crBuilderMsg", ""); });
    $("crSearch").addEventListener("input", () => { clearTimeout(cr.searchTimer); cr.searchTimer = setTimeout(crFilter, 90); });
    $("crPickerClose").addEventListener("click", crClosePicker);
    $("crSwapTeam").addEventListener("change", () => { cr.swap = { team: $("crSwapTeam").value, list: [] }; $("crSwapResult").replaceChildren(); crSay("crSwapStatus", ""); if (cr.pickMode === "swap") crClosePicker(); else crRenderSwap(); });
    $("crSwapRun").addEventListener("click", crSwapRun);
    $("crSwapOpp").addEventListener("change", crRenderSwapIce);
    $("crSwapSide").addEventListener("change", crRenderSwapIce);
    $("crSwapReset").addEventListener("click", () => { cr.swap.list = []; if (cr.pickMode === "swap") crClosePicker(); else crRenderSwap(); });
  }

  // "no-cache" = always revalidate (ETag / If-Modified-Since) but reuse the body on a 304. The old
  // "?t=" + "no-store" combination re-downloaded the full 3.7 MB All Results.json on every load and Refresh.
  async function fetchJson(url) { const response=await fetch(url,{cache:"no-cache"}); if(!response.ok) throw new Error(response.status+" "+response.statusText); return response.json(); }
  // The dashboard service worker is cache-first for every GET under /Projects/Dashboard/, including replay JSON.
  // fetch({cache:"no-cache"}) does not bypass it, so a phone that opened the app before 0.6.4 can still be served
  // an index.json with no pointCuts (and season files with no pointBins). A versioned query string is a new cache key.
  const dataUrl = url => url + (url.includes("?") ? "&" : "?") + "v=" + VERSION;

  // Named breaks in the NHL schedule (data/blackouts.json). Without the file every message stays as it was.
  let blackoutDays=[],blackoutsLoad=null;
  function loadBlackouts(force){
    if(!blackoutsLoad||force)blackoutsLoad=fetchJson(dataUrl("./data/blackouts.json")).then(d=>{blackoutDays=Array.isArray(d?.blackouts)?d.blackouts:[];}).catch(()=>{});
    return blackoutsLoad;
  }
  // The break that covers every day from..to, or null. "Regular Season Over" has no end in sight, so it claims neither "no games" nor a return date.
  function blackoutFor(from,to=from){
    const b=blackoutDays.find(x=>x.start<=from&&from<=to&&to<=x.end);
    if(!b)return null;
    const end=new Date(b.end+"T12:00:00Z"),open=end-new Date(b.start+"T12:00:00Z")>60*864e5;
    end.setUTCDate(end.getUTCDate()+1);
    return {name:b.name,open,back:open?null:end.toISOString().slice(0,10)};
  }
  async function loadData() {
    $("refreshBtn").disabled=true; setStatus("Loading NHL prediction data…","");
    const [historyResult,todayResult]=await Promise.allSettled([fetchJson(HISTORY_URL),fetchJson(TODAY_URL),loadBlackouts(true)]);
    if(historyResult.status==="fulfilled"&&Array.isArray(historyResult.value)){state.history=historyResult.value;state.games=state.history.flatMap(day=>Array.isArray(day?.games)?day.games.map(g=>normalizeGame(g,day.date||"")):[]);state.games.sort((a,b)=>(b.date||"").localeCompare(a.date||"")||String(b.startingTime||"").localeCompare(String(a.startingTime||"")));}else{state.history=[];state.games=[];}
    state.today=todayResult.status==="fulfilled"&&Array.isArray(todayResult.value)?todayResult.value.map(g=>normalizeGame(g,"")):[];
    state.loadedAt=new Date();state.shown=100;populateTeamFilter();populateSeasonSelectors();await loadOfficialFinals();await loadAccountPickHistory();
    resetOverviewReplay();
    renderAll();
    const off=isStaleToday()?blackoutFor(easternDateKey()):null;
    if(state.today.length&&off)setStatus(off.name+(off.open?".":": no NHL games today.")+" Showing the predictions from "+formatDate(todayDataDate())+".","good");else if(state.today.length&&isStaleToday())setStatus("Game Results.json is from "+formatDate(todayDataDate())+", not today. Showing the last available predictions.","warn");else if(state.games.length&&state.today.length)setStatus("Historical and current-day NHL data loaded.","good");else if(state.games.length||state.today.length)setStatus("Part of the NHL data loaded. One source is currently unavailable.","warn");else setStatus("NHL data could not be loaded. Check the JSON outputs and try again.","bad");
    $("refreshBtn").disabled=false;
  }
  function setStatus(message,type){const el=$("dataStatus");el.className="status"+(type?" "+type:"");el.querySelector("span:last-child").textContent=message;}
  function metric(label,value,sub=""){return '<article class="metric"><span class="metric-label">'+esc(label)+'</span><strong class="metric-value">'+esc(value)+'</strong><span class="metric-sub">'+esc(sub)+'</span></article>';}
  function seasonKeyFromDate(dateText) {
    const m=String(dateText||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(!m) return "";
    const year=Number(m[1]),month=Number(m[2]);
    const start=month>=7?year:year-1;
    return start+"-"+String((start+1)%100).padStart(2,"0");
  }
  function currentSeasonKey() {
    const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit"}).formatToParts(new Date());
    const year=Number(parts.find(p=>p.type==="year")?.value||0),month=Number(parts.find(p=>p.type==="month")?.value||0);
    const start=month>=7?year:year-1;
    return start+"-"+String((start+1)%100).padStart(2,"0");
  }
  function availableSeasons() {
    return [...new Set(state.games.map(g=>seasonKeyFromDate(g.date)).filter(Boolean))].sort().reverse();
  }
  function seasonFilteredGames() {
    if(!state.selectedSeason) return state.games;
    return state.games.filter(g=>seasonKeyFromDate(g.date)===state.selectedSeason);
  }
  function populateSeasonSelectors() {
    const seasons=availableSeasons(),current=currentSeasonKey();
    if(!state.selectedSeason) state.selectedSeason=seasons.includes(current)?current:(seasons[0]||"");
    const options='<option value="">Everything</option>'+seasons.map(s=>'<option value="'+esc(s)+'">'+esc(s.replace("-", "–"))+'</option>').join("");
    ["gamesSeason"].forEach(id=>{
      const el=$(id); if(!el) return;
      el.innerHTML=options;
      el.value=state.selectedSeason;
    });
  }
  function setSelectedSeason(value) {
    state.selectedSeason=value||"";
    ["gamesSeason"].forEach(id=>{const el=$(id);if(el)el.value=state.selectedSeason;});
    applyGameFilters();
  }

  function pickGame(pick) {
    return state.games.find(g=>g.date===pick.date && (g.away+" @ "+g.home)===pick.matchup)||null;
  }
  function bettingLinePlayerName(line) {
    return String(line||"").split(":")[0].trim();
  }
  function scorePersonalPick(pick) {
    const game=pickGame(pick);
    if(!game) return null;
    let index=-1;
    if(pick.type==="Moneyline") index=0;
    else if(pick.type==="Player Point") index=game.bets.findIndex((line,i)=>i>0&&bettingLinePlayerName(line)===pick.target);
    if(index<0) return null;
    const result=game.correctBettingResults[index];
    return Number.isFinite(result)?(result===1?1:0):null;
  }
  function allPersonalPickRecords() {
    return state.pickHistory.map(p=>({...p,correct:scorePersonalPick(p)})).sort((a,b)=>b.date.localeCompare(a.date));
  }
  function personalPickRecords() {
    return state.pickHistory.filter(p=>!state.selectedSeason||seasonKeyFromDate(p.date)===state.selectedSeason).map(p=>({...p,correct:scorePersonalPick(p)})).sort((a,b)=>b.date.localeCompare(a.date));
  }
  function personalAggregate(records) {
    const scored=records.filter(r=>Number.isFinite(r.correct));
    const correct=sum(scored.map(r=>r.correct));
    return {correct,total:scored.length,accuracy:scored.length?correct/scored.length:null,picks:records.length};
  }
  function personalInLastDays(days,records) {
    const dates=records.map(r=>r.date).filter(Boolean).sort();
    if(!dates.length) return [];
    const end=new Date(dates.at(-1)+"T12:00:00"),start=new Date(end);start.setDate(start.getDate()-(days-1));
    return records.filter(r=>{const d=new Date(r.date+"T12:00:00");return d>=start&&d<=end;});
  }
  function personalDailySeries(records) {
    const map=new Map();
    records.forEach(r=>{
      if(!Number.isFinite(r.correct)||!r.date)return;
      const row=map.get(r.date)||{date:r.date,correct:0,total:0};
      row.correct+=r.correct;row.total+=1;map.set(r.date,row);
    });
    return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({...r,accuracy:r.total?r.correct/r.total:null}));
  }
  function personalWindowRows(records) {
    if(!records.length)return'<div class="empty">No selected picks are stored for this season.</div>';
    return '<div class="table-wrap"><table class="data-table" style="min-width:0"><thead><tr><th>Window</th><th>Accuracy</th><th>Picks</th></tr></thead><tbody>'+[7,14,30,60].map(days=>{const a=personalAggregate(personalInLastDays(days,records));return '<tr><td>Last '+days+' days</td><td><strong>'+pct(a.accuracy)+'</strong></td><td>'+a.correct+' / '+a.total+'</td></tr>';}).join("")+'</tbody></table></div>';
  }
  function personalPickTable(records) {
    if(!records.length)return'<div class="empty">No model picks selected for this season yet.</div>';
    return '<div class="table-wrap"><table class="data-table" style="min-width:620px"><thead><tr><th>Date</th><th>Matchup</th><th>Pick</th><th>Result</th></tr></thead><tbody>'+records.slice(0,50).map(r=>'<tr><td class="nowrap">'+esc(formatDate(r.date))+'</td><td>'+esc(r.matchup)+'</td><td><strong>'+esc(r.label)+'</strong></td><td>'+(!Number.isFinite(r.correct)?'Pending':r.correct===1?'Correct':'Incorrect')+'</td></tr>').join("")+'</tbody></table></div>';
  }

  function renderOverallBettingMetricCards(targetId,games=state.games) {
    const accuracy=bettingAccuracyBreakdown(games);
    $(targetId).innerHTML=
      metric("Moneyline Accuracy",pct(accuracy.moneyline.accuracy),accuracy.moneyline.total?accuracy.moneyline.correct+" of "+accuracy.moneyline.total+" moneylines":"No scored moneylines")+
      metric("Player Pick Accuracy",pct(accuracy.player.accuracy),accuracy.player.total?accuracy.player.correct+" of "+accuracy.player.total+" player picks":"No scored player picks")+
      metric("Overall Accuracy",pct(accuracy.overall.accuracy),accuracy.overall.total?accuracy.overall.correct+" of "+accuracy.overall.total+" model picks":"No scored model picks");
  }
  function renderPersonalPickMetricCards(targetId) {
    const records=allPersonalPickRecords(),all=personalAggregate(records);
    const scored=records.filter(r=>Number.isFinite(r.correct)).length;
    $(targetId).innerHTML=
      metric("Overall Accuracy",pct(all.accuracy),all.total?all.correct+" of "+all.total+" scored picks":"No scored picks")+
      metric("Picks",all.picks.toLocaleString(),"Model picks you selected")+
      metric("Scored Picks",scored.toLocaleString(),(all.picks-scored)+" pending");
  }


  function aggregateLineAccuracy(games){const correct=sum(games.map(g=>g.correct)),total=sum(games.map(g=>g.total));return{correct,total,accuracy:total>0?correct/total:null};}
  function latestDatasetDate(games=state.games){return games.map(g=>g.date).filter(Boolean).sort().at(-1)||null;}
  function gamesInLastDays(days,games=state.games){const latest=latestDatasetDate(games);if(!latest)return[];const end=new Date(latest+"T12:00:00"),start=new Date(end);start.setDate(start.getDate()-(days-1));return games.filter(g=>{const d=new Date(g.date+"T12:00:00");return d>=start&&d<=end;});}
  // ---- Overview: current-model walk-forward replay only; season and month pickers remain ----
  // ---- +1 point picks (0.6.4): the user enters a target accuracy; the cut-off is inverted from the all-seasons replay ----
  // Default 77.6% is the historical accuracy at the 68% cut (the 0.6.3 knee of accuracy vs volume), rounded to one decimal.
  // Inversion: the lowest cut-off at or above the 60% floor with at least 50 historical picks whose accuracy meets the target.
  // That maps 77.6% back to 68.0%. A 50-pick floor keeps a 2-pick 100% blip at the top of the curve from counting as reachable.
  const TARGET_DEFAULT = 77.6, CUT_FLOOR = 60, MIN_PICKS = 50;
  const TARGET_STORAGE_KEY = "nhlAnalytics.plusOnePointTargetAccuracy", OLD_CUT_STORAGE_KEY = "nhlAnalytics.plusOnePointCutoff";
  const pickLabel = v => String(Math.round(v * 10) / 10) + "%";
  const accClean = v => { if (v == null || (typeof v === "string" && !String(v).trim())) return null; const n = typeof v === "string" ? Number(String(v).trim()) : v; return typeof n === "number" && Number.isFinite(n) ? Math.round(n * 10) / 10 : null; };
  function savedTargetAcc() {
    try {
      const raw = localStorage.getItem(TARGET_STORAGE_KEY);
      if (raw !== null) return accClean(raw);
      localStorage.removeItem(OLD_CUT_STORAGE_KEY); // 0.6.3 stored a raw cut-off; ignore it rather than treat it as a target
      return null;
    } catch { return null; }
  }
  const accPct = v => Math.round(v * 1000) / 10; // 0.77607 → 77.6, 0.91666 → 91.7
  const REPLAY_BASE = "./data/replay/", RESULTS_BASE = "./data/results/";
  const OV = { targetAcc: savedTargetAcc() ?? TARGET_DEFAULT, pickCut: 68, last: null, cutTable: null, schedule: null, seasonBins: null, season: currentSeasonKey(), month: "", index: null, files: new Map(), replayEpoch: 0, official: null, officialFiles: new Map(), seq: 0, dailyResults: [], pkShown: 14, pkSort: "new" };
  const ML_BUCKETS = [[0.5,0.525,"50–52.5% (toss-up)"],[0.525,0.55,"52.5–55%"],[0.55,0.6,"55–60%"],[0.6,0.65,"60–65%"],[0.65,0.7,"65–70%"],[0.7,1.0001,"70%+"]];
  const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const monthLabel = ym => { const [y,m] = String(ym).split("-"); return MONTH_NAMES[Number(m)-1] + " " + y; };
  const seasonFileKey = key => { const m = String(key).match(/^(\d{4})-\d{2}$/); return m ? m[1] + String(Number(m[1]) + 1) : ""; };
  const shiftDate = (dateText, days) => { const d = new Date(dateText + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  function resetOverviewReplay() {
    OV.replayEpoch++;
    OV.index = null;
    OV.files = new Map();
    OV.cutTable = null;
    OV.seasonBins = null;
  }
  async function replayIndex() {
    if (OV.index) return OV.index;
    const epoch = OV.replayEpoch;
    const index = await fetchJson(dataUrl(REPLAY_BASE + "index.json"));
    if (epoch === OV.replayEpoch) OV.index = index;
    return index;
  }
  function replaySeason(key) {
    const f = seasonFileKey(key);
    const files = OV.files;
    if (!files.has(f)) files.set(f, fetchJson(dataUrl(REPLAY_BASE + "season-" + f + ".json")).catch(e => { files.delete(f); throw e; }));
    return files.get(f);
  }
  const replaySeasonKeys = () => (OV.index?.seasons || []).map(s => s.label).sort().reverse();
  const ovSeasonKeys = () => replaySeasonKeys();
  // One row per game: {date, home, away, pHome, pickHome, y (1 home won, 0 away won, null unknown), ot}
  const REPLAY_DAY = 864e5;
  async function officialIndex() { if (!OV.official) OV.official = fetchJson(dataUrl(RESULTS_BASE + "index.json")).catch(e => { OV.official = null; throw e; }); return OV.official; }
  function officialSeason(key) {
    const f = seasonFileKey(key);
    if (!OV.officialFiles.has(f)) OV.officialFiles.set(f, fetchJson(dataUrl(RESULTS_BASE + "season-" + f + ".json")).catch(e => { OV.officialFiles.delete(f); throw e; }));
    return OV.officialFiles.get(f);
  }
  // Replay rows: [date, home, away, pHome x10000, homeWon, overtimeOrShootout, homeGoals, awayGoals]; every replay game is regular season.
  function replayGames(files) {
    return files.flatMap(f => {
      const picks = new Map();
      (f.playerPicks || []).forEach(r => { const k = r[0] + "|" + r[1]; if (!picks.has(k)) picks.set(k, []); picks.get(k).push({ name: r[2], team: r[1], chance: r[3] / 1000, hit: r[4] === 1 }); });
      return (f.games || []).map(r => {
        const pp = [...(picks.get(r[0] + "|" + r[1]) || []), ...(picks.get(r[0] + "|" + r[2]) || [])];
        const fin = noTieFinal(r[6], r[7], r[4] === 1, r[8] || (r[5] === 2 ? "SO" : r[5] ? "OT" : "REG"));
        return { date: r[0], home: r[1], away: r[2], pHome: r[3] / 10000, pickHome: r[3] >= 5000, y: r[4], ot: fin.ot, homeGoals: fin.homeGoals, awayGoals: fin.awayGoals, lastPeriod: fin.lastPeriod, kind: "regular", tag: "", pp: pp.length ? { perPlayer: pp } : null };
      });
    });
  }
  function dayDiff(a, b) { return Math.abs((new Date(a + "T12:00:00Z") - new Date(b + "T12:00:00Z")) / REPLAY_DAY); }
  function pairLookup(files, keyOf) {
    const map = new Map();
    files.forEach(f => (f.games || []).forEach(r => { const k = keyOf(r); if (!map.has(k)) map.set(k, []); map.get(k).push(r); }));
    return (date, home, away) => { const c = map.get(home + "|" + away); if (!c) return null; let best = null, bd = 9; c.forEach(r => { const d = dayDiff(r[0], date); if (d < bd) { bd = d; best = r; } }); return bd <= 1 ? best : null; };
  }
  const officialLookup = files => pairLookup(files, r => r[2] + "|" + r[1]);   // official rows are [date, away, home, ...]
  function attachOfficialFinals(lookup) {
    if (!lookup) return;
    state.games.forEach(g => {
      const r = lookup(g.date, g.home, g.away);
      if (!r || r[6] === 1 || r[3] == null || r[4] == null) return;
      const fin = noTieFinal(r[4], r[3], r[4] > r[3] ? true : r[4] < r[3] ? false : null, r[5] || "REG");
      g.final = { homeGoals: fin.homeGoals, awayGoals: fin.awayGoals, lastPeriod: fin.lastPeriod };
    });
  }
  async function loadOfficialFinals() {
    try {
      const idx = await officialIndex();
      const needed = [...new Set(state.games.map(g => seasonKeyFromDate(g.date)))].filter(k => (idx.seasons || []).some(x => x.label === k));
      attachOfficialFinals(officialLookup(await Promise.all(needed.map(officialSeason))));
    } catch (e) { /* official finals are optional for Games history */ }
  }
  function moneylineStats(rows) {
    const regular = rows.filter(r => r.kind === "regular");
    const withP = regular.filter(r => (r.y === 0 || r.y === 1) && Number.isFinite(r.pHome) && r.pickHome !== null);
    const eps = 1e-6;
    const out = { games: regular.length, other: rows.length - regular.length, scored: withP.length, unscored: regular.length - withP.length, correct: 0, brier: null, logLoss: null, homePicks: 0, toss: { n: 0, correct: 0 }, buckets: ML_BUCKETS.map(([lo, hi, label]) => ({ lo, hi, label, n: 0, conf: 0, hits: 0 })) };
    if (!withP.length) return out;
    let sq = 0, ll = 0;
    withP.forEach(r => {
      const hit = (r.y === 1) === r.pickHome ? 1 : 0, conf = r.pickHome ? r.pHome : 1 - r.pHome;
      out.correct += hit; out.homePicks += r.pickHome ? 1 : 0;
      sq += (r.pHome - r.y) ** 2; ll += -(r.y === 1 ? Math.log(Math.max(r.pHome, eps)) : Math.log(Math.max(1 - r.pHome, eps)));
      if (Math.max(r.pHome, 1 - r.pHome) < TOSS_UP_WIN_PCT) { out.toss.n++; out.toss.correct += hit; }
      const b = out.buckets.find(b => conf >= b.lo - 1e-9 && conf < b.hi); if (b) { b.n++; b.conf += conf; b.hits += hit; }
    });
    out.accuracy = out.correct / withP.length; out.brier = sq / withP.length; out.logLoss = ll / withP.length; out.homePickShare = out.homePicks / withP.length;
    return out;
  }
  // Each entry is [day, v, bins, floor]: v is the day's point stats, bins the flat [chance x1000, games, hits] triples at or above floor.
  // Picks and hits are re-cut at the active cut-off from the bins; a file without pointBins falls back to the picks stored at 66.8%.
  function pointStatsReplay(days) {
    const o = { playerGames: 0, sq: 0, ll: 0, picks: 0, hits: 0, buckets: Array.from({ length: 10 }, (_, i) => ({ lo: i / 10, n: 0, conf: 0, hits: 0 })) }, cut = Math.round(OV.pickCut * 10);
    days.forEach(([, d, bins]) => {
      o.playerGames += d[0]; o.sq += d[1]; o.ll += d[2];
      if (bins) { for (let i = 0; i < bins.length; i += 3) if (bins[i] >= cut) { o.picks += bins[i + 1]; o.hits += bins[i + 2]; } } else { o.picks += d[3]; o.hits += d[4]; }
      for (let i = 0; i < 10; i++) { const b = o.buckets[i]; b.n += d[5 + i * 3]; b.conf += d[6 + i * 3]; b.hits += d[7 + i * 3]; }
    });
    return o;
  }
  async function overviewData() {
    const seasons = OV.season ? [OV.season] : ovSeasonKeys();
    const files = await Promise.all(seasons.map(replaySeason));
    const days = files.flatMap(f => Object.entries(f.pointDays || {}).map(([d, v]) => [d, v, f.pointFloor != null ? (f.pointBins?.[d] || []) : null]));
    return { rows: replayGames(files), pointDays: days, files };
  }
  function populateOverviewControls() {
    const seasons = ovSeasonKeys();
    if (OV.season && !seasons.includes(OV.season)) OV.season = seasons[0] || "";
    const sel = $("overviewSeason");
    sel.innerHTML = '<option value="">All seasons</option>' + seasons.map(s => '<option value="' + esc(s) + '">' + esc(s.replace("-", "–")) + '</option>').join("");
    sel.value = OV.season;
  }
  function populateMonthSelect(rows) {
    const months = [...new Set(rows.map(r => r.date.slice(0, 7)))].sort().reverse();
    if (OV.month && !months.includes(OV.month)) OV.month = "";
    const sel = $("overviewMonth");
    sel.innerHTML = '<option value="">All months</option>' + months.map(m => '<option value="' + m + '">' + esc(monthLabel(m)) + '</option>').join("");
    sel.value = OV.month; sel.disabled = !months.length;
  }
  function cumulativeSeries(rows, byMonth) {
    const map = new Map();
    rows.filter(r => r.kind === "regular" && (r.y === 0 || r.y === 1) && r.pickHome !== null && Number.isFinite(r.pHome)).forEach(r => {
      const key = byMonth ? r.date.slice(0, 7) + "-01" : r.date, row = map.get(key) || { date: key, correct: 0, total: 0 };
      row.total++; row.correct += (r.y === 1) === r.pickHome ? 1 : 0; map.set(key, row);
    });
    return cumulativeAccuracySeries([...map.values()].sort((a, b) => a.date.localeCompare(b.date)).map(r => ({ ...r, accuracy: r.correct / r.total })));
  }
  function monthTable(rows, pointDays, bySeason) {
    const groups = new Map(), keyOf = d => bySeason ? seasonKeyFromDate(d) : d.slice(0, 7);
    rows.forEach(r => { const k = keyOf(r.date); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    const keys = [...groups.keys()].sort().reverse();
    if (!keys.length) return '<div class="empty">No games in this selection.</div>';
    return '<div class="table-wrap"><table class="data-table ov-table"><thead><tr><th>' + (bySeason ? "Season" : "Month") + '</th><th>Games</th><th>Moneyline</th><th>Accuracy</th><th>Brier</th><th>Log loss</th><th>+1 point picks (≥ ' + pickLabel(OV.pickCut) + ')</th></tr></thead><tbody>' + keys.map(k => {
      const s = moneylineStats(groups.get(k));
      const p = pointStatsReplay(pointDays.filter(([d]) => keyOf(d) === k));
      const sel = !bySeason && OV.month === k ? ' class="ov-selected"' : '';
      return '<tr' + sel + '><td class="nowrap"><button type="button" class="link-btn" ' + (bySeason ? 'data-season="' + k + '">' + esc(k.replace("-", "–")) : 'data-month="' + k + '">' + esc(monthLabel(k))) + '</button></td><td>' + s.games + '</td><td>' + (s.scored ? s.correct + "–" + (s.scored - s.correct) : "—") + '</td><td><strong>' + pct(s.accuracy) + '</strong></td><td>' + fixed(s.brier, 4) + '</td><td>' + fixed(s.logLoss, 4) + '</td><td>' + (p.picks ? p.hits + " of " + p.picks + " (" + pct(p.hits / p.picks) + ")" : "—") + '</td></tr>';
    }).join("") + '</tbody></table></div>';
  }
  function bucketTable(buckets, labelFn, note) {
    return '<div class="table-wrap"><table class="data-table ov-table"><thead><tr><th>' + note + '</th><th>Picks</th><th>Avg chance</th><th>Actual</th></tr></thead><tbody>' + buckets.filter(b => b.n).map(b => '<tr><td class="nowrap">' + esc(labelFn(b)) + '</td><td>' + b.n.toLocaleString() + '</td><td>' + pct(b.conf / b.n) + '</td><td><strong>' + pct(b.hits / b.n) + '</strong></td></tr>').join("") + '</tbody></table></div>';
  }
  // One summary per date. Individual matchups live in the Games tab.
  const PK_PAGE = 14;
  function dailyPickResults(rows, pointDays) {
    const byDate = new Map();
    for (const r of rows) {
      if (r.kind !== "regular") continue;
      if (!byDate.has(r.date)) byDate.set(r.date, { date:r.date, games:0, scored:0, hits:0, pointPicks:0, pointHits:0 });
      const item = byDate.get(r.date);
      item.games++;
      if ((r.y === 0 || r.y === 1) && Number.isFinite(r.pHome) && r.pickHome !== null) {
        item.scored++;
        if ((r.y === 1) === r.pickHome) item.hits++;
      }
    }
    const pointsByDate = new Map();
    for (const day of pointDays) {
      if (!byDate.has(day[0])) continue;
      if (!pointsByDate.has(day[0])) pointsByDate.set(day[0], []);
      pointsByDate.get(day[0]).push(day);
    }
    for (const [date, pointRows] of pointsByDate) {
      const p = pointStatsReplay(pointRows);
      Object.assign(byDate.get(date), {pointPicks:p.picks, pointHits:p.hits});
    }
    return [...byDate.values()];
  }
  function dailyPickResultHtml(day) {
    const missing = day.games - day.scored;
    const stat = (label, value) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
    const line = day.scored ? day.hits + '–' + (day.scored - day.hits) + ' · ' + pct(day.hits / day.scored) : 'No scored picks';
    const points = day.pointPicks ? day.pointHits + ' of ' + day.pointPicks + ' hit · ' + pct(day.pointHits / day.pointPicks) : 'No picks';
    return '<article class="pk-day"><h4><time datetime="' + esc(day.date) + '">' + esc(formatDate(day.date)) + '</time></h4><dl>' +
      stat("Games", day.games) + stat("Moneyline record", line) + stat("+1 point picks", points) +
      '</dl>' + (missing ? '<p class="panel-note">' + missing + ' not scored</p>' : '') + '</article>';
  }
  function renderPickList() {
    const host = $("pkList"); if (!host) return;
    const rows = [...OV.dailyResults].sort((a, b) => (OV.pkSort === "old" ? 1 : -1) * a.date.localeCompare(b.date));
    const shown = rows.slice(0, OV.pkShown);
    $("pkSort").value = OV.pkSort;
    $("pkNote").textContent = rows.length.toLocaleString() + " game day" + (rows.length === 1 ? "" : "s") + " · current-model replay";
    host.innerHTML = shown.length ? shown.map(dailyPickResultHtml).join("") : '<div class="empty">No game days match this selection.</div>';
    const more = $("pkMore"); more.classList.toggle("hidden", rows.length <= shown.length);
    more.textContent = "Show " + Math.min(PK_PAGE, rows.length - shown.length) + " more days";
  }
  function renderOverviewBody(data) {
    populateMonthSelect(data.rows);
    const rows = OV.month ? data.rows.filter(r => r.date.startsWith(OV.month)) : data.rows;
    const days = OV.month ? data.pointDays.filter(([d]) => d.startsWith(OV.month)) : data.pointDays;
    OV.dailyResults = dailyPickResults(rows, days); OV.pkShown = PK_PAGE; renderPickList();
    const s = moneylineStats(rows);
    const scope = (OV.season ? OV.season.replace("-", "–") : "All seasons") + (OV.month ? ", " + monthLabel(OV.month) : "");
    const span = rows.length ? formatDate(rows.map(r => r.date).sort()[0]) + " – " + formatDate(rows.map(r => r.date).sort().at(-1)) : "no games";
    $("overviewDescription").textContent = "The current model re-run walk-forward over every game: " + scope + " (" + span + ").";
    $("overviewMetrics").innerHTML =
      metric("Moneyline Accuracy", pct(s.accuracy), s.scored ? s.correct + " of " + s.scored + " picks (" + s.correct + "–" + (s.scored - s.correct) + ")" : "No scored games") +
      metric("Brier Score", fixed(s.brier, 4), "Coin flip = 0.2500, lower is better") +
      metric("Log Loss", fixed(s.logLoss, 4), "Coin flip = 0.6931, lower is better") +
      metric("Toss-ups", s.scored ? pct(s.toss.n / s.scored) : "—", s.toss.n ? "Favourite under 52.5%; " + s.toss.correct + " of " + s.toss.n + " won" : "No toss-ups") +
      metric("Home Picks", pct(s.homePickShare), s.unscored ? s.unscored + " game" + (s.unscored === 1 ? "" : "s") + " without an official result" : (s.other ? s.other + " preseason or playoff game" + (s.other === 1 ? "" : "s") + " listed, not counted" : "Share of picks on the home team"));
    const p = pointStatsReplay(days);
    $("ovPointMetrics").innerHTML =
      metric("+1 Point Picks", p.picks ? pct(p.hits / p.picks) : "—", p.picks ? p.hits + " of " + p.picks + " picks hit (chance ≥ " + pickLabel(OV.pickCut) + ")" + (OV.targetAcc === TARGET_DEFAULT ? " · default" : " · your setting") : "No picks") +
      metric("Player Games", p.playerGames.toLocaleString(), "Skater games with a 1+ point chance") +
      metric("Point Brier", p.playerGames ? fixed(p.sq / p.playerGames, 4) : "—", "1+ point chance vs result, lower is better") +
      metric("Point Log Loss", p.playerGames ? fixed(p.ll / p.playerGames, 4) : "—", "Lower is better");
    $("ovPointCalibration").innerHTML = p.playerGames ? bucketTable(p.buckets, b => Math.round(b.lo * 100) + "–" + Math.round(b.lo * 100 + 10) + "%", "1+ point chance") : '<div class="empty">No player games in this selection.</div>';
    $("ovPointCalibrationNote").textContent = "Current-model 1+ point chances vs how often the player scored";
    const series = cumulativeSeries(rows, !OV.season && !OV.month);
    lineChart("accuracyChart", series, [{ label: "Cumulative moneyline accuracy", value: r => Number.isFinite(r.cumulativeAccuracy) ? r.cumulativeAccuracy * 100 : null }], 100, { percentAxis: true, dayAxis: true, allPoints: true, tickLabel: r => (!OV.season && !OV.month) ? monthLabel(r.date.slice(0, 7)) : r.date.slice(5) });
    $("overviewChartNote").textContent = (!OV.season && !OV.month) ? "Month by month, cumulative" : "Through each game day, cumulative";
    $("ovCalibration").innerHTML = s.scored ? bucketTable(s.buckets, b => b.label, "Confidence") : '<div class="empty">No scored moneyline picks.</div>';
    const bySeason = !OV.season;
    $("ovMonthsTitle").textContent = bySeason ? "Season by Season" : "Month by Month";
    $("ovMonthsNote").textContent = bySeason ? "Tap a season to open it" : "Tap a month to filter the page";
    $("ovMonths").innerHTML = monthTable(data.rows, data.pointDays || [], bySeason);
    const limits = OV.index?.limits || [];
    $("ovMethod").innerHTML = '<p>Each season is predicted with coefficients refit on earlier seasons only, and every input (Elo, shot share, goalie save %, rest, rolling player rates) uses games before that date. Current main rules: no home ice at neutral-site games (the 2020 bubble, Global Series and outdoor games the NHL flags neutral), pick the higher win % (home at exactly 50%), toss-up when the favourite is under 52.5%, probabilities clipped at 0.1% / 99.9%, +1 point pick at a chance of ' + pickLabel(OV.pickCut) + ', converted from the ' + (OV.targetAcc === TARGET_DEFAULT ? 'default' : 'saved') + ' target accuracy of ' + pickLabel(OV.targetAcc) + (OV.targetAcc === TARGET_DEFAULT ? '' : ' (default ' + pickLabel(TARGET_DEFAULT) + ')') + ' by linear interpolation on a smoothed accuracy-vs-cut-off curve (weighted isotonic regression over every replayed 1+ point pick since 2013-14, from a 60% floor up to the last cut-off with 50 or more picks).</p><p><strong>Known limits</strong></p><ul>' + limits.map(l => '<li>' + esc(l) + '</li>').join("") + '</ul><p class="panel-note">Generated ' + esc(OV.index?.generated || "") + ' by replay/refresh_replay.sh in NHL-Predictions.</p>';
  }
  // ---- Target-accuracy control: Save keeps the target in this browser's localStorage until a different value is saved or Reset is pressed ----
  function pavIncreasing(y, w) {
    const blocks = [];
    for (let i = 0; i < y.length; i++) {
      blocks.push([w[i], w[i] * y[i], i, i]);
      while (blocks.length >= 2 && blocks[blocks.length - 2][1] / blocks[blocks.length - 2][0] > blocks[blocks.length - 1][1] / blocks[blocks.length - 1][0] + 1e-15) {
        const last = blocks.pop();
        blocks[blocks.length - 1][0] += last[0];
        blocks[blocks.length - 1][1] += last[1];
        blocks[blocks.length - 1][3] = last[3];
      }
    }
    const out = new Array(y.length);
    blocks.forEach(([bw, by, start, end]) => { const v = by / bw; for (let i = start; i <= end; i++) out[i] = v; });
    return out;
  }
  function finishConvTable(rows, games, method) {
    if (!rows.length || !games) return null;
    const lo = accPct(rows[0].smooth), hi = accPct(rows[rows.length - 1].smooth);
    if (!(lo > 0) || hi < lo) return null;
    return { games, rows, cutoff: rows.map(r => r.cut), smooth: rows.map(r => r.smooth), floorAcc: rows[0].smooth, maxRow: rows[rows.length - 1], lo, hi, method: method || "weighted-isotonic-pav" };
  }
  function tableFromShipped(c, games) {
    if (!c?.cutoff?.length || !c.smooth?.length || c.cutoff.length !== c.smooth.length) return null;
    const rows = c.cutoff.map((cut, i) => ({ cut, picks: c.picks[i], hits: c.hits ? c.hits[i] : Math.round((c.raw?.[i] || 0) * c.picks[i]), raw: c.raw[i], smooth: c.smooth[i], ppg: c.ppg[i], acc: c.raw[i] }));
    return finishConvTable(rows, games || c.games, c.method);
  }
  function tableFromRaw(raw, games) {
    const usable = raw.filter(r => r.picks >= MIN_PICKS && r.acc > 0);
    if (!usable.length || !games) return null;
    const pav = pavIncreasing(usable.map(r => r.acc), usable.map(r => r.picks));
    const rows = usable.map((r, i) => ({ cut: r.cut, picks: r.picks, hits: r.hits, raw: r.acc, acc: r.acc, smooth: pav[i] + 1e-10 * (i + 1), ppg: r.picks / games }));
    return finishConvTable(rows, games);
  }
  function buildCutTable(index, files) {
    const games = index?.games || (index?.seasons || []).reduce((n, s) => n + (s.games || 0), 0) || index?.accuracyCuts?.games;
    if (index?.accuracyCuts?.cutoff?.length) return tableFromShipped(index.accuracyCuts, games);
    let rows = [];
    if (index?.pointCuts?.picks && index.pointCuts.hits) {
      const from = Math.round((index.pointCuts.fromCut ?? CUT_FLOOR / 100) * 1000);
      rows = index.pointCuts.picks.map((n, i) => ({ cut: (from + i) / 10, picks: n, hits: index.pointCuts.hits[i], acc: n ? index.pointCuts.hits[i] / n : 0 }));
    } else if (files) {
      const n = new Int32Array(1001), h = new Int32Array(1001);
      files.forEach(f => Object.values(f.pointBins || {}).forEach(v => { for (let i = 0; i < v.length; i += 3) { n[v[i]] += v[i + 1]; h[v[i]] += v[i + 2]; } }));
      let N = 0, H = 0;
      for (let i = 1000; i >= Math.round(CUT_FLOOR * 10); i--) { N += n[i]; H += h[i]; rows.push({ cut: i / 10, picks: N, hits: H, acc: N ? H / N : 0 }); }
      rows.reverse();
    }
    return tableFromRaw(rows, games);
  }
  function interp(xs, ys, x) {
    if (!xs.length) return null;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[xs.length - 1];
    let lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    const span = xs[hi] - xs[lo];
    const t = span ? (x - xs[lo]) / span : 0;
    return ys[lo] + t * (ys[hi] - ys[lo]);
  }
  function invertTarget(target, table) {
    if (!table?.rows?.length) return null;
    if (target < table.lo - 1e-9 || target > table.hi + 1e-9) return null;
    const exact = interp(table.smooth.map(s => s * 100), table.cutoff, target);
    if (!Number.isFinite(exact)) return null;
    const cut = Math.round(exact * 10) / 10;
    const row = table.rows.find(r => r.cut === cut) || table.rows.reduce((best, r) => Math.abs(r.cut - cut) < Math.abs(best.cut - cut) ? r : best);
    return Object.assign({}, row, { cut, cutExact: exact, acc: row.raw });
  }
  function estimateText(row, table) {
    if (!row || !table?.games) return "";
    const ppg = row.picks / table.games;
    let t = "Cut-off " + pickLabel(row.cut) + ". Historically " + pct(row.acc) + " (" + row.hits.toLocaleString() + " of " + row.picks.toLocaleString() + " picks). About " + ppg.toFixed(2) + " picks per game (" + row.picks.toLocaleString() + " over " + table.games.toLocaleString() + " games).";
    const sch = OV.schedule;
    if (sch?.seasonGames) {
      t += " About " + Math.round(ppg * sch.seasonGames).toLocaleString() + " picks over the full " + sch.label.replace("-", "–") + " season (" + sch.seasonGames.toLocaleString() + " games) and " + Math.round(ppg * sch.remaining).toLocaleString() + " over the " + sch.remaining.toLocaleString() + " games left";
      const so = soFarPicks(row.cut);
      if (so && so.picks) t += " (" + so.hits.toLocaleString() + " of " + so.picks.toLocaleString() + " so far this season)";
      t += ".";
    }
    return t;
  }
  async function ensureSeasonSchedule() {
    if (OV.schedule) return OV.schedule;
    try {
      const idx = await fetchJson(dataUrl("./data/playoff-odds/index.json"));
      const key = currentSeasonKey();
      const entry = (idx.seasons || []).find(s => s.label === key) || [...(idx.seasons || [])].reverse().find(s => !s.complete);
      if (!entry) return null;
      const doc = await fetchJson(dataUrl("./data/playoff-odds/season-" + entry.season + ".json"));
      const row = (doc.dates || []).at(-1);
      if (!row || row.length < 2) return null;
      let gp = 0, rem = 0;
      for (let i = 1; i < row.length; i++) {
        const t = row[i];
        if (Array.isArray(t) && t.length >= 10) { gp += Number(t[1]) || 0; rem += Number(t[9]) || 0; }
      }
      if ((gp + rem) % 2 !== 0) return null;
      // Per-team games played and remaining are team-games; each NHL game has two sides, so divide by 2.
      // The latest playoff-odds date is the morning snapshot: that day's games are still in remaining, not played.
      OV.schedule = { label: doc.label || entry.label, asOf: row[0], seasonGames: (gp + rem) / 2, played: gp / 2, remaining: rem / 2 };
      return OV.schedule;
    } catch { return null; }
  }
  async function ensureSeasonPicks() {
    if (OV.seasonBins) return OV.seasonBins;
    try {
      const epoch = OV.replayEpoch;
      const f = await replaySeason(currentSeasonKey());
      const bins = Object.values(f.pointBins || {});
      if (epoch === OV.replayEpoch) OV.seasonBins = bins;
      return bins;
    } catch { return null; }
  }
  function soFarPicks(cut) {
    if (!OV.seasonBins) return null;
    const c = Math.round(cut * 10);
    let n = 0, h = 0;
    OV.seasonBins.forEach(v => { for (let i = 0; i < v.length; i += 3) if (v[i] >= c) { n += v[i + 1]; h += v[i + 2]; } });
    return { picks: n, hits: h };
  }
  function renderPickConv() {
    const box = $("pickConv"), host = $("pickConvTable");
    if (!box || !host) return;
    const table = tableReady(OV.cutTable) ? OV.cutTable : null;
    if (!table) { box.hidden = true; return; }
    box.hidden = false;
    const sch = OV.schedule, active = OV.pickCut;
    const show = table.rows.filter(r => Math.round(r.cut * 10) % 5 === 0);
    const extras = [table.rows[0], table.rows[table.rows.length - 1]];
    if (Number.isFinite(active)) extras.push(table.rows.find(r => r.cut === active));
    extras.forEach(extra => { if (extra && !show.some(r => r.cut === extra.cut)) show.push(extra); });
    show.sort((a, b) => a.cut - b.cut);
    host.innerHTML = '<table class="data-table ov-table" id="pickConvGrid"><thead><tr><th>Target accuracy</th><th>Cut-off</th><th>Picks per game</th><th>Full season</th><th>Remaining</th></tr></thead><tbody>' +
      show.map(r => {
        const sel = r.cut === active ? ' class="ov-selected"' : "";
        const full = sch?.seasonGames ? Math.round(r.ppg * sch.seasonGames).toLocaleString() : "—";
        const rem = sch ? Math.round(r.ppg * sch.remaining).toLocaleString() : "—";
        return "<tr" + sel + " data-cut=\"" + r.cut + "\"><td>" + pct(r.smooth) + "</td><td>" + pickLabel(r.cut) + "</td><td>" + r.ppg.toFixed(2) + "</td><td>" + full + "</td><td>" + rem + "</td></tr>";
      }).join("") + "</tbody></table>";
    if (box.open) renderPickConvChart();
  }
  function renderPickConvChart() {
    const host = $("pickConvChart"), table = tableReady(OV.cutTable) ? OV.cutTable : null;
    if (!host || !table) return;
    const rows = table.rows, width = Math.max(300, Math.round(host.clientWidth || 640)), height = 200;
    const pad = { l: 44, r: 12, t: 12, b: 28 }, x0 = rows[0].cut, x1 = rows[rows.length - 1].cut;
    const ys = rows.flatMap(r => [r.raw * 100, r.smooth * 100]), y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
    const X = c => pad.l + (c - x0) / (x1 - x0) * (width - pad.l - pad.r), Y = a => pad.t + (y1 - a) / (y1 - y0) * (height - pad.t - pad.b);
    const path = key => rows.map((r, i) => (i ? "L" : "M") + X(r.cut).toFixed(1) + "," + Y(r[key] * 100).toFixed(1)).join(" ");
    let svg = '<svg class="chart" viewBox="0 0 ' + width + " " + height + '" width="' + width + '" height="' + height + '" role="img" aria-label="Smoothed and raw 1+ point accuracy versus cut-off">';
    [0, .25, .5, .75, 1].forEach(t => {
      const a = y1 - t * (y1 - y0), yy = Y(a);
      svg += '<line class="chart-grid" x1="' + pad.l + '" x2="' + (width - pad.r) + '" y1="' + yy + '" y2="' + yy + '"/>';
      svg += '<text class="chart-label" text-anchor="end" x="' + (pad.l - 6) + '" y="' + (yy + 4) + '">' + Math.round(a) + "%</text>";
    });
    svg += '<path d="' + path("raw") + '" fill="none" style="stroke:var(--chart2)" stroke-width="2"/>';
    svg += '<path d="' + path("smooth") + '" fill="none" style="stroke:var(--chart1)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
    if (Number.isFinite(OV.pickCut)) {
      const x = X(Math.min(x1, Math.max(x0, OV.pickCut)));
      svg += '<line x1="' + x + '" x2="' + x + '" y1="' + pad.t + '" y2="' + (height - pad.b) + '" style="stroke:var(--accent)" stroke-dasharray="4 3" stroke-width="1.5"/>';
    }
    [60, 64, 68, 72, 76].filter(c => c >= x0 && c <= x1).forEach(c => {
      svg += '<text class="chart-label" text-anchor="middle" x="' + X(c) + '" y="' + (height - 8) + '">' + c + "%</text>";
    });
    svg += '</svg><div class="panel-note"><span style="margin-right:12px"><b style="color:var(--chart1)">●</b> Smoothed accuracy</span><span><b style="color:var(--chart2)">●</b> Raw accuracy</span></div>';
    host.innerHTML = svg;
  }
  function tableReady(table) { return !!(table && table.lo > 0 && table.hi >= table.lo && table.rows && table.maxRow && table.smooth); }
  async function ensureCutTable() {
    if (tableReady(OV.cutTable)) return OV.cutTable;
    const epoch = OV.replayEpoch;
    const idx = await replayIndex();
    if (epoch !== OV.replayEpoch) return null;
    let table = idx.pointCuts?.picks?.length && idx.pointCuts.hits ? buildCutTable(idx) : null;
    if (!tableReady(table)) {
      const keys = ovSeasonKeys();
      if (keys.length) table = buildCutTable(idx, await Promise.all(keys.map(replaySeason)));
    }
    if (epoch === OV.replayEpoch) OV.cutTable = tableReady(table) ? table : null;
    return OV.cutTable;
  }
  function rangeMessage(v, table) {
    if (!tableReady(table)) return "Replay data is still loading. Try again in a moment.";
    return "Enter a target from " + pickLabel(table.lo) + " to " + pickLabel(table.hi) + ". " + (v != null && v < table.lo ? "The 60% chance floor has historically hit " + pickLabel(table.lo) + "." : v != null && v > table.hi ? "The highest accuracy with at least " + MIN_PICKS + " historical picks is " + pickLabel(table.hi) + " (cut-off " + pickLabel(table.maxRow.cut) + ")." : "One decimal at most.");
  }
  function renderPickControl(note, bad) {
    const input = $("pickInput"), saved = savedTargetAcc(), table = tableReady(OV.cutTable) ? OV.cutTable : null, row = invertTarget(OV.targetAcc, table);
    if (row) OV.pickCut = row.cut;
    if (table) { input.min = table.lo; input.max = table.hi; }
    else { input.min = 50; input.max = 99; }
    input.step = "0.1";
    if (document.activeElement !== input || note === undefined) input.value = String(OV.targetAcc);
    $("pickReset").textContent = "Reset to default (" + pickLabel(TARGET_DEFAULT) + ")";
    $("pickReset").disabled = saved === null && OV.targetAcc === TARGET_DEFAULT;
    const el = $("pickNote");
    el.classList.toggle("pick-bad", !!bad);
    const est = estimateText(row, table);
    el.textContent = note !== undefined ? note : saved !== null ? "Using your saved target, " + pickLabel(saved) + ". It stays until you save a different value or reset. " + est : OV.targetAcc === TARGET_DEFAULT ? "Using the default target, " + pickLabel(TARGET_DEFAULT) + ". " + est : "Using " + pickLabel(OV.targetAcc) + " for this visit only (browser storage is unavailable). " + est;
    input.setAttribute("aria-invalid", bad ? "true" : "false");
    renderPickConv();
  }
  function applyTarget(v) {
    OV.targetAcc = v;
    const row = invertTarget(v, OV.cutTable);
    if (row) OV.pickCut = row.cut;
    renderPickControl();
    if (OV.last) renderOverviewBody(OV.last);
  }
  function savePickCut() {
    const v = accClean($("pickInput").value), table = tableReady(OV.cutTable) ? OV.cutTable : null;
    if (!table) { renderPickControl("Replay data is still loading. Try again in a moment.", true); return; }
    if (v === null || v < table.lo || v > table.hi) { renderPickControl(rangeMessage(v, table), true); return; }
    try { localStorage.setItem(TARGET_STORAGE_KEY, String(v)); localStorage.removeItem(OLD_CUT_STORAGE_KEY); } catch { /* storage blocked: the value still applies for this visit */ }
    applyTarget(v);
  }
  function resetPickCut() {
    try { localStorage.removeItem(TARGET_STORAGE_KEY); localStorage.removeItem(OLD_CUT_STORAGE_KEY); } catch { /* ignore */ }
    applyTarget(TARGET_DEFAULT);
  }
  async function renderOverview() {
    const seq = ++OV.seq;
    try { await replayIndex(); await Promise.all([ensureCutTable(), ensureSeasonSchedule(), ensureSeasonPicks()]); const row = invertTarget(OV.targetAcc, OV.cutTable); if (row) OV.pickCut = row.cut; } catch (e) { if (seq !== OV.seq) return; $("overviewMetrics").innerHTML = '<div class="empty">Replay data could not be loaded (' + esc(e.message) + ').</div>'; return; }
    if (seq !== OV.seq) return;
    populateOverviewControls();
    renderPickControl();
    $("ovLoading").classList.remove("hidden");
    try {
      const data = await overviewData();
      if (seq !== OV.seq) return;
      OV.last = data;
      renderOverviewBody(data);
    } catch (e) {
      if (seq !== OV.seq) return;
      $("overviewMetrics").innerHTML = '<div class="empty">Could not load this selection (' + esc(e.message) + ').</div>';
    } finally { if (seq === OV.seq) $("ovLoading").classList.add("hidden"); }
  }
  function modelBettingWindowRows(games){
    if(!games.length)return'<div class="empty">No historical betting results are available for this season.</div>';
    return '<div class="table-wrap"><table class="data-table" style="min-width:0"><thead><tr><th>Window</th><th>Accuracy</th><th>Picks</th></tr></thead><tbody>'+[7,14,30,60].map(days=>{const a=bettingAccuracyBreakdown(gamesInLastDays(days,games)).overall;return '<tr><td>Last '+days+' days</td><td><strong>'+pct(a.accuracy)+'</strong></td><td>'+a.correct+' / '+a.total+'</td></tr>';}).join("")+'</tbody></table></div>';
  }
  function windowRows(rows){if(!state.games.length)return'<div class="empty">No historical results are available.</div>';return'<div class="table-wrap"><table class="data-table" style="min-width:0"><thead><tr><th>Window</th><th>Accuracy</th><th>Lines</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>Last '+r.days+' days</td><td><strong>'+pct(r.data.accuracy)+'</strong></td><td>'+r.data.correct+' / '+r.data.total+'</td></tr>').join("")+'</tbody></table></div>';}
  function modelBettingDailySeries(games=state.games){
    const map=new Map();
    games.forEach(g=>{
      if(!g.date)return;
      const lines=Array.isArray(g.bets)?g.bets:[];
      const scored=Array.isArray(g.correctBettingResults)?g.correctBettingResults:[];
      const row=map.get(g.date)||{date:g.date,correct:0,total:0};
      lines.forEach((line,index)=>{
        const result=scored[index];
        if(!Number.isFinite(result))return;
        row.total+=1;
        row.correct+=result===1?1:0;
      });
      map.set(g.date,row);
    });
    return [...map.values()].filter(r=>r.total>0).sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({...r,accuracy:r.correct/r.total}));
  }
  function cumulativeAccuracySeries(daily){
    let correct=0,total=0;
    return (daily||[]).map(r=>{
      correct+=Number.isFinite(r.correct)?r.correct:0;
      total+=Number.isFinite(r.total)?r.total:0;
      return {...r,cumulativeCorrect:correct,cumulativeTotal:total,cumulativeAccuracy:total?correct/total:null};
    });
  }
  function percentageLineChart(containerId,series,label){
    lineChart(containerId,series,[{label,value:r=>{
      const value=Number.isFinite(r.cumulativeAccuracy)?r.cumulativeAccuracy:r.accuracy;
      return Number.isFinite(value)?value*100:null;
    }}],100,{percentAxis:true,dayAxis:true});
  }
  function renderModelBettingAccuracyChart(games=state.games){
    const daily=modelBettingDailySeries(games);
    percentageLineChart("accuracyChart",cumulativeAccuracySeries(daily),"Model Pick Accuracy");
  }

  function dailySeries(games=state.games){const map=new Map();games.forEach(g=>{if(!g.date)return;const row=map.get(g.date)||{date:g.date,correct:0,total:0,mse:[],ll:[]};row.correct+=Number.isFinite(g.correct)?g.correct:0;row.total+=Number.isFinite(g.total)?g.total:0;row.mse.push(g.homeMSE,g.awayMSE);row.ll.push(g.homeLL,g.awayLL);map.set(g.date,row);});return[...map.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({...r,accuracy:r.total?r.correct/r.total:null,mseAvg:avg(r.mse),llAvg:avg(r.ll)}));}
  function lineChart(containerId,series,accessors,yMaxOverride=null,options={}){
    const host=$(containerId),valid=series.filter(row=>accessors.some(a=>Number.isFinite(a.value(row))));
    if(!valid.length){host.innerHTML='<div class="chart-empty">Not enough stored data to draw this chart.</div>';return;}
    const recent=options.allPoints?valid:valid.slice(-60),width=Math.max(300,Math.round(host.clientWidth||900)),height=260,pad={l:options.percentAxis?52:36,r:14,t:16,b:options.dayAxis?36:28},vals=recent.flatMap(r=>accessors.map(a=>a.value(r)).filter(Number.isFinite)),min=Math.min(...vals),max=yMaxOverride??Math.max(...vals),low=yMaxOverride!==null?0:Math.max(0,min-(max-min)*.12),high=yMaxOverride!==null?max:(max===low?low+1:max+(max-low)*.08),x=i=>pad.l+(recent.length===1?0:(i/(recent.length-1))*(width-pad.l-pad.r)),y=v=>pad.t+(high-v)/(high-low)*(height-pad.t-pad.b);
    const first=recent[0],last=recent[recent.length-1],lead=accessors[0],fmtVal=v=>Number.isFinite(v)?(options.percentAxis?v.toFixed(1)+"%":v.toFixed(3)):"n/a";
    const summary=lead.label+" chart, "+recent.length+" points"+(first.date&&last.date?" from "+first.date+" to "+last.date:"")+". First value "+fmtVal(lead.value(first))+", latest value "+fmtVal(lead.value(last))+".";
    let svg='<svg class="chart" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" role="img" aria-label="'+esc(summary)+'"><title>'+esc(summary)+'</title>';
    [0,.25,.5,.75,1].forEach(t=>{
      const yy=pad.t+t*(height-pad.t-pad.b),value=high-(high-low)*t;
      svg+='<line class="chart-grid" x1="'+pad.l+'" x2="'+(width-pad.r)+'" y1="'+yy+'" y2="'+yy+'"/>';
      if(options.percentAxis)svg+='<text class="chart-label" text-anchor="end" x="'+(pad.l-7)+'" y="'+(yy+4)+'">'+Math.round(value)+'%</text>';
    });
    accessors.forEach((a,ai)=>{const points=recent.map((r,i)=>({x:x(i),y:Number.isFinite(a.value(r))?y(a.value(r)):null})).filter(p=>p.y!==null);if(points.length){const d=points.map((p,i)=>(i?"L":"M")+p.x.toFixed(1)+","+p.y.toFixed(1)).join(" ");svg+='<path d="'+d+'" fill="none" style="stroke:'+(ai===0?"var(--chart1)":"var(--chart2)")+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';points.forEach(p=>{svg+='<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="3" style="fill:'+(ai===0?"var(--chart1)":"var(--chart2)")+'"/>';});}});
    if(recent.length){
      const tickCount=Math.min(6,recent.length),seen=new Set();
      for(let t=0;t<tickCount;t++){
        const i=tickCount===1?0:Math.round(t*(recent.length-1)/(tickCount-1));
        if(seen.has(i))continue;seen.add(i);
        svg+='<text class="chart-label" text-anchor="'+(i===0?"start":i===recent.length-1?"end":"middle")+'" x="'+x(i)+'" y="'+(height-8)+'">'+esc(options.tickLabel?options.tickLabel(recent[i]):recent[i].date.slice(5))+'</text>';
      }
    }
    svg+='</svg><div class="panel-note">'+accessors.map((a,i)=>'<span style="margin-right:12px"><b style="color:'+(i===0?"var(--chart1)":"var(--chart2)")+'">●</b> '+esc(a.label)+'</span>').join("")+'</div>';host.innerHTML=svg;
  }
  function renderAccuracyChart(games=state.games){lineChart("accuracyChart",dailySeries(games),[{label:"Accuracy",value:r=>Number.isFinite(r.accuracy)?r.accuracy*100:null}],100);}
  function gameRow(g){return'<tr><td class="nowrap">'+esc(formatDate(g.date))+'</td><td><span class="team">'+esc(g.away)+'</span> @ <span class="team">'+esc(g.home)+'</span></td><td>'+esc(g.outcome.winner||"—")+'</td><td>'+esc(Number.isFinite(g.lineAccuracy)?pct(g.lineAccuracy):"—")+'</td><td>'+esc(Number.isFinite(g.correct)&&Number.isFinite(g.total)?g.correct+" / "+g.total:"—")+'</td><td>'+esc(g.bets.join("; ")||"—")+'</td></tr>';}
  function gameTable(games){if(!games.length)return'<div class="empty">No games match this view.</div>';return'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Matchup</th><th>Predicted Winner</th><th>Line Accuracy</th><th>Correct / Total</th><th>Betting</th></tr></thead><tbody>'+games.map(gameRow).join("")+'</tbody></table></div>';}
  function renderLatestGames(games=state.games){$("latestGames").innerHTML=gameTable(games.slice(0,10));}
  // ---- Team identity (logos from the NHL's public asset CDN, colors hard-coded) ----
  // [nickname, primary color, lighter color for dark mode when the primary is too dark to see]
  const TEAMS={ANA:["Ducks","#F47A38"],BOS:["Bruins","#FFB81C"],BUF:["Sabres","#003087","#FFB81C"],CAR:["Hurricanes","#CE1126","#E8384F"],CBJ:["Blue Jackets","#002654","#5B8BD8"],CGY:["Flames","#C8102E","#E8384F"],CHI:["Blackhawks","#CF0A2C","#E8384F"],COL:["Avalanche","#6F263D","#B4566F"],DAL:["Stars","#006847","#2FA36B"],DET:["Red Wings","#CE1126","#E8384F"],EDM:["Oilers","#FF4C00"],FLA:["Panthers","#C8102E","#E8384F"],LAK:["Kings","#111111","#A2AAAD"],MIN:["Wild","#154734","#3F8F5F"],MTL:["Canadiens","#AF1E2D","#E04454"],NJD:["Devils","#CE1126","#E8384F"],NSH:["Predators","#FFB81C"],NYI:["Islanders","#00539B","#4C8FD6"],NYR:["Rangers","#0038A8","#4C7DE0"],OTT:["Senators","#C52032","#E8384F"],PHI:["Flyers","#F74902"],PIT:["Penguins","#FCB514"],SEA:["Kraken","#001628","#99D9D9"],SJS:["Sharks","#006D75","#2BA3AD"],STL:["Blues","#002F87","#4C7DE0"],TBL:["Lightning","#002868","#4C7DE0"],TOR:["Maple Leafs","#00205B","#4C7DE0"],UTA:["Mammoth","#6CACE4"],VAN:["Canucks","#00205B","#3C8DD9"],VGK:["Golden Knights","#B4975A"],WPG:["Jets","#041E42","#7BAFD4"],WSH:["Capitals","#C8102E","#E8384F"]};
  const LOGO_BASE="https://assets.nhle.com/logos/nhl/svg/";
  function teamInfo(abv){const t=TEAMS[abv];return t?{abv,name:t[0],color:t[1],dark:t[2]||t[1],known:true}:{abv,name:"",color:"#64748b",dark:"#94a3b8",known:false};}
  function teamLogo(abv,size=36){
    const t=teamInfo(abv),style='--logo-size:'+size+'px;--team:'+t.color+';--team-dark:'+t.dark;
    if(!t.known)return '<span class="logo logo-fallback" style="'+style+'" aria-hidden="true"><span class="logo-mono">'+esc(String(abv).slice(0,3))+'</span></span>';
    return '<span class="logo" style="'+style+'" aria-hidden="true"><picture><source media="(prefers-color-scheme: dark)" srcset="'+LOGO_BASE+abv+'_dark.svg"><img src="'+LOGO_BASE+abv+'_light.svg" alt="" width="'+size+'" height="'+size+'" loading="lazy" decoding="async" onerror="this.closest(\'.logo\').classList.add(\'logo-fallback\')"></picture><span class="logo-mono">'+esc(abv)+'</span></span>';
  }
  function teamVars(prefix,abv){const t=teamInfo(abv);return '--'+prefix+':'+t.color+';--'+prefix+'-dark:'+t.dark+';';}
  // Honest labels for the stated win chance; the calibration panel shows these numbers run hot, so nothing under 55% is called a pick "lean".
  // A game the model tags "(OTW)" is a toss-up whatever its number (new files tag exactly the favourites under TOSS_UP_WIN_PCT).
  function gameTier(g,p){
    const t=confidenceTier(p);
    return g.outcome.overtimeWin&&Number.isFinite(p)?{label:"Toss-up",cls:"tier-0"}:t;
  }
  // Expected margin in goals for the picked team, from the same projected score shown beside it (never negative).
  // Falls back to the printed "Expected difference" (old xG scale) only when a row has no projected score.
  function expectedMargin(g){
    const o=g.outcome,pickHome=o.winner===g.home,pickAway=o.winner===g.away;
    const shown=projectedShown(g);
    if((pickHome||pickAway)&&Number.isFinite(shown.home)&&Number.isFinite(shown.away))return Math.max(0,pickHome?shown.home-shown.away:shown.away-shown.home);
    return Number.isFinite(o.expectedDifference)?Math.max(0,o.expectedDifference/LEGACY_GOAL_VALUE):null;
  }
  function confidenceTier(p){
    if(!Number.isFinite(p))return{label:"No forecast",cls:"tier-none"};
    if(p<TOSS_UP_WIN_PCT)return{label:"Toss-up",cls:"tier-0"};
    if(p<.55)return{label:"Slight edge",cls:"tier-0"};
    if(p<.62)return{label:"Lean",cls:"tier-1"};
    if(p<.70)return{label:"Solid",cls:"tier-2"};
    return{label:"Strong",cls:"tier-3"};
  }
  function goalieName(text){
    const raw=String(text||"").trim();
    if(!raw||/not confirmed|does not yet have/i.test(raw))return null;
    return raw.replace(/^[A-Z]{2,3}:\s*/,"");
  }
  function gameStartInstant(g){return zonedLocalToUtc(g.gameDate||easternDateKey(),g.startingTime,"America/New_York");}
  function gameStatus(g){
    const start=gameStartInstant(g),started=start&&!Number.isNaN(start.getTime())&&Date.now()>=start.getTime();
    if(!g.outcome.winner)return{label:started?"No pregame forecast":"Forecast pending",cls:"status-muted"};
    return started?{label:"Started",cls:"status-started"}:{label:"Upcoming",cls:"status-upcoming"};
  }
  // gameDate / generatedAt are written by NHL-Predictions (2026-12 onward); older files have neither.
  function todayDataDate(games=state.today){
    const counts=new Map();games.forEach(g=>{if(typeof g.gameDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(g.gameDate))counts.set(g.gameDate,(counts.get(g.gameDate)||0)+1);});
    return [...counts.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
  }
  function latestGeneratedAt(games=state.today){
    const times=games.map(g=>Date.parse(g.generatedAt||"")).filter(Number.isFinite);
    return times.length?new Date(Math.max(...times)):null;
  }
  function lastUpdateText(games=state.today){
    const at=latestGeneratedAt(games);
    return at?at.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit",hour12:true}):latestModelRunForViewer(games);
  }
  function isStaleToday(){const d=todayDataDate();return !!d&&d!==easternDateKey();}
  function longDate(key){const d=new Date(key+"T12:00:00");return Number.isNaN(d.getTime())?key:d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});}
  function sortTodayGames(games){
    return games.map((g,i)=>({g,i,t:gameStartInstant(g)?.getTime()})).sort((a,b)=>(Number.isFinite(a.t)?a.t:Infinity)-(Number.isFinite(b.t)?b.t:Infinity)||a.i-b.i).map(x=>x.g);
  }

  const comparisonNumber = value => value == null || value === "" ? null : num(value);
  let compareSeq = 0, compareTimer, compareOpened = false;
  const compareSearchValue = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9 .'-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  // The light list of everyone (names, team, league) is read once per visit, pages of 1,000 rows, four at a time,
  // then every keystroke filters it on the phone, so each matching player can be picked from the first letter.
  const COMPARE_PAGE = 1000, COMPARE_CHUNK = 100, COMPARE_AT_ONCE = 4, COMPARE_SHORT = 900;
  let compareListPromise = null, compareShortPromise = null, compareShown = [], compareRendered = 0, compareClient = null, compareShortSeen = false;
  async function loadComparisonList(client) {
    const rows = [];
    const read = async from => {
      const { data, error } = await client.from("nhl_player_comparisons").select("player_id,name,pos,age,team,league")
        .order("name").order("player_id").range(from, from + COMPARE_PAGE - 1);
      if (error) throw error;
      return Array.isArray(data) ? data : [];
    };
    for (let from = 0; from < 100000; from += COMPARE_PAGE * COMPARE_AT_ONCE) {
      const pages = await Promise.all(Array.from({ length: COMPARE_AT_ONCE }, (_, i) => read(from + i * COMPARE_PAGE)));
      pages.forEach(page => rows.push(...page));
      if (pages.some(page => page.length < COMPARE_PAGE)) break;
    }
    return rows.map(p => {
      const name = String(p.name || ""), n = compareSearchValue(name);
      return { id: p.player_id, name, pos: p.pos || "", age: p.age, league: p.league || "", where: p.team || p.league || "", n, words: n.split(/[ .'-]+/).filter(Boolean),
        place: compareSearchValue([p.team, p.league].filter(Boolean).join(" ")) };
    });
  }
  function comparisonList(client, reload) {
    if (reload || !compareListPromise) { compareShortPromise = null; compareShortSeen = false; compareListPromise = loadComparisonList(client).catch(err => { compareListPromise = null; throw err; }); }
    return compareListPromise;
  }
  // Each player's own newest stats, pick and place on Prospects, added to the same list. Read by stretches of names, not by row number:
  // the database would otherwise open every earlier row again for each page.
  function comparisonShort(client, reload) {
    const listed = comparisonList(client, reload);
    return compareShortPromise ||= (async () => {
      const list = await listed, by = new Map(list.map(p => [p.id, p])), parts = [];
      for (let i = 0; i < list.length; i += COMPARE_SHORT) parts.push([list[i].name, list[Math.min(i + COMPARE_SHORT, list.length) - 1].name]);
      const read = async ([from, to]) => {
        const { data, error } = await client.from("nhl_player_comparisons").select("player_id,list:data->list").gte("name", from).lte("name", to).order("name").order("player_id").limit(COMPARE_PAGE);
        if (error) throw error;
        (data || []).forEach(r => { const p = by.get(r.player_id), x = r.list; if (p && x) Object.assign(p, { own: x.own || null, draft: x.draft ?? null, pr: x.pr || "", old: x.old || "", nhl: x.nhlGp || 0 }); });
      };
      for (let i = 0; i < parts.length; i += COMPARE_AT_ONCE) await Promise.all(parts.slice(i, i + COMPARE_AT_ONCE).map(read));
      return list;
    })().catch(err => { compareShortPromise = null; throw err; });
  }
  // For the Prospects tab, so both tabs always hold the same people: everyone on the player list, or an error when the dashboard sign-in isn't ready.
  window.nhlPlayerList = async reload => {
    const client = dashboardSupabaseClient(); if (!client) throw new Error("not ready");
    return comparisonShort(client, reload === true);
  };
  // Order: whole name starts with the text, then a first or last name starts with it, then the name contains it,
  // then team or league matches. Each group keeps the list's A to Z order.
  function rankComparisonMatches(list, q) {
    const groups = [[], [], [], []];
    for (const p of list) {
      if (p.n.startsWith(q)) groups[0].push(p);
      else if (p.words.some(w => w.startsWith(q))) groups[1].push(p);
      else if (p.n.includes(q)) groups[2].push(p);
      else if (p.place.includes(q) || (p.n + " " + p.place).includes(q)) groups[3].push(p);
    }
    return groups.flat();
  }
  function renderMoreComparisonMatches() {
    const matches = $("compareMatches");
    matches.querySelector(".compare-more")?.remove();
    const frag = document.createDocumentFragment(), end = Math.min(compareShown.length, compareRendered + COMPARE_CHUNK);
    for (let i = compareRendered; i < end; i++) {
      const player = compareShown[i], button = document.createElement("button"), who = document.createElement("strong"), meta = document.createElement("span");
      button.type = "button";
      button.className = "compare-pick";
      who.textContent = player.name;
      meta.textContent = [player.where, player.pos, player.old ? "stats " + player.old : ""].filter(Boolean).join(" · ");
      button.append(who, meta);
      button.addEventListener("click", () => loadPlayerComparison(compareClient, player.id));
      frag.append(button);
    }
    compareRendered = end;
    if (compareRendered < compareShown.length) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "compare-more";
      more.textContent = "Show " + Math.min(COMPARE_CHUNK, compareShown.length - compareRendered) + " more of " + (compareShown.length - compareRendered).toLocaleString() + " left";
      more.addEventListener("click", renderMoreComparisonMatches);
      frag.append(more);
    }
    matches.append(frag);
  }
  function compareMatchesScrolled() {
    const m = $("compareMatches");
    if (compareRendered < compareShown.length && m.scrollTop + m.clientHeight > m.scrollHeight - 240) renderMoreComparisonMatches();
  }

  async function searchPlayerComparisons(reload) {
    const seq = ++compareSeq, status = $("compareStatus"), matches = $("compareMatches"), input = $("compareSearch");
    const q = compareSearchValue(input.value);
    try {
      const client = dashboardSupabaseClient();
      if (!client) throw new Error("not ready");
      if (reload === true || !compareListPromise) { status.textContent = "Loading players…"; matches.replaceChildren(); $("compareResult").replaceChildren(); }
      const list = await comparisonList(client, reload === true);
      if (seq !== compareSeq) return;
      compareClient = client;
      // The old-stats seasons beside the names come a moment later: draw the matches again once, when they arrive.
      if (!compareShortSeen) { compareShortSeen = true; comparisonShort(client).then(() => { if (matches.childElementCount && !$("compareResult").childElementCount) searchPlayerComparisons(); }).catch(() => {}); }
      const none = !list.length;
      input.disabled = none;
      compareShown = []; compareRendered = 0;
      matches.replaceChildren();
      matches.scrollTop = 0;
      if (none) {
        status.textContent = "";
        $("compareResult").innerHTML = '<div class="panel"><div class="empty"><strong>No player comparisons are published yet.</strong><br>They will show here after the first publish. Search turns on then.</div></div>';
        return;
      }
      if (!q) { status.textContent = "Start typing a name. " + list.length.toLocaleString() + " players to choose from."; return; }
      compareShown = rankComparisonMatches(list, q);
      status.textContent = compareShown.length
        ? compareShown.length.toLocaleString() + (compareShown.length === 1 ? " matching player." : " matching players.")
        : "Nobody on the player list matches that name.";
      renderMoreComparisonMatches();
    } catch (_) {
      if (seq === compareSeq) status.textContent = "Comparisons unavailable. Check your dashboard sign-in or try again.";
    }
  }
  async function loadPlayerComparison(client, id) {
    const seq = ++compareSeq, target = $("compareResult"), status = $("compareStatus");
    target.replaceChildren();
    status.textContent = "Loading player comparison…";
    try {
      const { data: row, error } = await client.from("nhl_player_comparisons")
        .select("name,data").eq("player_id", id).maybeSingle();
      if (seq !== compareSeq) return;
      if (error) throw error;
      if (!row?.data || typeof row.data !== "object") {
        status.textContent = "No comparison is stored for this player.";
        return;
      }
      target.innerHTML = comparisonView({ ...row.data, ...row.data.list, name: row.name });
      status.textContent = (row.data.why ? "Showing " + row.name + "’s own stats." : "Showing comparison for " + row.name + ".");
    } catch (_) {
      if (seq === compareSeq) status.textContent = "This comparison could not be loaded.";
    }
  }
  function queueComparisonSearch() {
    clearTimeout(compareTimer);
    $("compareResult").replaceChildren();
    compareTimer = setTimeout(searchPlayerComparisons, 90);
  }
  function statLine(line) {
    if (!line || typeof line !== "object") return "—";
    const est = new Set(Array.isArray(line.estimated) ? line.estimated : []);
    const part = (key, label, digits=0) => { const v = comparisonNumber(line[key]); return Number.isFinite(v) ? (est.has(key) ? "~" : "") + v.toFixed(digits) + label : null; };
    const parts = [part("g"," G"), part("a"," A"), part("p"," P"), part("shots"," shots"), part("toi"," min",1), part("pim"," PIM")].filter(Boolean);
    return parts.length ? parts.join(", ") + " per 82 games" : "—";
  }
  function statStrip(line) {
    if (!line || typeof line !== "object") return '<p class="compare-line">—</p>';
    const est = new Set(Array.isArray(line.estimated) ? line.estimated : []);
    const cells = [["g","Goals",0],["a","Assists",0],["p","Points",0],["shots","Shots",0],["toi","TOI (min)",1],["pim","PIM",0]].map(([k, label, digits]) => { const v = comparisonNumber(line[k]); return Number.isFinite(v) ? '<div class="stat"><label>' + label + '</label><strong>' + (est.has(k) ? "~" : "") + v.toFixed(digits) + '</strong></div>' : ""; }).join("");
    return cells ? '<div class="stat-strip">' + cells + '</div><span class="stat-foot">Per 82 games' + (est.size ? " · ~ estimated" : "") + '</span>' : '<p class="compare-line">—</p>';
  }
  function simPct(value) { const v = comparisonNumber(value); return Number.isFinite(v) ? (v * 100).toFixed(1) + "%" : "—"; }
  function compRows(rows) {
    if (!Array.isArray(rows) || !rows.length) return '<div class="player-empty">No comparison stored.</div>';
    return '<div class="compare-list">' + rows.map(r => {
      const who = [r.years, Number.isFinite(comparisonNumber(r.nhlGp)) ? comparisonNumber(r.nhlGp).toLocaleString() + " NHL GP" : ""].filter(Boolean).join(", ");
      const when = [r.closestAt ? "closest at " + r.closestAt : (r.season || ""), Number.isFinite(comparisonNumber(r.age)) ? "age " + comparisonNumber(r.age) : "", r.league || ""].filter(Boolean).join(" · ");
      const extra = r.line ? statLine(r.line) : [Number.isFinite(comparisonNumber(r.nhlGp)) ? comparisonNumber(r.nhlGp).toLocaleString() + " NHL GP" : "", Number.isFinite(comparisonNumber(r.pointsPer82)) ? comparisonNumber(r.pointsPer82) + " P per 82 later" : ""].filter(Boolean).join(", ");
      return '<div class="compare-row"><div class="compare-sim">' + esc(simPct(r.similarity)) + '</div><div><div class="compare-who">' + esc(r.name || "Unknown") + (who && r.line ? ' <span>(' + esc(who) + ')</span>' : '') + '</div><div class="compare-stats">' + esc([when, extra].filter(Boolean).join(": ")) + '</div></div></div>';
    }).join("") + '</div>';
  }
  function blendRows(blends) {
    if (!Array.isArray(blends) || !blends.length) return '';
    return '<div class="compare-list">' + blends.map(b => '<div class="compare-row"><div class="compare-sim">' + esc(simPct(b.similarity)) + '</div><div class="compare-blend"><strong>' + esc(b.label || "Blend") + ':</strong> ' + esc((Array.isArray(b.parts) ? b.parts : []).map(x => Math.round((comparisonNumber(x.share) || 0) * 100) + "% " + (x.name || "?") + (x.years ? " (" + x.years + ")" : "")).join(" + ")) + '</div></div>').join("") + '</div>';
  }
  function comparisonSection(title, note, body) { return body ? '<section class="panel compare-section"><div class="panel-head"><h3>' + esc(title) + '</h3>' + (note ? '<span class="panel-note">' + esc(note) + '</span>' : '') + '</div>' + body + '</section>' : ''; }
  // The one player list's extra fields: old stats label, why there's no comparison, his own line, his college seasons.
  const oldTag = p => p.old ? ' <span class="old-tag">Old stats: ' + esc(p.old) + "</span>" : "";
  const lineText = x => (x.gp === 1 ? "1 game" : x.gp + " games") + (x.sa ? ", " + Number(x.sa).toLocaleString() + " shots faced, ." + String(Math.round(1000 * x.sv / x.sa)).padStart(3, "0") : Number.isFinite(x.g) ? ", " + x.g + " G, " + x.a + " A" : "");
  // How far to trust each part of a comparison built on college stats, from the test of 2026-12-25. Change the words here; an empty one shows nothing.
  const COLLEGE_NOTES = {
    now: "Approximate. In testing, this put college players in the right order much better than age, position and league alone. But the numbers ran about 17% high for players who started in the AHL or ECHL, and 22% low for those who went straight to the NHL.",
    similar: "Not proven. Testing couldn’t show that this list helps for college players.",
    later: "This is what he’d look like if he makes the NHL. It isn’t a prediction that he will. In testing, it beat an average player his age.",
    old: "His stats are from OLD, too old to say how he’d do in the NHL now or who he plays like. In testing, only “Expected to become” held up on stats that old."
  };
  const isCollege = p => /College/.test(p.current?.label || "");
  const collegeNote = (on, key) => on && COLLEGE_NOTES[key] ? '<p class="compare-line compare-tested">' + esc(COLLEGE_NOTES[key]) + "</p>" : "";
  function noComparison(p) {
    if (!p.why) return "";
    return '<section class="panel compare-section"><div class="panel-head"><h3>No comparison</h3></div><p>' + esc(p.why) + "</p>" + (p.own ? '<p class="compare-line"><strong>' + esc(p.own.league + " " + p.own.season) + ":</strong> " + esc(lineText(p.own)) + "</p>" : "") + "</section>";
  }
  function collegeYears(p) {
    if (!Array.isArray(p.college) || !p.college.length) return "";
    return comparisonSection("His college seasons", p.current && !/College/.test(p.current.label || "") ? "Shown, not used in the comparison" : "", '<div class="compare-list">' + p.college.map(c => '<div class="compare-row"><div class="compare-sim">' + esc(c[0]) + '</div><div><div class="compare-who">' + esc(c[1] || "College") + '</div><div class="compare-stats">' + (c.length > 2 ? esc(lineText({ gp: c[2], g: c[3], a: c[4] })) : "No stats we can use") + "</div></div></div>").join("") + "</div>");
  }
  function prospectBlock(block, heading, old, college) {
    if (!block || typeof block !== "object") return "";
    const jump = block.jumpNow || {}, exp = block.expected || {};
    const chance = comparisonNumber(exp.nhlChance);
    return (heading ? '<section class="panel compare-head"><h3>' + esc(heading) + '</h3>' + (block.summary ? '<p>' + esc(block.summary) + '</p>' : '') + '</section>' : '') +
      comparisonSection(old ? "If he had jumped to the NHL after " + old : "If he jumped to the NHL now", jump.tablesOnly ? "Translation tables alone: " + statLine(jump.tablesOnly) : "", jump.line ? collegeNote(college, "now") + statStrip(jump.line) : "") +
      comparisonSection("Most similar NHL players at that stage", "", jump.comps ? collegeNote(college, "similar") + compRows(jump.comps) : "") +
      comparisonSection("Ways to build him from NHL players", "", jump.blends ? blendRows(jump.blends) : "") +
      (old && !block.expected ? comparisonSection("What he’ll become", "", '<p class="compare-line">Not shown. His stats are too old to look ahead from.</p>') : "") +
      comparisonSection("Expected to become", Number.isFinite(chance) ? "Chance of 100+ NHL games in the next 5 seasons: " + (chance * 100).toFixed(0) + "%" : (exp.nhlChanceNote || ""), exp.line ? collegeNote(college, "later") + (exp.ages ? '<p class="compare-caption">At ages ' + esc(exp.ages) + ', if he plays in the NHL</p>' : '') + statStrip(exp.line) : "") +
      comparisonSection("NHL players with the most similar line at those ages", "", exp.comps ? compRows(exp.comps) : "") +
      comparisonSection("Ways to build that line", "", blendRows(exp.blends)) +
      comparisonSection("Prospects who looked most like him at his age", "And what came next", exp.similarProspects ? compRows(exp.similarProspects) : "");
  }
  // Compared on an older season than his newest stats (a player now in the BCHL, say): his newest line is shown too.
  const newerLine = p => p.old && p.own && p.own.season !== p.old ? '<p class="compare-line"><strong>Newest stats, ' + esc(p.own.league + " " + p.own.season) + ":</strong> " + esc(lineText(p.own)) + ". Not used, because we can’t compare them fairly yet.</p>" : "";
  const draftText = d => Array.isArray(d) ? "drafted " + d[0] + ", #" + d[1] + (d[2] ? " " + d[2] : "") : d ? "first draft in " + d : "";
  function comparisonView(p) {
    const head = '<section class="panel compare-head"><div class="panel-head"><div><h3>' + esc(p.name) + oldTag(p) + '</h3><p>' + esc([p.pos, Number.isFinite(comparisonNumber(p.age)) ? "age " + comparisonNumber(p.age) : "", p.current?.label, draftText(p.draft)].filter(Boolean).join(" · ")) + '</p></div>' + (p.scoring ? '<span class="panel-note">Lines in ' + esc(p.scoring) + ' scoring</span>' : '') + '</div>' + (p.why ? "" : statStrip(p.current?.line) + newerLine(p)) + (isCollege(p) && p.old && !p.prospect?.jumpNow?.line ? collegeNote(true, "old").replace("OLD", esc(p.old)) : "") + '</section>';
    if (p.why) return '<div class="compare-player">' + head + noComparison(p) + collegeYears(p) + '</div>';
    if (p.kind === "prospect") return '<div class="compare-player">' + head + prospectBlock(p.prospect, "", p.old, isCollege(p)) + collegeYears(p) + '</div>';
    const nhl = p.nhl || {};
    const body = comparisonSection("His own NHL seasons", "Most similar first", compRows(nhl.ownSeasons)) +
      comparisonSection("Most similar other NHL players in history", "Each as a whole player, active careers included", compRows(nhl.comps)) +
      comparisonSection("Ways to build him from other players", "Each way uses players the earlier ways don't", blendRows(nhl.blends)) +
      comparisonSection("Expected next season", "", nhl.expectedNext ? statStrip(nhl.expectedNext) : "");
    const look = p.lookBack ? prospectBlock(p.lookBack, p.lookBack.label || "Before his NHL career") : "";
    return '<div class="compare-player">' + head + body + look + collegeYears(p) + '</div>';
  }


  function renderToday(){
    const games=state.today,predicted=games.filter(g=>g.outcome.winner).length,confirmedGoalies=sum(games.map(g=>(goalieName(g.homeGoalie)?1:0)+(goalieName(g.awayGoalie)?1:0))),totalGoalieSlots=games.length*2,betCount=sum(games.map(g=>g.bets.length));
    const dataDate=todayDataDate(),stale=isStaleToday();
    const heading=dataDate?longDate(dataDate):longDate(easternDateKey()),off=stale||!games.length?blackoutFor(easternDateKey()):null;
    const offText=off?"<strong>"+esc(off.name)+(off.open?".":": no NHL games today.")+"</strong>"+(off.back?" Games are back "+esc(longDate(off.back))+".":""):"";
    const pill=(value,label)=>'<div class="day-pill"><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>';
    $("todaySummary").innerHTML='<div class="day-head"><div><p class="eyebrow">'+(stale?"Last available slate":"Tonight's slate")+'</p><h3>'+esc(heading)+'</h3></div><div class="day-pills">'+
      pill(String(games.length),games.length===1?"game":"games")+pill(String(predicted),"predicted")+pill(confirmedGoalies+"/"+totalGoalieSlots,"goalies set")+pill(String(betCount),"model picks")+pill(lastUpdateText(),"last model run")+
      '</div></div>'+(stale&&off?'<div class="stale-banner" role="note">'+offText+' These predictions are from '+esc(longDate(dataDate))+'.</div>':stale?'<div class="stale-banner" role="note"><strong>Not today\'s predictions.</strong> This file is for '+esc(longDate(dataDate))+'. Today\'s forecasts appear after the morning Start Day run.</div>':'');
    $("todayGames").innerHTML=games.length?sortTodayGames(games).map(g=>todayCard(g,games.indexOf(g))).join(""):'<div class="panel empty">'+(off?offText:'No current-day games are available in Game Results.json.')+'</div>';
    setupPlayerPredictionToggles();bindModelPickButtons();
  }
  function teamRow(g,side){
    const abv=side==="home"?g.home:g.away,info=teamInfo(abv),pick=g.outcome.winner===abv;
    const p=side==="home"?g.outcome.homeWinPct:g.outcome.awayWinPct,goalie=goalieName(side==="home"?g.homeGoalie:g.awayGoalie);
    return '<div class="gc-team'+(pick?" is-pick":"")+'">'+teamLogo(abv,40)+'<div class="gc-team-text"><div class="gc-team-name"><strong>'+esc(abv)+'</strong><span>'+esc(info.name)+'</span>'+(side==="home"?'<em class="home-tag">Home</em>':'')+'</div><div class="gc-goalie'+(goalie?"":" tbd")+'">'+(goalie?'<span class="check" aria-hidden="true">✓</span>'+esc(goalie):'Goalie not confirmed')+'</div></div><div class="gc-pct">'+(Number.isFinite(p)?'<strong>'+Math.round(p*100)+'<small>%</small></strong>':'<strong>—</strong>')+(pick?'<span class="pick-tag">Model pick</span>':'')+'</div></div>';
  }
  function topPlayerList(abv,players,scorerNames){
    const top=players.filter(p=>Number.isFinite(p.percentValue)).slice(0,3);
    if(!top.length)return '<div class="tp-team"><div class="tp-head">'+teamLogo(abv,18)+'<span>'+esc(abv)+'</span></div><p class="tp-empty">No player data</p></div>';
    return '<div class="tp-team" style="'+teamVars("team",abv)+'"><div class="tp-head">'+teamLogo(abv,18)+'<span>'+esc(abv)+'</span></div><ol>'+top.map(p=>'<li><span class="tp-name">'+esc(p.name)+(scorerNames.has(p.name)?' <span class="player-badge">Pick</span>':'')+'</span><span class="tp-bar" aria-hidden="true"><i style="width:'+Math.max(2,Math.min(100,p.percentValue)).toFixed(1)+'%"></i></span><b>'+Math.round(p.percentValue)+'%</b></li>').join("")+'</ol></div>';
  }
  function todayCard(g,index){
    const away=g.outcome.awayWinPct,home=g.outcome.homeWinPct,winnerPct=g.outcome.winner===g.home?home:g.outcome.winner===g.away?away:null;
    const tier=gameTier(g,winnerPct),status=gameStatus(g),start=formatStartTimeForViewer(g.startingTime,g.gameDate||"");
    const hasBar=Number.isFinite(away)&&Number.isFinite(home)&&away+home>0,awayW=hasBar?away/(away+home)*100:50;
    const barLabel=hasBar?"Win chance: "+g.away+" "+Math.round(away*100)+"%, "+g.home+" "+Math.round(home*100)+"%":"No win chance stored";
    const shown=projectedShown(g),projected=Number.isFinite(shown.away)&&Number.isFinite(shown.home)?esc(g.away)+' <b>'+fmtProj(shown.away)+'</b> – <b>'+fmtProj(shown.home)+'</b> '+esc(g.home):"—";
    const margin=expectedMargin(g),diff=Number.isFinite(margin)?fixed(margin,2)+" goals":"—";
    return '<article class="game-card gc" style="'+teamVars("away",g.away)+teamVars("home",g.home)+'" aria-label="'+esc(g.away+" at "+g.home)+'">'+
      '<header class="gc-top"><span class="gc-time">'+esc(start)+'</span><span class="gc-status '+status.cls+'">'+esc(status.label)+'</span>'+(g.outcome.winner?'<span class="tier '+tier.cls+'">'+esc(tier.label)+(g.outcome.overtimeWin?" · may go to OT":"")+'</span>':'')+'</header>'+
      '<div class="gc-teams">'+teamRow(g,"away")+teamRow(g,"home")+'</div>'+
      '<div class="winbar'+(hasBar?"":" empty")+'" role="img" aria-label="'+esc(barLabel)+'"><span class="wb-away" style="width:'+awayW.toFixed(1)+'%"></span><span class="wb-home" style="width:'+(100-awayW).toFixed(1)+'%"></span></div>'+
      '<dl class="gc-facts"><div><dt>Projected score</dt><dd>'+projected+'</dd></div><div><dt>Expected margin</dt><dd>'+esc(diff)+'</dd></div><div><dt>Last model run</dt><dd>'+esc(formatStartTimeForViewer(g.timeLastRun,g.gameDate||""))+'</dd></div></dl>'+
      '<section class="gc-players" aria-label="Top point chances"><h4>Top point chances</h4><div class="tp-grid">'+topPlayerList(g.away,g.awayPlayerPredictions,g.awayScorerNames)+topPlayerList(g.home,g.homePlayerPredictions,g.homeScorerNames)+'</div></section>'+
      renderModelPicks(g,index)+playerPredictionsBlock(g,index)+'</article>';
  }
  function playerTeamSection(team, players, scorerNames) {
    const head='<div class="player-team-header" style="'+teamVars("team",team)+'">'+teamLogo(team,22)+'<strong>'+esc(team)+'</strong><span>'+esc(teamInfo(team).name)+'</span><em>'+players.length+' players</em></div>';
    if (!players.length) return '<section class="player-team-section">'+head+'<div class="player-empty">No player prediction data stored for this team.</div></section>';
    return '<section class="player-team-section" style="'+teamVars("team",team)+'">'+head+'<div class="player-list" role="table" aria-label="'+esc(team)+' player predictions"><div class="player-row player-row-head" role="row"><span role="columnheader">Player</span><span role="columnheader">1+ point</span><span role="columnheader">Shots</span><span role="columnheader">Model value</span></div>'+players.map(player => {
      const badge=scorerNames.has(player.name)?'<span class="player-badge">Pick</span>':'';
      const w=Number.isFinite(player.percentValue)?Math.max(1,Math.min(100,player.percentValue)):0;
      return '<div class="player-row'+(badge?" is-pick":"")+'" role="row"><div class="player-name" role="cell"><div class="player-name-line">'+esc(player.name)+badge+'</div></div><div class="player-percent" role="cell"><span class="pp-bar" aria-hidden="true"><i style="width:'+w.toFixed(1)+'%"></i></span><strong>'+esc(player.percentText||"—")+'</strong></div><div class="player-value" role="cell"><strong>'+esc(Number.isFinite(player.expectedShots)?fixed(player.expectedShots,2):"—")+'</strong></div><div class="player-value model" role="cell"><strong>'+esc(Number.isFinite(player.modelValue)?fixed(player.modelValue,4):"—")+'</strong></div></div>';
    }).join("")+'</div></section>';
  }
  function playerPredictionsBlock(g,index,keyPrefix="") {
    const gameKey=keyPrefix+g.away+"@"+g.home,id='player-predictions-'+index,open=state.openPlayerPanels.has(gameKey);
    const total=g.awayPlayerPredictions.length+g.homePlayerPredictions.length;
    return '<button class="player-prediction-toggle" type="button" aria-expanded="'+(open?"true":"false")+'" aria-controls="'+id+'" data-player-toggle="'+id+'" data-game-key="'+esc(gameKey)+'" data-closed-label="'+esc('All player predictions'+(total?' ('+total+')':''))+'">'+(open?"Hide player predictions":'All player predictions'+(total?' ('+total+')':''))+'</button><div id="'+id+'" class="player-predictions'+(open?"":" hidden")+'">'+playerTeamSection(g.away,g.awayPlayerPredictions,g.awayScorerNames)+playerTeamSection(g.home,g.homePlayerPredictions,g.homeScorerNames)+'</div>';
  }
  function setupPlayerPredictionToggles() {
    document.querySelectorAll("[data-player-toggle]").forEach(button => {
      if (button.dataset.toggleBound) return; // Roster Simulation calls this again: never bind a button twice.
      button.dataset.toggleBound = "1";
      button.addEventListener("click", () => {
        const target=$(button.dataset.playerToggle);
        if (!target) return;
        const opening=target.classList.contains("hidden");
        target.classList.toggle("hidden",!opening);
        button.setAttribute("aria-expanded",opening?"true":"false");
        button.textContent=opening?"Hide player predictions":button.dataset.closedLabel||"All player predictions";
        const key=button.dataset.gameKey;if(key){if(opening)state.openPlayerPanels.add(key);else state.openPlayerPanels.delete(key);}
      });
    });
  }
  function populateTeamFilter(){const teams=[...new Set(state.games.flatMap(g=>[g.home,g.away]).filter(t=>t&&t!=="?"))].sort(),select=$("teamFilter"),current=select.value;select.innerHTML='<option value="">All teams</option>'+teams.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join("");select.value=teams.includes(current)?current:"";}
  function applyGameFilters(){const q=$("gameSearch").value.trim().toLowerCase(),team=$("teamFilter").value,from=$("dateFrom").value,to=$("dateTo").value;state.filtered=seasonFilteredGames().filter(g=>{if(team&&g.home!==team&&g.away!==team)return false;if(from&&g.date<from)return false;if(to&&g.date>to)return false;if(q){const text=[g.home,g.away,g.homeGoalie,g.awayGoalie,g.outcome.raw,g.bets.join(" "),...g.homeScorersList,...g.awayScorersList].join(" ").toLowerCase();if(!text.includes(q))return false;}return true;});state.shown=100;renderGamesTable();}
  // One break covers the whole date filter: name it instead of the plain empty message.
  function noGamesText(){
    const from=$("dateFrom").value,to=$("dateTo").value,off=from&&to?blackoutFor(from,to):null;
    if(!off)return "No games match this view.";
    return esc(off.name)+(off.open?".":": no NHL games "+(from===to?"on "+esc(formatDate(from)):"from "+esc(formatDate(from))+" to "+esc(formatDate(to)))+".");
  }
  function expandableGameHistory(games){
    if(!games.length)return'<div class="empty">'+noGamesText()+'</div>';
    return '<div class="game-history-list">'+games.map(g=>{
      const gameSummary=scoredBettingSummary([g]);
      const accuracyMeta=gameSummary.total?gameSummary.correct+' / '+gameSummary.total+' · '+pct(gameSummary.accuracy):'No scored picks';
      const confidence=g.outcome.winner===g.home?g.outcome.homeWinPct:g.outcome.winner===g.away?g.outcome.awayWinPct:null;
      const prediction=(g.outcome.winner||"Unavailable")+(g.outcome.overtimeWin?" — Toss-up, may go to OT":"")+(Number.isFinite(confidence)?" · "+pct(confidence):"");
      const scorers=[...g.awayScorersList,...g.homeScorersList].map(expectedScorerDisplayName).filter(Boolean);
      const margin=expectedMargin(g),diff=Number.isFinite(margin)?fixed(margin,2)+" goals":"—";
      const picks=(g.bets||[]).map((pick,index)=>{
        const result=bettingPickResultLabel(g.correctBettingResults[index]);
        return '<div class="game-history-pick"><span>'+esc(pick)+'</span><span class="bet-result '+result.className+'">'+esc(result.label)+'</span></div>';
      }).join("")||'<div class="empty">No model betting picks stored for this game.</div>';
      return '<details class="game-history-item"><summary class="game-history-summary"><div class="game-history-main"><div class="game-history-match"><span class="bet-caret">›</span><span class="mini-match">'+teamLogo(g.away,20)+esc(g.away)+' <span class="at">@</span> '+teamLogo(g.home,20)+esc(g.home)+'</span></div><span class="game-history-date">'+esc(formatDate(g.date))+'</span></div><span class="game-history-meta"><span class="hist-pick">'+(g.outcome.winner?'Pick '+esc(g.outcome.winner)+(Number.isFinite(confidence)?' · '+Math.round(confidence*100)+'%':''):'No prediction')+'</span><span class="hist-result '+(!gameSummary.total?'r-none':gameSummary.correct===gameSummary.total?'r-won':gameSummary.correct===0?'r-lost':'r-split')+'">'+esc(accuracyMeta)+'</span></span></summary><div class="game-history-details"><div class="game-history-block"><h4>Prediction</h4><p>'+esc(prediction)+'</p></div>'+(function(){const sh=projectedShown(g);return Number.isFinite(sh.away)&&Number.isFinite(sh.home)?'<div class="game-history-block"><h4>Projected score</h4><p>'+esc(g.away)+' '+fmtProj(sh.away)+' – '+fmtProj(sh.home)+' '+esc(g.home)+(g.outcome.overtimeWin?" OTW":"")+'</p></div>':"";})()+(g.final?'<div class="game-history-block"><h4>Final</h4><p>'+esc(g.away)+' '+g.final.awayGoals+' – '+g.final.homeGoals+' '+esc(g.home)+(g.final.lastPeriod!=="REG"?" "+g.final.lastPeriod:"")+'</p></div>':'')+'<div class="game-history-block"><h4>Expected Difference</h4><p>'+esc(diff)+'</p></div><div class="game-history-block"><h4>Away Goalie</h4><p>'+esc(g.awayGoalie||"Not confirmed")+'</p></div><div class="game-history-block"><h4>Home Goalie</h4><p>'+esc(g.homeGoalie||"Not confirmed")+'</p></div><div class="game-history-block full"><h4>Expected Point Scorers</h4><p>'+esc(scorers.length?scorers.join(", "):"No scorer prediction stored for this game.")+'</p></div><div class="game-history-block full"><h4>Model Betting Picks</h4><div class="game-history-picks">'+picks+'</div></div></div></details>';
    }).join("")+'</div>';
  }

  function renderGames(){const seasonGames=seasonFilteredGames();if(!state.filtered.length&&seasonGames.length)state.filtered=[...seasonGames];renderGamesTable();}
  function renderGamesTable(){const shown=state.filtered.slice(0,state.shown);$("gameCountNote").textContent=state.filtered.length.toLocaleString()+" matching games";$("gamesTable").innerHTML=expandableGameHistory(shown);$("loadMoreGames").classList.toggle("hidden",shown.length>=state.filtered.length);}
  function teamAggregates(){const map=new Map();state.games.forEach(g=>{[[g.home,g.homeMSE,g.homeLL],[g.away,g.awayMSE,g.awayLL]].forEach(([team,mse,ll])=>{if(!team||team==="?")return;const r=map.get(team)||{team,games:0,correct:0,total:0,mse:[],ll:[]};r.games++;if(Number.isFinite(g.correct))r.correct+=g.correct;if(Number.isFinite(g.total))r.total+=g.total;if(Number.isFinite(mse))r.mse.push(mse);if(Number.isFinite(ll))r.ll.push(ll);map.set(team,r);});});return[...map.values()].map(r=>({...r,accuracy:r.total?r.correct/r.total:null,mseAvg:avg(r.mse),llAvg:avg(r.ll)})).sort((a,b)=>a.team.localeCompare(b.team));}
  // Moneyline calibration: does "confidence 62%" actually win ~62% of the time?
  // Uses only the stored model output (predicted winner + confidence) and the stored moneyline result.
  function moneylineCalibration(games){
    const rows=[];
    (games||[]).forEach(g=>{
      if(!g.bets.length||!/money\s*line/i.test(g.bets[0]))return;
      const hit=g.correctBettingResults[0];if(hit!==0&&hit!==1)return;
      const p=g.outcome.winner===g.home?g.outcome.homeWinPct:g.outcome.winner===g.away?g.outcome.awayWinPct:null;
      if(!Number.isFinite(p))return;
      rows.push({p,hit,home:g.outcome.winner===g.home});
    });
    const n=rows.length,eps=1e-6;
    const brier=n?sum(rows.map(r=>(r.p-r.hit)**2))/n:null;
    const logLoss=n?sum(rows.map(r=>-(r.hit?Math.log(Math.max(r.p,eps)):Math.log(Math.max(1-r.p,eps)))))/n:null;
    const buckets=[];
    for(let lo=0.5;lo<0.95;lo+=0.05){
      const inB=rows.filter(r=>r.p>=lo-1e-9&&(r.p<lo+0.05-1e-9||(lo>0.89&&r.p>=lo)));
      if(inB.length)buckets.push({lo,n:inB.length,avgConf:sum(inB.map(r=>r.p))/inB.length,winRate:sum(inB.map(r=>r.hit))/inB.length});
    }
    return {n,accuracy:n?sum(rows.map(r=>r.hit))/n:null,avgConfidence:n?sum(rows.map(r=>r.p))/n:null,brier,logLoss,homePickShare:n?rows.filter(r=>r.home).length/n:null,buckets};
  }
  function renderCalibration(){
    const host=$("calibrationPanel");if(!host)return;
    const c=moneylineCalibration(state.games);
    if(!c.n){host.innerHTML='<div class="empty">Not enough scored moneyline picks to measure calibration.</div>';return;}
    const verdict=c.brier>0.25?"Brier above 0.250 means these probabilities scored worse than always saying 50/50.":"Brier below 0.250 means these probabilities scored better than always saying 50/50.";
    host.innerHTML='<div class="metrics">'+
      metric("Moneyline Picks",c.n.toLocaleString(),"Scored picks with a stored confidence")+
      metric("Hit Rate vs Confidence",pct(c.accuracy)+" vs "+pct(c.avgConfidence),"Actual vs average claimed confidence")+
      metric("Brier Score",fixed(c.brier,4),"Coin flip = 0.2500 (lower is better)")+
      metric("Log Loss",fixed(c.logLoss,4),"Coin flip = 0.6931 (lower is better)")+
      metric("Home Picks",pct(c.homePickShare),"Share of picks that were the home team")+
    '</div><p class="panel-note" style="margin:10px 0">'+esc(verdict)+'</p>'+
    '<div class="table-wrap"><table class="data-table" style="min-width:0"><thead><tr><th>Confidence</th><th>Picks</th><th>Avg claimed</th><th>Actual win rate</th></tr></thead><tbody>'+
    c.buckets.map(b=>'<tr><td>'+Math.round(b.lo*100)+'–'+Math.round((b.lo+0.05)*100)+'%</td><td>'+b.n+'</td><td>'+pct(b.avgConf)+'</td><td><strong>'+pct(b.winRate)+'</strong></td></tr>').join("")+'</tbody></table></div>';
  }
  function renderModel(){
    renderCalibration();
    const mse=state.games.flatMap(g=>[g.homeMSE,g.awayMSE]).filter(Number.isFinite),ll=state.games.flatMap(g=>[g.homeLL,g.awayLL]).filter(Number.isFinite),all=aggregateLineAccuracy(state.games);
    $("modelMetrics").innerHTML=metric("Average MSE",fixed(avg(mse),4),mse.length.toLocaleString()+" team-game values")+metric("Average Log Loss",fixed(avg(ll),4),ll.length.toLocaleString()+" team-game values")+metric("Line Accuracy",pct(all.accuracy),all.correct+" of "+all.total+" lines")+metric("Games With MSE",state.games.filter(g=>Number.isFinite(g.homeMSE)||Number.isFinite(g.awayMSE)).length.toString(),"Historical games")+metric("Games With Log Loss",state.games.filter(g=>Number.isFinite(g.homeLL)||Number.isFinite(g.awayLL)).length.toString(),"Historical games");
    lineChart("modelChart",dailySeries(),[{label:"Average MSE",value:r=>r.mseAvg},{label:"Average Log Loss",value:r=>r.llAvg}]);
    const teams=teamAggregates();$("teamModelTable").innerHTML=teams.length?'<div class="table-wrap"><table class="data-table" style="min-width:0"><thead><tr><th>Team</th><th>MSE</th><th>Log Loss</th></tr></thead><tbody>'+teams.map(r=>'<tr><td class="team">'+esc(r.team)+'</td><td>'+fixed(r.mseAvg,4)+'</td><td>'+fixed(r.llAvg,4)+'</td></tr>').join("")+'</tbody></table></div>':'<div class="empty">No team model metrics are available.</div>';
    $("teamCards").innerHTML=teams.map(r=>'<article class="team-card"><div class="team-card-head"><h4>'+esc(r.team)+'</h4><span class="big">'+pct(r.accuracy)+'</span></div><dl><dt>Games</dt><dd>'+r.games+'</dd><dt>Correct / Total Lines</dt><dd>'+r.correct+' / '+r.total+'</dd><dt>Average MSE</dt><dd>'+fixed(r.mseAvg,4)+'</dd><dt>Average Log Loss</dt><dd>'+fixed(r.llAvg,4)+'</dd></dl></article>').join("")||'<div class="empty">No team data available.</div>';
  }
  function scoredBettingSummary(games) {
    let correct=0,total=0;
    (games||[]).forEach(g=>{
      const lines=Array.isArray(g.bets)?g.bets:[];
      const scored=Array.isArray(g.correctBettingResults)?g.correctBettingResults:[];
      lines.forEach((line,index)=>{
        const result=scored[index];
        if(!Number.isFinite(result))return;
        total+=1;
        if(result===1)correct+=1;
      });
    });
    return {correct,total,accuracy:total?correct/total:null};
  }
  function bettingPickResultLabel(value) {
    return !Number.isFinite(value)?{label:"Pending",className:"pending"}:value===1?{label:"Won",className:"won"}:{label:"Lost",className:"lost"};
  }
  function historicalBettingTable(games) {
    const rows=(games||[]).filter(g=>g.bets.length||g.correctBettingResults.length);
    if(!rows.length)return'<div class="empty">No historical betting fields are available yet.</div>';
    const byDate=new Map();
    rows.forEach(g=>{
      const key=g.date||"";
      if(!byDate.has(key))byDate.set(key,[]);
      byDate.get(key).push(g);
    });
    const dates=[...byDate.keys()].sort((a,b)=>b.localeCompare(a));
    return '<div class="bet-history">'+dates.map(date=>{
      const dayGames=byDate.get(date);
      const day=scoredBettingSummary(dayGames);
      const dayMeta=day.total?day.correct+' / '+day.total+' · '+pct(day.accuracy):'No scored picks';
      return '<details class="bet-day"><summary class="bet-day-summary"><strong><span class="bet-caret">›</span>'+esc(formatDate(date))+'</strong><span class="bet-summary-meta">'+esc(dayMeta)+'</span></summary><div class="bet-games">'+dayGames.map(g=>{
        const game=scoredBettingSummary([g]);
        const gameMeta=game.total?game.correct+' / '+game.total+' · '+pct(game.accuracy):'No scored picks';
        const picks=(g.bets||[]).map((pick,index)=>{
          const result=bettingPickResultLabel(g.correctBettingResults[index]);
          return '<div class="bet-pick"><span class="bet-pick-name">'+esc(pick)+'</span><span class="bet-result '+result.className+'">'+esc(result.label)+'</span></div>';
        }).join("")||'<div class="empty">No model picks stored for this game.</div>';
        return '<details class="bet-game"><summary class="bet-game-summary"><span class="match"><span class="bet-caret">›</span>'+esc(g.away)+' @ '+esc(g.home)+'</span><span class="bet-summary-meta">'+esc(gameMeta)+'</span></summary><div class="bet-picks">'+picks+'</div></details>';
      }).join("")+'</div></details>';
    }).join("")+'</div>';
  }

  function renderBetting(){
    renderSelectedModelPicks();
    const personalRecords=allPersonalPickRecords(),daily=personalDailySeries(personalRecords);
    renderPersonalPickMetricCards("bettingMetrics");
    percentageLineChart("bettingAccuracyChart",cumulativeAccuracySeries(daily),"My Accuracy");
    percentageLineChart("bettingDailyAccuracyChart",daily,"My Daily Accuracy");
    $("bettingRecentWindows").innerHTML=personalWindowRows(personalRecords);
    $("bettingTable").innerHTML=personalPickTable(personalRecords);
  }
  function renderAll(){state.filtered=[...seasonFilteredGames()];renderOverview();renderToday();renderGames();renderBetting();if(state.isAdmin)renderModel();}
  function rerenderCharts(id){document.dispatchEvent(new CustomEvent("nhla:view",{detail:id}));if(!state.games.length)return;if(id==="overview")renderOverview();else if(id==="betting")renderBetting();else if(id==="model"&&state.isAdmin)renderModel();}
  function switchView(id){if(id==="model"&&!state.isAdmin)id="overview";document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===id));document.querySelectorAll(".tab").forEach(b=>{const on=b.dataset.view===id;b.classList.toggle("active",on);b.setAttribute("aria-selected",on?"true":"false");b.tabIndex=on?0:-1;});history.replaceState(null,"","#"+id);rerenderCharts(id);if(id==="compare"&&!compareOpened){compareOpened=true;searchPlayerComparisons();}if(id==="roster"&&!sim.opened){sim.opened=true;loadMatchupIndex();crOpen();}window.scrollTo({top:0,behavior:"smooth"});}
  let resizeTimer;window.addEventListener("resize",()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>rerenderCharts(document.querySelector(".view.active")?.id),200);});
  document.querySelector(".tabs")?.addEventListener("keydown",event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    const tabs=[...document.querySelectorAll(".tab:not(.hidden)")],at=tabs.indexOf(document.activeElement);if(at<0)return;
    event.preventDefault();
    const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(at+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
    tabs[next].focus();switchView(tabs[next].dataset.view);
  });
  document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>switchView(btn.dataset.view)));
  $("backBtn").addEventListener("click",()=>location.href="../");$("refreshBtn").addEventListener("click",()=>{loadData();if(location.hash==="#compare"){clearTimeout(compareTimer);searchPlayerComparisons(true);}if(location.hash==="#roster"&&sim.opened){loadMatchupIndex(true);if(!cr.current)crOpen(true);}});
  ["gameSearch","teamFilter","dateFrom","dateTo"].forEach(id=>$(id).addEventListener(id==="gameSearch"?"input":"change",applyGameFilters));
  $("gamesSeason").addEventListener("change",event=>setSelectedSeason(event.target.value));
  $("overviewSeason").addEventListener("change",event=>{OV.season=event.target.value;OV.month="";renderOverview();});
  $("pkSort").addEventListener("change",event=>{OV.pkSort=event.target.value;OV.pkShown=PK_PAGE;renderPickList();});
  $("pickSave").addEventListener("click",savePickCut);$("pickReset").addEventListener("click",resetPickCut);
  $("pickConv")?.addEventListener("toggle",()=>{if($("pickConv").open){renderPickConv();$("pickConvGrid")?.querySelector(".ov-selected")?.scrollIntoView({block:"nearest"});}});
  window.addEventListener("resize",()=>{if($("pickConv")?.open)renderPickConvChart();});
  $("pickInput").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();savePickCut();}});
  $("pickInput").addEventListener("input",()=>{const v=accClean($("pickInput").value),table=tableReady(OV.cutTable)?OV.cutTable:null;if(!table){renderPickControl("Replay data is still loading. Try again in a moment.",false);return;}const bad=v===null||v<table.lo||v>table.hi;renderPickControl(bad?rangeMessage(v,table):v===OV.targetAcc?undefined:"Not saved yet. Press Save to use "+pickLabel(v)+".",bad);});
  renderPickControl();
  $("pkGames").addEventListener("click",()=>switchView("games"));
  $("pkMore").addEventListener("click",()=>{OV.pkShown+=PK_PAGE;renderPickList();});
  $("overviewMonth").addEventListener("change",event=>{OV.month=event.target.value;renderOverview();});
  $("ovMonths").addEventListener("click",event=>{const b=event.target.closest("[data-month],[data-season]");if(!b)return;if(b.dataset.season){OV.season=b.dataset.season;OV.month="";}else OV.month=OV.month===b.dataset.month?"":b.dataset.month;renderOverview();});
  $("clearFilters").addEventListener("click",()=>{$("gameSearch").value="";$("teamFilter").value="";$("dateFrom").value="";$("dateTo").value="";applyGameFilters();});
  $("loadMoreGames").addEventListener("click",()=>{state.shown+=100;renderGamesTable();});
  window.NHLA={teamLogo,teamInfo,loadBlackouts,blackoutFor};
  $("compareSearch").addEventListener("input",queueComparisonSearch);
  $("compareMatches").addEventListener("scroll",compareMatchesScrolled,{passive:true});
  const initial=location.hash.slice(1);if(["overview","podds","today","future","games","model","betting","roster","compare","draft","prospects"].includes(initial))switchView(initial);
  loadSelectedPicks();
  setupRosterSimulation();
  resolveAdminAccess().then(async isAdmin=>{state.isAdmin=isAdmin;applyAdminAccess();await loadAccountPickHistory();if(state.games.length)renderAll();}).catch(()=>{state.isAdmin=false;applyAdminAccess();});
  loadData().catch(error=>{console.error(error);setStatus("NHL Analytics could not initialize. "+error.message,"bad");$("refreshBtn").disabled=false;});
})();