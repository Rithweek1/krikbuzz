import mongoose from 'mongoose';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { MAX_LEGAL_BALLS, MAX_WICKETS, buildScoreboard } from '../utils/scoring.js';
import { scoreCompletedOver } from './predictionService.js';
import { generateBallCommentary } from './commentaryService.js';

export const DEMO_MATCH_ID = 'demo';
const DEFAULT_INTERVAL_MS = 3000;

let timer = null;
let starting = null;
let inFlight = false;
let state = {
  matchId: DEMO_MATCH_ID,
  teamA: 'IND',
  teamB: 'AUS',
  status: 'live',
  innings: 1,
  currentInnings: 1,
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  currentOver: 0,
  seq: 0,
};

const listeners = new Set();

export const onDemoBall = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const emitBall = (payload) => {
  for (const fn of listeners) {
    try {
      fn(payload);
    } catch (err) {
      console.error('[demo] Listener error:', err.message);
    }
  }
};

const pickDelivery = (rng = Math.random) => {
  const roll = rng();
  if (roll < 0.06) {
    return { batterRuns: 0, extras: 1, wickets: 0, isLegal: false, isWide: true, commentary: 'Wide ball! Extra run conceded.' };
  }
  if (roll < 0.10) {
    return { batterRuns: 0, extras: 1, wickets: 0, isLegal: false, isNoBall: true, commentary: 'No ball! Overstepped the crease.' };
  }
  if (roll < 0.16) {
    return { batterRuns: 0, extras: 0, wickets: 1, isLegal: true, commentary: 'WICKET! Clean bowled through the gate.' };
  }
  if (roll < 0.44) {
    return { batterRuns: 0, extras: 0, wickets: 0, isLegal: true, commentary: 'Dot ball. Good tight length.' };
  }
  if (roll < 0.72) {
    return { batterRuns: 1, extras: 0, wickets: 0, isLegal: true, commentary: 'Pushed into the gap for a single.' };
  }
  if (roll < 0.84) {
    return { batterRuns: 2, extras: 0, wickets: 0, isLegal: true, commentary: 'Driven through cover for two runs.' };
  }
  if (roll < 0.87) {
    return { batterRuns: 3, extras: 0, wickets: 0, isLegal: true, commentary: 'Great placement, they run three.' };
  }
  if (roll < 0.95) {
    return { batterRuns: 4, extras: 0, wickets: 0, isLegal: true, commentary: 'FOUR! Timed crisply to the boundary.' };
  }
  return { batterRuns: 6, extras: 0, wickets: 0, isLegal: true, commentary: 'SIX! Launched straight over long-on.' };
};

export const applyDelivery = (prev, outcome) => {
  let { innings, runs, wickets, legalBalls, seq } = prev;
  let note = outcome.commentary;

  const over = Math.floor(legalBalls / 6);
  const ball = outcome.isLegal ? (legalBalls % 6) + 1 : legalBalls % 6;
  const totalRuns = outcome.batterRuns + outcome.extras;

  runs += totalRuns;
  wickets += outcome.wickets;
  if (outcome.isLegal) {
    legalBalls += 1;
  }
  seq += 1;

  let nextInnings = innings;
  let nextRuns = runs;
  let nextWickets = wickets;
  let nextLegalBalls = legalBalls;
  let nextCurrentOver = Math.floor(legalBalls / 6);

  const inningsEnded = wickets >= MAX_WICKETS || legalBalls >= MAX_LEGAL_BALLS;
  if (inningsEnded) {
    if (innings === 1) {
      note = `${note} End of 1st innings (${runs}/${wickets}). Starting 2nd innings.`;
      nextInnings = 2;
      nextRuns = 0;
      nextWickets = 0;
      nextLegalBalls = 0;
      nextCurrentOver = 0;
    } else {
      note = `${note} End of match (${runs}/${wickets}). Starting a new demo match.`;
      nextInnings = 1;
      nextRuns = 0;
      nextWickets = 0;
      nextLegalBalls = 0;
      nextCurrentOver = 0;
    }
  }

  return {
    ballDoc: {
      matchId: prev.matchId,
      seq,
      innings,
      over,
      ball,
      runs: totalRuns,
      batterRuns: outcome.batterRuns,
      extras: outcome.extras,
      wickets: outcome.wickets,
      commentary: note,
      timestamp: new Date(),
    },
    nextState: {
      ...prev,
      seq,
      innings: nextInnings,
      currentInnings: nextInnings,
      runs: nextRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
      currentOver: nextCurrentOver,
      status: 'live',
    },
  };
};

