(() => {
  "use strict";
  const VERSION = "0.4.0";
  const HISTORY_URL = "/All%20Results.json";
  const TODAY_URL = "/Game%20Results.json";
  const PICKS_STORAGE_KEY = "nhlAnalyticsModelPicks:v1";
  // Goals per unit of the old printed "Expected difference" (xG / 0.6). Only a fallback now: the margin is read from the projected score.
  const LEGACY_GOAL_VALUE = 0.6;
  // Same cut as otwWinPctThreshold in NHL-Predictions (Set Up.R): a favourite under 52.5% is a toss-up (the model tags it "(OTW)").
  const TOSS_UP_WIN_PCT = 0.525;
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
    state.loadedAt=new Date();state.shown=100;populateTeamFilter();populateSeasonSelectors();await loadAccountPickHistory();renderAll();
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
    ["overviewSeason","gamesSeason"].forEach(id=>{
      const el=$(id); if(!el) return;
      el.innerHTML=options;
      el.value=state.selectedSeason;
    });
  }
  function setSelectedSeason(value) {
    state.selectedSeason=value||"";
    ["overviewSeason","gamesSeason"].forEach(id=>{const el=$(id);if(el)el.value=state.selectedSeason;});
    renderOverview();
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
  function renderOverview(){
    const seasonGames=seasonFilteredGames();
    renderOverallBettingMetricCards("overviewMetrics",seasonGames);
    const daily=modelBettingDailySeries(seasonGames);
    percentageLineChart("accuracyChart",cumulativeAccuracySeries(daily),"Model Pick Accuracy");
    percentageLineChart("overviewDailyAccuracyChart",daily,"Daily Model Accuracy");
    $("recentWindows").innerHTML=modelBettingWindowRows(seasonGames);
    $("latestGames").innerHTML=historicalBettingTable(seasonGames);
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
    const recent=valid.slice(-60),width=Math.max(300,Math.round(host.clientWidth||900)),height=260,pad={l:options.percentAxis?52:36,r:14,t:16,b:options.dayAxis?36:28},vals=recent.flatMap(r=>accessors.map(a=>a.value(r)).filter(Number.isFinite)),min=Math.min(...vals),max=yMaxOverride??Math.max(...vals),low=yMaxOverride!==null?0:Math.max(0,min-(max-min)*.12),high=yMaxOverride!==null?max:(max===low?low+1:max+(max-low)*.08),x=i=>pad.l+(recent.length===1?0:(i/(recent.length-1))*(width-pad.l-pad.r)),y=v=>pad.t+(high-v)/(high-low)*(height-pad.t-pad.b);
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
        svg+='<text class="chart-label" text-anchor="'+(i===0?"start":i===recent.length-1?"end":"middle")+'" x="'+x(i)+'" y="'+(height-8)+'">'+esc(recent[i].date.slice(5))+'</text>';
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
    if((pickHome||pickAway)&&Number.isFinite(o.homeShown)&&Number.isFinite(o.awayShown))return Math.max(0,pickHome?o.homeShown-o.awayShown:o.awayShown-o.homeShown);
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
    const projected=Number.isFinite(g.outcome.awayShown)&&Number.isFinite(g.outcome.homeShown)?esc(g.away)+' <b>'+g.outcome.awayShown.toFixed(1)+'</b> – <b>'+g.outcome.homeShown.toFixed(1)+'</b> '+esc(g.home):"—";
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
      const picks=(g.bets||[]).map((pick,index)=>{
        const result=bettingPickResultLabel(g.correctBettingResults[index]);
        return '<div class="game-history-pick"><span>'+esc(pick)+'</span><span class="bet-result '+result.className+'">'+esc(result.label)+'</span></div>';
      }).join("")||'<div class="empty">No model betting picks stored for this game.</div>';
      return '<details class="game-history-item"><summary class="game-history-summary"><div class="game-history-main"><div class="game-history-match"><span class="bet-caret">›</span><span class="mini-match">'+teamLogo(g.away,20)+esc(g.away)+' <span class="at">@</span> '+teamLogo(g.home,20)+esc(g.home)+'</span></div><span class="game-history-date">'+esc(formatDate(g.date))+'</span></div><span class="game-history-meta"><span class="hist-pick">'+(g.outcome.winner?'Pick '+esc(g.outcome.winner)+(Number.isFinite(confidence)?' · '+Math.round(confidence*100)+'%':''):'No prediction')+'</span><span class="hist-result '+(!gameSummary.total?'r-none':gameSummary.correct===gameSummary.total?'r-won':gameSummary.correct===0?'r-lost':'r-split')+'">'+esc(accuracyMeta)+'</span></span></summary><div class="game-history-details"><div class="game-history-block"><h4>Prediction</h4><p>'+esc(prediction)+'</p></div><div class="game-history-block"><h4>Expected Difference</h4><p>'+esc(Number.isFinite(g.outcome.expectedDifference)?fixed(g.outcome.expectedDifference/GOAL_VALUE,2)+" goals":"—")+'</p></div><div class="game-history-block"><h4>Away Goalie</h4><p>'+esc(g.awayGoalie||"Not confirmed")+'</p></div><div class="game-history-block"><h4>Home Goalie</h4><p>'+esc(g.homeGoalie||"Not confirmed")+'</p></div><div class="game-history-block full"><h4>Expected Point Scorers</h4><p>'+esc(scorers.length?scorers.join(", "):"No scorer prediction stored for this game.")+'</p></div><div class="game-history-block full"><h4>Model Betting Picks</h4><div class="game-history-picks">'+picks+'</div></div></div></details>';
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
  function rerenderCharts(id){if(!state.games.length)return;if(id==="overview")renderOverview();else if(id==="betting")renderBetting();else if(id==="model"&&state.isAdmin)renderModel();}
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
  ["overviewSeason","gamesSeason"].forEach(id=>$(id).addEventListener("change",event=>setSelectedSeason(event.target.value)));
  $("clearFilters").addEventListener("click",()=>{$("gameSearch").value="";$("teamFilter").value="";$("dateFrom").value="";$("dateTo").value="";applyGameFilters();});
  $("loadMoreGames").addEventListener("click",()=>{state.shown+=100;renderGamesTable();});
  const initial=location.hash.slice(1);if(["overview","today","games","model","betting","roster"].includes(initial))switchView(initial);
  loadSelectedPicks();
  setupRosterSimulation();
  resolveAdminAccess().then(async isAdmin=>{state.isAdmin=isAdmin;applyAdminAccess();await loadAccountPickHistory();if(state.games.length)renderAll();}).catch(()=>{state.isAdmin=false;applyAdminAccess();});
  loadData().catch(error=>{console.error(error);setStatus("NHL Analytics could not initialize. "+error.message,"bad");$("refreshBtn").disabled=false;});
})();