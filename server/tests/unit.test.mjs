import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRunRate, formatOvers, getNextOpenOver } from '../src/utils/scoring.js';
import { calculatePoints, getBucketForRuns, isOverLocked } from '../src/services/predictionService.js';
import { applyDelivery } from '../src/services/demoSimulator.js';
import { buildInningsStats } from '../src/services/matchStatsService.js';
import { buildFallbackCommentary } from '../src/services/commentaryService.js';
import { regexModerationCheck } from '../src/services/moderationService.js';
import { isQuotaExceededError } from '../src/services/geminiService.js';

test('overs and run rate handle legal balls only', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(14), '2.2');
  assert.equal(calculateRunRate(16, 14), 6.86);
  assert.equal(calculateRunRate(0, 0), 0);
});

test('wide and no-ball do not advance legal balls or bypass over locking', () => {
  const start = {
    matchId: 'demo',
    teamA: 'IND',
    teamB: 'AUS',
    cycle: 1,
    innings: 1,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    seq: 10,
    currentOverStarted: false,
  };
  const wide = applyDelivery(start, { batterRuns: 0, extras: 1, extraType: 'wide', wickets: 0, isLegal: false, dismissalType: null });
  assert.equal(wide.ballDoc.runs, 1);
  assert.equal(wide.ballDoc.ball, 0);
  assert.equal(wide.nextState.legalBalls, 0);
  assert.equal(wide.nextState.currentOverStarted, true);
  assert.equal(isOverLocked(wide.nextState, 1, 0), true);
  assert.equal(getNextOpenOver(wide.nextState), 1);
});

test('prediction scoring awards exact (10), adjacent (3), miss (0)', () => {
  assert.equal(getBucketForRuns(5), '0-5');
  assert.equal(getBucketForRuns(6), '6-10');
  assert.equal(getBucketForRuns(11), '11+');
  assert.equal(calculatePoints('6-10', '6-10'), 10);
  assert.equal(calculatePoints('0-5', '6-10'), 3);
  assert.equal(calculatePoints('6-10', '11+'), 3);
  assert.equal(calculatePoints('0-5', '11+'), 0);
});

test('deterministic innings stats compute top scorer and bowler accurately', () => {
  const sample = [
    { over: 0, runs: 4, batterRuns: 4, extras: 0, extraType: null, isLegal: true, wickets: 0, batter: 'R. Sharma', bowler: 'M. Starc' },
    { over: 0, runs: 1, batterRuns: 0, extras: 1, extraType: 'wide', isLegal: false, wickets: 0, batter: 'R. Sharma', bowler: 'M. Starc' },
    { over: 0, runs: 0, batterRuns: 0, extras: 0, extraType: null, isLegal: true, wickets: 1, batter: 'R. Sharma', bowler: 'M. Starc' },
  ];
  const stats = buildInningsStats(sample, 'IND', 1);
  assert.equal(stats.runs, 5);
  assert.equal(stats.wickets, 1);
  assert.equal(stats.legalBalls, 2);
  assert.equal(stats.topScorer.name, 'R. Sharma');
  assert.equal(stats.topScorer.runs, 4);
  assert.equal(stats.topScorer.balls, 2);
  assert.equal(stats.topWicketTaker.name, 'M. Starc');
  assert.equal(stats.topWicketTaker.wickets, 1);
});

test('moderation fast filter blocks abuse while allowing sports banter', () => {
  assert.equal(regexModerationCheck('Go kill yourself idiot').allowed, false);
  assert.equal(regexModerationCheck('I am a die-hard IND fan!').allowed, true);
  assert.equal(regexModerationCheck('Do or die over coming up').allowed, true);
});

test('fallback commentary includes matchup and event', () => {
  const line = buildFallbackCommentary({ bowler: 'M. Starc', batter: 'V. Kohli', batterRuns: 6, extras: 0, wickets: 0 });
  assert.match(line, /M\. Starc to V\. Kohli/);
  assert.match(line, /SIX/);
});

test('isQuotaExceededError detects Gemini 429 and RESOURCE_EXHAUSTED errors', () => {
  assert.equal(isQuotaExceededError({ status: 429, message: 'Too many requests' }), true);
  assert.equal(isQuotaExceededError(new Error('RESOURCE_EXHAUSTED: quota exceeded')), true);
  assert.equal(isQuotaExceededError(new Error('Network timeout')), false);
});
