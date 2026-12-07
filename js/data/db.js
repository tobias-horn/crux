// Minimal IndexedDB access. IDB_VERSION is the *structure* of the database (object
// stores); the data format is versioned separately in schema.js.

const DB_NAME = 'crux';
const IDB_VERSION = 1;
const MAX_SNAPSHOTS = 10;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('climbs')) db.createObjectStore('climbs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { autoIncrement: true });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

// Runs `fn(t, done)` in one transaction; resolves with the value passed to done()
// once the transaction has committed. Retries once on a dropped connection.
async function run(stores, mode, fn) {
  for (let attempt = 0; ; attempt++) {
    try {
      const db = await open();
      return await new Promise((resolve, reject) => {
        const t = db.transaction(stores, mode, { durability: 'strict' });
        let result;
        t.oncomplete = () => resolve(result);
        t.onabort = () => reject(t.error || new Error('Transaction aborted'));
        t.onerror = () => reject(t.error);
        fn(t, (v) => {
          result = v;
        });
      });
    } catch (e) {
      dbPromise = null;
      if (attempt >= 1) throw e;
    }
  }
}

export function readAll() {
  return run(['climbs', 'meta'], 'readonly', (t, done) => {
    const out = { climbs: [], dataVersion: null };
    t.objectStore('climbs').getAll().onsuccess = (e) => {
      out.climbs = e.target.result;
    };
    t.objectStore('meta').get('dataVersion').onsuccess = (e) => {
      out.dataVersion = e.target.result ?? null;
    };
    done(out);
  });
}

export function putClimb(climb) {
  return run(['climbs'], 'readwrite', (t) => {
    t.objectStore('climbs').put(climb);
  });
}

export function deleteClimb(id) {
  return run(['climbs'], 'readwrite', (t) => {
    t.objectStore('climbs').delete(id);
  });
}

// Replaces all climbs atomically. If `snapshot` is given, it is stored first so a
// bad migration or import can be undone by hand.
export function replaceAll(climbs, dataVersion, snapshot) {
  return run(['climbs', 'meta', 'snapshots'], 'readwrite', (t) => {
    if (snapshot) {
      const snaps = t.objectStore('snapshots');
      snaps.add({ ...snapshot, at: Date.now() });
      snaps.getAllKeys().onsuccess = (e) => {
        const keys = e.target.result;
        keys.slice(0, Math.max(0, keys.length - MAX_SNAPSHOTS)).forEach((k) => snaps.delete(k));
      };
    }
    const store = t.objectStore('climbs');
    store.clear();
    climbs.forEach((c) => store.put(c));
    t.objectStore('meta').put(dataVersion, 'dataVersion');
  });
}

export function listSnapshots() {
  return run(['snapshots'], 'readonly', (t, done) => {
    t.objectStore('snapshots').getAll().onsuccess = (e) => done(e.target.result);
  });
}
