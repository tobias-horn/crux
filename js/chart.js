// Hand-rolled SVG charts styled after Swift Charts.
import { gradeRank, gradeAt, fmtGrade, isWholeGrade, GRADES } from './grades.js';
import { fmtDay } from './dates.js';

const NS = 'http://www.w3.org/2000/svg';
// How "level" is computed. The lab (lab/index.html) compares alternatives.
//   method 'climbs':  mean of the `top` hardest sends among the last `window` climbs
//   method 'sends':   mean of the `top` hardest among the last `window` sends
//   method 'session': per session (day), mean of its `top` hardest sends
//   method 'centered': mean of the `top` hardest among the `window` sends nearest
//                      to each climb, then a centered moving average (`ma`)
//   method 'trailing': mean of the `top` hardest among your last `window` sends at
//                      each climb (no look-ahead), then a centered moving average.
//                      window 'auto' = a third of your sends, between wMin and wMax,
//                      so progress shows in a short log too. (Default.)
// `smooth` is an EMA factor (1 = no smoothing). Early on it averages all values
// so far (factor 1/k), so the line isn't anchored to the first warm-ups.
// `minSends`: no level until this many sends are logged.
export const LEVEL_DEFAULTS = { method: 'trailing', window: 'auto', wMin: 4, wMax: 10, top: 2, ma: 3, minSends: 1, smooth: 0.4, adaptive: true };

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const topMean = (grades, k) => (grades.length ? mean([...grades].sort((a, b) => b - a).slice(0, k)) : null);

function computeLevels(pts, o) {
  if (o.method === 'session') {
    const sessions = [];
    pts.forEach((p) => {
      const last = sessions[sessions.length - 1];
      if (last && last.date === p.date) last.pts.push(p);
      else sessions.push({ date: p.date, pts: [p] });
    });
    let ema = null;
    let raw = null;
    sessions.forEach((s) => {
      const v = topMean(s.pts.filter((p) => p.sent).map((p) => p.g), o.top);
      if (v != null) {
        raw = v;
        ema = ema == null ? v : ema + o.smooth * (v - ema);
      }
      s.pts.forEach((p) => {
        p.rawLevel = raw;
        p.level = ema;
        p.anchor = false;
      });
      s.pts[s.pts.length - 1].anchor = ema != null;
    });
    return;
  }
  if (o.method === 'trailing') {
    // Only sends up to each climb count (no look-ahead), over a short window so
    // progress shows even in a small log. window 'auto' grows with the log.
    const total = pts.filter((p) => p.sent).length;
    const w = o.window === 'auto' ? Math.max(o.wMin, Math.min(o.wMax, Math.round(total / 3))) : o.window;
    const pool = [];
    const raw = pts.map((p) => {
      if (p.sent) pool.push(p.g);
      if (pool.length < o.minSends) return null;
      return topMean(pool.slice(-w), o.top);
    });
    pts.forEach((p, i) => {
      p.rawLevel = raw[i];
      p.anchor = raw[i] != null;
      if (raw[i] == null) {
        p.level = null;
        return;
      }
      // light centered moving average, symmetric and shrinking at both ends, so
      // the last point is exactly your current level
      const h = Math.min(o.ma, pts.length - 1 - i);
      const win = [];
      for (let j = i - h; j <= i + h; j++) if (j >= 0 && raw[j] != null) win.push(raw[j]);
      p.level = mean(win);
    });
    return;
  }
  if (o.method === 'centered') {
    // Each climb looks at the `window` sends nearest to it (before and after), so the
    // line covers the whole history without lag. At the right edge this is simply
    // your last `window` sends, i.e. your current level.
    const sends = pts.filter((p) => p.sent).map((p) => p.g);
    let before = 0;
    const raw = pts.map((p) => {
      if (p.sent) before++;
      if (sends.length < o.minSends) return null;
      const w = Math.min(o.window, sends.length);
      const start = Math.max(0, Math.min(before - Math.ceil(w / 2), sends.length - w));
      return topMean(sends.slice(start, start + w), o.top);
    });
    // light centered moving average (half-width o.ma), shrinking at the edges
    pts.forEach((p, i) => {
      p.rawLevel = raw[i];
      if (raw[i] == null) {
        p.level = null;
        p.anchor = false;
        return;
      }
      const h = Math.min(o.ma, i, pts.length - 1 - i);
      const win = raw.slice(i - h, i + h + 1);
      p.level = mean(win);
      p.anchor = true;
    });
    return;
  }
  let ema = null;
  let k = 0;
  let sendsSoFar = 0;
  pts.forEach((p, i) => {
    if (p.sent) sendsSoFar++;
    if (sendsSoFar < o.minSends) {
      p.rawLevel = null;
      p.level = null;
      p.anchor = false;
      return;
    }
    let pool;
    if (o.method === 'sends') {
      pool = [];
      for (let j = i; j >= 0 && pool.length < o.window; j--) if (pts[j].sent) pool.push(pts[j].g);
    } else {
      pool = pts.slice(Math.max(0, i - o.window + 1), i + 1).filter((c) => c.sent).map((c) => c.g);
    }
    p.rawLevel = topMean(pool, o.top);
    if (p.rawLevel != null) {
      k++;
      const a = o.adaptive ? Math.max(o.smooth, 1 / k) : o.smooth;
      ema = ema == null ? p.rawLevel : ema + a * (p.rawLevel - ema);
    }
    p.level = p.rawLevel == null ? null : ema;
    p.anchor = p.level != null;
  });
}

