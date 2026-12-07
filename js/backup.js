// Backup menu: storage status, export to a file, import from a file.
import * as repo from './data/repo.js';

const LAST_EXPORT_KEY = 'crux.lastExport';

function lastExportText() {
  let t = null;
  try {
    t = Number(localStorage.getItem(LAST_EXPORT_KEY)) || null;
  } catch (e) {
    /* ignore */
  }
  if (!t) return 'No backup exported yet';
  const days = Math.floor((Date.now() - t) / 864e5);
  return `Last backup ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`;
}

async function exportBackup($f7, climbs) {
  const file = repo.backupFile(climbs);
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Crux backup' });
    } else {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    localStorage.setItem(LAST_EXPORT_KEY, String(Date.now()));
  } catch (e) {
    if (e && e.name === 'AbortError') return; // share sheet dismissed
    $f7.dialog.alert(`Export failed: ${e.message || e}`, 'Backup');
  }
}

function importBackup($f7, $store) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const added = await $store.dispatch('importBackup', file);
      $f7.dialog.alert(
        added ? `${added} climb${added === 1 ? '' : 's'} added. Climbs you already had were kept.` : 'Nothing new: every climb in this backup is already here.',
        'Import',
      );
    } catch (e) {
      $f7.dialog.alert(e.message || String(e), 'Import failed');
    }
  });
  input.click();
}

export async function openBackupMenu($f7, $store, targetEl) {
  const persisted = await repo.persistenceStatus();
  const count = $store.state.climbs.length;
  const status =
    persisted === true
      ? 'Protected from automatic deletion'
      : persisted === false
        ? 'Not yet protected. Open Crux from the Home Screen.'
        : 'Saved on this device';
  $f7.actions
    .create({
      targetEl,
      buttons: [
        [
          { text: `${count} climb${count === 1 ? '' : 's'} on this device<br>${status}<br>${lastExportText()}`, label: true },
          { text: 'Export Backup', onClick: () => exportBackup($f7, $store.state.climbs) },
          { text: 'Import Backup', onClick: () => importBackup($f7, $store) },
        ],
        [{ text: 'Cancel', strong: true }],
      ],
    })
    .open();
}
