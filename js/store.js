import { DEFAULT_GRADE } from './grades.js';

// Bump the version in the key only together with a migration in load().
const KEY = 'crux.v1';

export const TYPES = [
  { id: 'lead', label: 'Lead' },
  { id: 'toprope', label: 'Top-rope' },
  { id: 'autobelay', label: 'Auto-belay' },
];

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && Array.isArray(data.climbs)) return data;
  } catch (e) {
    /* fall through */
  }
  return { climbs: [], lastGrade: DEFAULT_GRADE };
}

function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ climbs: state.climbs, lastGrade: state.lastGrade }));
  } catch (e) {
    console.error('Could not save', e);
  }
}

// Chronological order: by date, then by input order (seq) within a date.
export const chronological = (climbs) =>
  [...climbs].sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1));

export function createCruxStore() {
  const initial = load();
  return Framework7.createStore({
    state: { climbs: initial.climbs, lastGrade: initial.lastGrade || DEFAULT_GRADE },
    getters: {
      climbs: ({ state }) => state.climbs,
      lastGrade: ({ state }) => state.lastGrade,
    },
    actions: {
      addClimb({ state }, { date, grade, sent, type, note }) {
        const seq = state.climbs.reduce((m, c) => Math.max(m, c.seq), 0) + 1;
        const climb = {
          id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          seq,
          date,
          grade,
          sent: !!sent,
          type: type || 'lead',
          note: (note || '').trim(),
        };
        state.climbs = [...state.climbs, climb];
        state.lastGrade = grade;
        save(state);
        return climb;
      },
      deleteClimb({ state }, id) {
        state.climbs = state.climbs.filter((c) => c.id !== id);
        save(state);
      },
    },
  });
}
