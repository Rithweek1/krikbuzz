import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateRunRate, formatOvers } from '../utils/scoring.js';

export const answerMatchQuestion = async (matchId, rawQuestion) => {
  const question = (rawQuestion || '').trim().toLowerCase();
  if (!question) {
    return { available: false, answer: 'Unavailable: please provide a question.' };
  }

  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    return { available: false, answer: 'Unavailable: match not found.' };
  }

  const battingTeam = match.innings === 2 ? match.teamB : match.teamA;
  const overs = formatOvers(match.legalBalls);
  const runRate = calculateRunRate(match.runs, match.legalBalls).toFixed(2);

  if (/\b(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*scorer)\b/.test(question)) {
    return {
      available: false,
      answer: 'Unavailable: individual batter statistics are not tracked in this match.',
    };
  }

  if (/\b(prev|previous|last)\s*over\b/.test(question)) {
    const prevOver = Math.floor(match.legalBalls / 6) - 1;
    if (prevOver < 0) {
      return {
        available: false,
        answer: 'Unavailable: no completed previous over yet.',
      };
    }
    const balls = await Ball.find({ matchId, innings: match.innings, over: prevOver })
      .select('runs wickets')
      .lean();
    const overRuns = balls.reduce((s, b) => s + (b.runs || 0), 0);
    const overWkts = balls.reduce((s, b) => s + (b.wickets || 0), 0);
    return {
      available: true,
      answer: `Previous over (Innings ${match.innings}, Over ${prevOver}): ${overRuns} run(s) and ${overWkts} wicket(s).`,
      data: { innings: match.innings, over: prevOver, runs: overRuns, wickets: overWkts },
    };
  }

  if (/\b(run\s*rate|rr|scoring\s*rate)\b/.test(question)) {
    return {
      available: true,
      answer: `${battingTeam} current run rate is ${runRate} (${match.runs} runs in ${overs} overs).`,
      data: { runRate: Number(runRate), runs: match.runs, overs },
    };
  }

  if (/\b(wicket|wickets|out|fallen)\b/.test(question)) {
    return {
      available: true,
      answer: `${battingTeam} have lost ${match.wickets} wicket(s) in innings ${match.innings}.`,
      data: { wickets: match.wickets, innings: match.innings },
    };
  }

  if (/\b(score|runs|total|standing|status)\b/.test(question)) {
    return {
      available: true,
      answer: `${battingTeam} are ${match.runs}/${match.wickets} in ${overs} overs (Innings ${match.innings}, RR ${runRate}).`,
      data: { team: battingTeam, runs: match.runs, wickets: match.wickets, overs, runRate: Number(runRate) },
    };
  }

  return {
    available: false,
    answer: 'Unavailable: unsupported question. Ask about score, wickets, run rate, previous over, or top scorer.',
  };
};
