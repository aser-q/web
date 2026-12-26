import { firebaseConfig } from './firebase-config.js';

const ALERT_URL = 'https://aser-alerts.aserqaht.workers.dev';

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

    let leftSent = false;
    const notify = kind => {
      if (!ALERT_URL) return;
      const pname = get('pname') || '';
      const payload = JSON.stringify({ kind, page, device, vid, name: pname });
      if (kind === 'leave' && navigator.sendBeacon) {
        navigator.sendBeacon(ALERT_URL, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
      } else {
        fetch(ALERT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true
        }).catch(() => {});
      }
    };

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
    if (!seen) {
      send('visit');
      notify('visit');
    }

    if (page !== 'site') {
      const startSel = page === 'easy-hack-game' ? '#s1-btn' : '#s1-btn,#s3-btn,#s4-btn';
      let typed = false;
      document.addEventListener('click', e => {
        if (e.target.closest(startSel)) { send('play'); notify('play'); }
        else if (page === 'guess-the-code' && !typed && e.target.closest('.num-btn')) { typed = true; send('play'); notify('play'); }
      });
      document.addEventListener('keydown', e => {
        if (page === 'guess-the-code' && !typed && /^[0-9]$/.test(e.key)) { typed = true; send('play'); notify('play'); }
      });
    }

    window.addEventListener('pagehide', () => {
      if (leftSent) return;
      leftSent = true;
      notify('leave');
    });
  } catch (e) {}
})();
