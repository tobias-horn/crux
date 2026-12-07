// Pieces shared by the log form and the edit sheet.
import { GRADES, fmtGrade } from './grades.js';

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
