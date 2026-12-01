export const config = { maxDuration: 30 };

const UA = 'curl/8.7.1';

// Main leagues only — no SZN/series/splits
const PP_LEAGUE = { nba:'7', wnba:'3', nfl:'9', cfb:'15', mlb:'2', nhl:'8', lol:'121', dota:'174', cs2:'265', tennis:'5' };

const PITCHING_STATS = new Set([
  'Pitcher Strikeouts','Pitching Outs','Hits Allowed','Earned Runs Allowed','Walks Allowed',
  'Pitches Thrown','Batters Faced','HR Allowed'
]);

const CALCS = {
  nba: {
    'Points':g=>g.pts, 'Rebounds':g=>g.reb, 'Assists':g=>g.ast,
    'Steals':g=>g.stl, 'Blocks':g=>g.blk, '3-Pt Made':g=>g.fg3m,
    'Turnovers':g=>g.tov, 'FG Made':g=>g.fgm, 'FT Made':g=>g.ftm,
    'Fantasy Score':g=>(g.pts||0)+(g.reb||0)*1.2+(g.ast||0)*1.5+(g.blk||0)*3+(g.stl||0)*3-(g.tov||0),
    'FT Attempts':g=>g.fta, '3-Pt Attempts':g=>g.fg3a,
    'FG Attempts':g=>g.fga, 'Minutes':g=>g.min,
    'Pts+Rebs+Asts':g=>(g.pts||0)+(g.reb||0)+(g.ast||0),
    'Blks+Stls':g=>(g.blk||0)+(g.stl||0),
    'Rebs+Asts':g=>(g.reb||0)+(g.ast||0),
    'Pts+Rebs':g=>(g.pts||0)+(g.reb||0),
    'Pts+Asts':g=>(g.pts||0)+(g.ast||0),
  },
  mlb: {
    'Hits':g=>g.stat?.hits, 'Doubles':g=>g.stat?.doubles,
    'Triples':g=>g.stat?.triples, 'Hit By Pitch':g=>g.stat?.hitByPitch,
    'Plate Appearances':g=>g.stat?.plateAppearances,
    'Singles':g=>{const s=g.stat||{};return(s.hits||0)-(s.doubles||0)-(s.triples||0)-(s.homeRuns||0);},
    'Total Bases':g=>{const s=g.stat||{};const sg=(s.hits||0)-(s.doubles||0)-(s.triples||0)-(s.homeRuns||0);return sg+2*(s.doubles||0)+3*(s.triples||0)+4*(s.homeRuns||0);},
    'Home Runs':g=>g.stat?.homeRuns,'RBIs':g=>g.stat?.rbi,
    'Runs Scored':g=>g.stat?.runs,'Stolen Bases':g=>g.stat?.stolenBases,
    'Walks':g=>g.stat?.baseOnBalls,'Strikeouts':g=>g.stat?.strikeOuts,
    'Pitcher Strikeouts':g=>g.stat?.strikeOuts,
    'Pitching Outs':g=>{const p=(g.stat?.inningsPitched||'0').toString().split('.');return parseInt(p[0])*3+(parseInt(p[1])||0);},
    'Hits Allowed':g=>g.stat?.hits,
    'Earned Runs Allowed':g=>g.stat?.earnedRuns,
    'Walks Allowed':g=>g.stat?.baseOnBalls,
    'Batters Faced':g=>g.stat?.battersFaced,
    'Pitches Thrown':g=>g.stat?.numberOfPitches ?? g.stat?.pitchesThrown,
    'HR Allowed':g=>g.stat?.homeRuns,
  },
  nfl: {
    'Pass Yards':g=>g.passYds||0, 'Passing Yards':g=>g.passYds||0,
    'Rush Yards':g=>g.rushYds||0, 'Rushing Yards':g=>g.rushYds||0,
    'Receiving Yards':g=>g.recYds||0, 'Rec Yards':g=>g.recYds||0,
    'Receptions':g=>g.rec||0, 'Pass Completions':g=>g.passCmp||0,
    'Completions':g=>g.passCmp||0, 'Pass Attempts':g=>g.passAtt||0,
    'Pass TDs':g=>g.passTDs||0, 'Passing TDs':g=>g.passTDs||0,
    'Rush TDs':g=>g.rushTDs||0, 'Rec TDs':g=>g.recTDs||0,
    'Touchdowns':g=>(g.passTDs||0)+(g.rushTDs||0)+(g.recTDs||0),
    'Interceptions':g=>g.passInt||0, 'Carries':g=>g.rushAtt||0,
    'Targets':g=>g.tgt||0, 'Kicking Points':g=>(g.fgm||0)*3+(g.xpm||0),
    'Field Goals Made':g=>g.fgm||0,
    'Field Goal Attempts':g=>g.fga||0,
    'Extra Points Made':g=>g.xpm||0,
    'Fantasy Score':g=>(g.passYds||0)*0.04+(g.passTDs||0)*4+(g.rushYds||0)*0.1+(g.rushTDs||0)*6+(g.recYds||0)*0.1+(g.rec||0)+(g.passInt||0)*(-1),
    'Rush+Rec TDs':g=>(g.rushTDs||0)+(g.recTDs||0),
    'Rush+Rec Yards':g=>(g.rushYds||0)+(g.recYds||0),
  },
  cfb: {
    'Pass Yards':g=>g.passYds||0, 'Rush Yards':g=>g.rushYds||0,
    'Receiving Yards':g=>g.recYds||0, 'Receptions':g=>g.rec||0,
    'Pass TDs':g=>g.passTDs||0, 'Rush TDs':g=>g.rushTDs||0,
    'Completions':g=>g.passCmp||0, 'Interceptions':g=>g.passInt||0,
    'Carries':g=>g.rushAtt||0, 'Targets':g=>g.tgt||0,
    'Touchdowns':g=>(g.passTDs||0)+(g.rushTDs||0)+(g.recTDs||0),
  },
  nhl: {
    'Goals':g=>g.stat?.goals,'Assists':g=>g.stat?.assists,
    'Points':g=>(g.stat?.goals||0)+(g.stat?.assists||0),
    'Shots On Goal':g=>g.stat?.shots,'Saves':g=>g.stat?.saves,
    'Goals Against':g=>g.stat?.goalsAgainst,
    'Blocked Shots':g=>g.stat?.blockedShots,
    'Hits':g=>g.stat?.hits,
    'Power Play Points':g=>g.stat?.powerPlayPoints,
    'Penalty Minutes':g=>g.stat?.pim,
  },
  // LoL: PP uses "MAP N StatName" or "MAPS N-M StatName" — resolved dynamically below
  lol: {
    'Kills':g=>g.kills,'Deaths':g=>g.deaths,'Assists':g=>g.assists,
    'CS':g=>g.cs,'Creep Score':g=>g.cs,'CS (Creep Score)':g=>g.cs,
  },
  // Dota: same map-range pattern — series totals used as proxy (no per-map data)
  dota: {
    'Kills':g=>g.kills,'Deaths':g=>g.deaths,'Assists':g=>g.assists,
    'GPM':g=>g.gpm,'Gold Per Minute':g=>g.gpm,
    'XPM':g=>g.xpm,'Experience Per Minute':g=>g.xpm,
  },
  // CS2: use only recorded categories; absent HLTV assist/headshot fields remain null.
  cs2: {
    'Kills':g=>g.kills,
    'Deaths':g=>g.deaths,
    'Assists':g=>g.assists,
    'Headshots':g=>g.headshots,
    'HS %':g=>g.headshots!=null&&g.kills>0?Math.round(g.headshots/g.kills*100):null,
  },
  // Tennis: stats derived from score string — no aces/DFs available from free API
  tennis: {
    'Total Sets':       g => g.totalSets,
    'Total Games':      g => g.totalGames,
    'Total Games Won':  g => g.totalGamesWon,
    'Total Tie Breaks': g => g.totalTieBreaks,
  },
};
CALCS.wnba = { ...CALCS.nba };
delete CALCS.wnba['Fantasy Score'];