// ---------- data ----------

export function analyze(ordered, levelOpts = {}) {
  const o = { ...LEVEL_DEFAULTS, ...levelOpts };
  const pts = ordered
    .map((c) => ({ ...c, g: gradeRank(c.grade) }))
    .filter((c) => c.g >= 0)
    .map((c, i) => ({ ...c, n: i + 1 }));

  computeLevels(pts, o);

  const sends = pts.filter((p) => p.sent);
  const hardest = sends.length ? Math.max(...sends.map((p) => p.g)) : null;
  const last = [...pts].reverse().find((p) => p.level != null);

  const byGrade = new Map();
  pts.forEach((p) => {
    const row = byGrade.get(p.g) || { g: p.g, sent: 0, open: 0 };
    p.sent ? row.sent++ : row.open++;
    byGrade.set(p.g, row);
  });

  return {
    pts,
    total: pts.length,
    sends: sends.length,
    hardest,
    level: last ? last.level : null,
    rawLevel: last ? last.rawLevel : null,
    pyramid: [...byGrade.values()].sort((a, b) => b.g - a.g),
  };
}

// ---------- helpers ----------

const el = (name, attrs = {}, parent) => {
  const node = document.createElementNS(NS, name);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  if (parent) parent.appendChild(node);
  return node;
};

// Monotone cubic interpolation (Fritsch–Carlson), like .interpolationMethod(.monotone).
function monotonePath(points) {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${points[0][0]},${points[0][1]}`;
  const dx = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1][0] - points[i][0];
    m[i] = (points[i + 1][1] - points[i][1]) / dx[i];
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${points[i][0] + h},${points[i][1] + t[i] * h} ${points[i + 1][0] - h},${points[i + 1][1] - t[i + 1] * h} ${points[i + 1][0]},${points[i + 1][1]}`;
  }
  return d;
}

function niceTicks(from, to, count = 4) {
  const span = to - from;
  if (span <= count) return Array.from({ length: span + 1 }, (_, i) => from + i);
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((s) => s * pow).find((s) => s >= raw);
  const ticks = [];
  for (let v = Math.ceil(from / step) * step; v <= to; v += step) if (v >= from) ticks.push(v);
  if (from === 1 && ticks[0] !== 1 && (ticks[0] - 1) / span > 0.12) ticks.unshift(1);
  return ticks;
}

// ---------- y scales ----------
// linear: everything visible, evenly spaced.
// robust: fitted to the level band (+ headroom for projects); easier climbs are
//         pinned to the bottom edge.
// focus:  like robust, but easier climbs keep their order in a compressed strip
//         (only when they're more than a grade below the band).
// The lab (lab/index.html) compares these on synthetic logs.
export const SCALE_DEFAULTS = { scale: 'focus', last: null, below: 3, strip: 0.2, minSpan: 9 };

