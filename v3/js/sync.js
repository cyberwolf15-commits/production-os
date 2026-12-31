    function updateSyncUI() {
      const badge = document.getElementById('desktopSyncBadge');
      const dot = document.getElementById('mobileSyncDot');
      const map = {
        connecting: { text: 'Подключение…', color: 'var(--warning)' },
        saving:     { text: 'Сохранение…',  color: 'var(--warning)' },
        synced:     { text: 'Синхронизировано', color: 'var(--success)' },
        error:      { text: 'Ошибка облака', color: 'var(--danger)' }
      };
      const st = map[cloud.status] || map.synced;
      if (badge) badge.innerHTML = `<span class="sync-dot" style="background:${st.color};"></span><span>${st.text}</span>`;
      if (dot) { dot.textContent = '●'; dot.style.color = st.color; dot.title = st.text; }
    }

    // ===== v3: раздельное хранилище =====
    // Каждый раздел базы (проекты, задачи, финансы…) — отдельный документ production_os/v3_<раздел>.
    // Сохраняется только изменённый раздел, в транзакции. Если другое устройство успело изменить
    // тот же раздел, изменения объединяются по элементам (id), а не затираются.
    // main_state (v1/v2 и Telegram-бот) — зеркало: v3 его только дописывает копией своих данных
    // и забирает из него то, что добавил бот (инбокс, задачи, звонки).
    const V3 = {
      col: 'production_os', prefix: 'v3_', meta: 'v3_meta',
      base: {}, rev: {}, lastWrite: {}, unsubs: [], ready: false, saving: false, again: false,
      botKeys: ['inbox', 'tasks', 'calls'], mirrorTimer: null, renderTimer: null
    };
    const V3_MIRROR_KEY = 'pos3_mirror_ids';

    function v3Doc(id) { return fbDb.collection(V3.col).doc(id); }
    function v3Keys() { return Object.keys(data).filter(k => !k.startsWith('_')); }
    function v3Json(v) { return JSON.stringify(v === undefined ? null : v); }
    function v3Clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

    // Слияние: base — последняя версия из облака, которую видело это устройство
    function v3ItemKey(x) { return x && typeof x === 'object' && x.id != null ? 'id:' + x.id : 'j:' + JSON.stringify(x); }
    function v3MergeArr(base, local, remote) {
      base = Array.isArray(base) ? base : []; local = Array.isArray(local) ? local : []; remote = Array.isArray(remote) ? remote : [];
      const B = new Map(base.map(x => [v3ItemKey(x), JSON.stringify(x)]));
      const R = new Map(remote.map(x => [v3ItemKey(x), x]));
      const L = new Set(local.map(v3ItemKey));
      const out = [];
      local.forEach(x => {
        const k = v3ItemKey(x), mine = JSON.stringify(x);
        if (B.has(k)) {
          const changedHere = B.get(k) !== mine;
          if (!R.has(k)) { if (changedHere) out.push(x); return; }           // удалено там: оставляем, только если правили здесь
          out.push(changedHere ? x : R.get(k));                                // правили здесь — моя версия, иначе — их
        } else out.push(x);                                                    // добавлено здесь
      });
      const fresh = remote.filter(x => { const k = v3ItemKey(x); return !B.has(k) && !L.has(k); }); // добавлено там
      return [...fresh, ...out];
    }
    function v3MergeObj(base, local, remote) {
      base = base || {}; local = local || {}; remote = remote || {};
      const out = { ...remote };
      new Set([...Object.keys(local), ...Object.keys(base)]).forEach(f => {
        if (JSON.stringify(local[f]) !== JSON.stringify(base[f])) { if (f in local) out[f] = local[f]; else delete out[f]; }
      });
      return out;
    }
    function v3Merge(key, baseJson, local, remote) {
      const base = baseJson ? JSON.parse(baseJson) : undefined;
      if (Array.isArray(local) || Array.isArray(remote)) return v3MergeArr(base, local, remote);
      if (local && typeof local === 'object' && remote && typeof remote === 'object') return v3MergeObj(base, local, remote);
      return JSON.stringify(local) !== baseJson ? local : remote;                // простое значение: правили здесь — моё
    }

    function v3Dirty() { return v3Keys().filter(k => v3Json(data[k]) !== V3.base[k]); }

    function saveData() {
      try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
      if (!cloud.user || cloud.isRemoteApply || !V3.ready) return;
      cloud.status = 'saving';
      updateSyncUI();
      clearTimeout(cloud.saveTimer);
      cloud.saveTimer = setTimeout(v3Flush, 400);
    }

    async function v3Flush() {
      if (V3.saving) { V3.again = true; return; }
      V3.saving = true;
      let merged = false;
      try {
        for (const key of v3Dirty()) {
          const writeId = uid('w');
          V3.lastWrite[key] = writeId;
          const local = v3Clone(data[key]);
          const res = await fbDb.runTransaction(async (tx) => {
            const ref = v3Doc(V3.prefix + key);
            const snap = await tx.get(ref);
            const remote = snap.exists ? snap.data() : null;
            let val = local, didMerge = false;
            if (remote && remote.rev !== V3.rev[key]) { val = v3Merge(key, V3.base[key], local, remote.v); didMerge = true; }
            const rev = (remote ? remote.rev || 0 : 0) + 1;
            tx.set(ref, { v: val === undefined ? null : val, rev, w: writeId, t: Date.now() });
            return { val, rev, didMerge };
          });
          V3.rev[key] = res.rev;
          V3.base[key] = v3Json(res.val);
          if (res.didMerge) {
            // пока шла запись, здесь могли успеть что-то поменять — не теряем это
            if (v3Json(data[key]) === v3Json(local)) data[key] = res.val;
            else data[key] = v3Merge(key, v3Json(local), data[key], res.val);
            merged = true;
          }
        }
        await v3EnsureMeta();
        cloud.status = 'synced';
        updateSyncUI();
        v3ScheduleMirror();
        v3DailyBackup();
      } catch (err) {
        cloud.status = 'error';
        updateSyncUI();
        showErrorBanner('Ошибка сохранения в облако: ' + (err.message || err) + '. Данные сохранены на этом устройстве, повторю автоматически.');
        setTimeout(saveData, 8000);
      } finally {
        V3.saving = false;
        if (merged) { try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data)); } catch (e) {} v3Render(); }
        if (V3.again || v3Dirty().length) { V3.again = false; if (v3Dirty().length) saveData(); }
      }
    }

    async function v3EnsureMeta() {
      const keys = v3Keys();
      if (V3.metaKeys && keys.every(k => V3.metaKeys.includes(k))) return true;
      V3.metaKeys = Array.from(new Set([...(V3.metaKeys || []), ...keys]));
      await v3Doc(V3.meta).set({ keys: V3.metaKeys, version: 3 }, { merge: true });
      keys.forEach(k => { if (!V3.subscribed || !V3.subscribed.has(k)) v3Listen(k); });
      return true;
    }

    function v3Render() { clearTimeout(V3.renderTimer); V3.renderTimer = setTimeout(() => renderAll(), 60); }

    function v3ApplyRemote(key, snap) {
      if (!snap.exists) return;
      const d = snap.data();
      if (snap.metadata && snap.metadata.hasPendingWrites) return;
      if (d.w && d.w === V3.lastWrite[key]) { V3.rev[key] = Math.max(V3.rev[key] || 0, d.rev || 0); return; }
      if ((d.rev || 0) <= (V3.rev[key] || 0)) return;
      const remote = d.v;
      const dirty = v3Json(data[key]) !== V3.base[key];
      cloud.isRemoteApply = true;
      data[key] = dirty ? v3Merge(key, V3.base[key], data[key], remote) : remote;
      cloud.isRemoteApply = false;
      V3.base[key] = v3Json(remote);
      V3.rev[key] = d.rev || 0;
      try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
      if (dirty) saveData();
      v3Render();
    }

    function v3Listen(key) {
      V3.subscribed = V3.subscribed || new Set();
      if (V3.subscribed.has(key)) return;
      V3.subscribed.add(key);
      V3.unsubs.push(v3Doc(V3.prefix + key).onSnapshot(s => v3ApplyRemote(key, s), () => {}));
    }

    // Первый запуск v3: переносим данные из main_state (он сам не меняется)
    async function v3Migrate(source) {
      const keys = v3Keys();
      const batch = fbDb.batch();
      keys.forEach(k => batch.set(v3Doc(V3.prefix + k), { v: data[k] === undefined ? null : v3Clone(data[k]), rev: 1, w: 'migrate', t: Date.now() }));
      batch.set(v3Doc(V3.meta), { keys, version: 3, migratedAt: Date.now(), migratedFrom: source });
      await batch.commit();
      keys.forEach(k => { V3.base[k] = v3Json(data[k]); V3.rev[k] = 1; });
      V3.metaKeys = keys;
      v3RememberMirror();
    }

    async function startCloudListener() {
      V3.unsubs.forEach(u => { try { u(); } catch (e) {} }); V3.unsubs = []; V3.subscribed = new Set(); V3.ready = false;
      cloud.status = 'connecting';
      updateSyncUI();
      try {
        const meta = await v3Doc(V3.meta).get();
        if (!meta.exists) {
          const old = await v3Doc('main_state').get();
          let src = 'empty';
          if (old.exists) { data = normalizeData(old.data()); src = 'main_state'; }
          else { try { const c = localStorage.getItem(LOCAL_CACHE_KEY); if (c) { data = normalizeData(JSON.parse(c)); delete data.__v3Pending; src = 'local'; } } catch (e) {} }
          await v3Migrate(src);
          showToast(src === 'main_state' ? 'Данные перенесены в новое хранилище v3' : 'Новое хранилище v3 создано');
        } else {
          V3.metaKeys = meta.data().keys || [];
          const snaps = await Promise.all(V3.metaKeys.map(k => v3Doc(V3.prefix + k).get()));
          const raw = {};
          snaps.forEach((s, i) => { if (s.exists) { const k = V3.metaKeys[i]; raw[k] = s.data().v; V3.rev[k] = s.data().rev || 0; } });
          cloud.isRemoteApply = true;
          const local = (() => { try { return JSON.parse(localStorage.getItem(LOCAL_CACHE_KEY) || 'null'); } catch (e) { return null; } })();
          data = normalizeData(raw);
          v3Keys().forEach(k => { V3.base[k] = k in raw ? v3Json(raw[k]) : undefined; });
          // офлайн-правки с прошлого раза, которые не успели уйти в облако
          if (local && local.__v3Pending) Object.keys(local.__v3Pending).forEach(k => { if (k in data) data[k] = v3Merge(k, local.__v3Pending[k], local[k], data[k]); });
          cloud.isRemoteApply = false;
        }
        V3.ready = true;
        v3Keys().forEach(v3Listen);
        cloud.status = 'synced';
        updateSyncUI();
        renderAll();
        if (v3Dirty().length) saveData();
        v3WatchBot();
      } catch (err) {
        cloud.status = 'error';
        updateSyncUI();
        showErrorBanner('Нет доступа к базе Firestore: ' + (err.message || err));
      }

      if (cloud.trackerUnsub) cloud.trackerUnsub();
      cloud.trackerUnsub = fbDb.collection('production_os').doc('pc_tracker').onSnapshot((snap) => {
        if (snap.exists) {
          pcTracker = snap.data();
          if (typeof trackerWatchdog === 'function') setTimeout(trackerWatchdog, 0);
          if (ui.tab === 'today') renderAll();
        }
      }, () => {});
    }

    // Офлайн: помним, от какой версии облака ушли несохранённые правки
    window.addEventListener('beforeunload', () => {
      try {
        if (!V3.ready) return;
        const dirty = v3Dirty();
        const pending = {}; dirty.forEach(k => { pending[k] = V3.base[k]; });
        localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify({ ...data, __v3Pending: dirty.length ? pending : undefined }));
      } catch (e) {}
    });
    window.addEventListener('online', () => { if (v3Dirty().length) saveData(); });

    // ---------- Зеркало main_state: бот и старые версии ----------
    function v3RememberMirror(src) {
      const ids = {};
      V3.botKeys.forEach(k => { ids[k] = ((src || data)[k] || []).map(v3ItemKey); });
      try { localStorage.setItem(V3_MIRROR_KEY, JSON.stringify(ids)); } catch (e) {}
    }
    function v3MirrorIds() { try { return JSON.parse(localStorage.getItem(V3_MIRROR_KEY) || '{}'); } catch (e) { return {}; } }

    // Что добавил бот (и чего v3 ещё не видел) — забираем
    function v3ImportFromMain(main) {
      if (!main) return 0;
      const seen = v3MirrorIds();
      let n = 0;
      V3.botKeys.forEach(k => {
        const have = new Set((data[k] || []).map(v3ItemKey));
        const known = new Set(seen[k] || []);
        (main[k] || []).forEach(x => {
          const id = v3ItemKey(x);
          if (!have.has(id) && !known.has(id)) { data[k] = [x, ...(data[k] || [])]; n++; }
        });
      });
      return n;
    }

    function v3WatchBot() {
      V3.unsubs.push(v3Doc('main_state').onSnapshot((snap) => {
        if (!snap.exists || !V3.ready) return;
        const d = snap.data();
        if (d._writeId && d._writeId === V3.mirrorWriteId) return;
        const n = v3ImportFromMain(d);
        if (n) { saveData(); v3Render(); showToast(n === 1 ? 'Новое из Telegram' : `Новое из Telegram: ${n}`); }
      }, () => {}));
    }

    function v3ScheduleMirror() { clearTimeout(V3.mirrorTimer); V3.mirrorTimer = setTimeout(v3Mirror, 3000); }
    async function v3Mirror() {
      try {
        const writeId = 'v3mirror-' + uid('m');
        let imported = 0;
        await fbDb.runTransaction(async (tx) => {
          const ref = v3Doc('main_state');
          const snap = await tx.get(ref);
          imported = v3ImportFromMain(snap.exists ? snap.data() : null);
          const payload = v3Clone(data);
          payload._updatedAt = Date.now(); payload._writeId = writeId; payload._mirrorOf = 'v3';
          tx.set(ref, payload);
        });
        V3.mirrorWriteId = writeId;
        v3RememberMirror();
        if (imported) { saveData(); v3Render(); }
      } catch (e) { /* зеркало — не критично, повторится при следующем сохранении */ }
    }

    // ---------- Бэкапы: раз в день полная копия, храним 14 последних ----------
    async function v3DailyBackup(force = false) {
      const day = todayIso();
      if (!force && localStorage.getItem('pos3_backup_day') === day) return;
      try {
        const payload = JSON.stringify(data);
        if (payload.length > 900000) { showToast('База больше 900 КБ — облачный бэкап пропущен, скачай файл в Настройках'); return; }
        await v3Doc('v3bak_' + day).set({ json: payload, t: Date.now(), size: payload.length });
        localStorage.setItem('pos3_backup_day', day);
        const q = await fbDb.collection(V3.col).where(firebase.firestore.FieldPath.documentId(), '>=', 'v3bak_').where(firebase.firestore.FieldPath.documentId(), '<', 'v3bak`').get();
        const ids = q.docs.map(d => d.id).sort();
        for (const id of ids.slice(0, Math.max(0, ids.length - 14))) await v3Doc(id).delete();
        if (force) showToast('Бэкап сохранён в облаке');
      } catch (e) { if (force) showToast('Не удалось сохранить бэкап: ' + (e.message || e)); }
    }
    async function v3ListBackups() {
      const q = await fbDb.collection(V3.col).where(firebase.firestore.FieldPath.documentId(), '>=', 'v3bak_').where(firebase.firestore.FieldPath.documentId(), '<', 'v3bak`').get();
      return q.docs.map(d => ({ id: d.id, day: d.id.slice(6), size: d.data().size || 0 })).sort((a, b) => b.day.localeCompare(a.day));
    }
    async function v3RestoreBackup(id) {
      const snap = await v3Doc(id).get(); if (!snap.exists) return;
      if (!(await askConfirm(`Восстановить базу на ${id.slice(6)}? Текущее состояние сначала сохранится отдельным бэкапом.`, 'Восстановить'))) return;
      await v3Doc('v3bak_before-restore').set({ json: JSON.stringify(data), t: Date.now(), size: JSON.stringify(data).length });
      data = normalizeData(JSON.parse(snap.data().json));
      saveData(); closeModal(); renderAll(); showToast('База восстановлена');
    }
    function v3DownloadBackup() {
      const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `production-os-backup-${todayIso()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
    }
    async function openBackupsModal() {
      openModal(`<div class="space-y-3"><div class="flex items-center justify-between"><h3 class="text-base font-bold">Бэкапы</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div><div id="bk-list" class="text-xs" style="color:var(--muted);">Загрузка…</div></div>`);
      try {
        const list = await v3ListBackups();
        const el = document.getElementById('bk-list'); if (!el) return;
        el.innerHTML = `
          <p class="mb-2">Production OS сам сохраняет полную копию базы раз в день и хранит 14 последних.</p>
          <div class="space-y-1.5">${list.map(b => `<div class="panel p-2.5 flex items-center justify-between gap-2"><span class="font-mono-num" style="color:var(--text);">${b.day}</span><span>${Math.round(b.size / 1024)} КБ</span><button onclick="v3RestoreBackup('${b.id}')" class="btn-secondary px-2.5 py-1 text-[11px]">Восстановить</button></div>`).join('') || 'Бэкапов пока нет'}</div>
          <div class="grid grid-cols-2 gap-2 mt-3"><button onclick="v3DailyBackup(true)" class="btn-secondary py-2 text-xs">Сделать сейчас</button><button onclick="v3DownloadBackup()" class="btn-primary py-2 text-xs">Скачать файл</button></div>`;
      } catch (e) { const el = document.getElementById('bk-list'); if (el) el.textContent = 'Ошибка: ' + (e.message || e); }
    }

    function showAuthError(msg) {
      const el = document.getElementById('authStatusMsg');
      if (el) { el.textContent = msg; el.classList.remove('hidden'); }
    }

    async function signInWithGoogle() {
      const btn = document.getElementById('googleSignInBtn');
      const errEl = document.getElementById('authStatusMsg');
      if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
      if (btn) { btn.disabled = true; btn.innerHTML = '<span>Открытие Google…</span>'; }

      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });

      try {
        await fbAuth.signInWithPopup(provider);
      } catch (err) {
        if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
          try {
            await fbAuth.signInWithRedirect(provider);
            return;
          } catch (redirErr) {
            showAuthError('Ошибка: ' + (redirErr.message || redirErr.code || redirErr));
          }
        } else {
          showAuthError('Ошибка: ' + (err.message || err.code || err));
        }
        if (btn) { btn.disabled = false; btn.innerHTML = '<span>Войти через Google</span>'; }
      }
    }

    async function signOutApp() {
      V3.unsubs.forEach(u => { try { u(); } catch (e) {} }); V3.unsubs = [];
      if (cloud.trackerUnsub) { cloud.trackerUnsub(); cloud.trackerUnsub = null; }
      cloud.user = null;
      sessionStorage.removeItem('pos_gcal_token');
      cloud.gcalToken = '';
      await fbAuth.signOut();
      location.reload();
    }

    let authFallbackTimer = null;

    function initFirebaseAuth() {
      authFallbackTimer = setTimeout(() => {
        const loadEl = document.getElementById('authLoadingState');
        const btn = document.getElementById('googleSignInBtn');
        if (loadEl && !loadEl.classList.contains('hidden')) {
          loadEl.classList.add('hidden');
          if (btn) { btn.classList.remove('hidden'); btn.classList.add('flex'); btn.disabled = false; }
        }
      }, 3000);

      fbAuth.getRedirectResult().catch((err) => {
        if (err && err.message) showAuthError(err.message);
      });

      fbAuth.onAuthStateChanged((user) => {
        clearTimeout(authFallbackTimer);
        const gate = document.getElementById('authGate');
        const shell = document.getElementById('appShell');
        const loadEl = document.getElementById('authLoadingState');
        const btn = document.getElementById('googleSignInBtn');

        if (loadEl) loadEl.classList.add('hidden');

        if (user) {
          if ((user.email || '').toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
            fbAuth.signOut();
            showAuthError(`Доступ запрещён для ${user.email}. Войдите как ${OWNER_EMAIL}.`);
            if (btn) { btn.classList.remove('hidden'); btn.classList.add('flex'); btn.disabled = false; }
            return;
          }
          cloud.user = user;
          if (gate) gate.classList.add('hidden');
          if (shell) { shell.classList.remove('hidden'); shell.classList.add('flex'); }
          startCloudListener();
          renderAll();
        } else {
          cloud.user = null;
          if (gate) gate.classList.remove('hidden');
          if (shell) { shell.classList.add('hidden'); shell.classList.remove('flex'); }
          if (btn) { btn.classList.remove('hidden'); btn.classList.add('flex'); btn.disabled = false; }
        }
      });
    }

    async function connectGoogleCalendar() {
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.events');
      provider.setCustomParameters({ login_hint: OWNER_EMAIL });
      try {
        const res = await fbAuth.signInWithPopup(provider);
        const token = res && res.credential ? res.credential.accessToken : '';
        if (!token) { showToast('Не удалось получить токен Google Календаря'); return; }
        cloud.gcalToken = token;
        sessionStorage.setItem('pos_gcal_token', token);
        await syncGoogleCalendarEvents();
      } catch (err) {
        showToast('Ошибка подключения Google Календаря: ' + (err.message || err));
      }
    }

    async function syncGoogleCalendarEvents() {
      if (!cloud.gcalToken) { await connectGoogleCalendar(); return; }
      try {
        const timeMin = new Date(ui.calYear, ui.calMonth - 1, 1).toISOString();
        const timeMax = new Date(ui.calYear, ui.calMonth + 2, 0).toISOString();
        const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=150`;
        const resp = await fetch(url, { headers: { Authorization: 'Bearer ' + cloud.gcalToken } });

        if (resp.status === 401) {
          cloud.gcalToken = '';
          sessionStorage.removeItem('pos_gcal_token');
          await connectGoogleCalendar();
          return;
        }
        if (resp.status === 403) { openGcalEnableModal(); return; }
        const json = await resp.json();
        const items = Array.isArray(json.items) ? json.items : [];
        const localOnly = (data.events || []).filter(e => !e.gcalId);
        const imported = items.map(it => {
          const rawStart = (it.start && (it.start.dateTime || it.start.date)) || todayIso();
          const date = rawStart.slice(0, 10);
          const time = rawStart.length > 10 ? rawStart.slice(11, 16) : 'Весь день';
          return { id: 'gcal-' + it.id, gcalId: it.id, title: it.summary || '(Без названия)', type: 'Google Календарь', date, time };
        });
        data.events = [...localOnly, ...imported];
        saveData(); renderAll(); showToast(`Синхронизировано событий из Google: ${imported.length}`);
      } catch (err) {
        showToast('Ошибка синхронизации: ' + (err.message || err));
      }
    }

    function openGcalEnableModal() {
      const enableUrl = 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=production-os-ed70a';
      openModal(`
        <div class="space-y-4 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Включите Google Calendar API</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <p style="color:var(--muted);">В вашем проекте Firebase (<strong>production-os-ed70a</strong>) нажмите кнопку <strong>Enable</strong> для Google Calendar API.</p>
          <a href="${enableUrl}" target="_blank" rel="noopener" class="btn-primary block text-center w-full py-2.5 text-xs no-underline">Открыть Google Calendar API → Enable</a>
          <button onclick="closeModal(); syncGoogleCalendarEvents();" class="btn-secondary w-full py-2.5 text-xs">Я включил — повторить синхронизацию</button>
        </div>
      `);
    }

    async function pushEventToGoogleCalendar(ev) {
      if (!cloud.gcalToken) return;
      try {
        const startDt = ev.time && ev.time !== 'Весь день' ? `${ev.date}T${ev.time}:00` : null;
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const body = startDt
          ? { summary: ev.title, start: { dateTime: startDt, timeZone: tz }, end: { dateTime: `${ev.date}T${pad2((Number(ev.time.slice(0,2)) + 1) % 24)}:${ev.time.slice(3,5)}:00`, timeZone: tz } }
          : { summary: ev.title, start: { date: ev.date }, end: { date: ev.date } };
        const resp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + cloud.gcalToken, 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (resp.ok) { const created = await resp.json(); ev.gcalId = created.id; saveData(); }
      } catch (e) {}
    }

