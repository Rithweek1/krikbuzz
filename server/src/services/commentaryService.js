import { generateGeminiJson, generateGeminiText } from './geminiService.js';

export const buildFallbackCommentary = (ball) => {
  const matchup = ball.bowler && ball.batter ? `${ball.bowler} to ${ball.batter}: ` : '';
  if (ball.extraType === 'wide' || (ball.extras > 0 && ball.isWide)) {
    return `${matchup}Wide ball, 1 extra run.`;
  }
  if (ball.extraType === 'noball' || (ball.extras > 0 && ball.isNoBall)) {
    return `${matchup}No ball, 1 extra run.`;
  }
  if (ball.wickets > 0) {
    const how = ball.dismissalType ? ` (${ball.dismissalType})` : '';
    return `${matchup}WICKET${how}! Crucial breakthrough.`;
  }
  if (ball.batterRuns === 6) return `${matchup}SIX! Launched cleanly over the rope.`;
  if (ball.batterRuns === 4) return `${matchup}FOUR! Driven crisply to the boundary.`;
  if (ball.batterRuns === 3) return `${matchup}Placed in the gap, they run three.`;
  if (ball.batterRuns === 2) return `${matchup}Worked away for two runs.`;
  if (ball.batterRuns === 1) return `${matchup}Tapped into space for a single.`;
  return `${matchup}Dot ball, tight line and length.`;
};

export const generateBallCommentaryWithAI = async (ball, matchContext = {}) => {
  const fallback = buildFallbackCommentary(ball);
  try {
    const factPayload = {
      innings: ball.innings,
      overBall: `${ball.over}.${ball.ball}`,
      battingTeam: matchContext.battingTeam || null,
      bowlingTeam: matchContext.bowlingTeam || null,
      batter: ball.batter || null,
      bowler: ball.bowler || null,
      runsOnBall: ball.runs,
      batterRuns: ball.batterRuns,
      extras: ball.extras,
      extraType: ball.extraType || null,
      isWicket: ball.wickets > 0,
      dismissalType: ball.dismissalType || null,
      teamScoreAfterBall: matchContext.scoreAfter || null,
    };

    const res = await generateGeminiText({
      systemInstruction:
        'You are a crisp cricket commentator. Output exactly one lively commentary sentence (max 22 words) grounded ONLY in the JSON delivery facts. Never invent venue, weather, career stats, partnerships, or any number not in the JSON. Plain text only, no quotes or markdown.',
      prompt: JSON.stringify(factPayload),
      temperature: 0.45,
      maxOutputTokens: 70,
      timeoutMs: 4000,
    });

    if (!res.available || !res.text) return { text: fallback, source: 'fallback' };
    const clean = res.text.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').slice(0, 180);
    return clean ? { text: clean, source: 'ai' } : { text: fallback, source: 'fallback' };
  } catch (err) {
    console.warn('[ai:commentary] Fallback used:', err.message);
    return { text: fallback, source: 'fallback' };
  }
};

export const generateInningsSummaryWithAI = async (stats) => {
  const fallbackHighlights = [
    `${stats.team} finished on ${stats.runs}/${stats.wickets} in ${stats.overs} overs (RR ${stats.runRate.toFixed(2)}).`,
    stats.topScorer
      ? `Top batter: ${stats.topScorer.name} with ${stats.topScorer.runs} (${stats.topScorer.balls} balls, ${stats.topScorer.fours} fours, ${stats.topScorer.sixes} sixes).`
      : `Boundary count: ${stats.fours} fours and ${stats.sixes} sixes.`,
    stats.topWicketTaker
      ? `Top bowler: ${stats.topWicketTaker.name} with ${stats.topWicketTaker.wickets}/${stats.topWicketTaker.runs} (${stats.topWicketTaker.overs} overs).`
      : `Extras conceded: ${stats.wides} wides and ${stats.noBalls} no-balls.`,
  ];

  try {
    const res = await generateGeminiJson({
      systemInstruction:
        'You are a cricket analyst. Return JSON {"summary":"one sentence","highlights":["h1","h2","h3"]} with EXACTLY 3 concise highlights grounded ONLY in the provided JSON stats. Never invent venues, weather, or unprovided numbers.',
      prompt: JSON.stringify({
        team: stats.team,
        innings: stats.innings,
        runs: stats.runs,
        wickets: stats.wickets,
        overs: stats.overs,
        runRate: stats.runRate,
        fours: stats.fours,
        sixes: stats.sixes,
        wides: stats.wides,
        noBalls: stats.noBalls,
        topScorer: stats.topScorer,
        topWicketTaker: stats.topWicketTaker,
      }),
      temperature: 0.2,
      maxOutputTokens: 200,
      timeoutMs: 5000,
    });

    const highlights = Array.isArray(res.data?.highlights)
      ? res.data.highlights.slice(0, 3).map((h) => String(h).trim()).filter(Boolean)
      : [];

    if (res.available && highlights.length === 3) {
      return {
        summaryText: String(res.data?.summary || fallbackHighlights[0]).trim(),
        highlights,
        source: 'ai',
      };
    }
  } catch (err) {
    console.warn('[ai:summary] Fallback used:', err.message);
  }

  return {
    summaryText: fallbackHighlights[0],
    highlights: fallbackHighlights,
    source: 'fallback',
  };
};
