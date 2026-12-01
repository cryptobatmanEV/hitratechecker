export const config = { maxDuration: 20 };
import { seasonFor as appSeasonFor } from './_seasons.js';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

const NFL_DVP = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'api', 'nfl-dvp-2026.json'), 'utf8'));
let nflDvpCache = null;
let nflBoxCache = null;
const MLB_PITCHING_CACHE = new Map();

const UA = 'curl/8.7.1';

async function espnGet(url) {
  const r = await fetch(url.replace('http://', 'https://'), { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`ESPN ${r.status}`);
  return r.json();
}

async function currentNflDvp() {
  const year = seasonFor('nfl');
  if (nflDvpCache?.year === year && Date.now() - nflDvpCache.at < 60 * 60 * 1000) return nflDvpCache;
  try {
    const response = await fetch(`https://github.com/sportsdataverse/sportsdataverse-data/releases/download/nfl_defense_vs_position/defense_vs_position_${year}.parquet`);
    if (!response.ok) throw new Error(`NFL position-defense file ${response.status}`);
    const [{ parquetReadObjects }, { compressors }] = await Promise.all([import('hyparquet'), import('hyparquet-compressors')]);
    const rawRows = await parquetReadObjects({ file: await response.arrayBuffer(), compressors });
    const rows = rawRows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value])));
    if (rows.length !== 128 || rows.some(row => row.season !== year || !row.team_id || !row.position_group)) throw new Error('Invalid NFL position-defense release');
    const modified = response.headers.get('last-modified');
    nflDvpCache = { year, rows, updatedAt: modified ? new Date(modified).toISOString() : null, status: 'CURRENT_SEASON', at: Date.now() };
    return nflDvpCache;
  } catch {
    if (year !== 2026) return null;
    nflDvpCache = { year, rows: NFL_DVP, updatedAt: '2026-11-30T01:54:23Z', status: 'SNAPSHOT', at: Date.now() };
    return nflDvpCache;
  }
}

async function currentNflBoxScores(year) {
  if (nflBoxCache?.year === year && Date.now() - nflBoxCache.at < 60 * 60 * 1000) return nflBoxCache;
  try {
    const response = await fetch(`https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${year}.csv.gz`);
    if (!response.ok) throw new Error(`NFL weekly stats file ${response.status}`);
    const { parse } = await import('csv-parse/sync');
    const rows = parse(gunzipSync(Buffer.from(await response.arrayBuffer())), { columns: true, skip_empty_lines: true });
    const groups = new Map();
    const fields = ['passing_yards','passing_tds','completions','attempts','passing_interceptions','rushing_yards','rushing_tds','carries','receiving_yards','receiving_tds','receptions','targets'];
    for (const row of rows) {
      const position = row.position_group;
      if (!['QB','RB','WR','TE'].includes(position) || row.season_type !== 'REG' || !row.opponent_team || !row.game_id) continue;
      const key = `${row.opponent_team}|${row.game_id}|${position}`;
      if (!groups.has(key)) groups.set(key, { team: row.opponent_team, position, gameId: row.game_id, totals: Object.fromEntries(fields.map(field => [field, 0])) });
      const game = groups.get(key);
      for (const field of fields) game.totals[field] += Number(row[field]) || 0;
    }
    const byTeam = new Map();
    for (const game of groups.values()) {
      const key = `${game.team}|${game.position}`;
      if (!byTeam.has(key)) byTeam.set(key, { team: game.team, position: game.position, games: 0, totals: Object.fromEntries(fields.map(field => [field, 0])) });
      const summary = byTeam.get(key);
      summary.games++;
      for (const field of fields) summary.totals[field] += game.totals[field];
    }
    if (byTeam.size < 120) throw new Error('Incomplete NFL weekly stats release');
    const modified = response.headers.get('last-modified');
    nflBoxCache = { year, rows: [...byTeam.values()], updatedAt: modified ? new Date(modified).toISOString() : null, at: Date.now() };
    return nflBoxCache;
  } catch (error) {
    console.error('NFL weekly position stats unavailable:', error);
    return null;
  }
}

