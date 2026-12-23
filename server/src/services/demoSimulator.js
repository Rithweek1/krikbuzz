import { sendWicketPushNotifications } from './pushService.js';
import mongoose from 'mongoose';

import { env } from '../config/env.js';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { MAX_LEGAL_BALLS, MAX_WICKETS, buildScoreboard } from '../utils/scoring.js';
import { getLeaderboardData, scoreCompletedOver } from './predictionService.js';
import { buildFallbackCommentary, generateBallCommentaryWithAI, generateInningsSummaryWithAI } from './commentaryService.js';
import { buildInningsStats } from './matchStatsService.js';
import { acquireDistributedLock, publishEvent } from './pubsub.js';

export const DEMO_MATCH_ID = 'demo';
const DEFAULT_INTERVAL_MS = 3000;

const SQUADS = {
  IND: ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Yadav', 'K. Rahul', 'H. Pandya', 'R. Jadeja', 'A. Patel', 'K. Yadav', 'J. Bumrah', 'M. Siraj'],
  AUS: ['T. Head', 'D. Warner', 'M. Marsh', 'S. Smith', 'G. Maxwell', 'M. Stoinis', 'J. Inglis', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood'],
};
const BOWLERS = {
  IND: ['J. Bumrah', 'M. Siraj', 'H. Pandya', 'K. Yadav', 'R. Jadeja'],
  AUS: ['M. Starc', 'J. Hazlewood', 'P. Cummins', 'A. Zampa', 'G. Maxwell'],
};

let timer = null;
let starting = null;
let inFlight = false;
let state = {
  matchId: DEMO_MATCH_ID,
  teamA: 'IND',
  teamB: 'AUS',
  status: 'live',
  cycle: 1,
  innings: 1,
  currentInnings: 1,
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  currentOver: 0,
  currentOverStarted: false,
  seq: 0,
  strikerIdx: 0,
  nonStrikerIdx: 1,
  nextBatterIdx: 2,
  bowlerIdx: 0,
};

const pickDelivery = (rng = Math.random) => {
  const roll = rng();
  if (roll < 0.06) return { batterRuns: 0, extras: 1, extraType: 'wide', wickets: 0, isLegal: false, dismissalType: null };
  if (roll < 0.10) return { batterRuns: 0, extras: 1, extraType: 'noball', wickets: 0, isLegal: false, dismissalType: null };
  if (roll < 0.16) {
    const types = ['bowled', 'caught', 'lbw'];
    return { batterRuns: 0, extras: 0, extraType: null, wickets: 1, isLegal: true, dismissalType: types[Math.floor(rng() * types.length) % types.length] };
  }
  if (roll < 0.44) return { batterRuns: 0, extras: 0, extraType: null, wickets: 0, isLegal: true, dismissalType: null };
  if (roll < 0.72) return { batterRuns: 1, extras: 0, extraType: null, wickets: 0, isLegal: true, dismissalType: null };
  if (roll < 0.84) return { batterRuns: 2, extras: 0, extraType: null, wickets: 0, isLegal: true, dismissalType: null };
  if (roll < 0.87) return { batterRuns: 3, extras: 0, extraType: null, wickets: 0, isLegal: true, dismissalType: null };
  if (roll < 0.95) return { batterRuns: 4, extras: 0, extraType: null, wickets: 0, isLegal: true, dismissalType: null };
  return { batterRuns: 6, extras: 0, extraType: null, wickets: 0, isLegal: true, dismissalType: null };
};

export const applyDelivery = (prev, outcome) => {
  const { cycle = 1, innings } = prev;
  let { runs, wickets, legalBalls, seq, strikerIdx = 0, nonStrikerIdx = 1, nextBatterIdx = 2, bowlerIdx = 0 } = prev;

  const battingTeam = innings === 2 ? prev.teamB : prev.teamA;
  const bowlingTeam = innings === 2 ? prev.teamA : prev.teamB;
  const batSquad = SQUADS[battingTeam] || SQUADS.IND;
  const bowlSquad = BOWLERS[bowlingTeam] || BOWLERS.AUS;

  const batter = batSquad[strikerIdx % batSquad.length];
  const bowler = bowlSquad[bowlerIdx % bowlSquad.length];

  const over = Math.floor(legalBalls / 6);
  const ball = outcome.isLegal ? (legalBalls % 6) + 1 : legalBalls % 6;
  const overCompleted = outcome.isLegal && legalBalls % 6 === 5;
  const totalRuns = outcome.batterRuns + outcome.extras;

  runs += totalRuns;
  wickets += outcome.wickets;
  if (outcome.isLegal) legalBalls += 1;
  seq += 1;

  let nextCycle = cycle;
  let nextInnings = innings;
  let nextRuns = runs;
  let nextWickets = wickets;
  let nextLegalBalls = legalBalls;
  let nextCurrentOver = Math.floor(legalBalls / 6);
  let nextCurrentOverStarted = !overCompleted;
  let nextStriker = strikerIdx;
  let nextNonStriker = nonStrikerIdx;
  let nextNextBatter = nextBatterIdx;
  let nextBowler = bowlerIdx;

  const inningsEnded = wickets >= MAX_WICKETS || legalBalls >= MAX_LEGAL_BALLS;

  const ballDoc = {
    matchId: prev.matchId,
    cycle,
    seq,
    innings,
    over,
    ball,
    runs: totalRuns,
    batterRuns: outcome.batterRuns,
    extras: outcome.extras,
    extraType: outcome.extraType || null,
    isLegal: outcome.isLegal,
    wickets: outcome.wickets,
    dismissalType: outcome.dismissalType || null,
    batter,
    bowler,
    commentary: '',
    commentarySource: 'fallback',
    timestamp: new Date(),
  };
  ballDoc.commentary = buildFallbackCommentary(ballDoc);

  if (inningsEnded) {
    if (innings === 1) {
      ballDoc.commentary += ` End of 1st innings (${runs}/${wickets}).`;
      nextInnings = 2;
    } else {
      ballDoc.commentary += ` End of match (${runs}/${wickets}). New demo match starting.`;
      nextInnings = 1;
      nextCycle = cycle + 1;
    }
    nextRuns = 0;
    nextWickets = 0;
    nextLegalBalls = 0;
    nextCurrentOver = 0;
    nextCurrentOverStarted = false;
    nextStriker = 0;
    nextNonStriker = 1;
    nextNextBatter = 2;
    nextBowler = 0;
  } else {
    if (outcome.wickets > 0) {
      nextStriker = nextNextBatter;
      nextNextBatter = Math.min(nextNextBatter + 1, batSquad.length - 1);
    } else if (outcome.batterRuns % 2 === 1) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }
    if (overCompleted) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      nextBowler = (nextBowler + 1) % bowlSquad.length;
    }
  }

  return {
    ballDoc,
    overCompleted,
    inningsEnded,
    scoreAfter: `${runs}/${wickets}`,
    battingTeam,
    bowlingTeam,
    nextState: {
      ...prev,
      cycle: nextCycle,
      seq,
      innings: nextInnings,
      currentInnings: nextInnings,
      runs: nextRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
      currentOver: nextCurrentOver,
      currentOverStarted: nextCurrentOverStarted,
      strikerIdx: nextStriker,
      nonStrikerIdx: nextNonStriker,
      nextBatterIdx: nextNextBatter,
      bowlerIdx: nextBowler,
      status: 'live',
    },
  };
};

