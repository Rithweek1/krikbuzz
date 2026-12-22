export const MAX_OVERS = 20;
export const MAX_LEGAL_BALLS = MAX_OVERS * 6;
export const MAX_WICKETS = 10;

export const formatOvers = (legalBalls = 0) => {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(safeBalls / 6)}.${safeBalls % 6}`;
};

export const calculateRunRate = (runs = 0, legalBalls = 0) => {
  const safeBalls = Number(legalBalls) || 0;
  if (safeBalls <= 0) return 0;
  return Number((((Number(runs) || 0) * 6) / safeBalls).toFixed(2));
};

export const getNextOpenOver = (match) => {
  const legalBalls = Number(match?.legalBalls) || 0;
  const activeOver = Math.floor(legalBalls / 6);
  const locked = legalBalls > activeOver * 6 || Boolean(match?.currentOverStarted);
  return locked ? activeOver + 1 : activeOver;
};

export const buildScoreboard = (matchDoc) => {
  const match = typeof matchDoc?.toObject === 'function' ? matchDoc.toObject() : { ...matchDoc };
  const legalBalls = match.legalBalls ?? 0;
  const runs = match.runs ?? 0;

  return {
    ...match,
    cycle: match.cycle ?? 1,
    lastSeq: match.lastSeq ?? match.seq ?? 0,
    currentOverStarted: Boolean(match.currentOverStarted),
    nextOpenOver: getNextOpenOver(match),
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
  };
};