function yScale(pts, top, bottom, o) {
  const gs = pts.map((p) => p.g);
  const lv = pts.filter((p) => p.level != null).map((p) => p.level);
  const minAll = Math.min(...gs);
  const maxAll = Math.max(...gs, ...lv);
  const ih = bottom - top;

  const fit = (lo, hi) => {
    if (hi - lo < o.minSpan) {
      const mid = (hi + lo) / 2;
      return [mid - o.minSpan / 2, mid + o.minSpan / 2];
    }
    return [lo, hi];
  };

  if (o.scale === 'linear' || !lv.length) {
    const [lo, hi] = fit(minAll - 2, maxAll + 2);
    return { lo, hi, y: (g) => top + (1 - (g - lo) / (hi - lo)) * ih, clipped: () => false };
  }

  // Working band: from a bit below the lowest level shown to the hardest climb.
  const floor = Math.min(...lv) - o.below;
  let [lo, hi] = fit(Math.max(floor, minAll - 2), maxAll + 2);
  // Easier climbs within a grade of the band: just widen it, no strip needed.
  if (o.scale === 'focus' && minAll >= lo - 6) lo = Math.min(lo, minAll - 1);
  if (o.scale === 'robust' || minAll >= lo) {
    return {
      lo,
      hi,
      y: (g) => top + (1 - (Math.max(g, lo) - lo) / (hi - lo)) * ih,
      clipped: (g) => g < lo,
    };
  }
  // focus: [minAll, lo] squeezed into the bottom strip, [lo, hi] in the rest.
  const stripH = ih * o.strip;
  const mainH = ih - stripH;
  const sLo = minAll - 1;
  return {
    lo,
    hi,
    sLo,
    stripTop: bottom - stripH,
    y: (g) =>
      g >= lo
        ? top + (1 - (g - lo) / (hi - lo)) * mainH
        : bottom - stripH * ((g - sLo) / (lo - sLo)),
    clipped: () => false,
  };
}

// ---------- progress chart ----------

