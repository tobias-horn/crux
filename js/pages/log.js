import { SCALE, scoreLabel } from '../grades.js';
import { TYPES, lastScore } from '../store.js';
import { openBackupMenu } from '../backup.js';
import { toISODate, fmtDay } from '../dates.js';

const CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 10.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 6.5l7 7M13.5 6.5l-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

const typeLabel = (id) => (TYPES.find((t) => t.id === id) || TYPES[0]).label;

export default (props, { $h, $f7, $store, $update, $on, $el, $onMounted, $onBeforeUnmount }) => {
  const climbs = $store.getters.climbs;

  let date = toISODate();
  let dateTouched = false; // user picked a date explicitly
  let score = lastScore(climbs.value); // pre-select the last entered grade
  let sent = true;
  let type = 'lead';
  let note = '';
  let detailsOpen = false;
  let picker;

  const openPicker = () => {
    if (!picker) {
      picker = $f7.picker.create({
        openIn: 'sheet',
        backdrop: true,
        rotateEffect: true,
        cssClass: 'grade-picker',
        cols: [{ values: SCALE.map((g) => g.score), displayValues: SCALE.map((g) => g.label), textAlign: 'center' }],
        on: {
          change(p, values) {
            score = Number(values[0]);
            $update();
          },
        },
      });
    }
    picker.setValue([score]);
    picker.open();
  };

  const setType = (t) => {
    type = t;
    $update();
  };

  const toggleDetails = () => {
    detailsOpen = !detailsOpen;
    $update();
  };

  let saving = false;
  const submit = async () => {
    if (!date || score == null || saving) return;
    saving = true;
    try {
      await $store.dispatch('addClimb', { date, score, sent, type, note });
    } catch (err) {
      $f7.dialog.alert(`The climb could not be saved: ${err.message || err}`, 'Not saved');
      return;
    } finally {
      saving = false;
    }
    // Keep date, grade and type for the next climb of the session; clear notes.
    note = '';
    sent = true;
    const cb = $el.value.find('.toggle input')[0];
    if (cb) cb.checked = true;
    const ta = $el.value.find('textarea')[0];
    if (ta) ta.value = '';
    $f7.toast.show({ text: `${scoreLabel(score)} logged`, icon: `<i class="toast-check">${CHECK}</i>`, cssClass: 'crux-toast' });
    $update();
  };

  const remove = (e, id) => {
    const li = e.target.closest('li.swipeout');
    $f7.swipeout.delete(li, () =>
      $store.dispatch('deleteClimb', id).catch((err) => {
        $f7.dialog.alert(`The climb could not be deleted: ${err.message || err}`, 'Not deleted');
        $update();
      }),
    );
  };

  // An installed PWA can be resumed days later: keep the default date current.
  const onVisible = () => {
    if (document.visibilityState !== 'visible' || dateTouched) return;
    if (date !== toISODate()) {
      date = toISODate();
      $update();
    }
  };
  $onMounted(() => document.addEventListener('visibilitychange', onVisible));
  $onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible));

  $on('pageBeforeRemove', () => picker && picker.destroy());

  const groups = () => {
    const byDate = new Map();
    [...climbs.value]
      .sort((a, b) => (a.date === b.date ? b.seq - a.seq : a.date < b.date ? 1 : -1))
      .forEach((c) => {
        if (!byDate.has(c.date)) byDate.set(c.date, []);
        byDate.get(c.date).push(c);
      });
    return [...byDate.entries()];
  };

  return () => $h`
  <div class="page page-log">
    <div class="navbar navbar-large navbar-transparent">
      <div class="navbar-bg"></div>
      <div class="navbar-inner">
        <div class="title">Log</div>
        <div class="right">
          <a class="link icon-only" aria-label="Backup" @click=${(e) => openBackupMenu($f7, $store, e.currentTarget)}>
            <svg class="nav-icon" viewBox="0 0 28 28" aria-hidden="true"><circle cx="7" cy="14" r="2.1" fill="currentColor"/><circle cx="14" cy="14" r="2.1" fill="currentColor"/><circle cx="21" cy="14" r="2.1" fill="currentColor"/></svg>
          </a>
        </div>
        <div class="title-large"><div class="title-large-text">Log</div></div>
      </div>
    </div>
    <div class="page-content">
      <div class="list list-strong-ios list-dividers-ios inset-ios log-form">
        <ul>
          <li>
            <div class="item-content">
              <div class="item-inner">
                <div class="item-title">Date</div>
                <div class="item-after">
                  <input type="date" class="date-input" value=${date} max=${toISODate()}
                    @change=${(e) => { date = e.target.value || toISODate(); dateTouched = date !== toISODate(); $update(); }} />
                </div>
              </div>
            </div>
          </li>
          <li class="no-chevron">
            <a class="item-link item-content" @click=${openPicker}>
              <div class="item-inner">
                <div class="item-title">Grade</div>
                <div class="item-after grade-value">${scoreLabel(score)}</div>
              </div>
            </a>
          </li>
          <li>
            <div class="item-content">
              <div class="item-inner">
                <div class="item-title">Completed</div>
                <div class="item-after">
                  <label class="toggle toggle-init">
                    <input type="checkbox" checked=${sent} @change=${(e) => { sent = e.target.checked; }} />
                    <span class="toggle-icon"></span>
                  </label>
                </div>
              </div>
            </div>
          </li>
          <li class="details-row ${detailsOpen ? 'details-open' : ''}">
            <a class="item-content details-toggle" @click=${toggleDetails}>
              <div class="item-inner">
                <div class="item-title">Details</div>
                <div class="item-after">
                  <span>${typeLabel(type)}</span>
                  <i class="details-chevron"></i>
                </div>
              </div>
            </a>
            <div class="details-body">
              <div class="details-body-inner">
                <div class="details-content">
                  <div class="segmented segmented-strong">
                    ${TYPES.map((t) => $h`
                      <button class="button ${t.id === type ? 'button-active' : ''}" @click=${() => setType(t.id)}>${t.label}</button>
                    `)}
                    <span class="segmented-highlight"></span>
                  </div>
                  <textarea class="note-input" rows="3" placeholder="Notes"
                    @input=${(e) => { note = e.target.value; }}></textarea>
                </div>
              </div>
            </div>
          </li>
        </ul>
      </div>

      <div class="block log-submit">
        <button class="button button-large button-fill button-round" @click=${submit}>Log Climb</button>
      </div>

      ${groups().map(([day, items]) => $h`
        <div class="block-title">${fmtDay(day)}</div>
        <div class="list list-strong-ios list-dividers-ios inset-ios climb-list">
          <ul>
            ${items.map((c) => $h`
              <li class="swipeout" key=${c.id}>
                <div class="swipeout-content">
                  <div class="item-content">
                    <div class="item-media">
                      <span class="status ${c.sent ? 'status-sent' : 'status-open'}" innerHTML=${c.sent ? CHECK : CROSS}></span>
                    </div>
                    <div class="item-inner">
                      <div class="item-title">
                        <span class="climb-grade">${scoreLabel(c.score)}</span>
                        ${c.note ? $h`<div class="item-footer">${c.note}</div>` : ''}
                      </div>
                      <div class="item-after">${typeLabel(c.type)}</div>
                    </div>
                  </div>
                </div>
                <div class="swipeout-actions-right">
                  <a class="color-red" @click=${(e) => remove(e, c.id)}>Delete</a>
                </div>
              </li>
            `)}
          </ul>
        </div>
      `)}
      ${climbs.value.length === 0 ? $h`
        <div class="block empty-hint">Your climbs will appear here.</div>
      ` : ''}
    </div>
  </div>`;
};
