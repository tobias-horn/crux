// Data schema and migrations.
//
// HOW TO CHANGE THE DATA STRUCTURE
// 1. Bump DATA_VERSION.
// 2. Add a migration under the new version number. It receives the climbs of the
//    previous version and returns climbs of the new version. Keep fields it doesn't
//    know about (spread `...c`) so nothing is silently dropped.
// 3. Update normalizeClimb() for new records.
// Migrations run once on startup, after a snapshot of the old data is saved, and
// also when importing an older backup file. Never edit a migration that has shipped.
//
// Charts and stats are always computed from the stored climbs, so changing them
// never needs a migration.

import { legacyGradeToScore, DEFAULT_SCORE } from '../grades.js';

export const DATA_VERSION = 2;

/*
 * Climb (v2):
 * {
 *   id: string,        stable unique id
 *   seq: number,       input order; breaks ties within a date
 *   date: 'YYYY-MM-DD' local calendar date
 *   score: number,     grade on the internal scale (see grades.js)
 *   sent: boolean,     completed or not
 *   type: 'lead' | 'toprope' | 'autobelay',
 *   note: string,
 *   createdAt: number  ms timestamp
 * }
 */

export const MIGRATIONS = {
  // v1 → v2: UIAA strings ("6+") become numeric scores on the extended scale.
  2: (climbs) =>
    climbs.map((c) => {
      const { grade, ...rest } = c;
      const score = typeof c.score === 'number' ? c.score : legacyGradeToScore(grade);
      return { ...rest, score: score ?? DEFAULT_SCORE, legacyGrade: score == null ? grade : undefined };
    }),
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
    score: Number(c.score),
    sent: !!c.sent,
    type: c.type || 'lead',
    note: c.note || '',
    createdAt: Number.isFinite(c.createdAt) ? c.createdAt : 0, // 0 = unknown (older data)
  };
  Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
  return out;
}

export const isValidClimb = (c) =>
  c && typeof c === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(c.date)) && (c.score != null || c.grade != null);
