export const config = { maxDuration: 20 };
import { seasonFor as appSeasonFor } from './_seasons.js';

const UA = 'curl/8.7.1';

async function espnGet(url) {
  const r = await fetch(url.replace('http://', 'https://'), { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`ESPN ${r.status}`);
  return r.json();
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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  const { league = 'nba', teamId, opponentId } = req.query;
  if (!['nba', 'wnba', 'nfl', 'mlb', 'nhl'].includes(String(league)) || !teamId || !opponentId) return res.status(400).json({ error: 'league, teamId, and opponentId are required' });

  try {
    if (league === 'nhl') return res.json({ opponentId, allowedPoints: null, gameTempo: null, sample: 0, source: 'NHL schedule', note: 'NHL matchup schedule connected. Detailed position-defense rates will be added from the NHL team splits feed.' });
    if (league === 'mlb') return res.json({ opponentId, allowedPoints: null, gameTempo: null, sample: 0, source: 'MLB schedule', note: 'MLB matchup schedule connected. Pitcher and handedness matchup splits are shown in the existing MLB panels.' });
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
    const sample = games.length ? games : allGames.slice(-10);
    const allowed = sample.length ? sample.reduce((n, g) => n + g.against, 0) / sample.length : null;
    const tempo = sample.length ? sample.reduce((n, g) => n + g.total, 0) / sample.length : null;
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
