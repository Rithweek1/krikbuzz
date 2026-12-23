import { generateGeminiText } from './geminiService.js';
import { getMatchStatsSnapshot } from './matchStatsService.js';

const REFUSAL_PREFIX = "I can't answer that from the available match data.";

const deterministicFallback = (snapshot, rawQuestion) => {
  const q = rawQuestion.toLowerCase();
  const cur = snapshot.currentScore;
  const inn = snapshot.currentInnings;

  if (/\b(weather|humidity|rain|stadium|venue|pitch|crowd|toss|umpire|1983|world cup|ipl|captain|age|salary|tomorrow|predict|who will win)\b/.test(q)) {
    return { available: false, answer: `${REFUSAL_PREFIX} I only have ball-by-ball match statistics for ${snapshot.matchId}.` };
  }

  if (/\b(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*scorer)\b/.test(q)) {
    if (!inn?.topScorer) {
      return { available: false, answer: `${REFUSAL_PREFIX} No batter statistics have been recorded yet in this innings.` };
    }
    const t = inn.topScorer;
    return {
      available: true,
      answer: `${t.name} is the top scorer for ${inn.team} with ${t.runs} runs off ${t.balls} balls (${t.fours} fours, ${t.sixes} sixes, SR ${t.strikeRate}).`,
      data: t,
    };
  }

  if (/\b(top\s*bowler|most\s*wickets|leading\s*wicket|best\s*bowler)\b/.test(q)) {
    if (!inn?.topWicketTaker) {
      return { available: false, answer: `${REFUSAL_PREFIX} No bowler statistics have been recorded yet in this innings.` };
    }
    const bw = inn.topWicketTaker;
    return {
      available: true,
      answer: `${bw.name} leads the bowling with ${bw.wickets} wicket(s) for ${bw.runs} runs in ${bw.overs} overs (econ ${bw.economy}).`,
      data: bw,
    };
  }

  if (/\b(prev|previous|last)\s*over\b/.test(q)) {
    const o = inn?.lastCompletedOver;
    if (!o) return { available: false, answer: `${REFUSAL_PREFIX} No completed over yet in this innings.` };
    return {
      available: true,
      answer: `Last completed over (Innings ${cur.innings}, Over ${o.over}): ${o.runs} run(s) and ${o.wickets} wicket(s).`,
      data: o,
    };
  }

  if (/\b(run\s*rate|rr|scoring\s*rate)\b/.test(q)) {
    return {
      available: true,
      answer: `${cur.team}'s current run rate is ${cur.runRate.toFixed(2)} (${cur.runs}/${cur.wickets} in ${cur.overs} overs).`,
      data: cur,
    };
  }

  if (/\b(wicket|wickets|out|fallen)\b/.test(q)) {
    return {
      available: true,
      answer: `${cur.team} have lost ${cur.wickets} wicket(s) in innings ${cur.innings}.`,
      data: cur,
    };
  }

  if (/\b(score|runs|total|standing|status|over|overs)\b/.test(q)) {
    return {
      available: true,
      answer: `${cur.team} are ${cur.runs}/${cur.wickets} in ${cur.overs} overs (Innings ${cur.innings}, RR ${cur.runRate.toFixed(2)}).`,
      data: cur,
    };
  }

  return {
    available: false,
    answer: `${REFUSAL_PREFIX} Try asking about the score, run rate, wickets, top scorer, top bowler, or last over.`,
  };
};

export const answerMatchQuestion = async (matchId, rawQuestion) => {
  const question = (rawQuestion || '').trim();
  if (!question) {
    return { available: false, answer: 'Please enter a question about the match.' };
  }

  const snapshot = await getMatchStatsSnapshot(matchId);
  if (!snapshot) {
    return { available: false, answer: `${REFUSAL_PREFIX} Match "${matchId}" was not found.` };
  }

  let quotaExceeded = false;
  try {
    const res = await generateGeminiText({
      systemInstruction:
        `You answer cricket fans' questions STRICTLY from the provided JSON match snapshot. ` +
        `Rules:\n` +
        `1. Copy every number, name, and stat verbatim from the JSON. NEVER invent, estimate, or pull outside cricket facts.\n` +
        `2. If the question asks anything NOT directly answerable from the JSON (weather, humidity, venue, stadium, toss, historical records, player bio, future predictions, or missing player stats when playerStatsAvailable is false), refuse plainly starting with: "${REFUSAL_PREFIX}"\n` +
        `3. Answer in 1-2 concise sentences, plain text only.`,
      prompt: JSON.stringify({ question, matchData: snapshot }),
      temperature: 0,
      maxOutputTokens: 160,
      timeoutMs: 5000,
    });

    if (res.quotaExceeded) quotaExceeded = true;
    if (res.available && res.text) {
      const refused = res.text.toLowerCase().startsWith("i can't answer that") || res.text.toLowerCase().startsWith('unavailable:');
      return {
        available: !refused,
        answer: res.text,
        source: 'ai',
      };
    }
  } catch (err) {
    console.warn('[ai:ask] Fallback used:', err.message);
  }

  const fallback = deterministicFallback(snapshot, question);
  if (quotaExceeded && !fallback.available) {
    return {
      available: false,
      quotaExceeded: true,
      answer: 'Ask the Match AI is temporarily unavailable due to API quota limits. You can still ask about the current score, run rate, wickets, top scorer, top bowler, or last over.',
      source: 'deterministic',
    };
  }
  return { ...fallback, source: 'deterministic' };
};
