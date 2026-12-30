import { fmtGrade } from '../grades.js';
import { gradePicker, openGymMenu } from '../form.js';
import { TYPES, lastGrade, lastGym } from '../store.js';
import { openBackupMenu } from '../backup.js';
import { toISODate, fmtDay } from '../dates.js';

const CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 10.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 6.5l7 7M13.5 6.5l-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

const typeLabel = (id) => (TYPES.find((t) => t.id === id) || TYPES[0]).label;

export default (props, { $h, $f7, $f7router, $store, $update, $on, $el, $onMounted, $onBeforeUnmount }) => {
  const climbs = $store.getters.climbs;

  let date = toISODate();
  let dateTouched = false; // user picked a date explicitly
  let grade = lastGrade(climbs.value); // pre-select the last entered grade
  let sent = true;
  let type = 'lead';
  let note = '';
  let route = '';
  let pickedGym = null; // chosen in the form; otherwise the gym of the last entered climb
  const gym = () => pickedGym ?? lastGym(climbs.value);
  let detailsOpen = false;

  const picker = gradePicker(
    $f7,
    () => grade,
    (g) => {
      grade = g;
      $update();
    },
  );
  const openPicker = () => picker.open();
  const openGyms = (e) =>
    openGymMenu(
      $f7,
      climbs.value,
      gym(),
      (g) => {
        pickedGym = g;
        $update();
      },
      e.currentTarget,
    );
  const openEdit = (id) => $f7router.navigate(`/climb/${id}/`);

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
    if (!date || !grade || saving) return;
    saving = true;
    try {
      await $store.dispatch('addClimb', { date, grade, sent, type, note, gym: gym(), route });
    } catch (err) {
      $f7.dialog.alert(`The climb could not be saved: ${err.message || err}`, 'Not saved');
      return;
    } finally {
      saving = false;
    }
    // Keep date, gym, grade and type for the next climb of the session; clear the
    // route and notes.
    note = '';
    route = '';
    pickedGym = null;
    sent = true;
    const cb = $el.value.find('.toggle input')[0];
    if (cb) cb.checked = true;
    const ta = $el.value.find('textarea')[0];
    if (ta) ta.value = '';
    const ri = $el.value.find('.route-input')[0];
    if (ri) ri.value = '';
    $f7.toast.show({ text: `${fmtGrade(grade)} logged`, icon: `<i class="toast-check">${CHECK}</i>`, cssClass: 'crux-toast' });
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

  $on('pageBeforeRemove', () => picker.destroy());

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

  // The gym goes in the day's title if it's the same for all climbs, else in the rows.
  const dayGym = (items) => (items.every((c) => c.gym === items[0].gym) ? items[0].gym : '');
  const rowInfo = (c, shared) => [c.route && `Route ${c.route}`, !shared && c.gym].filter(Boolean).join(' · ');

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
            <a class="item-link item-content" @click=${(e) => openGyms(e)}>
              <div class="item-inner">
                <div class="item-title">Gym</div>
                <div class="item-after gym-value ${gym() ? '' : 'is-empty'}"><span>${gym() || 'None'}</span></div>
              </div>
            </a>
          </li>
          <li>
            <label class="item-content">
              <div class="item-inner">
                <div class="item-title">Route</div>
                <div class="item-after">
                  <input type="text" class="route-input" value=${route} placeholder="Optional" maxlength="40"
                    autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"
                    @input=${(e) => { route = e.target.value; }} @keydown=${(e) => { if (e.key === 'Enter') e.target.blur(); }} />
                </div>
              </div>
            </label>
          </li>
          <li class="no-chevron">
            <a class="item-link item-content" @click=${openPicker}>
              <div class="item-inner">
                <div class="item-title">Grade</div>
                <div class="item-after grade-value">${fmtGrade(grade)}</div>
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
        <div class="block-title">${[fmtDay(day), dayGym(items)].filter(Boolean).join(' · ')}</div>
        <div class="list list-strong-ios list-dividers-ios inset-ios climb-list">
          <ul>
            ${items.map((c) => $h`
              <li class="swipeout no-chevron" key=${c.id}>
                <div class="swipeout-content">
                  <a class="item-link item-content" @click=${() => openEdit(c.id)}>
                    <div class="item-media">
                      <span class="status ${c.sent ? 'status-sent' : 'status-open'}" innerHTML=${c.sent ? CHECK : CROSS}></span>
                    </div>
                    <div class="item-inner">
                      <div class="item-title">
                        <span class="climb-grade">${fmtGrade(c.grade)}</span>
                        ${rowInfo(c, dayGym(items)) ? $h`<div class="item-footer">${rowInfo(c, dayGym(items))}</div>` : ''}
                        ${c.note ? $h`<div class="item-footer">${c.note}</div>` : ''}
                      </div>
                      <div class="item-after">${typeLabel(c.type)}</div>
                    </div>
                  </a>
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
