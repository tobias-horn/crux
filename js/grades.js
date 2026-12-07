// Extended UIAA scale as used in the gym. Climbs store the numeric score, never the
// label, so labels can change without touching data.
//
// Score steps by 1 per half grade: 7− = 40, 7−/7 = 41, 7 = 42, 7/7+ = 43, 7+ = 44,
// 7+/8− = 45, 8− = 46 … (6 steps per full grade).

const M = '−'; // typographic minus

export function scoreLabel(score) {
  const s = Math.round(score);
  const n = Math.floor((s - 40) / 6) + 7;
  const r = s - (40 + (n - 7) * 6);
  return [`${n}${M}`, `${n}${M}/${n}`, `${n}`, `${n}/${n}+`, `${n}+`, `${n}+/${n + 1}${M}`][r];
}

export const MIN_SCORE = 28; // 5−
export const MAX_SCORE = 62; // 10+
export const DEFAULT_SCORE = 36; // 6

// The grades offered in the picker, easiest → hardest.
export const SCALE = Array.from({ length: MAX_SCORE - MIN_SCORE + 1 }, (_, i) => {
  const score = MIN_SCORE + i;
  return { score, label: scoreLabel(score) };
});

// Plain grades (no +/−/slash) get grid lines in charts.
export const isWholeGrade = (score) => (((score - 40) % 6) + 6) % 6 === 2;

// v1 stored plain UIAA strings like "6+" or "7-".
export function legacyGradeToScore(grade) {
  const m = /^(\d+)([+-]?)$/.exec(String(grade).trim());
  if (!m) return null;
  const n = Number(m[1]);
  return 40 + (n - 7) * 6 + (m[2] === '-' ? 0 : m[2] === '+' ? 4 : 2);
}
