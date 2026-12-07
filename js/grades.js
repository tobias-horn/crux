// UIAA grade ladder, easiest → hardest. Edit this array to change the scale;
// stored climbs keep their grade string, the chart uses its position here.
export const GRADES = [
  '3-', '3', '3+',
  '4-', '4', '4+',
  '5-', '5', '5+',
  '6-', '6', '6+',
  '7-', '7', '7+',
  '8-', '8', '8+',
  '9-', '9', '9+',
  '10-', '10', '10+',
  '11-', '11', '11+',
];

export const DEFAULT_GRADE = '6';

export const gradeIndex = (g) => GRADES.indexOf(g);

// Typographic minus for display ("6−" instead of "6-").
export const fmtGrade = (g) => (g == null ? '–' : String(g).replace('-', '−'));

// Turns a fractional position on the ladder back into the nearest grade.
export const gradeAt = (i) => GRADES[Math.max(0, Math.min(GRADES.length - 1, Math.round(i)))];
