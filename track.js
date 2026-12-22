// Anonymous visit + game-play counter. Loaded by index.html and by every game page.
// - Each browser gets a random anonymous ID (no name, no account). The same ID is shared by the site and the games
//   because they all live under aser-q.github.io.
// - The file must stay at https://aser-q.github.io/web/track.js (the games load it from there).
// - Events: "visit" (once per browser session per page) and "play" (when a Start button is pressed).
// - If firebase-config.js is not filled in yet, this file does nothing.
import { firebaseConfig } from './firebase-config.js';

(async () => {
  try {
    if (!firebaseConfig || String(firebaseConfig.apiKey).startsWith('PASTE')) return;
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    if (get('owner') === '1') return;                       // the owner's own browser is not counted (set by admin.html)

    // The site lives at aser-q.github.io/web/ (repo "web"); each game lives at aser-q.github.io/<game-name>/
    if (/\/admin(\.html)?\/?$/.test(location.pathname)) return;      // never count the dashboard page
    let page = (location.pathname.split('/').filter(Boolean)[0] || '').replace(/\.html$/, '');
    if (page === '' || page === 'index' || page === 'web') page = 'site';

    let vid = get('vid');
    if (!vid) {
      vid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(16).slice(2));
      set('vid', vid);
    }
    const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop';

    const [{ initializeApp }, { getFirestore, collection, addDoc, serverTimestamp }] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
    ]);
    const db = getFirestore(initializeApp(firebaseConfig));
    const send = type => addDoc(collection(db, 'events'), {
      vid, type, page, device, lang: (document.documentElement.lang || 'en').slice(0, 10), ts: serverTimestamp()
    }).catch(() => {});

    // 1) visit: once per browser session for each page
    let seen = false;
    try { seen = !!sessionStorage.getItem('seen:' + page); sessionStorage.setItem('seen:' + page, '1'); } catch (e) {}
    if (!seen) send('visit');

    // 2) play: pressing a Start button (games only)
    if (page !== 'site') {
      const startSel = page === 'easy-hack-game' ? '#s1-btn' : '#s1-btn,#s3-btn,#s4-btn';
      let typed = false;
      document.addEventListener('click', e => {
        if (e.target.closest(startSel)) send('play');
        else if (page === 'guess-the-code' && !typed && e.target.closest('.num-btn')) { typed = true; send('play'); }
      });
      document.addEventListener('keydown', e => {
        if (page === 'guess-the-code' && !typed && /^[0-9]$/.test(e.key)) { typed = true; send('play'); }
      });
    }
  } catch (e) { /* tracking must never break the page */ }
})();