export function renderProgress(container, data, opts = {}) {
  const o = { ...SCALE_DEFAULTS, ...opts };
  container.innerHTML = '';
  const pts = o.last ? data.pts.slice(-o.last) : data.pts;
  const W = Math.max(240, container.clientWidth);
  const H = o.height || 232;
  const pad = { top: 12, right: 34, bottom: 24, left: 2 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  const n0 = pts[0].n;
  const n1 = pts[pts.length - 1].n;
  const span = Math.max(n1 - n0, 1);
  const x = (v) => pad.left + ((v - n0) / span) * iw;
  const sc = yScale(pts, pad.top, pad.top + ih, o);
  const y = sc.y;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg', role: 'img', 'aria-label': 'Grade of each climb in order, with rolling level line' });
  const defs = el('defs', {}, svg);
  const gid = `levelFill${Math.random().toString(36).slice(2, 7)}`;
  const grad = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el('stop', { offset: '0%', class: 'area-stop-top' }, grad);
  el('stop', { offset: '100%', class: 'area-stop-bottom' }, grad);

  // grid + y labels (trailing, like Swift Charts); skip labels that would collide
  const grid = el('g', { class: 'grid' }, svg);
  if (sc.stripTop != null) {
    el('rect', { x: pad.left, y: sc.stripTop, width: iw, height: pad.top + ih - sc.stripTop, class: 'strip' }, grid);
  }
  let lastLabelY = Infinity;
  const gFrom = Math.max(0, Math.ceil(sc.sLo ?? sc.lo));
  // A tight band also gets lines at the "−" and "+" grades. Those are evenly spaced
  // (two steps apart), unlike whole + "+" alone, which alternate 2 and 4 steps.
  const fineLines = sc.hi - sc.lo <= 18;
  for (let g = Math.min(GRADES.length - 1, Math.floor(sc.hi)); g >= gFrom; g--) {
    const fine = /^\d+[-+]$/.test(GRADES[g]);
    if (!isWholeGrade(g) && !(fineLines && fine && g >= sc.lo)) continue;
    const gy = y(g);
    if (gy < pad.top - 0.5 || gy > pad.top + ih + 0.5) continue;
    const inStrip = sc.stripTop != null && g < sc.lo;
    if (!inStrip) el('line', { x1: pad.left, x2: pad.left + iw, y1: gy, y2: gy }, grid);
    if (lastLabelY - gy < 0 || Math.abs(gy - lastLabelY) >= 13) {
      const t = el('text', { x: W - pad.right + 8, y: gy, 'dominant-baseline': 'middle', class: `axis-label${inStrip ? ' axis-label-dim' : ''}` }, grid);
      t.textContent = fmtGrade(GRADES[g]);
      lastLabelY = gy;
    }
  }
  // x ticks: climb numbers
  niceTicks(n0, n1).forEach((v) => {
    el('line', { x1: x(v), x2: x(v), y1: pad.top + ih, y2: pad.top + ih + 4, class: 'tick' }, grid);
    const anchor = v === n0 ? 'start' : v === n1 && span > 1 ? 'end' : 'middle';
    const t = el('text', { x: x(v), y: H - 4, 'text-anchor': anchor, class: 'axis-label' }, grid);
    t.textContent = v;
  });
  el('line', { x1: pad.left, x2: pad.left + iw, y1: pad.top + ih, y2: pad.top + ih, class: 'baseline' }, grid);

  // level area + line
  const lv = pts.filter((p) => p.anchor).map((p) => [x(p.n), y(p.level)]);
  if (lv.length) {
    const line = monotonePath(lv);
    if (lv.length > 1) {
      el('path', { d: `${line}L${lv[lv.length - 1][0]},${pad.top + ih}L${lv[0][0]},${pad.top + ih}Z`, fill: `url(#${gid})`, class: 'level-area' }, svg);
    }
    el('path', { d: line, class: 'level-line' }, svg);
  }

  // climbs
  const dots = el('g', { class: 'dots' }, svg);
  pts.forEach((p) => {
    if (sc.clipped(p.g)) {
      // below the visible range: a small tick on the bottom edge
      el('rect', { x: x(p.n) - 1, y: pad.top + ih - 5, width: 2, height: 5, rx: 1, class: p.sent ? 'clip-sent' : 'clip-open' }, dots);
      return;
    }
    el('circle', { cx: x(p.n), cy: y(p.g), r: p.sent ? 3.25 : 2.75, class: p.sent ? 'dot-sent' : 'dot-open' }, dots);
  });

  // end marker on the level line
  if (lv.length) {
    const [ex, ey] = lv[lv.length - 1];
    el('circle', { cx: ex, cy: ey, r: 5, class: 'level-end' }, svg);
  }

  // selection layer
  const sel = el('g', { class: 'selection', opacity: 0 }, svg);
  const rule = el('line', { y1: pad.top, y2: pad.top + ih, class: 'rule' }, sel);
  const selDot = el('circle', { r: 5.5, class: 'sel-dot' }, sel);
  const selLevel = el('circle', { r: 4, class: 'sel-level' }, sel);

  container.appendChild(svg);

  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  container.appendChild(tip);

  const select = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    const v = Math.round(((px - pad.left) / iw) * span + n0);
    const p = pts[Math.max(0, Math.min(pts.length - 1, v - n0))];
    if (!p) return;
    const cx = x(p.n);
    rule.setAttribute('x1', cx);
    rule.setAttribute('x2', cx);
    selDot.setAttribute('cx', cx);
    selDot.setAttribute('cy', sc.clipped(p.g) ? pad.top + ih : y(p.g));
    selDot.setAttribute('class', `sel-dot ${p.sent ? 'is-sent' : 'is-open'}`);
    if (p.level != null) {
      selLevel.setAttribute('cx', cx);
      selLevel.setAttribute('cy', y(p.level));
      selLevel.style.display = '';
    } else selLevel.style.display = 'none';
    sel.setAttribute('opacity', 1);
    tip.innerHTML = `
      <div class="tip-label">Climb ${p.n} · ${fmtDay(p.date)}</div>
      <div class="tip-value">${fmtGrade(p.grade)} <span>${p.sent ? 'sent' : 'not sent'}</span></div>
      ${p.level != null ? `<div class="tip-sub">Level ${fmtGrade(gradeAt(p.level))}</div>` : ''}`;
    tip.classList.add('visible');
    const tw = tip.offsetWidth;
    const left = (cx / W) * rect.width;
    tip.style.left = `${Math.max(0, Math.min(rect.width - tw, left - tw / 2))}px`;
  };
  const clear = () => {
    sel.setAttribute('opacity', 0);
    tip.classList.remove('visible');
  };

  svg.addEventListener('pointerdown', (e) => {
    try {
      svg.setPointerCapture(e.pointerId);
    } catch (err) {
      /* synthetic pointers */
    }
    select(e.clientX);
  });
  svg.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.buttons) select(e.clientX);
  });
  svg.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && clear());
  svg.addEventListener('pointercancel', clear);
  svg.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && clear());
}

// ---------- grade distribution ----------

export function renderPyramid(container, data) {
  const max = Math.max(...data.pyramid.map((r) => r.sent + r.open));
  container.innerHTML = data.pyramid
    .map((r) => {
      const total = r.sent + r.open;
      const ws = (r.sent / max).toFixed(4);
      const wo = (r.open / max).toFixed(4);
      return `
      <div class="pyr-row" title="${fmtGrade(GRADES[r.g])}: ${r.sent} sent, ${r.open} not sent">
        <div class="pyr-grade">${fmtGrade(GRADES[r.g])}</div>
        <div class="pyr-track">
          ${r.sent ? `<div class="pyr-bar pyr-sent" style="width:calc((100% - 56px) * ${ws})"></div>` : ''}
          ${r.open ? `<div class="pyr-bar pyr-open" style="width:calc((100% - 56px) * ${wo})"></div>` : ''}
          <div class="pyr-count">${r.sent}<span>/${total}</span></div>
        </div>
      </div>`;
    })
    .join('');
}
