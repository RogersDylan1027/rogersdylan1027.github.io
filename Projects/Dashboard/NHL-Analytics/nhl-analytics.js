(() => {
  "use strict";
  const VERSION = "0.6.1";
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
  function setupRosterSimulation() {
    const frame = $("rosterFrame"), loading = $("rosterLoading");
    if (!frame || !loading) return;
    frame.addEventListener("load", () => loading.classList.add("hidden"));
  }

  // "no-cache" = always revalidate (ETag / If-Modified-Since) but reuse the body on a 304. The old
  // "?t=" + "no-store" combination re-downloaded the full 3.7 MB All Results.json on every load and Refresh.
  async function fetchJson(url) { const response=await fetch(url,{cache:"no-cache"}); if(!response.ok) throw new Error(response.status+" "+response.statusText); return response.json(); }
  async function loadData() {
    $("refreshBtn").disabled=true; setStatus("Loading NHL prediction data…","");
    const [historyResult,todayResult]=await Promise.allSettled([fetchJson(HISTORY_URL),fetchJson(TODAY_URL)]);
    if(historyResult.status==="fulfilled"&&Array.isArray(historyResult.value)){state.history=historyResult.value;state.games=state.history.flatMap(day=>Array.isArray(day?.games)?day.games.map(g=>normalizeGame(g,day.date||"")):[]);state.games.sort((a,b)=>(b.date||"").localeCompare(a.date||"")||String(b.startingTime||"").localeCompare(String(a.startingTime||"")));}else{state.history=[];state.games=[];}
    state.today=todayResult.status==="fulfilled"&&Array.isArray(todayResult.value)?todayResult.value.map(g=>normalizeGame(g,"")):[];
    state.loadedAt=new Date();state.shown=100;populateTeamFilter();populateSeasonSelectors();await loadOfficialFinals();await loadAccountPickHistory();renderAll();
    if(state.today.length&&isStaleToday())setStatus("Game Results.json is from "+formatDate(todayDataDate())+", not today. Showing the last available predictions.","warn");else if(state.games.length&&state.today.length)setStatus("Historical and current-day NHL data loaded.","good");else if(state.games.length||state.today.length)setStatus("Part of the NHL data loaded. One source is currently unavailable.","warn");else setStatus("NHL data could not be loaded. Check the JSON outputs and try again.","bad");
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
  // ---- Overview (0.5.0): "Live record" vs "Current model (replay)", every stat from one source per view ----
  const REPLAY_BASE = "./data/replay/", RESULTS_BASE = "./data/results/";
  const OV = { mode: "live", season: currentSeasonKey(), month: "", index: null, files: new Map(), official: null, officialFiles: new Map(), seq: 0, rows: [], pkShown: 40, pkFilter: "all", pkSort: "new" };
  const ML_BUCKETS = [[0.5,0.525,"50–52.5% (toss-up)"],[0.525,0.55,"52.5–55%"],[0.55,0.6,"55–60%"],[0.6,0.65,"60–65%"],[0.65,0.7,"65–70%"],[0.7,1.0001,"70%+"]];
  const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const monthLabel = ym => { const [y,m] = String(ym).split("-"); return MONTH_NAMES[Number(m)-1] + " " + y; };
  const seasonFileKey = key => { const m = String(key).match(/^(\d{4})-\d{2}$/); return m ? m[1] + String(Number(m[1]) + 1) : ""; };
  const shiftDate = (dateText, days) => { const d = new Date(dateText + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  async function replayIndex() { if (!OV.index) OV.index = await fetchJson(REPLAY_BASE + "index.json"); return OV.index; }
  function replaySeason(key) {
    const f = seasonFileKey(key);
    if (!OV.files.has(f)) OV.files.set(f, fetchJson(REPLAY_BASE + "season-" + f + ".json").catch(e => { OV.files.delete(f); throw e; }));
    return OV.files.get(f);
  }
  const replaySeasonKeys = () => (OV.index?.seasons || []).map(s => s.label).sort().reverse();
  const liveSeasonKeys = () => availableSeasons();
  function ovSeasonKeys() { return OV.mode === "replay" ? replaySeasonKeys() : liveSeasonKeys(); }
  // One row per game: {date, home, away, pHome, pickHome, y (1 home won, 0 away won, null unknown), ot}
  const REPLAY_DAY = 864e5;
  async function officialIndex() { if (!OV.official) OV.official = fetchJson(RESULTS_BASE + "index.json").catch(e => { OV.official = null; throw e; }); return OV.official; }
  function officialSeason(key) {
    const f = seasonFileKey(key);
    if (!OV.officialFiles.has(f)) OV.officialFiles.set(f, fetchJson(RESULTS_BASE + "season-" + f + ".json").catch(e => { OV.officialFiles.delete(f); throw e; }));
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
  const replayLookup = files => pairLookup(files, r => r[1] + "|" + r[2]);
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
  const playerNameOf = text => String(text || "").split(",")[0].trim();
  function livePlayerPicks(g, mlHit, hasMl) {
    const lines = Array.isArray(g.bets) ? g.bets : [], scored = Array.isArray(g.correctBettingResults) ? g.correctBettingResults : [];
    const names = [...(g.homeScorersList || []), ...(g.awayScorersList || [])].map(playerNameOf).filter(Boolean);
    const perPlayer = [];
    lines.forEach((line, i) => { if (i === 0 && hasMl) return; if (scored[i] === 0 || scored[i] === 1) perPlayer.push({ name: bettingLinePlayerName(line), hit: scored[i] === 1 }); });
    return { names, perPlayer: perPlayer.length ? perPlayer : null };
  }
  function liveGames(games, official, replayRows) {
    return games.map(g => {
      const o = g.outcome || {}, pHome = num(o.homeWinPct);
      const pickHome = o.winner === g.home ? true : o.winner === g.away ? false : null;
      const r = official ? official(g.date, g.home, g.away) : null;
      const c = replayRows ? replayRows(g.date, g.home, g.away) : null;
      const lines = Array.isArray(g.bets) ? g.bets : [], hasMl = lines.length > 0 && /money\s*line/i.test(lines[0]);
      let kind = "nofinal", y = null, ot = false, homeGoals = null, awayGoals = null, lastPeriod = "REG";
      // Only the official API's gameType decides this: 1 = preseason (listed, never scored), 2 = regular season, 3 = playoffs.
      if (r && r[6] === 1) kind = "preseason";
      else if (r) {
        kind = r[6] === 3 ? "playoffs" : "regular";
        const fin = noTieFinal(r[4], r[3], r[4] > r[3] || (r[4] === r[3] ? null : false), r[5] || "REG");
        // If the official row were somehow still tied, prefer the published pick only as a last resort — official scores already include the SO goal.
        const broken = (fin.homeGoals === fin.awayGoals && r[4] === r[3]) ? noTieFinal(r[4], r[3], pickHome, fin.lastPeriod === "REG" ? "SO" : fin.lastPeriod) : fin;
        homeGoals = broken.homeGoals; awayGoals = broken.awayGoals; lastPeriod = broken.lastPeriod; ot = broken.ot;
        y = homeGoals > awayGoals ? 1 : 0;
      }
      // Player picks: rows with bettingLines list them after the moneyline; older rows (to March 2026) count the listed
      // expected scorers in totalLines/correctLines next to the moneyline. Either way hits = stored correct minus the moneyline hit.
      let player = null, pp = null;
      if (y !== null && pickHome !== null) {
        const mlHit = (y === 1) === pickHome ? 1 : 0;
        const picks = lines.length ? lines.length - (hasMl ? 1 : 0) : num(g.totalLines) - 1;
        const stored = lines.length ? num(g.correctBettingLines) : num(g.correctLines);
        const hits = Number.isFinite(stored) ? stored - (lines.length && !hasMl ? 0 : mlHit) : NaN;
        if (Number.isFinite(picks) && picks > 0 && hits >= 0 && hits <= picks) { player = { picks, hits }; pp = { ...livePlayerPicks(g, mlHit, hasMl), picks, hits }; }
      }
      const nHome = g.homePlayerPredictions?.length || 0, nAway = g.awayPlayerPredictions?.length || 0;
      const mseH = num(g.homeMeanSquaredError), mseA = num(g.awayMeanSquaredError), llH = num(g.homeLogLoss), llA = num(g.awayLogLoss);
      return { date: g.date, home: g.home, away: g.away, pHome: Number.isFinite(pHome) ? pHome : null, pickHome, y, ot, homeGoals, awayGoals, lastPeriod, kind, tag: o.overtimeWin ? "OTW" : "", player, pp,
        cmp: c ? { pHome: c[3] / 10000, pickHome: c[3] >= 5000 } : null,
        pointErr: Number.isFinite(mseH) && Number.isFinite(mseA) && nHome + nAway ? { n: nHome + nAway, sq: mseH * nHome + mseA * nAway, ll: Number.isFinite(llH) && Number.isFinite(llA) ? llH * nHome + llA * nAway : null } : null };
    });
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
  function pointStatsReplay(days) {
    const o = { playerGames: 0, sq: 0, ll: 0, picks: 0, hits: 0, buckets: Array.from({ length: 10 }, (_, i) => ({ lo: i / 10, n: 0, conf: 0, hits: 0 })) };
    days.forEach(d => {
      o.playerGames += d[0]; o.sq += d[1]; o.ll += d[2]; o.picks += d[3]; o.hits += d[4];
      for (let i = 0; i < 10; i++) { const b = o.buckets[i]; b.n += d[5 + i * 3]; b.conf += d[6 + i * 3]; b.hits += d[7 + i * 3]; }
    });
    return o;
  }
  function pointStatsLive(rows) {
    const o = { playerGames: 0, sq: 0, ll: 0, llN: 0, picks: 0, hits: 0, first: null };
    rows.forEach(r => {
      if (r.player && r.kind === "regular") { o.picks += r.player.picks; o.hits += r.player.hits; if (!o.first || r.date < o.first) o.first = r.date; }
      if (r.pointErr && r.kind === "regular") { o.playerGames += r.pointErr.n; o.sq += r.pointErr.sq; if (Number.isFinite(r.pointErr.ll)) { o.ll += r.pointErr.ll; o.llN += r.pointErr.n; } }
    });
    return o;
  }
  async function overviewData() {
    const seasons = OV.season ? [OV.season] : ovSeasonKeys();
    if (OV.mode === "replay") {
      const files = await Promise.all(seasons.map(replaySeason));
      const days = files.flatMap(f => Object.entries(f.pointDays || {}));
      return { rows: replayGames(files), pointDays: days, files };
    }
    const live = OV.season ? seasonFilteredGamesFor(OV.season) : state.games;
    const needed = [...new Set(live.map(g => seasonKeyFromDate(g.date)))];
    let official = null, officialError = "";
    try {
      const idx = await officialIndex();
      official = officialLookup(await Promise.all(needed.filter(k => (idx.seasons || []).some(x => x.label === k)).map(officialSeason)));
    } catch (e) { officialError = e.message; }
    const replayFiles = await Promise.all(needed.filter(k => replaySeasonKeys().includes(k)).map(k => replaySeason(k).catch(() => null)));
    if (official) attachOfficialFinals(official);
    return { rows: liveGames(live, official, replayFiles.some(Boolean) ? replayLookup(replayFiles.filter(Boolean)) : null), officialError };
  }
  function seasonFilteredGamesFor(key) { return state.games.filter(g => seasonKeyFromDate(g.date) === key); }
  function populateOverviewControls() {
    const seasons = ovSeasonKeys();
    if (OV.season && !seasons.includes(OV.season)) OV.season = seasons[0] || "";
    const sel = $("overviewSeason");
    sel.innerHTML = '<option value="">All seasons</option>' + seasons.map(s => '<option value="' + esc(s) + '">' + esc(s.replace("-", "–")) + '</option>').join("");
    sel.value = OV.season;
    document.querySelectorAll("#ovMode [data-mode]").forEach(b => { const on = b.dataset.mode === OV.mode; b.setAttribute("aria-checked", on ? "true" : "false"); b.classList.toggle("active", on); b.tabIndex = on ? 0 : -1; });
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
  function monthTable(rows, pointDays, mode, bySeason) {
    const groups = new Map(), keyOf = d => bySeason ? seasonKeyFromDate(d) : d.slice(0, 7);
    rows.forEach(r => { const k = keyOf(r.date); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    const keys = [...groups.keys()].sort().reverse();
    if (!keys.length) return '<div class="empty">No games in this selection.</div>';
    return '<div class="table-wrap"><table class="data-table ov-table"><thead><tr><th>' + (bySeason ? "Season" : "Month") + '</th><th>Games</th><th>Moneyline</th><th>Accuracy</th><th>Brier</th><th>Log loss</th><th>Player picks</th></tr></thead><tbody>' + keys.map(k => {
      const s = moneylineStats(groups.get(k));
      const p = mode === "replay" ? pointStatsReplay(pointDays.filter(([d]) => keyOf(d) === k).map(([, v]) => v)) : pointStatsLive(groups.get(k));
      const sel = !bySeason && OV.month === k ? ' class="ov-selected"' : '';
      return '<tr' + sel + '><td class="nowrap"><button type="button" class="link-btn" ' + (bySeason ? 'data-season="' + k + '">' + esc(k.replace("-", "–")) : 'data-month="' + k + '">' + esc(monthLabel(k))) + '</button></td><td>' + s.games + '</td><td>' + (s.scored ? s.correct + "–" + (s.scored - s.correct) : "—") + '</td><td><strong>' + pct(s.accuracy) + '</strong></td><td>' + fixed(s.brier, 4) + '</td><td>' + fixed(s.logLoss, 4) + '</td><td>' + (p.picks ? p.hits + " of " + p.picks + " (" + pct(p.hits / p.picks) + ")" : "—") + '</td></tr>';
    }).join("") + '</tbody></table></div>';
  }
  function bucketTable(buckets, labelFn, note) {
    return '<div class="table-wrap"><table class="data-table ov-table"><thead><tr><th>' + note + '</th><th>Picks</th><th>Avg chance</th><th>Actual</th></tr></thead><tbody>' + buckets.filter(b => b.n).map(b => '<tr><td class="nowrap">' + esc(labelFn(b)) + '</td><td>' + b.n.toLocaleString() + '</td><td>' + pct(b.conf / b.n) + '</td><td><strong>' + pct(b.hits / b.n) + '</strong></td></tr>').join("") + '</tbody></table></div>';
  }
  // ---- Pick-by-pick results list (restored in 0.5.1): one row per game for the selected record, season and month ----
  const PK_PAGE = 40;
  const pickRowMark = r => {
    if (r.kind === "preseason") return { cls: "na", text: "Preseason, not scored" };
    if (r.kind === "playoffs") return r.y === 0 || r.y === 1 ? { cls: (r.y === 1) === r.pickHome ? "hit" : "miss", text: ((r.y === 1) === r.pickHome ? "Hit" : "Miss") + " · playoffs, not counted" } : { cls: "na", text: "No official result" };
    if ((r.y !== 0 && r.y !== 1) || r.pickHome === null) return { cls: "na", text: r.pickHome === null ? "No pick" : "No official result" };
    return (r.y === 1) === r.pickHome ? { cls: "hit", text: "Hit" } : { cls: "miss", text: "Miss" };
  };
  const pickConf = r => Number.isFinite(r.pHome) && r.pickHome !== null ? (r.pickHome ? r.pHome : 1 - r.pHome) : null;
  function pickRowHtml(r) {
    const mark = pickRowMark(r), conf = pickConf(r), pickTeam = r.pickHome === null ? "—" : r.pickHome ? r.home : r.away;
    const scored = r.homeGoals !== null && r.homeGoals !== undefined;
    const winner = scored ? (r.homeGoals > r.awayGoals ? r.home : r.away) : "";
    const side = (team, goals) => '<span class="' + (winner === team ? "pk-win" : "") + '">' + esc(team) + (scored ? " " + goals : "") + '</span>';
    const finalNote = scored && r.ot ? ' <span class="pk-ot">' + (r.lastPeriod === "SO" ? "SO" : "OT") + '</span>' : "";
    const tag = r.tag === "OTW" ? '<span class="pk-tag">OTW · toss-up</span>' : (conf !== null && conf < TOSS_UP_WIN_PCT ? '<span class="pk-tag">Toss-up</span>' : "");
    let cmp = "";
    if (r.cmp && r.pickHome !== null) {
      const cTeam = r.cmp.pickHome ? r.home : r.away, cConf = r.cmp.pickHome ? r.cmp.pHome : 1 - r.cmp.pHome, same = r.cmp.pickHome === r.pickHome;
      const cHit = (r.y === 0 || r.y === 1) && r.kind === "regular" ? ((r.y === 1) === r.cmp.pickHome ? " ✓" : " ✗") : "";
      cmp = '<div class="pk-cmp">Current model: <strong>' + esc(cTeam) + '</strong> ' + pct(cConf) + cHit + ' <span class="' + (same ? "pk-same" : "pk-diff") + '">' + (same ? "same pick" : "different pick") + '</span></div>';
    }
    let players = "";
    if (r.pp) {
      if (r.pp.perPlayer && r.pp.perPlayer.length) {
        players = '<div class="pk-players"><span class="pk-plabel">+1 Point picks</span>' + r.pp.perPlayer.map(p => '<span class="pk-chip ' + (p.hit ? "hit" : "miss") + '">' + esc(p.name) + (p.team ? " (" + esc(p.team) + ")" : "") + (Number.isFinite(p.chance) ? " " + pct(p.chance) : "") + (p.hit ? " ✓" : " ✗") + '</span>').join("") + '</div>';
      } else if (r.pp.picks) {
        players = '<div class="pk-players"><span class="pk-plabel">Player picks</span>' + r.pp.hits + ' of ' + r.pp.picks + ' listed scorers got a point' + (r.pp.names?.length ? ': ' + esc(r.pp.names.join(", ")) : "") + '</div>';
      }
    }
    return '<article class="pk-row ' + mark.cls + '"><div class="pk-main"><span class="pk-date">' + esc(formatDate(r.date)) + '</span><span class="pk-match">' + side(r.away, r.awayGoals) + (scored ? " – " : " @ ") + side(r.home, r.homeGoals) + finalNote + '</span><span class="pk-result ' + mark.cls + '">' + esc(mark.text) + '</span></div>' +
      '<div class="pk-pick">Pick: <strong>' + esc(pickTeam) + '</strong> ' + (conf !== null ? pct(conf) : "") + ' ' + tag + '</div>' + cmp + players + '</article>';
  }
  function pickRowsFiltered() {
    let rows = OV.rows.filter(r => OV.pkFilter === "all" || (OV.pkFilter === "hit" && pickRowMark(r).cls === "hit") || (OV.pkFilter === "miss" && pickRowMark(r).cls === "miss") ||
      (OV.pkFilter === "toss" && (r.tag === "OTW" || (pickConf(r) !== null && pickConf(r) < TOSS_UP_WIN_PCT))) || (OV.pkFilter === "diff" && r.cmp && r.pickHome !== null && r.cmp.pickHome !== r.pickHome) || (OV.pkFilter === "players" && r.pp));
    rows = [...rows].sort((a, b) => (OV.pkSort === "old" ? 1 : -1) * (a.date.localeCompare(b.date) || (a.home + a.away).localeCompare(b.home + b.away)));
    return rows;
  }
  function renderPickList() {
    const host = $("pkList"); if (!host) return;
    const all = OV.rows, rows = pickRowsFiltered(), shown = rows.slice(0, OV.pkShown);
    const hasCmp = all.some(r => r.cmp), hasPlayers = all.some(r => r.pp);
    const opts = [["all", "All games"], ["hit", "Hits"], ["miss", "Misses"], ["toss", "Toss-ups"]].concat(hasCmp ? [["diff", "Live ≠ current model"]] : []).concat(hasPlayers ? [["players", "With player picks"]] : []);
    if (!opts.some(o => o[0] === OV.pkFilter)) OV.pkFilter = "all";
    $("pkFilter").innerHTML = opts.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join(""); $("pkFilter").value = OV.pkFilter; $("pkSort").value = OV.pkSort;
    const pre = all.filter(r => r.kind === "preseason").length;
    $("pkNote").textContent = rows.length.toLocaleString() + " game" + (rows.length === 1 ? "" : "s") + (OV.mode === "live" ? " · live picks vs official finals" + (hasCmp ? ", current-model pick alongside" : "") : " · current-model replay pick for every game") + (pre ? " · " + pre + " preseason listed, not scored" : "");
    host.innerHTML = shown.length ? shown.map(pickRowHtml).join("") : '<div class="empty">No games match this filter.</div>';
    const more = $("pkMore"); more.classList.toggle("hidden", rows.length <= shown.length); more.textContent = "Show " + Math.min(PK_PAGE, rows.length - shown.length) + " more (" + (rows.length - shown.length).toLocaleString() + " left)";
  }
  function renderOverviewBody(data) {
    const mode = OV.mode;
    populateMonthSelect(data.rows);
    const rows = OV.month ? data.rows.filter(r => r.date.startsWith(OV.month)) : data.rows;
    OV.rows = rows; OV.pkShown = PK_PAGE; renderPickList();
    const days = mode === "replay" ? (OV.month ? data.pointDays.filter(([d]) => d.startsWith(OV.month)) : data.pointDays) : null;
    const s = moneylineStats(rows);
    const scope = (OV.season ? OV.season.replace("-", "–") : "All seasons") + (OV.month ? ", " + monthLabel(OV.month) : "");
    const span = rows.length ? formatDate(rows.map(r => r.date).sort()[0]) + " – " + formatDate(rows.map(r => r.date).sort().at(-1)) : "no games";
    $("overviewDescription").textContent = mode === "replay"
      ? "The current model re-run walk-forward over every game: " + scope + " (" + span + ")."
      : "What was actually published in All Results.json, re-scored from the raw rows: " + scope + " (" + span + ").";
    $("overviewMetrics").innerHTML =
      metric("Moneyline Accuracy", pct(s.accuracy), s.scored ? s.correct + " of " + s.scored + " picks (" + s.correct + "–" + (s.scored - s.correct) + ")" : "No scored games") +
      metric("Brier Score", fixed(s.brier, 4), "Coin flip = 0.2500, lower is better") +
      metric("Log Loss", fixed(s.logLoss, 4), "Coin flip = 0.6931, lower is better") +
      metric("Toss-ups", s.scored ? pct(s.toss.n / s.scored) : "—", s.toss.n ? "Favourite under 52.5%; " + s.toss.correct + " of " + s.toss.n + " won" : "No toss-ups") +
      metric("Home Picks", pct(s.homePickShare), s.unscored ? s.unscored + " game" + (s.unscored === 1 ? "" : "s") + " without an official result" : (s.other ? s.other + " preseason or playoff game" + (s.other === 1 ? "" : "s") + " listed, not counted" : "Share of picks on the home team"));
    let pointHtml;
    if (mode === "replay") {
      const p = pointStatsReplay(days.map(([, v]) => v));
      pointHtml = metric("+1 Point Picks", p.picks ? pct(p.hits / p.picks) : "—", p.picks ? p.hits + " of " + p.picks + " picks hit (chance ≥ " + Math.round((OV.index?.pickMin || 0.668) * 1000) / 10 + "%)" : "No picks") +
        metric("Player Games", p.playerGames.toLocaleString(), "Skater games with a 1+ point chance") +
        metric("Point Brier", p.playerGames ? fixed(p.sq / p.playerGames, 4) : "—", "1+ point chance vs result, lower is better") +
        metric("Point Log Loss", p.playerGames ? fixed(p.ll / p.playerGames, 4) : "—", "Lower is better");
      $("ovPointCalibration").innerHTML = p.playerGames ? bucketTable(p.buckets, b => Math.round(b.lo * 100) + "–" + Math.round(b.lo * 100 + 10) + "%", "1+ point chance") : '<div class="empty">No player games in this selection.</div>';
      $("ovPointCalibrationNote").textContent = "Replay 1+ point chances vs how often the player scored";
    } else {
      const p = pointStatsLive(rows);
      pointHtml = metric("Player Pick Accuracy", p.picks ? pct(p.hits / p.picks) : "—", p.picks ? p.hits + " of " + p.picks + " listed scorers got a point" : "No player picks were published in this selection") +
        metric("Player Games", p.playerGames.toLocaleString(), "Players with a stored point chance") +
        metric("Point MSE (stored)", p.playerGames ? fixed(p.sq / p.playerGames, 4) : "—", "Expected vs actual points, player-weighted; not a Brier score") +
        metric("Point Log Loss (stored)", p.llN ? fixed(p.ll / p.llN, 4) : "—", "As stored by Check Results, player-weighted");
      $("ovPointCalibration").innerHTML = '<div class="empty">Per-player chances are only bucketed in the replay. Switch to Current model (replay) to see point calibration.</div>';
      $("ovPointCalibrationNote").textContent = "Available in the replay";
    }
    $("ovPointMetrics").innerHTML = pointHtml;
    const series = cumulativeSeries(rows, !OV.season && !OV.month);
    lineChart("accuracyChart", series, [{ label: "Cumulative moneyline accuracy", value: r => Number.isFinite(r.cumulativeAccuracy) ? r.cumulativeAccuracy * 100 : null }], 100, { percentAxis: true, dayAxis: true, allPoints: true, tickLabel: r => (!OV.season && !OV.month) ? monthLabel(r.date.slice(0, 7)) : r.date.slice(5) });
    $("overviewChartNote").textContent = (!OV.season && !OV.month) ? "Month by month, cumulative" : "Through each game day, cumulative";
    $("ovCalibration").innerHTML = s.scored ? bucketTable(s.buckets, b => b.label, "Confidence") : '<div class="empty">No scored moneyline picks.</div>';
    const bySeason = !OV.season;
    $("ovMonthsTitle").textContent = bySeason ? "Season by Season" : "Month by Month";
    $("ovMonthsNote").textContent = bySeason ? "Tap a season to open it" : "Tap a month to filter the page";
    $("ovMonths").innerHTML = monthTable(data.rows, data.pointDays || [], mode, bySeason);
    const limits = OV.index?.limits || [];
    $("ovMethod").innerHTML = mode === "replay"
      ? '<p>Each season is predicted with coefficients refit on earlier seasons only, and every input (Elo, shot share, goalie save %, rest, rolling player rates) uses games before that date. Current main rules: no home ice at neutral-site games (the 2020 bubble, Global Series and outdoor games the NHL flags neutral), pick the higher win % (home at exactly 50%), toss-up when the favourite is under 52.5%, probabilities clipped at 0.1% / 99.9%, +1 point pick at a 66.8% chance.</p><p><strong>Known limits</strong></p><ul>' + limits.map(l => '<li>' + esc(l) + '</li>').join("") + '</ul><p class="panel-note">Generated ' + esc(OV.index?.generated || "") + ' by replay/refresh_replay.sh in NHL-Predictions.</p>'
      : '<p>Every number here is recomputed from the raw rows in All Results.json, not its stored summary. The moneyline pick and win % are the ones published before the game; the result is the official final score from api-web.nhle.com (regular season only; preseason games are listed but never scored), matching dates within a day because a few runs were filed under the next day. Player picks are the expected scorers each row listed next to the moneyline (published until March 2026; since then the rows carry the moneyline only), scored with the stored result. The replay’s +1 point picks use the current 66.8% chance cut instead, so the two player records are not the same set of picks. Before December 1, 2026 the live model ran with the 100-row stats cap, a hard-coded season and silent fallbacks, so its record there reflects those bugs.</p>';
  }
  async function renderOverview() {
    const seq = ++OV.seq;
    try { await replayIndex(); } catch (e) { if (OV.mode === "replay") { $("overviewMetrics").innerHTML = '<div class="empty">Replay data could not be loaded (' + esc(e.message) + ').</div>'; return; } }
    populateOverviewControls();
    $("ovLoading").classList.remove("hidden");
    try {
      const data = await overviewData();
      if (seq !== OV.seq) return;
      renderOverviewBody(data);
    } catch (e) {
      if (seq !== OV.seq) return;
      $("overviewMetrics").innerHTML = '<div class="empty">Could not load this selection (' + esc(e.message) + ').</div>';
    } finally { if (seq === OV.seq) $("ovLoading").classList.add("hidden"); }
  }
  function setOverviewMode(mode) { if (mode === OV.mode) return; OV.mode = mode; OV.month = ""; renderOverview(); }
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

  function renderToday(){
    const games=state.today,predicted=games.filter(g=>g.outcome.winner).length,confirmedGoalies=sum(games.map(g=>(goalieName(g.homeGoalie)?1:0)+(goalieName(g.awayGoalie)?1:0))),totalGoalieSlots=games.length*2,betCount=sum(games.map(g=>g.bets.length));
    const dataDate=todayDataDate(),stale=isStaleToday();
    const heading=dataDate?longDate(dataDate):longDate(easternDateKey());
    const pill=(value,label)=>'<div class="day-pill"><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>';
    $("todaySummary").innerHTML='<div class="day-head"><div><p class="eyebrow">'+(stale?"Last available slate":"Tonight's slate")+'</p><h3>'+esc(heading)+'</h3></div><div class="day-pills">'+
      pill(String(games.length),games.length===1?"game":"games")+pill(String(predicted),"predicted")+pill(confirmedGoalies+"/"+totalGoalieSlots,"goalies set")+pill(String(betCount),"model picks")+pill(lastUpdateText(),"last model run")+
      '</div></div>'+(stale?'<div class="stale-banner" role="note"><strong>Not today\'s predictions.</strong> This file is for '+esc(longDate(dataDate))+'. Today\'s forecasts appear after the morning Start Day run.</div>':'');
    $("todayGames").innerHTML=games.length?sortTodayGames(games).map(g=>todayCard(g,games.indexOf(g))).join(""):'<div class="panel empty">No current-day games are available in Game Results.json.</div>';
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
  function playerPredictionsBlock(g,index) {
    const id='player-predictions-'+index,open=state.openPlayerPanels.has(g.away+"@"+g.home);
    const total=g.awayPlayerPredictions.length+g.homePlayerPredictions.length;
    return '<button class="player-prediction-toggle" type="button" aria-expanded="'+(open?"true":"false")+'" aria-controls="'+id+'" data-player-toggle="'+id+'" data-game-key="'+esc(g.away+"@"+g.home)+'" data-closed-label="'+esc('All player predictions'+(total?' ('+total+')':''))+'">'+(open?"Hide player predictions":'All player predictions'+(total?' ('+total+')':''))+'</button><div id="'+id+'" class="player-predictions'+(open?"":" hidden")+'">'+playerTeamSection(g.away,g.awayPlayerPredictions,g.awayScorerNames)+playerTeamSection(g.home,g.homePlayerPredictions,g.homeScorerNames)+'</div>';
  }
  function setupPlayerPredictionToggles() {
    document.querySelectorAll("[data-player-toggle]").forEach(button => {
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
  function expandableGameHistory(games){
    if(!games.length)return'<div class="empty">No games match this view.</div>';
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
  function switchView(id){if(id==="model"&&!state.isAdmin)id="overview";document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===id));document.querySelectorAll(".tab").forEach(b=>{const on=b.dataset.view===id;b.classList.toggle("active",on);b.setAttribute("aria-selected",on?"true":"false");b.tabIndex=on?0:-1;});history.replaceState(null,"","#"+id);rerenderCharts(id);window.scrollTo({top:0,behavior:"smooth"});}
  let resizeTimer;window.addEventListener("resize",()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>rerenderCharts(document.querySelector(".view.active")?.id),200);});
  document.querySelector(".tabs")?.addEventListener("keydown",event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    const tabs=[...document.querySelectorAll(".tab:not(.hidden)")],at=tabs.indexOf(document.activeElement);if(at<0)return;
    event.preventDefault();
    const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(at+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
    tabs[next].focus();switchView(tabs[next].dataset.view);
  });
  document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>switchView(btn.dataset.view)));
  $("backBtn").addEventListener("click",()=>location.href="../");$("refreshBtn").addEventListener("click",loadData);
  ["gameSearch","teamFilter","dateFrom","dateTo"].forEach(id=>$(id).addEventListener(id==="gameSearch"?"input":"change",applyGameFilters));
  $("gamesSeason").addEventListener("change",event=>setSelectedSeason(event.target.value));
  $("overviewSeason").addEventListener("change",event=>{OV.season=event.target.value;OV.month="";renderOverview();});
  $("pkFilter").addEventListener("change",event=>{OV.pkFilter=event.target.value;OV.pkShown=PK_PAGE;renderPickList();});
  $("pkSort").addEventListener("change",event=>{OV.pkSort=event.target.value;OV.pkShown=PK_PAGE;renderPickList();});
  $("pkMore").addEventListener("click",()=>{OV.pkShown+=PK_PAGE;renderPickList();});
  $("overviewMonth").addEventListener("change",event=>{OV.month=event.target.value;renderOverview();});
  $("ovMonths").addEventListener("click",event=>{const b=event.target.closest("[data-month],[data-season]");if(!b)return;if(b.dataset.season){OV.season=b.dataset.season;OV.month="";}else OV.month=OV.month===b.dataset.month?"":b.dataset.month;renderOverview();});
  const ovModeButtons=[...document.querySelectorAll("#ovMode [data-mode]")];
  ovModeButtons.forEach(b=>b.addEventListener("click",()=>setOverviewMode(b.dataset.mode)));
  $("ovMode").addEventListener("keydown",event=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key))return;event.preventDefault();const next=ovModeButtons.find(b=>b.dataset.mode!==OV.mode);setOverviewMode(next.dataset.mode);next.focus();});
  $("clearFilters").addEventListener("click",()=>{$("gameSearch").value="";$("teamFilter").value="";$("dateFrom").value="";$("dateTo").value="";applyGameFilters();});
  $("loadMoreGames").addEventListener("click",()=>{state.shown+=100;renderGamesTable();});
  window.NHLA={teamLogo,teamInfo};
  const initial=location.hash.slice(1);if(["overview","podds","today","games","model","betting","roster"].includes(initial))switchView(initial);
  loadSelectedPicks();
  setupRosterSimulation();
  resolveAdminAccess().then(async isAdmin=>{state.isAdmin=isAdmin;applyAdminAccess();await loadAccountPickHistory();if(state.games.length)renderAll();}).catch(()=>{state.isAdmin=false;applyAdminAccess();});
  loadData().catch(error=>{console.error(error);setStatus("NHL Analytics could not initialize. "+error.message,"bad");$("refreshBtn").disabled=false;});
})();