const dropLegacyPredictionIndex = async () => {
  try {
    const indexes = await Prediction.collection.indexes();
    if (indexes.some((idx) => idx.name === 'userId_1_matchId_1_innings_1_over_1')) {
      await Prediction.collection.dropIndex('userId_1_matchId_1_innings_1_over_1');
      await Prediction.syncIndexes();
      console.log('[db] Migrated Prediction unique index to include cycle.');
    }
  } catch (err) {
    console.warn('[db] Prediction index migration check skipped:', err.message);
  }
};

const hydrateStateFromDb = async () => {
  const existing = await Match.findOneAndUpdate(
    { matchId: DEMO_MATCH_ID },
    {
      $setOnInsert: {
        matchId: DEMO_MATCH_ID,
        teamA: 'IND',
        teamB: 'AUS',
        status: 'live',
        cycle: 1,
        innings: 1,
        currentInnings: 1,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 0,
        currentOverStarted: false,
        lastSeq: 0,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  const lastBall = await Ball.findOne({ matchId: DEMO_MATCH_ID }).sort({ seq: -1 }).select('seq').lean();
  const wkts = Math.min(existing.wickets || 0, 9);

  state = {
    matchId: existing.matchId,
    teamA: existing.teamA,
    teamB: existing.teamB,
    status: 'live',
    cycle: existing.cycle ?? 1,
    innings: existing.innings,
    currentInnings: existing.currentInnings,
    runs: existing.runs,
    wickets: existing.wickets,
    legalBalls: existing.legalBalls,
    currentOver: existing.currentOver,
    currentOverStarted: Boolean(existing.currentOverStarted),
    seq: lastBall?.seq ?? existing.lastSeq ?? 0,
    strikerIdx: wkts,
    nonStrikerIdx: Math.min(wkts + 1, 10),
    nextBatterIdx: Math.min(wkts + 2, 10),
    bowlerIdx: Math.floor((existing.legalBalls || 0) / 6) % 5,
  };
  return existing;
};

export const ensureDemoMatch = async () => {
  await dropLegacyPredictionIndex();
  await Ball.updateMany({ matchId: DEMO_MATCH_ID, cycle: { $exists: false } }, { $set: { cycle: 1 } });
  await Prediction.updateMany({ matchId: DEMO_MATCH_ID, cycle: { $exists: false } }, { $set: { cycle: 1 } });
  return hydrateStateFromDb();
};

const runPostBallAsyncTasks = async ({ savedBall, result }) => {
  try {
    const ai = await generateBallCommentaryWithAI(savedBall, {
      battingTeam: result.battingTeam,
      bowlingTeam: result.bowlingTeam,
      scoreAfter: result.scoreAfter,
    });
    if (ai.source === 'ai') {
      await Ball.updateOne(
        { _id: savedBall._id },
        { $set: { commentary: ai.text, commentarySource: 'ai' } }
      );
      publishEvent({
        type: 'commentary',
        matchId: savedBall.matchId,
        seq: savedBall.seq,
        commentary: ai.text,
        commentarySource: 'ai',
      });
    }
  } catch (err) {
    console.warn('[demo] Async commentary error:', err.message);
  }

  if (result.overCompleted || result.inningsEnded) {
    try {
      await scoreCompletedOver(DEMO_MATCH_ID, savedBall.cycle, savedBall.innings, savedBall.over);
      const leaderboard = await getLeaderboardData(DEMO_MATCH_ID);
      publishEvent({ type: 'leaderboard', matchId: DEMO_MATCH_ID, leaderboard });
    } catch (err) {
      console.error('[demo] Over scoring failed:', err.message);
    }
  }

  if (result.inningsEnded) {
    try {
      const innBalls = await Ball.find({
        matchId: DEMO_MATCH_ID,
        cycle: savedBall.cycle,
        innings: savedBall.innings,
      }).sort({ seq: 1 }).lean();
      const stats = buildInningsStats(innBalls, result.battingTeam, savedBall.innings);
      const aiSummary = await generateInningsSummaryWithAI(stats);
      const summaryDoc = {
        cycle: savedBall.cycle,
        innings: savedBall.innings,
        team: stats.team,
        runs: stats.runs,
        wickets: stats.wickets,
        overs: stats.overs,
        runRate: stats.runRate,
        summaryText: aiSummary.summaryText,
        highlights: aiSummary.highlights,
        source: aiSummary.source,
        createdAt: new Date().toISOString(),
      };
      await Match.updateOne({ matchId: DEMO_MATCH_ID }, { $set: { lastInningsSummary: summaryDoc } });
      publishEvent({ type: 'innings_summary', matchId: DEMO_MATCH_ID, summary: summaryDoc });
    } catch (err) {
      console.error('[demo] Innings summary failed:', err.message);
    }
  }
};

export const generateNextBall = async (rng = Math.random, { skipLock = false } = {}) => {
  if (inFlight) return null;
  if (!skipLock) {
    const locked = await acquireDistributedLock('krikbuzz:demo:tick', 2500);
    if (!locked) return null;
  }

  inFlight = true;
  try {
    const outcome = pickDelivery(rng);
    let savedBall = null;
    let result = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      result = applyDelivery(state, outcome);
      try {
        savedBall = await Ball.create(result.ballDoc);
        break;
      } catch (err) {
        if (err?.code === 11000 && attempt < 2) {
          await hydrateStateFromDb();
          continue;
        }
        throw err;
      }
    }

    const { nextState } = result;
    const updatedMatch = await Match.findOneAndUpdate(
      { matchId: DEMO_MATCH_ID },
      {
        $set: {
          status: 'live',
          cycle: nextState.cycle,
          innings: nextState.innings,
          currentInnings: nextState.currentInnings,
          runs: nextState.runs,
          wickets: nextState.wickets,
          legalBalls: nextState.legalBalls,
          currentOver: nextState.currentOver,
          currentOverStarted: nextState.currentOverStarted,
          lastSeq: savedBall.seq,
        },
      },
      { returnDocument: 'after' }
    );

    state = nextState;
    const scoreboard = buildScoreboard(updatedMatch || nextState);
    const ballObj = savedBall.toObject ? savedBall.toObject() : savedBall;

   publishEvent({
  type: 'ball',
  matchId: DEMO_MATCH_ID,
  seq: ballObj.seq,
  ball: ballObj,
  scoreboard,
});

if (ballObj.wickets > 0) {
  void sendWicketPushNotifications(ballObj).catch((error) => {
    console.error('[push] Wicket notification error:', error.message);
  });
}


    void runPostBallAsyncTasks({ savedBall: ballObj, result });

    return { ball: ballObj, scoreboard };
  } finally {
    inFlight = false;
  }
};

export const startDemoSimulator = async (intervalMs = DEFAULT_INTERVAL_MS) => {
  if (!env.enableSimulator) {
    console.log('[demo] Simulator disabled via ENABLE_SIMULATOR=false');
    return;
  }
  if (timer) return;
  if (starting) return starting;
  if (mongoose.connection.readyState !== 1) {
    console.warn('[demo] Skipping demo simulator start because MongoDB is not connected.');
    return;
  }

  starting = (async () => {
    await ensureDemoMatch();
    if (timer) return;
    console.log(`[demo] Starting demo simulator (${intervalMs}ms, next seq: ${state.seq + 1})`);
    timer = setInterval(() => {
      generateNextBall().catch((err) => console.error('[demo] Ball error:', err.message));
    }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
  })();

  try {
    await starting;
  } finally {
    starting = null;
  }
};

export const stopDemoSimulator = () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
};

export const isDemoRunning = () => timer !== null;
