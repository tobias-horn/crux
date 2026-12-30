// Pieces shared by the log form and the edit sheet.
import { GRADES, fmtGrade } from './grades.js';
import { gymNames } from './store.js';

// iOS wheel picker in a sheet. getGrade/setGrade connect it to the caller's state.
export function gradePicker($f7, getGrade, setGrade) {
  let picker;
  return {
    open() {
      if (!picker) {
        picker = $f7.picker.create({
          openIn: 'sheet',
          backdrop: true,
          rotateEffect: true,
          cssClass: 'grade-picker',
          cols: [{ values: GRADES, displayValues: GRADES.map(fmtGrade), textAlign: 'center' }],
          on: {
            change(p, values) {
              if (values[0] !== getGrade()) setGrade(values[0]);
            },
          },
        });
      }
      picker.setValue([getGrade()]);
      picker.open();
    },
    destroy() {
      if (picker) picker.destroy();
      picker = null;
    },
  };
}

// Framework7 renders action sheet labels as HTML.
const escapeHTML = (s) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

// Gyms added since launch. They stay selectable until a climb stores them.
const addedGyms = [];

// Action sheet with the known gyms (latest first) and "Add Gym…". Without any
// gyms it goes straight to the name prompt.
export function openGymMenu($f7, climbs, current, setGym, targetEl) {
  const used = gymNames(climbs);
  const gyms = [...new Set([...used, ...addedGyms, current].filter(Boolean))];

  const add = () =>
    $f7.dialog.prompt('', 'Add Gym', (value) => {
      const name = value.trim().replace(/\s+/g, ' ');
      if (!name) return;
      // Typing a known gym again selects it instead of adding a second spelling.
      const known = gyms.find((g) => g.toLowerCase() === name.toLowerCase());
      if (!known) addedGyms.push(name);
      setGym(known || name);
    });

  if (!gyms.length) {
    add();
    return;
  }
  $f7.actions
    .create({
      targetEl,
      cssClass: 'gym-menu',
      buttons: [
        gyms.map((g) => ({ text: escapeHTML(g), strong: g === current, onClick: () => setGym(g) })),
        [
          ...(current ? [{ text: 'No Gym', onClick: () => setGym('') }] : []),
          { text: 'Add Gym…', onClick: add },
        ],
        [{ text: 'Cancel', strong: true }],
      ],
      on: { closed: (actions) => actions.destroy() },
    })
    .open();
}
