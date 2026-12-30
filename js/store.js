import * as repo from './data/repo.js';
import { newId, normalizeClimb } from './data/schema.js';
import { DEFAULT_GRADE } from './grades.js';

export const TYPES = [
  { id: 'lead', label: 'Lead' },
  { id: 'toprope', label: 'Top-rope' },
  { id: 'autobelay', label: 'Auto-belay' },
];

// Chronological order: by date, then by input order (seq) within a date.
export const chronological = (climbs) =>
  [...climbs].sort((a, b) => (a.date === b.date ? a.seq - b.seq || (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));

// The most recently entered climb (whatever its date); its grade and gym are the
// defaults for the next one.
const enteredAfter = (b, a) => (b.createdAt || 0) > (a.createdAt || 0) || ((b.createdAt || 0) === (a.createdAt || 0) && b.seq > a.seq);
const lastEntered = (climbs) => (climbs.length ? climbs.reduce((a, b) => (enteredAfter(b, a) ? b : a)) : null);
export const lastGrade = (climbs) => lastEntered(climbs)?.grade ?? DEFAULT_GRADE;
export const lastGym = (climbs) => lastEntered(climbs)?.gym ?? '';

// Every gym used in the log, most recently used first.
export const gymNames = (climbs) => [
  ...new Set([...climbs].sort((a, b) => (enteredAfter(a, b) ? -1 : 1)).map((c) => c.gym).filter(Boolean)),
];

export function createCruxStore(initialClimbs) {
  return Framework7.createStore({
    state: { climbs: initialClimbs },
    getters: {
      climbs: ({ state }) => state.climbs,
    },
    actions: {
      // Each action writes to storage first and only then updates the UI, so what
      // you see is what is saved. Errors are thrown to the caller.
      async addClimb({ state }, { date, grade, sent, type, note, gym, route }) {
        const seq = state.climbs.reduce((m, c) => Math.max(m, c.seq), 0) + 1;
        const climb = normalizeClimb({ id: newId(), seq, date, grade, sent, type, note: (note || '').trim(), gym, route, createdAt: Date.now() });
        const next = [...state.climbs, climb];
        await repo.saveClimb(climb, next);
        state.climbs = next;
        return climb;
      },
      // Keeps id, seq (input order), createdAt and any unknown fields.
      async updateClimb({ state }, changes) {
        const old = state.climbs.find((c) => c.id === changes.id);
        if (!old) throw new Error('This climb no longer exists.');
        const climb = normalizeClimb({ ...old, ...changes, note: (changes.note ?? old.note ?? '').trim(), updatedAt: Date.now() });
        const next = state.climbs.map((c) => (c.id === climb.id ? climb : c));
        await repo.saveClimb(climb, next);
        state.climbs = next;
        return climb;
      },
      async deleteClimb({ state }, id) {
        const next = state.climbs.filter((c) => c.id !== id);
        await repo.removeClimb(id, next);
        state.climbs = next;
      },
      async importBackup({ state }, file) {
        const { climbs, added } = await repo.importBackup(file, state.climbs);
        state.climbs = climbs;
        return added;
      },
    },
  });
}
