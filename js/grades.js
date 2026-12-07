// Extended UIAA scale as used in the gym, easiest → hardest. Climbs store the
// grade label itself (ASCII minus, e.g. "7-/7"); the position in this list is
// only used for ordering and charts.

const STEPS = (n) => [`${n}-`, `${n}-/${n}`, `${n}`, `${n}/${n}+`, `${n}+`, `${n}+/${n + 1}-`];

export const GRADES = [5, 6, 7, 8, 9, 10].flatMap(STEPS).slice(0, -1); // 5- … 10+

export const DEFAULT_GRADE = '6';

// Position on the scale (-1 if the grade isn't on it).
export const gradeRank = (grade) => GRADES.indexOf(grade);

// Grade at a (possibly fractional) position, for averages.
export const gradeAt = (rank) => GRADES[Math.max(0, Math.min(GRADES.length - 1, Math.round(rank)))];

// Display with a typographic minus: "7−/7".
export const fmtGrade = (grade) => (grade == null ? '–' : String(grade).replace(/-/g, '−'));

// Plain grades ("6", "7") get grid lines in charts.
export const isWholeGrade = (rank) => /^\d+$/.test(GRADES[rank] || '');
