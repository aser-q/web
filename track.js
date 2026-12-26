import { firebaseConfig } from './firebase-config.js';

(async () => {
  try {
    if (!firebaseConfig || String(firebaseConfig.apiKey).startsWith('PASTE')) return;
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    if (get('owner') === '1') return;

    if (/\/admin(\.html)?\/?$/.test(location.pathname)) return;
    let page = (location.pathname.split('/').filter(Boolean)[0] || '').replace(/\.html$/, '');
    if (page === '' || page === 'index' || page === 'web') page = 'site';

    let vid = get('vid');
    if (!vid) {
      vid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(16).slice(2));
      set('vid', vid);
    }
    const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
    const lang = (document.documentElement.lang || 'en').slice(0, 10);

    const [{ initializeApp }, { getFirestore, collection, addDoc, serverTimestamp }] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
    ]);
    const db = getFirestore(initializeApp(firebaseConfig));

    const send = (type, extraPage) => addDoc(collection(db, 'events'), {
      vid,
      type,
      page: String(extraPage || page).slice(0, 40),
      device,
      lang,
      ts: serverTimestamp()
    }).catch(() => {});

    window.trackEvent = payload => {
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'name' && payload.name) {
        send('name', String(payload.name).slice(0, 40));
      }
    };
    if (Array.isArray(window.__trackQ)) {
      window.__trackQ.splice(0).forEach(item => window.trackEvent(item));
    }

    let seen = false;
    try { seen = !!sessionStorage.getItem('seen:' + page); sessionStorage.setItem('seen:' + page, '1'); } catch (e) {}
    if (!seen) send('visit');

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
  } catch (e) {}
})();