async function publicNbaDvp(teamId, position) {
  try {
    const teams = await espnGet('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams');
    let abbr = '';
    for (const sport of teams.sports || []) for (const league of sport.leagues || []) for (const entry of league.teams || []) if (String(entry.team?.id) === String(teamId)) abbr = entry.team?.abbreviation || '';
    const pos = String(position || 'G').toUpperCase();
    const bucket = ['PG','SG','SF','PF','C'].includes(pos) ? pos : pos === 'F' ? 'SF' : 'PG';
    try {
      const team = (teams.sports || []).flatMap(s => (s.leagues || []).flatMap(l => l.teams || [])).map(x => x.team).find(t => String(t?.id) === String(teamId));
      const rawHtml = await fetch('https://blog.statsbench.com/nba/defense-vs-position/').then(r => r.text());
      const modified = rawHtml.match(/modified_time" content="([^"]+)/i)?.[1] || rawHtml.match(/dateModified":"([^"]+)/i)?.[1] || null;
      const html = rawHtml.replace(/\s+/g, ' ');
      const table = html.match(new RegExp(`<table id="okdvp-${bucket.toLowerCase()}"[\\s\\S]*?<\\/table>`, 'i'))?.[0] || '';
      const rows = table.split('<tr>');
      const displayName = String(team?.displayName || '').toLowerCase();
      const row = rows.find(r => r.toLowerCase().includes(`alt="${displayName}"`)) || '';
      const cells = [...row.matchAll(/<td[^>]*data-v="([^"]+)"[^>]*>[\s\S]*?<small>([^<]+)<\/small>/gi)];
      const currentStats = {};
      for (const [index, label] of [[0,'POINTS'],[1,'REBOUNDS'],[2,'ASSISTS'],[3,'3PM']]) {
        const cell = cells[index];
        if (!cell) continue;
        const value = Number(cell[1]);
        const rank = parseInt(cell[2].replace(/\D/g, ''), 10);
        if (Number.isFinite(value)) currentStats[label] = { value, rank: Number.isFinite(rank) ? rank : null, tier: rank <= 10 ? 'BEST' : rank >= 21 ? 'WORST' : 'MID' };
      }
      const components = ['POINTS','REBOUNDS','ASSISTS'].map(label => currentStats[label]).filter(Boolean);
      if (components.length === 3) currentStats.PRA = { value: Number(components.reduce((sum, item) => sum + Number(item.value), 0).toFixed(1)), rank: null, tier: 'MID' };
      const currentSeasonStart = new Date().getUTCMonth() >= 7 ? new Date().getUTCFullYear() : new Date().getUTCFullYear() - 1;
      if (Object.keys(currentStats).length >= 4 && modified && Number(modified.slice(0, 4)) >= currentSeasonStart) {
        const source = `StatsBench NBA DVP · ${modified || 'current'}`;
        const defense = defensePayload(bucket, abbr, currentStats, source, 'Current-season position-defense tables for points, rebounds, assists, and 3-pointers allowed. PRA is the sum of the three allowed rates, with no independent rank.', null, `${currentSeasonStart}-${String(currentSeasonStart + 1).slice(-2)}`);
        defense.dataQuality.updatedAt = modified;
        return defense;
      }
    } catch {}
    return null;
  } catch { return null; }
}

function seasonFor(league) {
  // The current app season helper resolves this dynamically; ESPN accepts the
  // current season when no explicit season is supplied by the schedule route.
  return appSeasonFor(league);
}

