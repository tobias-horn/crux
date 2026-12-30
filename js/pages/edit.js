// Edit sheet for a single climb (routable popup: /climb/:id/).
import { fmtGrade } from '../grades.js';
import { TYPES } from '../store.js';
import { toISODate } from '../dates.js';
import { gradePicker, openGymMenu } from '../form.js';

const CLOSE = '<svg class="nav-icon" viewBox="0 0 28 28" aria-hidden="true"><path d="M9 9l10 10M19 9L9 19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const CHECK = '<svg class="nav-icon" viewBox="0 0 28 28" aria-hidden="true"><path d="M8 14.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export default (props, { $h, $f7, $f7route, $store, $update, $on, $el }) => {
  const original = $store.state.climbs.find((c) => c.id === $f7route.params.id);
  // Working copy; nothing is saved until Done.
  const draft = original ? { ...original } : null;
  let busy = false;

  const picker = gradePicker(
    $f7,
    () => draft.grade,
    (g) => {
      draft.grade = g;
      $update();
    },
  );
  $on('popupClosed', () => picker.destroy());

  const openGyms = (e) =>
    openGymMenu(
      $f7,
      $store.state.climbs,
      draft.gym,
      (g) => {
        draft.gym = g;
        $update();
      },
      e.currentTarget,
    );

  const close = () => $f7.popup.close($el.value);

  const save = async () => {
    if (busy || !draft) return;
    busy = true;
    try {
      await $store.dispatch('updateClimb', {
        id: draft.id,
        date: draft.date,
        grade: draft.grade,
        sent: draft.sent,
        type: draft.type,
        note: draft.note,
        gym: draft.gym,
        route: draft.route,
      });
      close();
    } catch (err) {
      $f7.dialog.alert(`The changes could not be saved: ${err.message || err}`, 'Not saved');
    } finally {
      busy = false;
    }
  };

  const remove = () => {
    $f7.dialog.confirm('This climb will be removed from your log.', 'Delete Climb?', async () => {
      try {
        await $store.dispatch('deleteClimb', draft.id);
        close();
      } catch (err) {
        $f7.dialog.alert(`The climb could not be deleted: ${err.message || err}`, 'Not deleted');
      }
    });
  };

  return () => $h`
  <div class="popup edit-popup">
    <div class="view">
      <div class="page">
        <div class="navbar">
          <div class="navbar-bg"></div>
          <div class="navbar-inner">
            <div class="left">
              <a class="link icon-only" aria-label="Cancel" @click=${close} innerHTML=${CLOSE}></a>
            </div>
            <div class="title">Edit Climb</div>
            <div class="right nav-confirm">
              <a class="link icon-only" aria-label="Save" @click=${save} innerHTML=${CHECK}></a>
            </div>
          </div>
        </div>
        <div class="page-content">
          ${!draft ? $h`
            <div class="block empty-hint">This climb no longer exists.</div>
          ` : $h`
          <div>
            <div class="list list-strong-ios list-dividers-ios inset-ios log-form">
              <ul>
                <li>
                  <div class="item-content">
                    <div class="item-inner">
                      <div class="item-title">Date</div>
                      <div class="item-after">
                        <input type="date" class="date-input" value=${draft.date} max=${toISODate()}
                          @change=${(e) => { draft.date = e.target.value || draft.date; $update(); }} />
                      </div>
                    </div>
                  </div>
                </li>
                <li class="no-chevron">
                  <a class="item-link item-content" @click=${(e) => openGyms(e)}>
                    <div class="item-inner">
                      <div class="item-title">Gym</div>
                      <div class="item-after gym-value ${draft.gym ? '' : 'is-empty'}"><span>${draft.gym || 'None'}</span></div>
                    </div>
                  </a>
                </li>
                <li>
                  <label class="item-content">
                    <div class="item-inner">
                      <div class="item-title">Route</div>
                      <div class="item-after">
                        <input type="text" class="route-input" value=${draft.route} placeholder="Optional" maxlength="40"
                          autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"
                          @input=${(e) => { draft.route = e.target.value; }} @keydown=${(e) => { if (e.key === 'Enter') e.target.blur(); }} />
                      </div>
                    </div>
                  </label>
                </li>
                <li class="no-chevron">
                  <a class="item-link item-content" @click=${() => picker.open()}>
                    <div class="item-inner">
                      <div class="item-title">Grade</div>
                      <div class="item-after grade-value">${fmtGrade(draft.grade)}</div>
                    </div>
                  </a>
                </li>
                <li>
                  <div class="item-content">
                    <div class="item-inner">
                      <div class="item-title">Completed</div>
                      <div class="item-after">
                        <label class="toggle toggle-init">
                          <input type="checkbox" checked=${draft.sent} @change=${(e) => { draft.sent = e.target.checked; }} />
                          <span class="toggle-icon"></span>
                        </label>
                      </div>
                    </div>
                  </div>
                </li>
              </ul>
            </div>

            <div class="block edit-type">
              <div class="segmented segmented-strong">
                ${TYPES.map((t) => $h`
                  <button class="button ${t.id === draft.type ? 'button-active' : ''}" @click=${() => { draft.type = t.id; $update(); }}>${t.label}</button>
                `)}
                <span class="segmented-highlight"></span>
              </div>
            </div>

            <div class="list list-strong-ios inset-ios edit-notes">
              <ul>
                <li class="item-content">
                  <div class="item-inner">
                    <textarea class="note-input" rows="4" placeholder="Notes"
                      @input=${(e) => { draft.note = e.target.value; }}>${draft.note || ''}</textarea>
                  </div>
                </li>
              </ul>
            </div>

            <div class="list list-strong-ios inset-ios edit-delete">
              <ul>
                <li><a class="list-button color-red" @click=${remove}>Delete Climb</a></li>
              </ul>
            </div>
          </div>
          `}
        </div>
      </div>
    </div>
  </div>`;
};
