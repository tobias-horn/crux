// Data schema and migrations.
//
// HOW TO CHANGE THE DATA STRUCTURE
// 1. Bump DATA_VERSION.
// 2. Add a migration under the new version number. It receives the climbs of the
//    previous version and returns climbs of the new version. Keep fields it doesn't
//    know about (spread `...c`) so nothing is silently dropped. Migrations must be
//    self-contained (no imports from app code that may change later).
// 3. Update normalizeClimb() for new records.
// Migrations run once on startup, after a snapshot of the old data is saved, and
// also when importing an older backup file. Never edit a migration that has shipped.
//
// Charts and stats are always computed from the stored climbs, so changing them
// never needs a migration.

export const DATA_VERSION = 4;

/*
 * Climb (v4):
 * {
 *   id: string,        stable unique id
 *   seq: number,       input order; breaks ties within a date
 *   date: 'YYYY-MM-DD' local calendar date
 *   grade: string,     UIAA label with ASCII minus, e.g. '7-/7' (see grades.js)
 *   sent: boolean,     completed or not
 *   type: 'lead' | 'toprope' | 'autobelay',
 *   note: string,
 *   gym: string,       gym name, '' = not set. The list of gyms is derived from the
 *                      climbs (see gymNames() in store.js), so there is no second
 *                      record to keep in sync, back up or restore.
 *   route: string,     the gym's route number or name ('12', '12a'), '' = not set
 *   createdAt: number  ms timestamp (0 = unknown)
 *   updatedAt?: number ms timestamp of the last edit (optional)
 * }
 */

export const MIGRATIONS = {
  // v1 → v2 (shipped Dec 2026): grade strings became numeric scores
  // (7- = 40, +1 per half step).
  2: (climbs) =>
    climbs.map((c) => {
      const { grade, ...rest } = c;
      const m = /^(\d+)([+-]?)$/.exec(String(grade).trim());
      const score =
        typeof c.score === 'number' ? c.score : m ? 40 + (Number(m[1]) - 7) * 6 + (m[2] === '-' ? 0 : m[2] === '+' ? 4 : 2) : null;
      return { ...rest, score: score ?? 36, legacyGrade: score == null ? grade : undefined };
    }),

  // v2 → v3: back to plain grade labels; the numbers added nothing.
  3: (climbs) =>
    climbs.map((c) => {
      const { score, ...rest } = c;
      if (typeof c.grade === 'string') return rest;
      const s = Math.round(score);
      const n = Math.floor((s - 40) / 6) + 7;
      const r = s - (40 + (n - 7) * 6);
      const grade = [`${n}-`, `${n}-/${n}`, `${n}`, `${n}/${n}+`, `${n}+`, `${n}+/${n + 1}-`][r];
      return { ...rest, grade };
    }),

  // v3 → v4: gym and route, both optional. Existing values win: a mirror written
  // by an older build can be stamped v3 and still contain v4 climbs.
  4: (climbs) => climbs.map((c) => ({ ...c, gym: c.gym ?? '', route: c.route ?? '' })),
};

export function migrate(climbs, fromVersion) {
  let out = climbs;
  for (let v = fromVersion + 1; v <= DATA_VERSION; v++) {
    if (MIGRATIONS[v]) out = MIGRATIONS[v](out);
  }
  return out.map(normalizeClimb);
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// Fills defaults without dropping unknown fields.
export function normalizeClimb(c) {
  const out = {
    ...c,
    id: String(c.id || newId()),
    seq: Number.isFinite(c.seq) ? c.seq : 0,
    date: String(c.date),
    grade: String(c.grade),
    sent: !!c.sent,
    type: c.type || 'lead',
    note: c.note || '',
    gym: String(c.gym ?? '').trim(),
    route: String(c.route ?? '').trim(),
    createdAt: Number.isFinite(c.createdAt) ? c.createdAt : 0,
  };
  Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
  return out;
}

export const isValidClimb = (c) =>
  c && typeof c === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(c.date)) && (c.grade != null || c.score != null);
