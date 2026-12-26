// CHALLENGE (tournament) layer for "Easy Hack Game: Final Edition" ONLY.
// Hosted in the `web` repo: https://aser-q.github.io/web/challenge.js

import { firebaseConfig } from 'https://aser-q.github.io/web/firebase-config.js';

(function () {
  if (!firebaseConfig || String(firebaseConfig.apiKey).startsWith('PASTE')) return;

  const FB = 'https://www.gstatic.com/firebasejs/10.12.2';
  const TOTAL = [7, 20, 20, 60];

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
  let pendingStart = false;
  const run = { st: [null, null, null, null], failed: false, done: false, startAt: 0 };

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

  // ---------- Styles ----------
  document.head.append(h('style', {}, `
    #ch-bar{position:fixed;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:8px;z-index:9000;pointer-events:none}
    #ch-bar button{pointer-events:auto;background:rgba(0,0,0,.82);color:#00ff41;border:1px solid #00ff41;border-radius:8px;padding:6px 12px;font:inherit;font-size:.85rem;cursor:pointer;max-width:60vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #ch-bar button.lock{opacity:.65;cursor:default}
    #ch-toast{position:fixed;top:52px;left:50%;transform:translateX(-50%);background:rgba(5,5,5,.96);color:#00ff41;border:1px solid #00ff41;border-radius:10px;padding:8px 16px;font-size:.9rem;z-index:9500;opacity:0;pointer-events:none;transition:opacity .3s ease;box-shadow:0 0 18px rgba(0,255,65,.25);white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
    #ch-toast.show{opacity:1}
    .ch-ov{position:fixed;inset:0;background:rgba(0,0,0,.95);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px;overflow-y:auto}
    .ch-ov.hidden{display:none}
    .ch-box{width:min(95vw,440px);max-height:88vh;overflow-y:auto;border:1px solid #00ff41;border-radius:14px;padding:20px;background:#050505;color:#9fe9b3;text-align:center;box-shadow:0 0 28px rgba(0,255,65,.25)}
    .ch-box h2{color:#00ff41;margin-bottom:8px}
    .ch-box p{margin-bottom:12px;font-size:.9rem;line-height:1.45}
    .ch-box input{width:100%;padding:10px;border-radius:8px;border:1px solid #00ff41;background:#000;color:#fff;font:inherit;text-align:center;box-sizing:border-box}
    .ch-box button.main{margin-top:12px;width:100%;padding:11px;border:0;border-radius:8px;background:#00ff41;color:#000;font:inherit;font-weight:700;cursor:pointer}
    .ch-box button.alt{margin-top:10px;width:100%;padding:10px;background:transparent;color:#00ff41;border:1px solid #00ff41;border-radius:8px;font:inherit;font-weight:700;cursor:pointer}
    #ch-err{color:#ff5470;min-height:1.2em;margin-top:6px;font-size:.85rem}
    .ch-rank-hero{border:2px solid #00ff41;background:rgba(0,255,65,.09);border-radius:12px;padding:12px;margin:10px 0 14px;box-shadow:0 0 20px rgba(0,255,65,.22)}
    .ch-rank-hero .num{font-size:1.7rem;font-weight:800;color:#00ff41;line-height:1.2}
    .ch-rank-hero .sub{font-size:.85rem;color:#d6ffe0;margin-top:4px}
    .ch-tbl{width:100%;border-collapse:collapse;font-size:.85rem;margin-top:8px}
    .ch-tbl th,.ch-tbl td{padding:7px 6px;border-bottom:1px solid #12301b;text-align:start}
    .ch-tbl th{color:#00ff41;font-weight:700}
    .ch-tbl tr.me{background:rgba(0,255,65,.15);outline:2px solid #00ff41;box-shadow:0 0 14px rgba(0,255,65,.3)}
    .ch-tbl tr.me td{color:#fff;font-weight:700}
    .ch-tag{display:inline-block;margin-inline-start:6px;padding:1px 6px;border-radius:999px;background:#00ff41;color:#000;font-size:.72rem;font-weight:800;vertical-align:middle}
    .ch-stages{font-size:.82rem;color:#9fe9b3;margin:8px 0 10px;line-height:1.5}
  `));

  const chip = h('button', { type: 'button' }, '');
  const lbBtn = h('button', { type: 'button' }, T('🏆 المراكز', '🏆 Leaderboard'));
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
    chip.textContent = name ? '👤 ' + name + (locked ? '' : ' ✎') : T('👤 اكتب اسمك للبدء', '👤 Enter name to start');
    chip.classList.toggle('lock', locked);
  };

  const inp = h('input', {
    type: 'text',
    maxlength: '20',
    placeholder: T('مثال: آسر', 'Example: Aser'),
    autocomplete: 'nickname',
    'aria-label': T('اسم اللاعب', 'Player name')
  });
  const err = h('div', { id: 'ch-err' });
  const go = h('button', { type: 'button', class: 'main' }, T('حفظ وبدء التحدي', 'SAVE & START'));

  const nameOv = h('div', { class: 'ch-ov hidden', id: 'ch-name', dir: isAr() ? 'rtl' : 'ltr' },
    h('div', { class: 'ch-box' },
      h('h2', {}, T('🏆 تحدي اللعبة الشاملة', '🏆 CHALLENGE')),
      h('p', {}, T(
        'اكتب اسمك (2–20 حرفاً) قبل بدء المرحلة الأولى لتسجيل وقتك في لوحة المراكز.',
        'Enter your name (2–20 characters) before Stage 1 starts to join the leaderboard.'
      )),
      inp, err, go
    )
  );

  const lbBody = h('div', {});
  const lbOv = h('div', { class: 'ch-ov hidden', id: 'ch-lb', dir: isAr() ? 'rtl' : 'ltr' },
    h('div', { class: 'ch-box' },
      h('h2', {}, T('🏆 ترتيب المراكز', '🏆 LEADERBOARD')),
      lbBody,
      h('button', { type: 'button', class: 'alt', onclick: () => lbOv.classList.add('hidden') }, T('إغلاق', 'CLOSE'))
    )
  );

  const endBody = h('div', {});
  const endOv = h('div', { class: 'ch-ov hidden', id: 'ch-end', dir: isAr() ? 'rtl' : 'ltr' },
    h('div', { class: 'ch-box' },
      h('h2', {}, T('🎉 انتهى التحدي!', '🎉 CHALLENGE COMPLETE!')),
      endBody,
      h('button', { type: 'button', class: 'main', onclick: () => location.reload() }, T('لعب مرة أخرى', 'PLAY AGAIN'))
    )
  );

  document.body.append(nameOv, lbOv, endOv);
  [inp, lbOv, endOv].forEach(e => e.addEventListener('keydown', ev => ev.stopPropagation()));

  function askName(fromStart = false) {
    if (locked) return;
    pendingStart = fromStart;
    err.textContent = '';
    inp.value = name;
    nameOv.classList.remove('hidden');
    setTimeout(() => inp.focus(), 50);
  }

  function submitName() {
    const v = clean(inp.value);
    if (!nameOk(v)) {
      err.textContent = T('الاسم لازم يكون بين 2 و 20 حرفاً.', 'Name must be between 2 and 20 characters.');
      return;
    }
    name = v;
    set('pname', v);
    paintChip();
    nameOv.classList.add('hidden');
    showWelcome(name);
    reportName();
    if (pendingStart) {
      pendingStart = false;
      if (typeof orig.startS1 === 'function') {
        const res = orig.startS1.apply(window);
        if (res !== false) { locked = true; paintChip(); }
      }
    }
  }

  go.onclick = submitName;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitName(); });
  chip.onclick = () => askName(false);

  function reportName() {
    const o = { type: 'name', name, device, os };
    if (window.trackEvent) window.trackEvent(o);
    else (window.__trackQ = window.__trackQ || []).push(o);
  }

  // ---------- Leaderboard ----------
  async function board() {
    const { fs, db } = await dbReady();
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'runs'), fs.orderBy('ms', 'asc'), fs.limit(200)));
    const rows = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(r => !r.archived)
      .sort((a, b) => a.ms - b.ms || tsMs(a) - tsMs(b));
    const seen = new Set(), out = [];
    for (const r of rows) {
      if (!seen.has(r.pid)) { seen.add(r.pid); out.push(r); }
    }
    return out;
  }

  function buildTable(rows, highlightId, pid) {
    const t = h('table', { class: 'ch-tbl' },
      h('thead', {}, h('tr', {},
        h('th', {}, T('المركز', '#')),
        h('th', {}, T('الاسم', 'Player')),
        h('th', {}, T('الوقت', 'Time'))
      ))
    );
    const tb = h('tbody', {});
    rows.forEach((r, i) => {
      const isMe = (highlightId && r.id === highlightId) || (!highlightId && r.pid === pid);
      const rankLabel = i < 3 ? ['🥇', '🥈', '🥉'][i] : '#' + (i + 1);
      const nameCell = h('td', {}, r.name);
      if (isMe) nameCell.append(h('span', { class: 'ch-tag' }, T('أنت', 'YOU')));
      const tr = h('tr', { class: isMe ? 'me' : '', 'data-me': isMe ? '1' : '0' },
        h('td', {}, rankLabel),
        nameCell,
        h('td', {}, fmtMs(r.ms))
      );
      tb.append(tr);
    });
    t.append(tb);
    return rows.length ? t : h('p', {}, T('لا توجد مراكز مسجلة بعد.', 'No ranked runs yet.'));
  }

  lbBtn.onclick = async () => {
    lbBody.replaceChildren(h('p', {}, T('جاري التحميل…', 'Loading…')));
    lbOv.classList.remove('hidden');
    try {
      const rows = await board(), pid = await pidP;
      const tbl = buildTable(rows, null, pid);
      lbBody.replaceChildren(tbl);
      const meRow = tbl.querySelector('tr[data-me="1"]');
      if (meRow) meRow.scrollIntoView({ block: 'center' });
    } catch (e) {
      lbBody.replaceChildren(h('p', {}, T('تعذر تحميل المراكز.', 'Could not load leaderboard.')));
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
    if (!nameOk(name)) { askName(true); return false; }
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
      if (k === 4) {
        run.done = true;
        const ret = orig.showSuccess ? orig.showSuccess.apply(this, arguments) : undefined;
        setTimeout(finishRun, 850);
        return ret;
      }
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
        archived: false,
        ts: fs.serverTimestamp()
      });
    } catch (e) {}
  }

  async function finishRun() {
    const stages = run.st.map(x => ({ s: x.s, e: x.e, t: x.t }));
    const ms = stages.reduce((a, x) => a + x.t, 0);
    const lines = stages.map((x, n) => `${T('م', 'S')}${n + 1}: ${(x.t / 1000).toFixed(2)}s`).join(' · ');

    endBody.replaceChildren(h('p', {}, T('جاري حفظ نتيجتك وجلب المراكز…', 'Saving your time & loading ranks…')));
    endOv.classList.remove('hidden');

    let docId = null;
    try {
      const { fs, db } = await dbReady(), pid = await pidP;
      const ref = await fs.addDoc(fs.collection(db, 'runs'), {
        pid, name, device, os, ms, stages,
        startAt: run.startAt, endAt: stages[3].e,
        archived: false,
        ts: fs.serverTimestamp()
      });
      docId = ref.id;

      const rows = await board();
      const myIdx = rows.findIndex(r => r.id === docId);
      const bestIdx = rows.findIndex(r => r.pid === pid);
      const rankNum = myIdx >= 0 ? myIdx + 1 : (bestIdx >= 0 ? bestIdx + 1 : null);

      const hero = h('div', { class: 'ch-rank-hero' },
        h('div', { class: 'num' }, rankNum ? `${T('مركزك', 'Your Rank')}: #${rankNum} / ${rows.length}` : T('تم حفظ النتيجة', 'Saved')),
        h('div', { class: 'sub' }, `${T('الوقت الإجمالي', 'Total Time')}: ${fmtMs(ms)}`),
        bestIdx >= 0 && rows[bestIdx].ms < ms
          ? h('div', { class: 'sub' }, `${T('أفضل وقت لك في الترتيب', 'Your Best Rank')}: #${bestIdx + 1} (${fmtMs(rows[bestIdx].ms)})`)
          : ''
      );

      const tbl = buildTable(rows, docId, pid);
      endBody.replaceChildren(hero, h('div', { class: 'ch-stages' }, lines), tbl);
      const meRow = tbl.querySelector('tr[data-me="1"]');
      if (meRow) meRow.scrollIntoView({ block: 'center' });
    } catch (e) {
      endBody.replaceChildren(
        h('div', { class: 'ch-rank-hero' },
          h('div', { class: 'num' }, fmtMs(ms)),
          h('div', { class: 'sub' }, T('تعذر جلب المراكز حالياً، تحقق من قواعد Firestore.', 'Could not load leaderboard.'))
        ),
        h('div', { class: 'ch-stages' }, lines)
      );
    }
  }

  paintChip();
  if (!nameOk(name)) askName(false);
  else { showWelcome(name); reportName(); }
})();