// Dynamically resolve PP stat types that include map prefixes
// e.g. "MAP 4 Kills" → g.maps[3].kills
// e.g. "MAPS 1-2 Kills" → g.maps[0].kills + g.maps[1].kills
// Falls back to series total for Dota (no per-map data in game log)
const BASE_STAT = {
  Kills:   (g, maps) => maps ? maps.reduce((s,m)=>s+(m?.kills||0),0)   : (g.kills||0),
  Headshots: (g, maps) => maps ? maps.some(m=>m?.headshots==null)?null:maps.reduce((s,m)=>s+m.headshots,0) : g.headshots,
  Deaths:  (g, maps) => maps ? maps.reduce((s,m)=>s+(m?.deaths||0),0)  : (g.deaths||0),
  Assists: (g, maps) => maps ? maps.some(m=>m?.assists==null)?null:maps.reduce((s,m)=>s+m.assists,0) : g.assists,
  CS:      (g, maps) => maps ? maps.reduce((s,m)=>s+(m?.cs||0),0)      : (g.cs||0),
  GPM:     (g)       => g.gpm||0,
  XPM:     (g)       => g.xpm||0,
};

function resolveStatFn(sport, statType) {
  const direct = CALCS[sport]?.[statType];
  if (direct) return direct;

  // Strip "(Combo)" and similar suffixes PP sometimes appends
  const cleanType = statType.replace(/\s*\([^)]+\)\s*$/, '').trim();
  if (cleanType !== statType && CALCS[sport]?.[cleanType]) return CALCS[sport][cleanType];

  // Parse "MAP N StatName" — e.g. "MAP 4 Kills"
  const single = (cleanType).match(/^MAP\s+(\d+)\s+(.+)$/i);
  if (single) {
    const idx = parseInt(single[1]) - 1;
    const base = BASE_STAT[single[2].trim()];
    if (!base) return null;
    if (sport === 'lol' || sport === 'cs2' || sport === 'dota') return g => {
      // Return null if this map wasn't played
      if (!g.maps || g.maps.length <= idx) return null;
      return base(g, [g.maps[idx]]);
    };
    return g => base(g, null); // fallback
  }

  // Parse "MAPS N-M StatName" — e.g. "MAPS 1-3 Kills"
  const range = (cleanType).match(/^MAPS\s+(\d+)-(\d+)\s+(.+)$/i);
  if (range) {
    const from    = parseInt(range[1]) - 1;
    const to      = parseInt(range[2]) - 1;
    const mapsNeeded = to - from + 1;
    const base    = BASE_STAT[range[3].trim()];
    if (!base) return null;
    if (sport === 'lol' || sport === 'cs2' || sport === 'dota') return g => {
      // Only count games where enough maps were actually played
      if (!g.maps || g.maps.length < mapsNeeded) return null;
      const maps = g.maps.slice(from, to + 1);
      return base(g, maps);
    };
    return g => base(g, null);
  }

  return null;
}