function completedScore(comp, teamId) {
  const us = (comp.competitors || []).find(c => String(c.id) === String(teamId));
  const opp = (comp.competitors || []).find(c => String(c.id) !== String(teamId));
  const own = Number(us?.score?.displayValue ?? us?.score?.value);
  const against = Number(opp?.score?.displayValue ?? opp?.score?.value);
  if (!Number.isFinite(own) || !Number.isFinite(against)) return null;
  return { own, against, total: own + against };
}

function mlbScore(game, teamId) {
  const away = game.teams?.away;
  const home = game.teams?.home;
  const own = String(away?.team?.id) === String(teamId) ? away : home;
  const opp = own === away ? home : away;
  const ownScore = Number(own?.score);
  const oppScore = Number(opp?.score);
  if (!Number.isFinite(ownScore) || !Number.isFinite(oppScore)) return null;
  return { own: ownScore, against: oppScore, total: ownScore + oppScore };
}

function nhlScore(game, teamId) {
  const away = game.awayTeam;
  const home = game.homeTeam;
  const own = String(away?.abbrev) === String(teamId) ? away : home;
  const opp = own === away ? home : away;
  const ownScore = Number(own?.score);
  const oppScore = Number(opp?.score);
  if (!Number.isFinite(ownScore) || !Number.isFinite(oppScore)) return null;
  return { own: ownScore, against: oppScore, total: ownScore + oppScore };
}

function matchupSummary(stats) {
  const ranks = Object.values(stats || {}).filter(v => v?.rank != null).map(v => Number(v.rank)).filter(Number.isFinite);
  if (!ranks.length) return { grade: null, label: 'UNAVAILABLE', confidence: 'LOW', explanation: 'There is not enough ranked defensive data to grade this matchup.' };
  const score = ranks.reduce((sum, rank) => sum + ((Math.max(1, Math.min(30, rank)) - 1) / 29) * 100, 0) / ranks.length;
  const grade = Math.round(score);
  const label = grade >= 66 ? 'FAVORABLE' : grade <= 33 ? 'DIFFICULT' : 'NEUTRAL';
  const confidence = ranks.length >= 4 ? 'HIGH' : ranks.length >= 2 ? 'MEDIUM' : 'LOW';
  const explanation = label === 'FAVORABLE'
    ? 'The opponent ranks below average in the displayed defensive categories, creating an above-average matchup.'
    : label === 'DIFFICULT'
      ? 'The opponent ranks above average in the displayed defensive categories, creating a below-average matchup.'
      : 'The opponent is near league average across the displayed defensive categories.';
  return { grade, label, confidence, explanation };
}

function defensePayload(position, team, stats, source, note, sample = null, season = null) {
  return { position, team, stats, source, summary: matchupSummary(stats), dataQuality: { status: 'CURRENT_SEASON', sample, season, updatedAt: new Date().toISOString(), source }, note };
}

