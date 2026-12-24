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

    function saveData() {
      try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
      if (!cloud.user || cloud.isRemoteApply) return;
      cloud.status = 'saving';
      updateSyncUI();
      clearTimeout(cloud.saveTimer);
      cloud.saveTimer = setTimeout(async () => {
        try {
          const writeId = uid('w');
          cloud.lastWriteId = writeId;
          const payload = JSON.parse(JSON.stringify(data));
          payload._updatedAt = Date.now();
          payload._writeId = writeId;
          await fbDb.collection('production_os').doc('main_state').set(payload);
          cloud.status = 'synced';
          updateSyncUI();
        } catch (err) {
          cloud.status = 'error';
          updateSyncUI();
          showErrorBanner('Ошибка сохранения в Firebase: ' + (err.message || err));
        }
      }, 500);
    }

    function startCloudListener() {
      if (cloud.unsub) cloud.unsub();
      cloud.status = 'connecting';
      updateSyncUI();

      const docRef = fbDb.collection('production_os').doc('main_state');
      cloud.unsub = docRef.onSnapshot((snap) => {
        if (snap.metadata && snap.metadata.hasPendingWrites) return;
        if (snap.exists) {
          const remote = snap.data();
          if (remote && remote._writeId && remote._writeId === cloud.lastWriteId) {
            cloud.status = 'synced';
            updateSyncUI();
            return;
          }
          cloud.isRemoteApply = true;
          data = normalizeData(remote);
          try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
          cloud.isRemoteApply = false;
        } else {
          try {
            const cached = localStorage.getItem(LOCAL_CACHE_KEY);
            if (cached) {
              data = normalizeData(JSON.parse(cached));
              docRef.set({ ...JSON.parse(JSON.stringify(data)), _updatedAt: Date.now() });
            }
          } catch (e) {}
        }
        cloud.status = 'synced';
        updateSyncUI();
        renderAll();
      }, (err) => {
        cloud.status = 'error';
        updateSyncUI();
        showErrorBanner('Нет доступа к базе Firestore: ' + (err.message || err));
      });

      if (cloud.trackerUnsub) cloud.trackerUnsub();
      cloud.trackerUnsub = fbDb.collection('production_os').doc('pc_tracker').onSnapshot((snap) => {
        if (snap.exists) {
          pcTracker = snap.data();
          if (typeof trackerWatchdog === 'function') setTimeout(trackerWatchdog, 0);
          if (ui.tab === 'today') renderAll();
        }
      }, () => {});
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
      if (cloud.unsub) { cloud.unsub(); cloud.unsub = null; }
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

