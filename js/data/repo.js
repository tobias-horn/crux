// Persistence: IndexedDB is the source of truth, localStorage holds a full mirror
// as a second copy, and backups can be exported to / imported from a file.
import * as db from './db.js';
import { DATA_VERSION, migrate, normalizeClimb, isValidClimb } from './schema.js';
import { toISODate } from '../dates.js';

const MIRROR_KEY = 'crux.mirror';
const LEGACY_KEY = 'crux.v1'; // first release (data version 1, localStorage only)

let idbOk = true;

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    return null;
  }
}

function writeMirror(climbs) {
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify({ dataVersion: DATA_VERSION, savedAt: Date.now(), climbs }));
  } catch (e) {
    console.warn('Mirror not written', e);
  }
}

// Data found outside IndexedDB, oldest format first.
function fallbackSource() {
  const mirror = readJSON(MIRROR_KEY);
  if (mirror && Array.isArray(mirror.climbs)) return { climbs: mirror.climbs, version: mirror.dataVersion || 1 };
  const legacy = readJSON(LEGACY_KEY);
  if (legacy && Array.isArray(legacy.climbs)) return { climbs: legacy.climbs, version: 1 };
  return null;
}

export async function load() {
  let climbs = [];
  try {
    const stored = await db.readAll();
    if (stored.dataVersion == null || (stored.climbs.length === 0 && fallbackSource()?.climbs.length)) {
      // Fresh database (first run, or it was lost while the mirror survived).
      const src = fallbackSource();
      climbs = src ? migrate(src.climbs.filter(isValidClimb), src.version) : [];
      await db.replaceAll(climbs, DATA_VERSION, src ? { reason: 'initial import', version: src.version, climbs: src.climbs } : null);
    } else if (stored.dataVersion < DATA_VERSION) {
      climbs = migrate(stored.climbs, stored.dataVersion);
      await db.replaceAll(climbs, DATA_VERSION, { reason: 'migration', version: stored.dataVersion, climbs: stored.climbs });
    } else {
      // Same version, or newer data from a later build: keep every field as is.
      climbs = stored.climbs;
    }
  } catch (e) {
    console.error('IndexedDB unavailable, using local copy', e);
    idbOk = false;
    const src = fallbackSource();
    climbs = src ? migrate(src.climbs.filter(isValidClimb), src.version) : [];
  }
  writeMirror(climbs);
  return climbs;
}

export async function saveClimb(climb, all) {
  if (idbOk) await db.putClimb(climb);
  writeMirror(all);
}

export async function removeClimb(id, all) {
  if (idbOk) await db.deleteClimb(id);
  writeMirror(all);
}

// ---------- persistence ----------

// Asks the browser not to evict our data under storage pressure. On iOS this is
// granted to Home Screen apps; it is safe to ask on every launch.
export async function requestPersistence() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch (e) {
    return null;
  }
}

export async function persistenceStatus() {
  try {
    return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  } catch (e) {
    return null;
  }
}

// ---------- backup files ----------

export function backupFile(climbs) {
  const body = JSON.stringify({ app: 'crux', dataVersion: DATA_VERSION, exportedAt: new Date().toISOString(), climbs }, null, 1);
  const stamp = toISODate();
  return new File([body], `crux-backup-${stamp}.json`, { type: 'application/json' });
}

// Reads a backup and merges it into the current climbs (by id; nothing is
// deleted). Returns { climbs, added }.
export async function importBackup(file, current) {
  const data = JSON.parse(await file.text());
  if (!data || data.app !== 'crux' || !Array.isArray(data.climbs)) throw new Error('This is not a Crux backup file.');
  const version = data.dataVersion || 1;
  if (version > DATA_VERSION) throw new Error('This backup comes from a newer version of Crux. Update the app first.');
  const incoming = migrate(data.climbs.filter(isValidClimb), version);
  const ids = new Set(current.map((c) => c.id));
  const added = incoming.filter((c) => !ids.has(c.id));
  const merged = [...current, ...added].map(normalizeClimb);
  if (added.length) {
    if (idbOk) await db.replaceAll(merged, DATA_VERSION, { reason: 'import', version: DATA_VERSION, climbs: current });
    writeMirror(merged);
  }
  return { climbs: merged, added: added.length };
}