async function publicMlbPitching(teamId, year) {
  const key = `${year}`;
  const cached = MLB_PITCHING_CACHE.get(key);
  const teams = cached && Date.now() - cached.at < 15 * 60 * 1000 ? null : await espnGet(`https://statsapi.mlb.com/api/v1/teams?sportId=1&season=${year}`);
  const rows = teams === null ? cached.rows : (await Promise.all((teams.teams || []).map(async team => {
    const response = await espnGet(`https://statsapi.mlb.com/api/v1/teams/${encodeURIComponent(team.id)}/stats?stats=season&group=pitching&season=${year}`).catch(() => null);
    const stat = response?.stats?.[0]?.splits?.[0]?.stat;
    return stat ? { teamId: team.id, teamName: team.name, stat } : null;
  }))).filter(Boolean);
  if (teams !== null) MLB_PITCHING_CACHE.set(key, { at: Date.now(), rows });
  const rankOf = (field, value, lowerIsBetter) => { const ordered = rows.map(x => Number(x.stat[field])).filter(Number.isFinite).sort((a, b) => lowerIsBetter ? a - b : b - a); const rank = ordered.findIndex(x => x === Number(value)) + 1; const total = ordered.length || 30; return { rank: rank || null, tier: rank >= total - 8 ? 'WORST' : rank > 0 && rank <= 10 ? 'BEST' : 'MID' }; };
  const row = rows.find(x => String(x.teamId) === String(teamId));
  if (!row) return null;
  const s = row.stat;
  const stats = { 'ERA': { value: Number(s.era), ...rankOf('era', s.era, true) }, 'WHIP': { value: Number(s.whip), ...rankOf('whip', s.whip, true) }, 'K/9': { value: Number(s.strikeoutsPer9Inn), ...rankOf('strikeoutsPer9Inn', s.strikeoutsPer9Inn, false) }, 'BB/9': { value: Number(s.walksPer9Inn), ...rankOf('walksPer9Inn', s.walksPer9Inn, true) }, 'HR/9': { value: Number(s.homeRunsPer9), ...rankOf('homeRunsPer9', s.homeRunsPer9, true) }, 'RUNS/G': { value: Number((Number(s.runs || 0) / Math.max(1, Number(s.gamesPlayed) || 1)).toFixed(2)), rank: null, tier: 'MID' } };
  return { teamId, teamName: row.teamName, stats, sample: Number(s.gamesPlayed) || null, source: `MLB StatsAPI · ${year} team pitching` };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const { league = 'nba', teamId, opponentId } = req.query;
  if (!['nba', 'wnba', 'nfl', 'mlb', 'nhl'].includes(String(league)) || !teamId || !opponentId) return res.status(400).json({ error: 'league, teamId, and opponentId are required' });

  try {
    if (league === 'mlb') {
      const year = new Date().getUTCFullYear();
      const data = await espnGet(`https://statsapi.mlb.com/api/v1/schedule?sportId=1&season=${year}&teamId=${encodeURIComponent(opponentId)}&gameType=R`);
      const games = (data.dates || []).flatMap(d => d.games || []).map(g => mlbScore(g, opponentId)).filter(Boolean).slice(-20);
      const allowed = games.length ? games.reduce((n, g) => n + g.against, 0) / games.length : null;
      const tempo = games.length ? games.reduce((n, g) => n + g.total, 0) / games.length : null;
      const pitching = await publicMlbPitching(opponentId, year).catch(() => null);
      if (pitching) return res.json({ opponentId, allowedPoints: allowed == null ? null : Number(allowed.toFixed(1)), gameTempo: tempo == null ? null : Number(tempo.toFixed(1)), sample: games.length, source: pitching.source, defense: defensePayload('TEAM', pitching.teamName, pitching.stats, pitching.source, 'Current-season league-ranked team pitching context is live; batter position-specific ranks are not published by this source.', pitching.sample, String(year)), note: 'Team pitching metrics are shown with the schedule-based run environment.' });
      return res.json({ opponentId, allowedPoints: allowed == null ? null : Number(allowed.toFixed(1)), gameTempo: tempo == null ? null : Number(tempo.toFixed(1)), sample: games.length, source: 'MLB season schedule', note: 'Runs allowed and game tempo are calculated from completed MLB games. Pitcher/handedness splits remain in the MLB matchup panels.' });
    }
    if (league === 'nba') {
      const defense = await publicNbaDvp(opponentId, req.query.position);
      if (defense) return res.json({ opponentId, allowedPoints: null, gameTempo: null, sample: null, source: defense.source, defense, note: defense.note });
    }
    if (league === 'nfl') {
      const dvp = await currentNflDvp();
      const group = ['QB','RB','WR','TE'].includes(String(req.query.position || '').toUpperCase()) ? String(req.query.position).toUpperCase() : 'WR';
      const row = dvp?.rows.find(x => String(x.team_id) === String(opponentId) && x.position_group === group);
      if (row) {
        const abbr = row.pos_team;
        const positionRows = dvp.rows.filter(x => x.position_group === group);
        const weightedAverage = (field, weight) => {
          const available = positionRows.filter(x => x[field] != null && Number(x[weight]) > 0);
          const totalWeight = available.reduce((sum, x) => sum + Number(x[weight]), 0);
          return totalWeight ? available.reduce((sum, x) => sum + Number(x[field]) * Number(x[weight]), 0) / totalWeight : null;
        };
        const rankOf = (field, value, higherIsBetter = false) => { const ordered = positionRows.map(x => x[field]).filter(x => x != null && Number.isFinite(Number(x))).map(Number).sort((a, b) => higherIsBetter ? b - a : a - b); const rank = value == null ? 0 : ordered.findIndex(x => x === Number(value)) + 1; const total = ordered.length || 32; return { rank: rank || null, tier: rank >= total - 9 ? 'WORST' : rank > 0 && rank <= 10 ? 'BEST' : 'MID' }; };
        const epa = rankOf('epa_per_play_allowed', row.epa_per_play_allowed);
        const success = rankOf('success_rate_allowed', row.success_rate_allowed);
        const explosive = rankOf('explosive_rate_allowed', row.explosive_rate_allowed);
        const stats = { 'EPA/PLAY': { value: Number(row.epa_per_play_allowed.toFixed(3)), ...epa }, 'SUCCESS %': { value: `${(row.success_rate_allowed*100).toFixed(1)}%`, ...success }, 'EXPLOSIVE %': { value: `${(row.explosive_rate_allowed*100).toFixed(1)}%`, ...explosive } };
        if (row.sack_rate_allowed != null) stats['SACK RATE'] = { value: `${(row.sack_rate_allowed*100).toFixed(1)}%`, ...rankOf('sack_rate_allowed', row.sack_rate_allowed, true) };
        if (row.rush_yards_per_carry_allowed != null) stats['RUSH YDS/CARRY'] = { value: Number(row.rush_yards_per_carry_allowed.toFixed(2)), ...rankOf('rush_yards_per_carry_allowed', row.rush_yards_per_carry_allowed) };
        if (row.yards_per_target_allowed != null) stats['REC YDS/TARGET'] = { value: Number(row.yards_per_target_allowed.toFixed(2)), ...rankOf('yards_per_target_allowed', row.yards_per_target_allowed) };
        stats['EPA/PLAY'].leagueAverage = weightedAverage('epa_per_play_allowed', 'plays')?.toFixed(3);
        stats['SUCCESS %'].leagueAverage = `${(weightedAverage('success_rate_allowed', 'plays')*100).toFixed(1)}%`;
        stats['EXPLOSIVE %'].leagueAverage = `${(weightedAverage('explosive_rate_allowed', 'plays')*100).toFixed(1)}%`;
        if (stats['SACK RATE']) stats['SACK RATE'].leagueAverage = `${(weightedAverage('sack_rate_allowed', 'dropbacks')*100).toFixed(1)}%`;
        if (stats['RUSH YDS/CARRY']) stats['RUSH YDS/CARRY'].leagueAverage = weightedAverage('rush_yards_per_carry_allowed', 'carries')?.toFixed(2);
        if (stats['REC YDS/TARGET']) stats['REC YDS/TARGET'].leagueAverage = weightedAverage('yards_per_target_allowed', 'targets')?.toFixed(2);
        const source = `sportsdataverse NFL DVP, ${dvp.year}`;
        const defense = defensePayload(group, abbr, stats, source, `${dvp.year} opponent rates against this position. Success means EPA above zero; explosive means a dropback at or above 2.4 EPA or carry at or above 1.8 EPA. These rates are context, not a player projection.`, Number(row.games) || null, String(dvp.year));
        defense.exposure = { plays: row.plays, dropbacks: row.dropbacks, carries: row.carries, targets: row.targets, unattributedTargetShare: row.unattributed_target_share };
        defense.dataQuality.updatedAt = dvp.updatedAt;
        defense.dataQuality.status = dvp.status;
        const box = await currentNflBoxScores(dvp.year);
        const boxRow = box?.rows.find(x => x.team === abbr && x.position === group);
        if (boxRow?.games) {
          const boxRows = box.rows.filter(x => x.position === group && x.games > 0);
          const fields = group === 'QB'
            ? [['PASS YDS/G','passing_yards'],['PASS TD/G','passing_tds'],['COMPLETIONS/G','completions'],['ATTEMPTS/G','attempts'],['INT/G','passing_interceptions']]
            : group === 'RB'
              ? [['RUSH YDS/G','rushing_yards'],['RUSH TD/G','rushing_tds'],['CARRIES/G','carries'],['REC YDS/G','receiving_yards'],['RECEPTIONS/G','receptions'],['TARGETS/G','targets']]
              : [['REC YDS/G','receiving_yards'],['REC TD/G','receiving_tds'],['RECEPTIONS/G','receptions'],['TARGETS/G','targets']];
          const boxStats = {};
          for (const [label, field] of fields) {
            const value = boxRow.totals[field] / boxRow.games;
            const averages = boxRows.map(x => x.totals[field] / x.games).sort((a,b) => field === 'passing_interceptions' ? b-a : a-b);
            const rank = averages.findIndex(x => x === value) + 1;
            const leagueGames = boxRows.reduce((sum,x) => sum+x.games,0);
            boxStats[label] = { value: Number(value.toFixed(1)), rank, leagueAverage: (boxRows.reduce((sum,x) => sum+x.totals[field],0)/leagueGames).toFixed(1), tier: rank <= 10 ? 'BEST' : rank >= boxRows.length-9 ? 'WORST' : 'MID' };
          }
          defense.boxScore = { stats: boxStats, sample: boxRow.games, updatedAt: box.updatedAt, source: 'nflverse weekly player stats' };
        }
        return res.json({ opponentId, source, defense });
      }
    }
    if (league === 'nhl') {
      const year = new Date().getUTCFullYear();
      const seasonStart = new Date().getUTCMonth() >= 6 ? year : year - 1;
      const season = Number(`${seasonStart}${seasonStart + 1}`);
      const data = await espnGet(`https://api-web.nhle.com/v1/club-schedule-season/${encodeURIComponent(opponentId)}/${season}`);
      const games = (data.games || []).map(g => nhlScore(g, opponentId)).filter(Boolean).slice(-20);
      const allowed = games.length ? games.reduce((n, g) => n + g.against, 0) / games.length : null;
      const tempo = games.length ? games.reduce((n, g) => n + g.total, 0) / games.length : null;
      const clubId = (data.games || []).map(g => String(g.homeTeam?.abbrev || '') === String(opponentId) ? g.homeTeam?.id : g.awayTeam?.id).find(Boolean);
      const summary = clubId ? await espnGet(`https://api.nhle.com/stats/rest/en/team/summary?isAggregate=false&isGame=false&start=0&limit=50&cayenneExp=seasonId=${season}`).catch(() => null) : null;
      const rows = summary?.data || [];
      const stat = rows.find(x => String(x.teamId) === String(clubId));
      if (stat) {
        const rankOf = (key, value, lowerIsBetter) => { const ordered = rows.map(x => Number(x[key])).filter(Number.isFinite).sort((a, b) => lowerIsBetter ? a - b : b - a); const rank = ordered.findIndex(x => x === Number(value)) + 1; const total = ordered.length || 32; return { rank: rank || null, tier: rank >= total - 9 ? 'WORST' : rank > 0 && rank <= 10 ? 'BEST' : 'MID' }; };
        const ga = rankOf('goalsAgainstPerGame', stat.goalsAgainstPerGame, true);
        const sa = rankOf('shotsAgainstPerGame', stat.shotsAgainstPerGame, true);
        const pk = rankOf('penaltyKillPct', stat.penaltyKillPct, false);
        const stats = { 'GOALS AGAINST/G': { value: Number(stat.goalsAgainstPerGame), ...ga }, 'SHOTS AGAINST/G': { value: Number(stat.shotsAgainstPerGame), ...sa }, 'PENALTY KILL %': { value: `${(Number(stat.penaltyKillPct || 0) * 100).toFixed(1)}%`, ...pk }, 'GOALS FOR/G': { value: Number(stat.goalsForPerGame), rank: null, tier: 'MID' }, 'SHOTS FOR/G': { value: Number(stat.shotsForPerGame), rank: null, tier: 'MID' } };
        const source = `NHL Stats API · ${season} team summary`;
        return res.json({ opponentId, allowedPoints: allowed == null ? null : Number(allowed.toFixed(1)), gameTempo: tempo == null ? null : Number(tempo.toFixed(1)), sample: games.length, source, defense: defensePayload('TEAM', opponentId, stats, source, 'Current-season team defense and special-teams context. Player-position defensive ranks are not published by this source.', Number(stat.gamesPlayed) || games.length, String(season)), note: 'Team defense metrics are shown with the schedule-based scoring environment.' });
      }
      return res.json({ opponentId, allowedPoints: allowed == null ? null : Number(allowed.toFixed(1)), gameTempo: tempo == null ? null : Number(tempo.toFixed(1)), sample: games.length, source: 'NHL season schedule', note: 'Goals allowed and game tempo are calculated from completed NHL games.' });
    }
    const sport = league === 'nfl' ? 'football' : 'basketball';
    const season = seasonFor(league);
    const [teamSchedule, opponentSchedule] = await Promise.all([
      espnGet(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/teams/${encodeURIComponent(teamId)}/schedule?season=${season}`),
      espnGet(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/teams/${encodeURIComponent(opponentId)}/schedule?season=${season}`),
    ]);
    const games = (teamSchedule.events || []).map(e => e.competitions?.[0]).filter(Boolean)
      .filter(c => (c.competitors || []).some(x => String(x.id) === String(opponentId)))
      .map(c => completedScore(c, teamId)).filter(Boolean);
    const allGames = (opponentSchedule.events || []).map(e => e.competitions?.[0]).filter(Boolean)
      .map(c => completedScore(c, opponentId)).filter(Boolean);
    const sample = league === 'wnba' ? allGames : games.length ? games : allGames.slice(-10);
    const allowed = sample.length ? sample.reduce((n, g) => n + g.against, 0) / sample.length : null;
    const tempo = sample.length ? sample.reduce((n, g) => n + g.total, 0) / sample.length : null;
    if (league === 'wnba' && sample.length) {
      const stats = { 'POINTS AGAINST/G': { value: Number(allowed.toFixed(1)), rank: null, tier: 'MID' }, 'GAME TOTAL/G': { value: Number(tempo.toFixed(1)), rank: null, tier: 'MID' } };
      const source = 'ESPN WNBA schedule context';
      return res.json({ opponentId: String(opponentId), allowedPoints: Number(allowed.toFixed(1)), gameTempo: Number(tempo.toFixed(1)), sample: sample.length, source, defense: defensePayload('TEAM', String(opponentId), stats, source, 'Current-season team-level WNBA defense and game-environment context. Position-specific ranks are not published by the current provider.', sample.length, String(season)), note: 'WNBA team context is shown while a position-defense source is unavailable.' });
    }
    return res.json({
      opponentId: String(opponentId),
      allowedPoints: allowed == null ? null : Number(allowed.toFixed(1)),
      gameTempo: tempo == null ? null : Number(tempo.toFixed(1)),
      sample: sample.length,
      source: games.length ? 'head-to-head schedule' : 'opponent season schedule',
      note: 'Live team-level context. Position-specific defensive ranks are not available from the current provider.',
    });
  } catch (e) {
    return res.status(502).json({ error: e.message || 'Matchup data unavailable' });
  }
}