const STAT_ALIASES = {
  pra: ['pra','ptsrebsasts','pointsreboundsassists','pts+rebs+asts','pts rebs asts'],
  pr:  ['pr','ptsrebs','pointsrebounds','pts+rebs','pts rebs'],
  pa:  ['pa','ptsasts','pointsassists','pts+asts','pts asts'],
  ra:  ['ra','rebsasts','reboundsassists','rebs+asts','rebs asts'],
  '3pointers': ['3pointers','3ptmade','threepointers','threepointfieldgoalsmade'],
  '3pointattempts': ['3pointattempts','3ptattempts','3ptattempted','threepointfieldgoalsattempted'],
  'fgattempts': ['fgattempts','fieldgoalattempts','fieldgoalsattempted'],
  'rectds': ['rectds','receivingtds','receivingtouchdowns'],
  'fantasyscore': ['fantasyscore','ppfantasyscore'],
  'blksstls': ['blksstls','blockssteals'],
  ftmade: ['ftmade','freethrowsmade','free throwsmade'],
  ftattempted: ['ftattempted','ftattempts','freethrowsattempted','freethrowsattempts']
};
function normalizedStat(value) { return String(value||'').toLowerCase().replace(/[^a-z0-9]/g,''); }
function sameStat(a,b) {
  // PrizePicks esports markets prepend the map scope (for example,
  // "MAPS 1-2 Kills"), while Check a Player uses the base category label.
  const stripMapScope=value=>String(value||'').replace(/^MAPS?\s+\d+(?:-\d+)?\s+/i,'').trim();
  const left=normalizedStat(stripMapScope(a)),right=normalizedStat(stripMapScope(b));
  if(left===right)return true;
  return Object.values(STAT_ALIASES).some(group=>group.map(normalizedStat).includes(left)&&group.map(normalizedStat).includes(right));
}

// ── GRID helpers (CS2 — free, no ScraperAPI) ──────────────────────────────────
// GRID: two separate APIs, x-api-key auth (NOT Bearer, NOT api.grid.gg)
const CD = 'https://api-op.grid.gg/central-data/graphql';
const SS = 'https://api-op.grid.gg/live-data-feed/series-state/graphql';

async function cdQ(q) {
  const key = process.env.GRID_API_KEY;
  if (!key) throw new Error('GRID_API_KEY not set');
  const r = await fetch(CD, { method:'POST',
    headers:{'Content-Type':'application/json','x-api-key':key},
    body: JSON.stringify({query:q}) });
  return r.json();
}
async function ssQ(q) {
  const key = process.env.GRID_API_KEY;
  if (!key) throw new Error('GRID_API_KEY not set');
  const r = await fetch(SS, { method:'POST',
    headers:{'Content-Type':'application/json','x-api-key':key},
    body: JSON.stringify({query:q}) });
  return r.json();
}

