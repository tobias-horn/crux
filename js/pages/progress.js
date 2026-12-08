import { fmtGrade, gradeAt, GRADES } from '../grades.js';
import { chronological } from '../store.js';
import { analyze, renderProgress, renderPyramid, LEVEL_DEFAULTS } from '../chart.js';

export default (props, { $h, $store, $el, $onMounted, $onUpdated, $onBeforeUnmount, $on }) => {
  const climbs = $store.getters.climbs;
  let data = analyze(chronological(climbs.value));

  const draw = () => {
    const root = $el.value;
    if (!root || !root.length) return;
    const chart = root.find('.progress-chart')[0];
    const pyr = root.find('.pyramid')[0];
    if (chart && chart.clientWidth) renderProgress(chart, data);
    if (pyr) renderPyramid(pyr, data);
  };

  // Charts are drawn imperatively; the template only owns the containers.
  let lastWidth = 0;
  const onResize = () => {
    const w = window.innerWidth;
    if (w !== lastWidth) {
      lastWidth = w;
      draw();
    }
  };
  $onMounted(() => {
    lastWidth = window.innerWidth;
    window.addEventListener('resize', onResize);
    draw();
  });
  $onUpdated(draw);
  $onBeforeUnmount(() => window.removeEventListener('resize', onResize));
  // The tab is hidden (zero width) on first render; draw when it is shown.
  $on('pageTabShow', draw);
  $on('pageAfterIn', draw);

  return () => {
    data = analyze(chronological(climbs.value));
    const hasData = data.total > 0;
    const rate = hasData ? Math.round((data.sends / data.total) * 100) : 0;
    return $h`
  <div class="page page-progress">
    <div class="navbar navbar-large navbar-transparent">
      <div class="navbar-bg"></div>
      <div class="navbar-inner">
        <div class="title">Progress</div>
        <div class="title-large"><div class="title-large-text">Progress</div></div>
      </div>
    </div>
    <div class="page-content">
      ${hasData ? $h`
        <div class="chart-card">
          <div class="chart-header">
            <div class="chart-caption">Level</div>
            <div class="chart-hero">${data.level != null ? fmtGrade(gradeAt(data.level)) : '–'}</div>
            <div class="chart-sub">Hardest send ${data.hardest != null ? fmtGrade(GRADES[data.hardest]) : '–'}</div>
          </div>
          <div class="progress-chart"></div>
          <div class="chart-legend">
            <span><i class="lg-line"></i>Level</span>
            <span><i class="lg-dot lg-sent"></i>Sent</span>
            <span><i class="lg-dot lg-open"></i>Not sent</span>
          </div>
        </div>

        <div class="chart-card">
          <div class="chart-header">
            <div class="chart-caption">Grades</div>
          </div>
          <div class="stat-row">
            <div><div class="stat-value">${data.total}</div><div class="stat-label">Climbs</div></div>
            <div><div class="stat-value">${data.sends}</div><div class="stat-label">Sends</div></div>
            <div><div class="stat-value">${rate}<small>%</small></div><div class="stat-label">Send rate</div></div>
          </div>
          <div class="pyramid"></div>
        </div>
        <div class="chart-footnote">${data.level == null ? `Your level appears after ${LEVEL_DEFAULTS.minSends} sends. ` : ''}Level is the average of your 3 hardest sends out of 10: along the chart, the 10 sends around each climb; today, your last 10. Climbs are plotted in order. Climbs far below your level are compressed into the gray band at the bottom of the chart.</div>
      ` : $h`
        <div class="chart-card empty-card">
          <svg viewBox="0 0 64 40" class="empty-art" aria-hidden="true">
            <path d="M4 34 L18 22 L28 27 L44 10 L60 4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 6"/>
          </svg>
          <div class="empty-title">No climbs yet</div>
          <div class="empty-text">Log your first climbs and your progress will show up here.</div>
        </div>
      `}
    </div>
  </div>`;
  };
};
