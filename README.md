# Crux

A minimal climbing log. It's a PWA built with [Framework7](https://framework7.io) 9 in its iOS 26 (Liquid Glass) theme.

- **Log**: date, UIAA grade and whether you sent it. Under *Details* you can also set the type (lead, top-rope, auto-belay) and add notes. Swipe a climb left to delete it.
- **Progress**: every climb in order, with a smoothed *level* line, plus a grade pyramid.

Data lives in the browser's `localStorage` (`crux.v1`). Nothing leaves the device.

## Develop

There's no build step. Serve the folder statically:

```sh
python3 -m http.server 8123
```

- The grade scale is in `js/grades.js`.
- Bump `VERSION` in `sw.js` whenever you deploy changed files, so installed apps pick them up.
- `node tools/make-icons.mjs` regenerates the PNG icons.

Framework7 9.4.0 is vendored in `vendor/framework7` (MIT).
