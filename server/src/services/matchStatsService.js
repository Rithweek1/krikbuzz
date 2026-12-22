import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { calculateRunRate, formatOvers } from '../utils/scoring.js';

export const buildInningsStats = (balls, teamName, innings) => {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  let wides = 0;
  let noBalls = 0;

  const battersMap = new Map();
  const bowlersMap = new Map();
  const oversMap = new Map();

  for (const b of balls) {
    const isLegal = b.isLegal !== undefined ? b.isLegal : (b.extras || 0) === 0;
    const bRuns = b.runs || 0;
    const batRuns = b.batterRuns || 0;
    const wkts = b.wickets || 0;

    runs += bRuns;
    wickets += wkts;
    if (isLegal) legalBalls += 1;
    if (batRuns === 4) fours += 1;
    if (batRuns === 6) sixes += 1;
    if (b.extraType === 'wide') wides += 1;
    if (b.extraType === 'noball') noBalls += 1;

    if (b.batter) {
      if (!battersMap.has(b.batter)) {
        battersMap.set(b.batter, { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: false });
      }
      const stat = battersMap.get(b.batter);
      stat.runs += batRuns;
      if (b.extraType !== 'wide') stat.balls += 1;
      if (batRuns === 4) stat.fours += 1;
      if (batRuns === 6) stat.sixes += 1;
      if (wkts > 0) stat.out = true;
    }

    if (b.bowler) {
      if (!bowlersMap.has(b.bowler)) {
        bowlersMap.set(b.bowler, { name: b.bowler, legalBalls: 0, runs: 0, wickets: 0 });
      }
      const stat = bowlersMap.get(b.bowler);
      stat.runs += bRuns;
      stat.wickets += wkts;
      if (isLegal) stat.legalBalls += 1;
    }

    if (!oversMap.has(b.over)) {
      oversMap.set(b.over, { over: b.over, runs: 0, wickets: 0, legalBalls: 0 });
    }
    const oStat = oversMap.get(b.over);
    oStat.runs += bRuns;
    oStat.wickets += wkts;
    if (isLegal) oStat.legalBalls += 1;
  }

  const batters = [...battersMap.values()]
    .map((b) => ({
      ...b,
      strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const bowlers = [...bowlersMap.values()]
    .map((bw) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy: bw.legalBalls > 0 ? Number(((bw.runs * 6) / bw.legalBalls).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

  const overs = [...oversMap.values()].sort((a, b) => a.over - b.over);

  return {
    innings,
    team: teamName,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
    fours,
    sixes,
    wides,
    noBalls,
    playerStatsAvailable: batters.length > 0 || bowlers.length > 0,
    topScorer: batters[0] || null,
    topWicketTaker: bowlers[0] || null,
    batters: batters.slice(0, 11),
    bowlers: bowlers.slice(0, 8),
    oversBreakdown: overs,
    lastCompletedOver: [...overs].reverse().find((o) => o.legalBalls >= 6) || null,
  };
};

export const getMatchStatsSnapshot = async (matchId) => {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const cycle = match.cycle ?? 1;
  const balls = await Ball.find({ matchId, cycle })
    .sort({ seq: 1 })
    .select('seq innings over ball runs batterRuns extras extraType isLegal wickets batter bowler dismissalType')
    .lean();

  const inn1Balls = balls.filter((b) => b.innings === 1);
  const inn2Balls = balls.filter((b) => b.innings === 2);

  const innings1 = inn1Balls.length > 0 ? buildInningsStats(inn1Balls, match.teamA, 1) : null;
  const innings2 = inn2Balls.length > 0 ? buildInningsStats(inn2Balls, match.teamB, 2) : null;
  const current = match.innings === 2 ? innings2 : innings1;

  const currentTeam = match.innings === 2 ? match.teamB : match.teamA;
  const bowlingTeam = match.innings === 2 ? match.teamA : match.teamB;

  return {
    matchId: match.matchId,
    cycle,
    status: match.status,
    teams: { batting: currentTeam, bowling: bowlingTeam, teamA: match.teamA, teamB: match.teamB },
    currentScore: {
      innings: match.innings,
      team: currentTeam,
      runs: match.runs,
      wickets: match.wickets,
      legalBalls: match.legalBalls,
      overs: formatOvers(match.legalBalls),
      runRate: calculateRunRate(match.runs, match.legalBalls),
    },
    currentInnings: current,
    innings1,
    innings2,
    lastInningsSummary: match.lastInningsSummary || null,
  };
};
