const TEMPLATES = {
  wide: [
    'Wide ball! Strayed down the leg side, extra run added.',
    'Called wide by the umpire — an extra conceded.',
  ],
  noball: [
    'No ball! Overstepped the popping crease, extra run.',
    'Front-foot no ball! One extra to the batting side.',
  ],
  wicket: [
    'WICKET! Clean bowled right through the gate!',
    'OUT! Sharp breakthrough for the bowling side!',
  ],
  0: [
    'Dot ball. Tight line and length, no room to score.',
    'Defended solidly back down the pitch.',
  ],
  1: [
    'Tapped into the gap for a quick single.',
    'Worked away neatly to rotate the strike.',
  ],
  2: [
    'Driven through cover for a comfortable two.',
    'Good running between the wickets for a brace.',
  ],
  3: [
    'Super placement in the outfield — they come back for three.',
  ],
  4: [
    'FOUR! Cracked cleanly to the boundary rope!',
    'FOUR! Timed beautifully through the infield.',
  ],
  6: [
    'SIX! Launched high and handsome over long-on!',
    'SIX! Right out of the middle of the bat!',
  ],
};

const pick = (list, rng) => list[Math.floor(rng() * list.length) % list.length];

export const generateBallCommentary = async (outcome, rng = Math.random) => {
  if (outcome.isWide) return pick(TEMPLATES.wide, rng);
  if (outcome.isNoBall) return pick(TEMPLATES.noball, rng);
  if (outcome.wickets > 0) return pick(TEMPLATES.wicket, rng);
  return pick(TEMPLATES[outcome.batterRuns] || TEMPLATES[0], rng);
};