export const ensureDemoMatch = async () => {
  const existing = await Match.findOneAndUpdate(
    { matchId: DEMO_MATCH_ID },
    {
      $setOnInsert: {
        matchId: DEMO_MATCH_ID,
        teamA: 'IND',
        teamB: 'AUS',
        status: 'live',
        innings: 1,
        currentInnings: 1,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 0,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  const lastBall = await Ball.findOne({ matchId: DEMO_MATCH_ID })
    .sort({ seq: -1 })
    .select('seq')
    .lean();

  state = {
    matchId: existing.matchId,
    teamA: existing.teamA,
    teamB: existing.teamB,
    status: 'live',
    innings: existing.innings,
    currentInnings: existing.currentInnings,
    runs: existing.runs,
    wickets: existing.wickets,
    legalBalls: existing.legalBalls,
    currentOver: existing.currentOver,
    seq: lastBall?.seq ?? 0,
  };

  return existing;
};

export const generateNextBall = async (rng = Math.random) => {
  if (inFlight) return null;
  inFlight = true;
  try {
    const outcome = pickDelivery(rng);
    outcome.commentary = await generateBallCommentary(outcome, rng);

    let savedBall = null;
    let nextState = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      const result = applyDelivery(state, outcome);
      nextState = result.nextState;
      try {
        savedBall = await Ball.create(result.ballDoc);
        break;
      } catch (err) {
        if (err?.code === 11000 && attempt < 2) {
          const lastBall = await Ball.findOne({ matchId: DEMO_MATCH_ID })
            .sort({ seq: -1 })
            .select('seq')
            .lean();
          state = { ...state, seq: Math.max(state.seq, lastBall?.seq ?? 0) };
          continue;
        }
        throw err;
      }
    }

    const overCompleted = outcome.isLegal && state.legalBalls % 6 === 5;
    if (overCompleted) {
      await scoreCompletedOver(DEMO_MATCH_ID, savedBall.innings, savedBall.over);
    }

    const updatedMatch = await Match.findOneAndUpdate(
      { matchId: DEMO_MATCH_ID },
      {
        $set: {
          status: 'live',
          innings: nextState.innings,
          currentInnings: nextState.currentInnings,
          runs: nextState.runs,
          wickets: nextState.wickets,
          legalBalls: nextState.legalBalls,
          currentOver: nextState.currentOver,
        },
      },
      { returnDocument: 'after' }
    );

    state = nextState;

    const payload = {
      ball: savedBall,
      scoreboard: buildScoreboard(updatedMatch || nextState),
    };
    emitBall(payload);
    return payload;
  } finally {
    inFlight = false;
  }
};

export const startDemoSimulator = async (intervalMs = DEFAULT_INTERVAL_MS) => {
  if (timer) return;
  if (starting) return starting;
  if (mongoose.connection.readyState !== 1) {
    console.warn('[demo] Skipping demo simulator start because MongoDB is not connected.');
    return;
  }

  starting = (async () => {
    await ensureDemoMatch();
    if (timer) return;
    console.log(`[demo] Starting infinite demo match simulator (every ${intervalMs}ms, next seq: ${state.seq + 1})`);

    timer = setInterval(() => {
      generateNextBall().catch((err) => {
        console.error('[demo] Failed to generate/persist ball:', err.message);
      });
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
    console.log('[demo] Demo simulator stopped.');
  }
};

export const isDemoRunning = () => timer !== null;
