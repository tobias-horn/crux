// Synthetic climbers for tuning the progress chart. Each climb also carries `truth`:
// the simulated climber's real ability (as a position on the grade scale) at that
// time, so level rules can be scored against it. Positions: 6 steps per grade,
// 5- = 0, 6 = 8, 7- = 12, 7 = 14, 7+ = 16, 8- = 18, 8 = 20.
import { GRADES } from '../js/grades.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clampG = (g) => Math.max(0, Math.min(GRADES.length - 1, Math.round(g)));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// One gym session for a climber with ability A (fractional scale position).
function session(r, A, opts) {
  const { size = [6, 10], outlierRate = 0.03, projectRate = 0.15 } = opts;
  const n = size[0] + Math.floor(r() * (size[1] - size[0] + 1));
  const out = [];
  for (let k = 0; k < n; k++) {
    let target;
    if (k < 2) target = A - 7 + r() * 3; // warm-ups, ~1 grade below
    else if (r() < outlierRate) target = A - 14 + r() * 4; // easy route with friends / auto-belay
    else if (r() < projectRate) target = A + 2 + r() * 3; // project
    else target = A - 3 + r() * 4; // working routes
    if (k === n - 1 && r() < 0.3) target = A - 6 + r() * 2; // cool-down
    const g = clampG(target);
    const p = 1 / (1 + Math.exp((g - A - 0.5) / 1.1)); // 50% around ability
    out.push({ g, sent: r() < p });
  }
  return out;
}

function build(seed, sessions, abilityAt, opts = {}) {
  const r = rng(seed);
  const climbs = [];
  let d = new Date(2025, 0, 6);
  let seq = 0;
  for (let s = 0; s < sessions; s++) {
    const A = abilityAt(s, sessions);
    session(r, A, typeof opts === 'function' ? opts(s) : opts).forEach(({ g, sent }) => {
      seq++;
      climbs.push({ id: `s${seed}-${seq}`, seq, date: iso(d), grade: GRADES[g], sent, type: 'lead', note: '', createdAt: seq, truth: A });
    });
    d = new Date(d.getTime() + 864e5 * (2 + Math.floor(r() * 4)));
  }
  return climbs;
}

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

// Small logs (what the app will actually see for a while: under 100 climbs).
export const SMALL = [
  {
    id: 'first30',
    name: 'First month',
    note: '4 sessions around 7−, slowly improving',
    climbs: build(11, 4, (s) => 12 + s * 0.3),
  },
  {
    id: 'steady60',
    name: 'Steady, 60 climbs',
    note: '8 sessions, 6+ → 7',
    climbs: build(12, 8, (s, n) => lerp(10.5, 14, s / (n - 1))),
  },
  {
    id: 'jump90',
    name: 'Breakthrough, 90 climbs',
    note: '7 sessions at 7−, then 7+ within 2 sessions',
    lagTarget: true,
    climbs: build(13, 11, (s) => (s < 7 ? 12 : lerp(12, 16, (s - 7) / 2))),
  },
  {
    id: 'easy90',
    name: 'Easy outliers, 90 climbs',
    note: 'around 7+, 20% easy climbs (5s, auto-belay)',
    climbs: build(14, 11, (s, n) => lerp(15, 16.5, s / n), { outlierRate: 0.2, projectRate: 0.2 }),
  },
  {
    id: 'beginner50',
    name: 'Beginner, 50 climbs',
    note: '7 sessions, 5 → 6, fast gains',
    climbs: build(15, 7, (s, n) => 2 + 6 * (1 - Math.exp((-2.5 * s) / n))),
  },
];

export const DATASETS = [
  {
    id: 'steady',
    name: 'Steady improver',
    note: '60 sessions, 6+ → 7+/8−',
    climbs: build(1, 60, (s, n) => lerp(10, 17, s / (n - 1))),
  },
  {
    id: 'beginner',
    name: 'Beginner',
    note: '35 sessions, 5− → 6/6+, fast early gains',
    climbs: build(2, 35, (s, n) => 1.5 + 8 * (1 - Math.exp((-3 * s) / n))),
  },
  {
    id: 'breakthrough',
    lagTarget: true,
    name: 'Plateau, then breakthrough',
    note: '25 sessions at 7−/7, jump to 7+/8− over 3 sessions',
    climbs: build(3, 45, (s) => (s < 25 ? 13 : lerp(13, 17, (s - 25) / 3))),
  },
  {
    id: 'outliers',
    name: 'Many easy outliers',
    note: 'around 7/7+, 20% easy climbs (friends, auto-belay)',
    climbs: build(4, 40, (s, n) => lerp(14, 16, s / n), { outlierRate: 0.2, projectRate: 0.2 }),
  },
  {
    id: 'sparse',
    name: 'Just started logging',
    note: '3 sessions at 7−',
    climbs: build(5, 3, () => 12),
  },
  {
    id: 'long',
    name: 'Two years, with injury',
    note: '180 sessions, 5+ → 8−, dip mid-way',
    climbs: build(6, 180, (s, n) => {
      const base = lerp(4, 18, s / (n - 1));
      return s > 90 && s < 110 ? base - 5 : base;
    }),
  },
];