// CS2: batch extract all player kills from recent allSeries (no allPlayers needed)
async function fetchCS2BatchLogs(ppPlayerNames) {
  // Process in batches of 5 to avoid GRID rate limits
  const batch = async (items, fn, size=5) => {
    const results = [];
    for (let i=0; i<items.length; i+=size) {
      const chunk = items.slice(i,i+size);
      results.push(...await Promise.all(chunk.map(fn)));
    }
    return results;
  };

  // Step 1: search GRID for each player → teamId (batched, with error handling)
  const playerMeta = {};
  await batch(ppPlayerNames, async name => {
    try {
      const safe = name.replace(/"/g,'');
      for (const f of [`equals:"${safe}"`,`contains:"${safe}"`]) {
        const d = await cdQ(`{players(filter:{nickname:{${f}}},first:5){edges{node{id nickname title{id} team{id name}}}}}`);
        const all = (d?.data?.players?.edges||[]).map(e=>e.node);
        if (!all.length) continue;
        const cs2p = all.find(p=>p.title?.id==='28')||all.find(p=>p.title?.id==='1')||all[0];
        if (cs2p?.team?.id) {
          playerMeta[name] = { teamId:cs2p.team.id, slug:cs2p.nickname.toLowerCase() };
          return;
        }
      }
    } catch {}
  });

  if (!Object.keys(playerMeta).length) return {};

  // Step 2: get recent series IDs per team (batched)
  const playerSeries = {};
  const ago = new Date(Date.now()-365*86400000).toISOString();
  await batch(Object.entries(playerMeta), async ([name,meta]) => {
    try {
      const d = await cdQ(`{allSeries(filter:{teamIds:{in:["${meta.teamId}"]},startTimeScheduled:{gte:"${ago}"}},first:20,orderBy:StartTimeScheduled){edges{node{id startTimeScheduled}}}}`);
      const ids = (d?.data?.allSeries?.edges||[]).map(e=>e.node?.id).filter(Boolean);
      if (ids.length) playerSeries[name] = { ...meta, ids: ids.slice(0,10) };
    } catch {}
  });

  // Step 3: get kills from Live Data Feed seriesState
  const SP = `id name kills`;
  const logMap = {};
  await batch(Object.entries(playerSeries), async ([name,meta]) => {
    try {
      const batchQ = `{${meta.ids.map((id,i)=>`s${i}:seriesState(id:"${id}"){id startedAt teams{id name won players{${SP}}} games{sequenceNumber teams{id players{id name kills}}}}`).join(' ')}}`;
      const batch2 = await ssQ(batchQ);
      if (!batch2?.data) return;
      const games = [];
      for (const s of Object.values(batch2.data)) {
        if (!s) continue;
        for (const team of s.teams||[]) {
          const p = team.players?.find(p=>p.name?.toLowerCase().includes(meta.slug));
          if (!p) continue;
          const maps = (s.games||[])
            .sort((a,b)=>(a.sequenceNumber||0)-(b.sequenceNumber||0))
            .map(g => {
              const gt = g.teams?.find(t=>t.id===team.id);
              const gp = gt?.players?.find(p=>p.name?.toLowerCase().includes(meta.slug));
              return { kills: gp?.kills||0 };
            });
          games.push({ kills:p.kills||0, _date:(s.startedAt||'').slice(0,10), maps });
          break;
        }
      }
      if (games.length) logMap[name] = games.sort((a,b)=>b._date.localeCompare(a._date));
    } catch {}
  }, 3); // smaller batch for seriesState (heavier query)

  const result = {};
  for (const name of ppPlayerNames) result[name] = logMap[name]||[];
  return result;
}

// ── Generic helpers ────────────────────────────────────────────────────────────
function norm(n) {
  return (n||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,'').trim();
}

function hitRates(games, fn, line, allowOver=true, allowUnder=true) {
  const vals = games.map(g=>{try{const v=fn(g);return(v!=null&&!isNaN(v)&&v>=0)?v:null;}catch{return null;}}).filter(v=>v!=null);
  if (!vals.length) return null;
  const calc = (n, dir) => {
    const s = vals.slice(0,n); if (!s.length) return null;
    const h = dir==='over' ? s.filter(v=>v>line).length : s.filter(v=>v<line).length;
    return { hits:h, total:s.length, pct:Math.round(h/s.length*100), avg:Math.round(s.reduce((a,b)=>a+b,0)/s.length*10)/10 };
  };
  // Respect PP prop type: demon=over only, goblin=under only, standard=best of both
  let dir;
  if (!allowOver && !allowUnder) return null;
  if (!allowOver) dir = 'under';
  else if (!allowUnder) dir = 'over';
  else {
    const overL10 = calc(10,'over');
    const underL10 = calc(10,'under');
    dir = (overL10?.pct||0) >= (underL10?.pct||0) ? 'over' : 'under';
  }
  return { direction:dir, l5:calc(5,dir), l10:calc(10,dir), l30:calc(30,dir) };
}

// Module-level PP cache — persists across warm invocations.
// 5-minute TTL dramatically reduces PP API calls and prevents rate limiting.
const _ppCache = {}; // leagueId → {data, ts}
const PP_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Results cache — caches fully computed trending results per sport+scope.
// 10-minute TTL: first load does all the work, subsequent loads are instant.
const _resultsCache = {}; // `${sport}:${scope||''}` → {data, ts}
const RESULTS_TTL = 10 * 60 * 1000; // 10 minutes

// Dual-endpoint strategy: partner-api (no DataDome) first, fall back to
// api.prizepicks.com if partner-api returns 429 or errors. Cached responses
// mean normal usage almost never hits PP more than once per 5 minutes per sport.
async function fetchPP(leagueId) {
  const cached = _ppCache[leagueId];
  if (cached && Date.now() - cached.ts < PP_CACHE_TTL) return cached.data;

  const endpoints = [
    'https://partner-api.prizepicks.com',
    'https://api.prizepicks.com',
  ];
  const headers = { Accept:'application/json','User-Agent':UA,'Referer':'https://app.prizepicks.com/' };

  for (const base of endpoints) {
    const url = `${base}/projections?league_id=${leagueId}&per_page=250`;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await sleep(800 * attempt);
      try {
        const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
        if (r.status === 429) continue;   // rate limited — retry this endpoint
        if (r.status === 403) break;       // DataDome/forbidden — try next endpoint
        if (!r.ok) break;                  // other error — try next endpoint
        const data = await r.json();
        _ppCache[leagueId] = { data, ts: Date.now() };
        return data;
      } catch { break; }                   // timeout/network — try next endpoint
    }
  }

  throw new Error('PrizePicks unavailable — try again in a few seconds');
}

// Cache proPlayers for the duration of one trending request
let _dotaProPlayersCache = null;
async function getDotaProPlayers() {
  if (_dotaProPlayersCache) return _dotaProPlayersCache;
  try {
    const r = await fetch('https://api.opendota.com/api/proPlayers');
    if (!r.ok) return [];
    const d = await r.json();
    _dotaProPlayersCache = (Array.isArray(d)?d:[]).map(p=>({
      account_id: p.account_id,
      name: p.name||p.nickname||'',
    }));
    return _dotaProPlayersCache;
  } catch { return []; }
}

