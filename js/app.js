import * as repo from './data/repo.js';
import { createCruxStore } from './store.js';
import LogPage from './pages/log.js';
import ProgressPage from './pages/progress.js';
import EditClimb from './pages/edit.js';

const climbs = await repo.load();
const store = createCruxStore(climbs);
repo.requestPersistence();

const app = new Framework7({
  el: '#app',
  name: 'Crux',
  theme: 'ios',
  darkMode: 'auto',
  store,
  routes: [
    { path: '/', component: LogPage },
    { path: '/progress/', component: ProgressPage },
    { path: '/climb/:id/', popup: { component: EditClimb, push: true } },
  ],
  toast: { closeTimeout: 1400, position: 'center' },
  // The page's virtual DOM removes deleted rows itself.
  swipeout: { removeElements: false },
});

app.views.create('#view-log', { url: '/', main: true });
app.views.create('#view-progress', { url: '/progress/' });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Dev aid: window.crux.store in the console.
window.crux = { app, store };
