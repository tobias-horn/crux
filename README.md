# Crux

A minimal climbing log. It's a PWA built with [Framework7](https://framework7.io) 9 in its iOS 26 (Liquid Glass) theme.

- **Log**: date, gym, route, grade and whether you sent it. The gym defaults to the one of the last climb you entered; the route (number or name) is optional. *Details* adds the type (lead, top-rope, auto-belay) and notes. Tap a climb to edit it, or swipe it left to delete it. The **…** button holds backup export/import.
- **Progress**: every climb in order, with a smoothed *level* line, plus a grade pyramid. *Level* = average of your 2 hardest recent sends at each point (the last 10 sends, fewer while the log is short), lightly smoothed. The y-axis focuses on your level: climbs more than a grade below it are compressed into a gray band.

`lab/` (open `/lab/` on the dev server) renders the chart on synthetic climbers with a known true ability and scores level rules against it. The defaults live in `LEVEL_DEFAULTS` / `SCALE_DEFAULTS` in `js/chart.js`.

## Grades

Extended UIAA from 5− to 10+, including the in-between grades (7−/7, 7/7+, 7+/8− …). Climbs store the label itself (`"7-/7"`, ASCII minus). The order of the list in `js/grades.js` is used only for sorting and charts.

## Data

Everything stays on the device.

| Layer | Purpose |
| --- | --- |
| IndexedDB `crux` | Source of truth (`js/data/db.js`). |
| localStorage `crux.mirror` | Full second copy, rewritten on every change. Restores IndexedDB if it's ever lost or corrupted. |
| `snapshots` store | Copy of the data before every migration or import (last 10). |
| Backup file | **…** → *Export Backup*. The only copy that survives deleting the app or losing the phone. |

On every launch the app calls `navigator.storage.persist()`. iOS grants this to apps opened from the Home Screen, which protects the data from automatic eviction.

Keep the app on the same URL (origin). A different domain means a different, empty storage. Export a backup before moving.

Gym and route are plain text on each climb. There is no separate gym list: the selector shows every gym found in the log, latest first. So mirror, snapshots, backups and imports cover gyms without extra code, and a gym disappears from the selector once no climb uses it.

### Changing the data structure

The data format is versioned in `js/data/schema.js` (`DATA_VERSION`):

1. Bump `DATA_VERSION`.
2. Add `MIGRATIONS[newVersion] = (climbs) => …`. Keep unknown fields (`...c`).
3. Update `normalizeClimb()`.

On the next launch the old data is snapshotted, migrated and written back in one transaction. Older backup files are migrated the same way when imported. Charts are always computed from stored climbs, so changing them never needs a migration.

## Develop

There's no build step. Serve the folder statically:

```sh
python3 -m http.server 8123
```

- Bump `VERSION` in `sw.js` on each deploy, so installed apps drop their old cache. The app loads network-first, so it updates whenever it's online.
- `node tools/make-icons.mjs` regenerates the PNG icons.

Framework7 9.4.0 is vendored in `vendor/framework7` (MIT).