async function findPlayer(name, sport, host) {
  try {
    const n = norm(name);
    if (sport === 'tennis') {
      const r = await fetch(`https://${host}/api/tennis?action=search&q=${encodeURIComponent(name)}`);
      if (!r.ok) return null;
      const d = await r.json();
      return d?.id ? d : null;
    }
    if (sport === 'cs2') {
      // Use GRID directly — no ScraperAPI needed
      const safe = name.replace(/"/g,'');
      for (const filter of [`equals:"${safe}"`, `contains:"${safe}"`]) {
        try {
          const d = await cdQ(`{players(filter:{nickname:{${filter}}},first:5){edges{node{id nickname title{id} team{id name}}}}}`);
          const list = (d?.data?.players?.edges||[]).map(e=>e.node);
          if (!list.length) continue;
          const p = list.find(p=>p.title?.id==='28') || list.find(p=>p.title?.id==='1') || list[0];
          if (p?.team?.id) return { id:p.id, nickname:p.nickname, teamId:p.team.id, teamName:p.team.name };
        } catch {}
      }
      return null;
    }
    if (sport === 'lol') {
      const r = await fetch(`https://${host}/api/lol?action=search&name=${encodeURIComponent(name)}`);
      if (!r.ok) return null;
      const d = await r.json();
      const list = Array.isArray(d) ? d : (d.players||[]);
      // Require exact norm match — no fallback to list[0] (wrong player is worse than no player)
      return list.find(p=>norm(p.name)===n) || null;
    }
    if (sport === 'dota') {
      // Use proPlayers cache — single fast call instead of per-player search (13s+)
      const pros = await getDotaProPlayers();
      const match = pros.find(p=>norm(p.name||'')===n) || pros.find(p=>norm(p.name||'').includes(n)) || null;
      return match ? { id:String(match.account_id), name:match.name||name } : null;
    }
    if (sport === 'nba' || sport === 'wnba') {
      const r = await fetch(`https://${host}/api/${sport}?action=search&q=${encodeURIComponent(name)}`);
      const d = await r.json();
      const list = Array.isArray(d) ? d : (d.players||[]);
      return list.find(p=>norm(p.name)===n) || list[0] || null;
    }
    if (sport === 'mlb') {
      const r = await fetch(`https://statsapi.mlb.com/api/v1/people/search?names=${encodeURIComponent(name)}&sportId=1&active=true`);
      const d = await r.json();
      const list = d.people||[];
      const match = list.find(p=>norm(p.fullName)===n) || list[0];
      return match ? { id:String(match.id), name:match.fullName } : null;
    }
    if (sport === 'nfl' || sport === 'cfb') {
      const endpoint = sport === 'nfl' ? 'nfl' : 'cfb';
      const r = await fetch(`https://${host}/api/${endpoint}?action=search&q=${encodeURIComponent(name)}`);
      if (!r.ok) return null;
      const d = await r.json();
      const list = Array.isArray(d) ? d : [];
      return list.find(p=>norm(p.name)===n) || list[0] || null;
    }
    if (sport === 'nhl') {
      // Must use /api/nhl search — returns NHL API player IDs that nhl.js game log expects
      // ESPN search returns ESPN IDs which are a different system entirely
      const r = await fetch(`https://${host}/api/nhl?action=search&q=${encodeURIComponent(name)}`);
      if (!r.ok) return null;
      const d = await r.json();
      const list = Array.isArray(d) ? d : (d.players||[]);
      return list.find(p=>norm(p.name)===n) || list[0] || null;
    }
  } catch {}
  return null;
}

async function fetchLog(player, sport, host) {
  try {
    if (sport === 'tennis') {
      const lg = player.league || player.tour || 'atp';
      const r = await fetch(`https://${host}/api/tennis?action=gamelog&id=${encodeURIComponent(player.id||'')}&league=${encodeURIComponent(lg)}`);
      if (!r.ok) return [];
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    }
    if (sport === 'cs2') {
      // Reuse the same cached CS2 game-log route as manual player research.
      // It combines HLTV history with GRID enrichment and is substantially
      // more reliable than issuing raw seriesState queries for every row.
      if (host && player.id && player.teamId && player.nickname) {
        const hybridId = player.id.startsWith('hybrid_')
          ? player.id
          : `hybrid_${player.id}_${player.teamId}_${player.nickname}`;
        const r = await fetch(`https://${host}/api/cs2?action=gamelog&playerId=${encodeURIComponent(hybridId)}&stat=kills`, { signal: AbortSignal.timeout(12000) });
        if (r.ok) {
          const d = await r.json();
          if (Array.isArray(d.games) && d.games.length) return d.games;
        }
      }
      // Use GRID series state directly — no ScraperAPI needed
      if (!player.teamId) return [];
      const slug = (player.nickname||'').toLowerCase();
      const ago = new Date(Date.now()-180*86400000).toISOString();
      try {
        const seriesData = await cdQ(`{allSeries(filter:{teamIds:{in:["${player.teamId}"]},startTimeScheduled:{gte:"${ago}"}},first:20,orderBy:StartTimeScheduled){edges{node{id startTimeScheduled}}}}`);
        const ids = (seriesData?.data?.allSeries?.edges||[]).map(e=>e.node?.id).filter(Boolean).slice(0,15);
        if (!ids.length) return [];
        const bQ = `{${ids.map((id,i)=>`s${i}:seriesState(id:"${id}"){id startedAt teams{id players{id name kills}} games{sequenceNumber teams{id players{id name kills}}}}`).join(' ')}}`;
        const stateData = await ssQ(bQ);
        if (!stateData?.data) return [];
        const games = [];
        for (const s of Object.values(stateData.data)) {
          if (!s) continue;
          const myTeam = s.teams?.find(t=>t.players?.some(p=>p.name?.toLowerCase().includes(slug)));
          if (!myTeam) continue;
          let totalKills = 0;
          const maps = (s.games||[])
            .sort((a,b)=>(a.sequenceNumber||0)-(b.sequenceNumber||0))
            .map(g => {
              const gt = g.teams?.find(t=>t.id===myTeam.id);
              const gp = gt?.players?.find(p=>p.name?.toLowerCase().includes(slug));
              const k = gp?.kills||0; totalKills += k;
              return { kills: k };
            });
          if (maps.length) games.push({ kills:totalKills, maps, _date:(s.startedAt||'').slice(0,10) });
        }
        return games;
      } catch { return []; }
    }
    if (sport === 'mlb') {
      const s = new Date().getFullYear();
      const [hr0,pr0,hr1,pr1,hr2,pr2] = await Promise.all([
        fetch(`https://statsapi.mlb.com/api/v1/people/${player.id}/stats?stats=gameLog&season=${s}&sportId=1&group=hitting`),
        fetch(`https://statsapi.mlb.com/api/v1/people/${player.id}/stats?stats=gameLog&season=${s}&sportId=1&group=pitching`),
        fetch(`https://statsapi.mlb.com/api/v1/people/${player.id}/stats?stats=gameLog&season=${s-1}&sportId=1&group=hitting`),
        fetch(`https://statsapi.mlb.com/api/v1/people/${player.id}/stats?stats=gameLog&season=${s-1}&sportId=1&group=pitching`),
        fetch(`https://statsapi.mlb.com/api/v1/people/${player.id}/stats?stats=gameLog&season=${s-2}&sportId=1&group=hitting`),
        fetch(`https://statsapi.mlb.com/api/v1/people/${player.id}/stats?stats=gameLog&season=${s-2}&sportId=1&group=pitching`),
      ]);
      const [hd0,pd0,hd1,pd1,hd2,pd2] = await Promise.all([hr0.json(),pr0.json(),hr1.json(),pr1.json(),hr2.json(),pr2.json()]);
      const toG = d => (d.stats?.[0]?.splits||[]).map(x=>({stat:x.stat,_date:x.date})).reverse();
      return { hitting:[...toG(hd0),...toG(hd1),...toG(hd2)], pitching:[...toG(pd0),...toG(pd1),...toG(pd2)] };
    }
    if (sport === 'lol') {
      const { teamId,teamCode,leagueName,playerName,name } = player;
      const pn = playerName||name||'';
      const url = `https://${host}/api/lol?action=gamelog&teamId=${encodeURIComponent(teamId||'')}&teamCode=${encodeURIComponent(teamCode||'')}&leagueName=${encodeURIComponent(leagueName||'')}&playerName=${encodeURIComponent(pn)}&name=${encodeURIComponent(pn)}`;
      const r = await fetch(url);
      if (!r.ok) return [];
      const d = await r.json();
      return Array.isArray(d) ? d : (d.games||[]);
    }
    if (sport === 'dota') {
      // recentMatches is fast (~200ms) — no lobby_type filter (lobby_type=1 is practice, not pro)
      const r = await fetch(`https://api.opendota.com/api/players/${player.id}/recentMatches?limit=60`);
      if (!r.ok) return [];
      const all = await r.json();
      if (!Array.isArray(all)) return [];
      // Group all matches into series: games within 4 hours = same series
      const series = [];
      let i = 0;
      while (i < all.length) {
        const cur = all[i];
        const group = [cur];
        while (i+group.length < all.length) {
          const next = all[i+group.length];
          if (Math.abs((cur.start_time||0)-(next.start_time||0)) <= 14400) group.push(next);
          else break;
        }
        const maps = group.map(m=>({ kills:m.kills||0, deaths:m.deaths||0, assists:m.assists||0 }));
        series.push({
          kills: maps.reduce((s,m)=>s+m.kills,0),
          maps,
          _date: new Date((cur.start_time||0)*1000).toISOString().slice(0,10),
          win: (cur.player_slot<128) === !!cur.radiant_win,
        });
        i += group.length;
      }
      return series.slice(0,30);
    }
    if (sport === 'nfl' || sport === 'cfb') {
      const endpoint = sport === 'nfl' ? 'nfl' : 'cfb';
      const r = await fetch(`https://${host}/api/${endpoint}?action=gamelog&id=${encodeURIComponent(player.id||'')}`);
      if (!r.ok) return [];
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    }
    if (sport === 'nhl') {
      const r = await fetch(`https://${host}/api/nhl?action=gamelog&playerId=${encodeURIComponent(player.id||player.playerId||'')}`);
      if (!r.ok) return [];
      const d = await r.json();
      return Array.isArray(d) ? d : (d.games||[]);
    }
    // nba, wnba
    const r = await fetch(`https://${host}/api/${sport}?action=gamelog&id=${encodeURIComponent(player.id||'')}&scope=season`);
    if (!r.ok) return [];
    const d = await r.json();
    return Array.isArray(d) ? d : (d.games||[]);
  } catch {
    return sport === 'mlb' ? { hitting:[], pitching:[] } : [];
  }
}

// ── Handler ───────────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  // Debug mode: ?debug=1 — tests one player end-to-end, shows raw data
  if (req.query.debug === '1') {
    const sport = req.query.sport || 'lol';
    const host  = req.headers.host;
    const out   = { sport, steps: {} };
    try {
      // Step 1: PP projections
      const ppData = await fetchPP(PP_LEAGUE[sport]);
      const rawProjs = (ppData.data||[]).filter(p=>p.type==='projection');
      const pMap2 = {};
      for (const inc of ppData.included||[]) {
        if (inc.type==='new_player'||inc.type==='player') {
          pMap2[inc.id] = { name:inc.attributes?.display_name||inc.attributes?.name, team:inc.attributes?.team };
        }
      }
      const sampleProj = rawProjs[0];
      const samplePlayer = sampleProj ? pMap2[sampleProj.relationships?.new_player?.data?.id] : null;
      out.steps.pp = {
        raw_count: rawProjs.length,
        sample_stat_type: sampleProj?.attributes?.stat_type,
        sample_line: sampleProj?.attributes?.line_score,
        sample_player_name: samplePlayer?.name,
        resolves_to_fn: sampleProj ? !!resolveStatFn(sport, sampleProj.attributes?.stat_type) : false,
      };

      // Step 2: Player search for first player
      const testName = samplePlayer?.name;
      if (testName) {
        const found = await findPlayer(testName, sport, host).catch(e=>({ error: e.message }));
        out.steps.player_search = { searched: testName, result: found };

        // Step 3: Game log for found player
        if (found && !found.error) {
          const log = await fetchLog(found, sport, host).catch(e=>({ error: e.message }));
          const games = Array.isArray(log) ? log : (log?.games || log?.hitting || []);
          out.steps.game_log = {
            type: Array.isArray(log) ? 'array' : typeof log,
            length: Array.isArray(games) ? games.length : '?',
            sample_game: games[0] || null,
            has_maps: games[0] ? !!games[0].maps : false,
            maps_length: games[0]?.maps?.length,
          };

          // Step 4: Hit rate calc test
          if (games.length && sampleProj) {
            const fn = resolveStatFn(sport, sampleProj.attributes?.stat_type);
            const testVal = fn ? (() => { try { return fn(games[0]); } catch(e) { return { error: e.message }; } })() : 'no fn';
            out.steps.calc_test = {
              stat_type: sampleProj.attributes?.stat_type,
              line: parseFloat(sampleProj.attributes?.line_score),
              first_game_value: testVal,
            };
          }
        }
      }
    } catch(e) { out.error = e.message; }
    return res.json(out);
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=300,stale-while-revalidate=60');

  const { sport='nba', scope, action } = req.query;
  const lid = PP_LEAGUE[sport];
  if (!lid) return res.status(400).json({ error:'Unsupported sport' });

  // Check results cache first — avoids re-running all player searches + gamelogs
  const cacheKey = `${sport}:${scope||''}`;
  const cachedResult = _resultsCache[cacheKey];
  if (action !== 'line' && cachedResult && Date.now() - cachedResult.ts < RESULTS_TTL) {
    return res.json({ ...cachedResult.data, cached: true });
  }

    const requestHost = req.headers.host || '';
    // Preview deployments cannot reliably self-call their ephemeral hostname.
    // Keep local development local, and use the stable project host elsewhere.
    const host = requestHost.includes('localhost') || requestHost.startsWith('127.0.0.1')
      ? requestHost
      : 'hitrate.vercel.app';
  const calcs = CALCS[sport];
  if (!calcs) return res.status(400).json({ error:'No stat config for sport' });

  try {
    const ppData = await fetchPP(lid);

    const pMap = {};
    for (const inc of ppData.included||[]) {
      if (inc.type==='new_player'||inc.type==='player'||inc.type==='esports_player') {
        pMap[inc.id] = {
          name: inc.attributes?.display_name||inc.attributes?.name||inc.attributes?.nickname,
          team: inc.attributes?.team||inc.attributes?.team_name,
          combo: inc.attributes?.combo===true,
        };
      }
    }
    // PP often omits individual player data from included when per_page is large
    // Fetch any missing player IDs referenced by projections
    const missingIds = [...new Set(
      (ppData.data||[]).filter(p=>p.type==='projection')
        .map(p=>p.relationships?.new_player?.data?.id)
        .filter(id=>id&&!pMap[id])
    )];
    if (missingIds.length) {
      await Promise.all(missingIds.slice(0,30).map(async id => {
        try {
          const r = await fetch(`https://api.prizepicks.com/new_players/${id}`,
            {headers:{Accept:'application/json','User-Agent':UA,'Referer':'https://app.prizepicks.com/'}});
          if (!r.ok) return;
          const d = await r.json();
          const a = d.data?.attributes;
          if (a) pMap[id] = { name:a.display_name||a.name, team:a.team, combo:a.combo===true };
        } catch {}
      }));
    }

    const projs = (ppData.data||[])
      .filter(p=>p.type==='projection'&&p.attributes?.status!=='closed')
      .map(p=>{
        const pid   = p.relationships?.new_player?.data?.id;
        const pl    = pMap[pid]||{};
        const odds  = p.attributes?.odds_type||'standard';
        const combo = p.attributes?.event_type==='combo';
        return {
          name:       pl.name,
          team:       pl.team,
          stat:       p.attributes?.stat_type,
          line:       parseFloat(p.attributes?.line_score)||0,
          oddsType:   odds,
          allowOver:  true,             // all prop types allow over
          allowUnder: odds==='standard', // only standard allows under
          isCombo:    combo,
        };
      })
      .filter(p=>p.name&&p.stat&&p.line>0&&resolveStatFn(sport,p.stat));

    // Debug: what types are in included? Helps find esports player type key
    const includedTypes = [...new Set((ppData.included||[]).map(i=>i.type))];
    const rawProjCount = (ppData.data||[]).filter(p=>p.type==='projection').length;
    const sampleRawProj = (ppData.data||[]).find(p=>p.type==='projection');
    const sampleIncluded = (ppData.included||[]).slice(0,2);

    // Esports scope filter — match PP's exact prop types (maps1-2, maps1-3, map1, etc.)
    const scope = req.query.scope || null;
    const SCOPE_PATTERNS = {
      'maps1-2': /^MAPS\s+1-2(?=\s|$)/i,
      'maps1-3': /^MAPS\s+1-3(?=\s|$)/i,
      'map1':    /^MAP\s+1(?=\s|$)/i,
      'map2':    /^MAP\s+2(?=\s|$)/i,
      'map3':    /^MAP\s+3(?=\s|$)/i,
      'map4':    /^MAP\s+4(?=\s|$)/i,
      'map5':    /^MAP\s+5(?=\s|$)/i,
    };
    if (scope && SCOPE_PATTERNS[scope] && ['lol','dota','cs2'].includes(sport)) {
      const pat = SCOPE_PATTERNS[scope];
      projs.splice(0, projs.length, ...projs.filter(p => pat.test(p.stat||'')));
    }

    if (action === 'line') {
      const lookupPlayer = (req.query.player || '').toString().trim().toLowerCase();
      const lookupStat = (req.query.stat || '').toString().trim();
      if (!lookupPlayer || !lookupStat) return res.status(400).json({ error:'Player and stat are required' });
      // Check a Player must show the canonical PrizePicks board line only.
      // Demon/goblin and other alternate entries are intentionally excluded.
      const matches = projs.filter(p => p.oddsType === 'standard' && p.name.toLowerCase().includes(lookupPlayer) && sameStat(p.stat, lookupStat));
      return res.json({
        sport,
        player: req.query.player,
        stat: req.query.stat,
        matches: matches.slice(0, 10).map(p => ({ player:p.name, team:p.team, stat:p.stat, line:p.line, direction:'over/under', lineType:'standard' })),
        updated: new Date().toISOString(),
      });
    }

    if (!projs.length) return res.json({
      sport, updated:new Date().toISOString(), results:[],
      debug: {
        note: 'No projections matched — check included_types and sample_proj below',
        raw_proj_count: rawProjCount,
        included_types: includedTypes,
        pmap_size: Object.keys(pMap).length,
        sample_proj: sampleRawProj ? {
          type: sampleRawProj.type,
          status: sampleRawProj.attributes?.status,
          stat_type: sampleRawProj.attributes?.stat_type,
          line: sampleRawProj.attributes?.line_score,
          player_rel: sampleRawProj.relationships?.new_player?.data,
          description: sampleRawProj.attributes?.description,
        } : null,
        sample_included: sampleIncluded.map(i=>({type:i.type, id:i.id, attrs:i.attributes})),
        calcs_keys: Object.keys(CALCS[sport]||{}),
      }
    });

    // Dota game log calls are heavy (OpenDota) — cap at 8 to avoid timeout
    const maxPlayers = sport==='dota' ? 5 : 25;
    const seen=new Set(), unique=[];
    for (const p of projs) { if (!seen.has(p.name)&&unique.length<maxPlayers){ seen.add(p.name); unique.push(p.name); } }

    const playerObjs = {};
    const logMap = {};

    // CS2 reuses the same cached game-log route as manual player research.
    if (sport === 'cs2') {
      await Promise.all(unique.map(async name => {
        const p = await findPlayer(name, sport, host).catch(()=>null);
        if (!p) return;
        playerObjs[name] = p;
        logMap[name] = await fetchLog(p, sport, host).catch(()=>[]);
      }));
    } else {
      await Promise.all(unique.map(async name => {
        const p = await findPlayer(name, sport, host).catch(()=>null);
        if (p) playerObjs[name] = p;
      }));
      const fetchWithTimeout = (p,ms=7000) => Promise.race([p, new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))]);
      await Promise.all(Object.entries(playerObjs).map(async ([name,p]) => {
        logMap[name] = await fetchWithTimeout(fetchLog(p,sport,host)).catch(()=>sport==='mlb'?{hitting:[],pitching:[]}:[]);
      }));
    }

    const results = [];
    for (const proj of projs) {
      const log = logMap[proj.name];
      if (!log) continue;
      let games = log;
      if (sport==='mlb') games = PITCHING_STATS.has(proj.stat) ? log.pitching : log.hitting;
      if (!Array.isArray(games)||!games.length) continue;
      const statFn = resolveStatFn(sport, proj.stat); if (!statFn) continue;
      const r = hitRates(games, statFn, proj.line, proj.allowOver, proj.allowUnder);
      if (!r?.l10) continue;
      const history = games.slice(0, 30).map(game => {
        const value = statFn(game);
        if (value == null || Number.isNaN(Number(value))) return null;
        const hit = r.direction === 'over' ? value > proj.line : value < proj.line;
        return { date: game._date || '', opponent: game._opp || '', value, hit };
      }).filter(Boolean);
      results.push({ player:proj.name, team:proj.team, stat:proj.stat, line:proj.line, direction:r.direction, l5:r.l5, l10:r.l10, l30:r.l30, history });
    }

    const top20 = results.sort((a,b)=>(b.l10?.pct||0)-(a.l10?.pct||0)).slice(0,20);
    const seenStats=[...new Set(projs.map(p=>p.stat))];
    const payload = {
      sport,
      updated: new Date().toISOString(),
      results: top20,
      debug: {
        pp_total: (ppData.data||[]).filter(p=>p.type==='projection').length,
        pp_stat_matched: projs.length,
        stats_from_pp: seenStats,
        players_found: unique.length,
        players_id_matched: sport==='cs2' ? Object.keys(logMap).filter(n=>logMap[n]?.length).length : Object.keys(playerObjs).length,
        cs2_step1_found: sport==='cs2' ? 'check via /api/trending-debug' : undefined,
        players_unmatched: unique.filter(n=>!playerObjs[n]).slice(0,5),
        players_empty_log: Object.entries(logMap).filter(([,l])=>!Array.isArray(l)||!l.length).map(([n])=>n).slice(0,5),
        results_count: results.length,
      }
    };
    // Cache the full result — next request within 10 min returns instantly
    _resultsCache[cacheKey] = { data: payload, ts: Date.now() };
    return res.json(payload);

  } catch(e) { return res.status(500).json({ error:e.message }); }
}
