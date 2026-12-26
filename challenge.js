// CHALLENGE (tournament) layer for "Easy Hack Game: Final Edition" ONLY.
// Hosted in the `web` repo: https://aser-q.github.io/web/challenge.js
// Loaded from `easy-hack-game/index.html` via:
//   <script type="module" src="https://aser-q.github.io/web/challenge.js"></script>
//
// Rules:
//  - Player must enter a name (2-20 characters) before stage 1 starts.
//  - Bilingual UI & welcome message (Arabic / English) based on page lang/dir.
//  - Time taken per stage = stage countdown - time left when won.
//  - Ranked run = all 4 stages won without any countdown reaching zero.
//  - Ranking: lowest total time first; tie-breaker goes to earlier submission.

import { firebaseConfig } from 'https://aser-q.github.io/web/firebase-config.js';

(function () {
  if (!firebaseConfig || String(firebaseConfig.apiKey).startsWith('PASTE')) return;

  const FB = 'https://www.gstatic.com/firebasejs/10.12.2';
  const TOTAL = [7, 20, 20, 60]; // stage countdowns in seconds (must match the game)

  const $ = id => document.getElementById(id);
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const h = (t, a = {}, ...c) => {
    const e = document.createElement(t);
    for (const [k, v] of Object.entries(a)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e[k] = v;
      else e.setAttribute(k, v);
    }
    c.flat().forEach(x => e.append(x instanceof Node ? x : document.createTextNode(x ?? '')));
    return e;
  };

  const clean = v => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  const nameOk = n => { const l = [...n].length; return l >= 2 && l <= 20; };
  const fmtMs = ms => Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(2).padStart(5, '0');
  const tsMs = r => (r.ts && r.ts.toMillis) ? r.ts.toMillis() : 0;

  // Language detection (Arabic if page lang starts with 'ar' or dir='rtl')
  const isAr = () => {
    const l = (document.documentElement.lang || '').toLowerCase();
    const d = (document.documentElement.dir || '').toLowerCase();
    return l.startsWith('ar') || d === 'rtl';
  };
  const T = (ar, en) => (isAr() ? ar : en);

  const ua = navigator.userAgent;
  const device = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows'
    : /Macintosh|Mac OS X/.test(ua) ? 'Mac'
    : /Linux|CrOS/.test(ua) ? 'Linux' : 'Other';

  let name = clean(get('pname'));
  if (!nameOk(name)) name = '';
  let locked = false;
  const run = { st: [null, null, null, null], failed: false, done: false, startAt: 0 };

  // Anonymous player id = SHA-256 hash of browser id
  const pidP = (async () => {
    let vid = get('vid');
    if (!vid) {
      vid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(16).slice(2));
      set('vid', vid);
    }
    if (!(crypto.subtle && crypto.subtle.digest)) return vid.replace(/[^a-z0-9]/gi, '').slice(0, 16);
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(vid));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  })();

  let dbP = null;
  const dbReady = () => dbP || (dbP = (async () => {
    const [{ initializeApp }, fs] = await Promise.all([
      import(FB + '/firebase-app.js'),
      import(FB + '/firebase-firestore.js')
    ]);
    return { fs, db: fs.getFirestore(initializeApp(firebaseConfig, 'challenge')) };
  })());

  // ---------- UI ----------
  document.head.append(h('style', {}, `
    #ch-bar{position:fixed;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:8px;z-index:9000;pointer-events:none}
    #ch-bar button{pointer-events:auto;background:rgba(0,0,0,.78);color:#00ff41;border:1px solid #00ff41;border-radius:8px;padding:6px 12px;font:inherit;font-size:.85rem;cursor:pointer;max-width:60vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #ch-bar button.lock{opacity:.65;cursor:default}
    #ch-toast{position:fixed;top:52px;left:50%;transform:translateX(-50%);background:rgba(5,5,5,.95);color:#00ff41;border:1px solid #00ff41;border-radius:10px;padding:8px 16px;font-size:.9rem;z-index:9500;opacity:0;pointer-events:none;transition:opacity .3s ease;box-shadow:0 0 18px rgba(0,255,65,.25);white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
    #ch-toast.show{opacity:1}
    .ch-ov{position:fixed;inset:0;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px}
    .ch-ov.hidden{display:none}
    .ch-box{width:min(94vw,380px);border:1px solid #00ff41;border-radius:12px;padding:20px;background:#050505;color:#9fe9b3;text-align:center;box-shadow:0 0 24px rgba(0,255,65,.25)}
    .ch-box h2{color:#00ff41;margin-bottom:8px}
    .ch-box p{margin-bottom:12px;font-size:.9rem;line-height:1.45}
    .ch-box input{width:100%;padding:10px;border-radius:8px;border:1px solid #00ff41;background:#000;color:#fff;font:inherit;text-align:center}
    .ch-box button{margin-top:12px;width:100%;padding:10px;border:0;border-radius:8px;background:#00ff41;color:#000;font:inherit;font-weight:700;cursor:pointer}
    .ch-box button.alt{background:transparent;color:#00ff41;border:1px solid #00ff41}
    #ch-err{color:#ff5470;min-height:1.2em;margin-top:6px;font-size:.85rem}
    .ch-tbl{width:100%;border-collapse:collapse;font-size:.85rem;margin-top:8px}
    .ch-tbl td{padding:4px 6px;border-bottom:1px solid #12301b;text-align:start}
    .ch-tbl tr.me td{color:#00ff41;font-weight:700}
    #ch-res{width:min(92vw,360px);margin:10px auto;font-size:.85rem;color:#9fe9b3;text-align:center;line-height:1.5}
    #ch-res b{color:#00ff41}
  `));

  const chip = h('button', { type: 'button', title: T('تغيير اسم اللاعب', 'Change player name') }, '');
  const lbBtn = h('button', { type: 'button', title: T('لوحة المتصدرين', 'Leaderboard') }, T('🏆 المتصدرين', '🏆 Leaderboard'));
  const toast = h('div', { id: 'ch-toast' }, '');
  document.body.append(h('div', { id: 'ch-bar' }, chip, lbBtn), toast);

  let toastTimer = null;
  function showWelcome(n) {
    toast.textContent = isAr() ? `أهلاً وسهلاً بك يا ${n}` : `Welcome, ${n}!`;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  const paintChip = () => {
    chip.textContent = name
      ? '👤 ' + name + (locked ? '' : ' ✎')
      : T('👤 أدخل اسمك', '👤 Enter your name');
    chip.classList.toggle('lock', locked);
  };

  const inp = h('input', {
    type: 'text',
    maxlength: '40',
    placeholder: T('اكتب اسمك هنا', 'Your name'),
    autocomplete: 'nickname',
    'aria-label': T('اسم اللاعب', 'Player name')
  });
  const err = h('div', { id: 'ch-err' });
  const go = h('button', { type: 'button' }, T('ابدأ التحدي', 'START CHALLENGE'));

  const nameOv = h('div', { class: 'ch-ov hidden', id: 'ch-name', dir: isAr() ? 'rtl' : 'ltr' },
    h('div', { class: 'ch-box' },
      h('h2', {}, T('🏆 التحدي', '🏆 CHALLENGE')),
      h('p', {}, T(
        'أنهِ المراحل الأربع بأسرع وقت ممكن. أدخل اسمك (2–20 حرفاً) للدخول في الترتيب.',
        'Finish all 4 stages as fast as you can. Enter your name (2–20 characters) to join the leaderboard.'
      )),
      inp, err, go
    )
  );

  const lbBody = h('div', {});
  const lbOv = h('div', { class: 'ch-ov hidden', id: 'ch-lb', dir: isAr() ? 'rtl' : 'ltr' },
    h('div', { class: 'ch-box' },
      h('h2', {}, T('🏆 أفضل 10 متسابقين', '🏆 TOP 10')),
      lbBody,
      h('button', { type: 'button', class: 'alt', onclick: () => lbOv.classList.add('hidden') }, T('إغلاق', 'CLOSE'))
    )
  );

  document.body.append(nameOv, lbOv);
  [inp, lbOv].forEach(e => e.addEventListener('keydown', ev => ev.stopPropagation()));

  function askName() {
    if (locked) return;
    err.textContent = '';
    inp.value = name;
    nameOv.classList.remove('hidden');
    setTimeout(() => inp.focus(), 50);
  }

  function submitName() {
    const v = clean(inp.value);
    if (!nameOk(v)) {
      err.textContent = T('يجب أن يكون الاسم بين 2 و 20 حرفاً.', 'Name must be between 2 and 20 characters.');
      return;
    }
    name = v;
    set('pname', v);
    paintChip();
    nameOv.classList.add('hidden');
    showWelcome(name);
    reportName();
  }

  go.onclick = submitName;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitName(); });
  chip.onclick = askName;

  function reportName() {
    const o = { type: 'name', name, device, os };
    if (window.trackEvent) window.trackEvent(o);
    else (window.__trackQ = window.__trackQ || []).push(o);
  }

  // ---------- Leaderboard ----------
  async function board() {
    const { fs, db } = await dbReady();
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'runs'), fs.orderBy('ms'), fs.limit(60)));
    const rows = snap.docs.map(d => d.data()).sort((a, b) => a.ms - b.ms || tsMs(a) - tsMs(b));
    const seen = new Set(), out = [];
    for (const r of rows) {
      if (!seen.has(r.pid)) { seen.add(r.pid); out.push(r); }
    }
    return out;
  }

  function table(rows, pid, max) {
    const t = h('table', { class: 'ch-tbl' });
    rows.slice(0, max).forEach((r, i) => {
      t.append(h('tr', { class: r.pid === pid ? 'me' : '' },
        h('td', {}, i < 3 ? ['🥇', '🥈', '🥉'][i] : '#' + (i + 1)),
        h('td', {}, r.name),
        h('td', {}, fmtMs(r.ms))
      ));
    });
    return rows.length ? t : h('p', {}, T('لا توجد محاولات مسجلة بعد. كن الأول!', 'No ranked runs yet. Be the first!'));
  }

  lbBtn.onclick = async () => {
    lbBody.replaceChildren(h('p', {}, T('جاري التحميل…', 'Loading…')));
    lbOv.classList.remove('hidden');
    try {
      const rows = await board(), pid = await pidP;
      lbBody.replaceChildren(table(rows, pid, 10));
    } catch (e) {
      lbBody.replaceChildren(h('p', {}, T('تعذر تحميل لوحة المتصدرين.', 'Could not load the leaderboard.')));
    }
  };

  // ---------- Run Tracking ----------
  const W = window;
  const orig = {
    startS1: W.startS1,
    startTimer: W.startTimer,
    showSuccess: W.showSuccess,
    failGame: W.failGame,
    retry: W.retryCurrentStage
  };
  const stage = () => (typeof currentStage === 'number' ? currentStage : 0);

  W.startS1 = function () {
    if (!nameOk(name)) { askName(); return; }
    const res = orig.startS1 ? orig.startS1.apply(this, arguments) : true;
    if (res !== false) { locked = true; paintChip(); }
    return res;
  };

  W.startTimer = function (s) {
    const k = stage();
    if (k >= 1 && k <= 4 && !run.failed && !run.st[k - 1]) {
      const now = Date.now();
      run.st[k - 1] = { s: now, e: 0, t: 0, total: s || TOTAL[k - 1], ok: false };
      if (!run.startAt) run.startAt = now;
    }
    return orig.startTimer ? orig.startTimer.apply(this, arguments) : undefined;
  };

  W.showSuccess = function () {
    const k = stage(), st = run.st[k - 1];
    if (st && !st.e && !run.failed && !run.done) {
      const left = (typeof timeLeft === 'number' && isFinite(timeLeft)) ? timeLeft : 0;
      st.e = Date.now();
      st.ok = true;
      st.t = Math.max(1, Math.min(Math.round(st.total * 1000), Math.round((st.total - left) * 1000)));
      if (k === 4) finishRun();
    }
    return orig.showSuccess ? orig.showSuccess.apply(this, arguments) : undefined;
  };

  W.failGame = function () {
    const k = stage(), st = run.st[k - 1];
    if (!run.failed && !run.done) {
      run.failed = true;
      if (st && !st.e) {
        st.e = Date.now();
        st.t = Math.round(st.total * 1000);
        st.ok = false;
      }
      reportAttempt(k);
    }
    return orig.failGame ? orig.failGame.apply(this, arguments) : undefined;
  };

  W.retryCurrentStage = function () { location.reload(); };

  const fo = $('fail-overlay');
  if (fo) {
    const p = fo.querySelector('p'), b = fo.querySelector('button');
    if (p) p.textContent = T('هذه المحاولة خارج الترتيب', 'THIS ATTEMPT IS OUT OF THE RANKING');
    if (b) b.textContent = T('محاولة جديدة', 'NEW ATTEMPT');
  }

  async function reportAttempt(k) {
    try {
      const { fs, db } = await dbReady(), pid = await pidP;
      await fs.addDoc(fs.collection(db, 'attempts'), {
        pid, name, device, os, failedStage: k,
        stages: run.st.filter(Boolean).map(x => ({ s: x.s, e: x.e || x.s, t: x.t || 0, ok: !!x.ok })),
        ts: fs.serverTimestamp()
      });
    } catch (e) { /* ignore */ }
  }

  async function finishRun() {
    run.done = true;
    const stages = run.st.map(x => ({ s: x.s, e: x.e, t: x.t }));
    const ms = stages.reduce((a, x) => a + x.t, 0);
    const res = h('div', { id: 'ch-res' }, T('جاري حفظ نتيجتك…', 'Saving your time…'));
    const ov = $('success-overlay');
    if (ov) ov.insertBefore(res, $('next-btn') || null);

    try {
      const { fs, db } = await dbReady(), pid = await pidP;
      await fs.addDoc(fs.collection(db, 'runs'), {
        pid, name, device, os, ms, stages,
        startAt: run.startAt, endAt: stages[3].e,
        ts: fs.serverTimestamp()
      });
      const rows = await board(), i = rows.findIndex(r => r.pid === pid);
      const lines = stages.map((x, n) => `${T('م', 'Stage ')}${n + 1}: ${(x.t / 1000).toFixed(2)}s ✅`).join(' · ');
      res.replaceChildren(
        h('div', {}, T('الوقت الإجمالي: ', 'Total time: '), h('b', {}, fmtMs(ms))),
        h('div', {}, lines),
        h('div', {}, i >= 0 ? T('مركزك: ', 'Your rank: ') : T('خارج أفضل 60', 'Outside the top 60')),
        i >= 0 ? h('b', {}, '#' + (i + 1)) : '',
        i >= 0 && rows[i].ms < ms ? h('div', {}, T('أفضل وقت لك: ', 'Your best time is ') + fmtMs(rows[i].ms)) : '',
        table(rows, pid, 10)
      );
    } catch (e) {
      res.textContent = T('تعذر حفظ النتيجة. تحقق من الاتصال وحاول مجدداً.', 'Could not save your time. Check your connection and try again.');
    }
  }

  paintChip();
  if (!nameOk(name)) askName();
  else { showWelcome(name); reportName(); }
})();