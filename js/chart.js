// Hand-rolled SVG charts styled after Swift Charts.
import { GRADES, gradeIndex, fmtGrade } from './grades.js';
import { fmtDay } from './dates.js';

const NS = 'http://www.w3.org/2000/svg';
const WINDOW = 20; // climbs considered for the rolling level
const TOP = 5; // hardest sends averaged within that window
const SMOOTH = 0.3; // EMA factor applied on top

// ---------- data ----------

export function analyze(ordered) {
  const pts = ordered
    .map((c) => ({ ...c, g: gradeIndex(c.grade) }))
    .filter((c) => c.g >= 0)
    .map((c, i) => ({ ...c, n: i + 1 }));

  pts.forEach((p, i) => {
    const sends = pts
      .slice(Math.max(0, i - WINDOW + 1), i + 1)
      .filter((c) => c.sent)
      .map((c) => c.g)
      .sort((a, b) => b - a)
      .slice(0, TOP);
    p.rawLevel = sends.length ? sends.reduce((s, g) => s + g, 0) / sends.length : null;
  });

  // The drawn line gets light exponential smoothing so it reads as a curve, not a
  // staircase; numbers shown to the user (hero, tooltip) use the raw level.
  let ema = null;
  pts.forEach((p) => {
    if (p.rawLevel == null) {
      p.level = null;
      return;
    }
    ema = ema == null ? p.rawLevel : ema + SMOOTH * (p.rawLevel - ema);
    p.level = ema;
  });

  const sends = pts.filter((p) => p.sent);
  const hardest = sends.length ? Math.max(...sends.map((p) => p.g)) : null;
  const last = [...pts].reverse().find((p) => p.rawLevel != null);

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
    level: last ? last.rawLevel : null,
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

function niceTicks(max, count = 4) {
  if (max <= count) return Array.from({ length: max }, (_, i) => i + 1);
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((s) => s * pow).find((s) => s >= raw);
  const ticks = [];
  for (let v = step; v <= max; v += step) ticks.push(v);
  return [1, ...ticks];
}

const isWholeGrade = (i) => /^\d+$/.test(GRADES[i]);

// ---------- progress chart ----------

export function renderProgress(container, data) {
  container.innerHTML = '';
  const { pts } = data;
  const W = Math.max(240, container.clientWidth);
  const H = 232;
  const pad = { top: 12, right: 30, bottom: 24, left: 2 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  const gs = pts.map((p) => p.g);
  let gMin = Math.max(0, Math.min(...gs) - 1);
  let gMax = Math.min(GRADES.length - 1, Math.max(...gs) + 1);
  // keep at least ~2 whole grades visible
  while (gMax - gMin < 6) {
    if (gMin > 0) gMin--;
    if (gMax - gMin < 6 && gMax < GRADES.length - 1) gMax++;
    if (gMin === 0 && gMax === GRADES.length - 1) break;
  }
  const n = pts.length;
  const xMax = Math.max(n, 2);
  const x = (v) => pad.left + ((v - 1) / (xMax - 1)) * iw;
  const y = (g) => pad.top + (1 - (g - gMin) / (gMax - gMin)) * ih;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg', role: 'img', 'aria-label': 'Grade of each climb in order, with rolling level line' });
  const defs = el('defs', {}, svg);
  const grad = el('linearGradient', { id: 'levelFill', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el('stop', { offset: '0%', class: 'area-stop-top' }, grad);
  el('stop', { offset: '100%', class: 'area-stop-bottom' }, grad);

  // grid + y labels (trailing, like Swift Charts)
  const grid = el('g', { class: 'grid' }, svg);
  for (let g = Math.ceil(gMin); g <= gMax; g++) {
    if (!isWholeGrade(g)) continue;
    el('line', { x1: pad.left, x2: pad.left + iw, y1: y(g), y2: y(g) }, grid);
    const t = el('text', { x: W - pad.right + 8, y: y(g), 'dominant-baseline': 'middle', class: 'axis-label' }, grid);
    t.textContent = GRADES[g];
  }
  // x ticks
  niceTicks(n).forEach((v) => {
    if (v > xMax) return;
    el('line', { x1: x(v), x2: x(v), y1: pad.top + ih, y2: pad.top + ih + 4, class: 'tick' }, grid);
    const t = el('text', { x: x(v), y: H - 4, 'text-anchor': v === 1 ? 'start' : 'middle', class: 'axis-label' }, grid);
    t.textContent = v;
  });
  el('line', { x1: pad.left, x2: pad.left + iw, y1: pad.top + ih, y2: pad.top + ih, class: 'baseline' }, grid);

  // level area + line
  const lv = pts.filter((p) => p.level != null).map((p) => [x(p.n), y(p.level)]);
  if (lv.length) {
    const line = monotonePath(lv);
    if (lv.length > 1) {
      el('path', { d: `${line}L${lv[lv.length - 1][0]},${pad.top + ih}L${lv[0][0]},${pad.top + ih}Z`, fill: 'url(#levelFill)', class: 'level-area' }, svg);
    }
    el('path', { d: line, class: 'level-line' }, svg);
  }

  // climbs
  const dots = el('g', { class: 'dots' }, svg);
  pts.forEach((p) => {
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
    const v = Math.round(((px - pad.left) / iw) * (xMax - 1) + 1);
    const p = pts[Math.max(0, Math.min(n - 1, v - 1))];
    if (!p) return;
    const cx = x(p.n);
    rule.setAttribute('x1', cx);
    rule.setAttribute('x2', cx);
    selDot.setAttribute('cx', cx);
    selDot.setAttribute('cy', y(p.g));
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
      ${p.rawLevel != null ? `<div class="tip-sub">Level ${fmtGrade(GRADES[Math.round(p.rawLevel)])}</div>` : ''}`;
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
