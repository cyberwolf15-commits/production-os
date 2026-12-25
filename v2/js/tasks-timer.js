    function toggleTask(id) { const t = data.tasks.find(x => x.id === id); if (t) t.done = !t.done; saveData(); renderAll(); }
    function moveTask(i, d) {
      const target = i + d;
      if (target < 0 || target >= data.tasks.length) return;
      [data.tasks[i], data.tasks[target]] = [data.tasks[target], data.tasks[i]];
      saveData(); renderAll();
    }
    function deleteTask(id) { data.tasks = data.tasks.filter(x => x.id !== id); saveData(); renderAll(); }
    function startEditTask(id) { ui.editingTaskId = id; renderAll(); }
    function saveEditTask(id) {
      const inp = document.getElementById(`edit-t-${id}`);
      if (inp && inp.value.trim()) { const t = data.tasks.find(x => x.id === id); if (t) t.title = inp.value.trim(); }
      ui.editingTaskId = null; saveData(); renderAll();
    }
    function startEditDiary(date) { ui.editingDiaryDate = date; renderAll(); }
    function cancelEditDiary() { ui.editingDiaryDate = null; renderAll(); }
    function saveEditDiary(date) {
      const entry = data.diary.find(x => x.date === date);
      if (!entry) return;
      const eff = document.getElementById(`diary-eff-${date}`);
      const earned = document.getElementById(`diary-earned-${date}`);
      const weed = document.getElementById(`diary-weed-${date}`);
      const comment = document.getElementById(`diary-comment-${date}`);
      if (eff) entry.efficiency = Math.max(0, Math.min(100, Number(eff.value) || 0));
      if (earned) entry.earned = parseNum(earned.value) || 0;
      if (weed) entry.weed = !!weed.checked;
      if (comment) entry.comment = comment.value;
      ui.editingDiaryDate = null;
      saveData(); renderAll();
      showToast(`✓ Запись за ${fmtShort(date)} обновлена`);
    }
    function deleteDiaryEntry(date) {
      data.diary = (data.diary || []).filter(x => x.date !== date);
      ui.editingDiaryDate = null;
      saveData(); renderAll();
      showToast('Запись удалена из Дневника');
    }

    function addNewTask(custom = null) {
      const inp = document.getElementById('new-task-input');
      const title = (custom !== null ? custom : (inp ? inp.value : ui.newTaskDraft)).trim();
      if (!title) return;
      if (data.tasks.length >= 3) { showToast('Лимит — 3 главные задачи на день'); return; }
      data.tasks.push({ id: uid('t'), title, done: false });
      ui.newTaskDraft = ''; saveData(); renderAll();
    }

    function formatTimer(sec) { return `${pad2(Math.floor(sec/60))}:${pad2(sec%60)}`; }

    function getRemainingHourSeconds() {
      const now = new Date();
      const left = (60 - now.getMinutes()) * 60 - now.getSeconds();
      return Math.max(60, left);
    }

    function getCurrentHourSlotLabel() {
      const now = new Date();
      const h = now.getHours();
      return `${pad2(h)}:00–${pad2((h + 1) % 24)}:00`;
    }

    async function setTrackerTrackingState(active, label = 'Блок', mode = '50', focusKind = 'auto', durationSec = 0) {
      if (!cloud.user) return;
      try {
        const docRef = fbDb.collection('production_os').doc('pc_tracker');
        if (active) {
          const sessionId = `${todayIso()}_${Date.now()}_${mode}m`;
          await docRef.set({
            // v2: время окончания блока — по нему бот и приложение сами останавливают трекер
            sessionEndsAt: Date.now() + (Number(durationSec) || 3600) * 1000,
            date: todayIso(),
            trackingActive: true,
            sessionId,
            sessionLabel: label,
            sessionMode: String(mode),
            sessionKind: focusKind,
            sessionStartedAt: Date.now(),
            videoKeywords: data.videoKeywords || DEFAULT_VIDEO_KEYWORDS,
            devKeywords: data.devKeywords || DEFAULT_DEV_KEYWORDS
          }, { merge: true });
        } else {
          await docRef.set({
            trackingActive: false,
            activeSession: null,
            sessionEndsAt: null
          }, { merge: true });
        }
      } catch (e) {}
    }

    async function syncTrackerKeywordsToCloud() {
      if (!cloud.user) return;
      try {
        await fbDb.collection('production_os').doc('pc_tracker').set({
          videoKeywords: data.videoKeywords || DEFAULT_VIDEO_KEYWORDS,
          devKeywords: data.devKeywords || DEFAULT_DEV_KEYWORDS
        }, { merge: true });
      } catch (e) {}
    }

    function addTrackerKeyword(kind) {
      const inp = document.getElementById(`kw-inp-${kind}`);
      const val = (inp ? inp.value : '').trim().toLowerCase();
      if (!val) return;
      const key = kind === 'video' ? 'videoKeywords' : 'devKeywords';
      if (!Array.isArray(data[key])) data[key] = kind === 'video' ? [...DEFAULT_VIDEO_KEYWORDS] : [...DEFAULT_DEV_KEYWORDS];
      if (data[key].includes(val)) { showToast('Уже в списке'); return; }
      data[key].push(val);
      if (inp) inp.value = '';
      saveData();
      syncTrackerKeywordsToCloud();
      renderAll();
      showToast(`Добавлено: ${val}`);
    }

    function removeTrackerKeyword(kind, idx) {
      const key = kind === 'video' ? 'videoKeywords' : 'devKeywords';
      if (!Array.isArray(data[key])) return;
      data[key].splice(idx, 1);
      saveData();
      syncTrackerKeywordsToCloud();
      renderAll();
    }

    // v2: таймер считает по времени окончания, а не по тикам — не сбивается, когда вкладка спит,
    // и восстанавливается после перезагрузки страницы
    const TIMER_KEY = 'pos_timer_v2';
    function persistTimer() {
      try {
        if (ui.timerRunning && ui.timerEndsAt) localStorage.setItem(TIMER_KEY, JSON.stringify({ mode: ui.timerMode, total: ui.timerTotal, endsAt: ui.timerEndsAt, hourLabel: ui.timerHourLabel || '', projectId: ui.timerProjectId || '', taskId: ui.timerTaskId || '' }));
        else localStorage.removeItem(TIMER_KEY);
      } catch (e) {}
    }
    function timerTick() {
      if (!ui.timerRunning || !ui.timerEndsAt) return;
      ui.timerLeft = Math.max(0, Math.round((ui.timerEndsAt - Date.now()) / 1000));
      const el = document.getElementById('timerDisplay');
      if (el) el.textContent = formatTimer(ui.timerLeft);
      if (ui.timerLeft <= 0) completeTimer();
    }
    function completeTimer() {
      clearInterval(ui.timerInterval); ui.timerRunning = false; ui.timerEndsAt = 0; persistTimer();
      setTrackerTrackingState(false);
      const mins = Math.max(1, Math.round(ui.timerTotal / 60));
      const proj = data.projects.find(p => p.id === ui.timerProjectId);
      if (proj) proj.trackedMinutes = (Number(proj.trackedMinutes) || 0) + mins;
      if (typeof dcCreditTask === 'function') dcCreditTask(ui.timerProjectId, ui.timerTaskId, mins);
      data.workSessions.unshift({ id: uid('ws'), date: todayIso(), minutes: mins, projectName: proj ? proj.name : 'Без проекта' });
      ui.timerTaskId = '';
      ui.timerLeft = ui.timerTotal; saveData(); renderAll(); showToast(`Сессия ${mins} мин сохранена`);
    }
    function resumeTimerIfNeeded() {
      let st = null;
      try { st = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null'); } catch (e) {}
      if (!st || !st.endsAt || ui.timerRunning) return;
      Object.assign(ui, { timerMode: st.mode, timerTotal: st.total, timerHourLabel: st.hourLabel, timerProjectId: st.projectId, timerTaskId: st.taskId || '', timerEndsAt: st.endsAt });
      if (st.endsAt <= Date.now()) {
        // блок закончился, пока приложение было закрыто — засчитываем и останавливаем трекер
        ui.timerRunning = true; completeTimer();
        return;
      }
      ui.timerRunning = true;
      ui.timerLeft = Math.round((st.endsAt - Date.now()) / 1000);
      clearInterval(ui.timerInterval);
      ui.timerInterval = setInterval(timerTick, 1000);
      renderAll();
    }
    setTimeout(resumeTimerIfNeeded, 2500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) timerTick(); });

    // Сторож: если блок давно должен был закончиться, а трекер всё ещё считает — останавливаем
    function trackerWatchdog() {
      if (!pcTracker || !pcTracker.trackingActive || ui.timerRunning) return;
      const ends = Number(pcTracker.sessionEndsAt) || 0;
      const started = Number(pcTracker.sessionStartedAt) || 0;
      const overdue = ends ? Date.now() > ends + 60 * 1000 : (started && Date.now() - started > 2 * 3600 * 1000);
      if (overdue) setTrackerTrackingState(false);
    }

    function detectFocusKind() {
      if (ui.timerProjectId) {
        const proj = (data.projects || []).find(p => p.id === ui.timerProjectId);
        if (proj) return isDevProject(proj) ? 'dev' : 'video';
      }
      const hourKey = `${pad2(new Date().getHours())}:00`;
      const tbText = String((data.timeblocks || {})[hourKey] || '').toLowerCase();
      if (!tbText) return 'auto';
      if (/(reel|рил|монтаж|видео|свадьб|клип|цвет|звук|premiere|after|davinci)/.test(tbText)) return 'video';
      if (/(dev|код|сайт|app|бот|скрипт|github|unity|ai|разработ)/.test(tbText)) return 'dev';
      return 'auto';
    }

    function startMicroSprint() {
      clearInterval(ui.timerInterval); ui.timerEndsAt = 0; ui.timerMode = '5'; ui.timerTotal = 300; ui.timerLeft = 300; ui.timerRunning = false; ui.timerHourLabel = '';
      toggleTimer(); showToast('⚡ Микро-старт 5 минут запущен');
    }
    function setStandard50() {
      clearInterval(ui.timerInterval); ui.timerEndsAt = 0; persistTimer(); ui.timerMode = '50'; ui.timerTotal = 3000; ui.timerLeft = 3000; ui.timerRunning = false; ui.timerHourLabel = '';
      setTrackerTrackingState(false);
      renderAll();
    }
    function startHourRemainderTimer() {
      clearInterval(ui.timerInterval);
      const sec = getRemainingHourSeconds();
      const slot = getCurrentHourSlotLabel();
      ui.timerMode = 'hour';
      ui.timerTotal = sec;
      ui.timerLeft = sec;
      ui.timerHourLabel = slot;
      ui.timerRunning = false;
      toggleTimer();
      showToast(`🕒 Блок до конца часа (${slot}): ${Math.round(sec / 60)} мин`);
    }
    function toggleTimer() {
      if (ui.timerRunning) {
        clearInterval(ui.timerInterval); ui.timerRunning = false; ui.timerEndsAt = 0; persistTimer();
        setTrackerTrackingState(false);
      } else {
        if (ui.timerMode === '50' && ui.timerLeft === ui.timerTotal) {
          const leftInHour = getRemainingHourSeconds();
          if (leftInHour < 2940) {
            ui.timerMode = 'hour';
            ui.timerTotal = leftInHour;
            ui.timerLeft = leftInHour;
            ui.timerHourLabel = getCurrentHourSlotLabel();
          }
        }
        ui.timerRunning = true;
        const focusKind = detectFocusKind();
        const label = ui.timerMode === '5'
          ? '5 мин старт'
          : (ui.timerMode === 'hour' ? `Час ${ui.timerHourLabel || getCurrentHourSlotLabel()}` : 'Фокус 50 мин');
        ui.timerEndsAt = Date.now() + ui.timerLeft * 1000;
        persistTimer();
        setTrackerTrackingState(true, label, ui.timerMode, focusKind, ui.timerLeft);
        ui.timerInterval = setInterval(timerTick, 1000);
      }
      renderAll();
    }
    function resetTimer() {
      clearInterval(ui.timerInterval); ui.timerRunning = false; ui.timerEndsAt = 0; persistTimer();
      ui.timerLeft = ui.timerMode === 'hour' ? getRemainingHourSeconds() : ui.timerTotal;
      setTrackerTrackingState(false);
      renderAll();
    }
    function finishTimerEarly() {
      const elapsed = Math.max(0, ui.timerTotal - ui.timerLeft);
      if (elapsed < 60) {
        showToast('Прошло меньше минуты — просто нажми «Сброс»');
        return;
      }
      clearInterval(ui.timerInterval);
      ui.timerRunning = false; ui.timerEndsAt = 0; persistTimer();
      setTrackerTrackingState(false);

      const mins = Math.max(1, Math.round(elapsed / 60));
      const proj = data.projects.find(p => p.id === ui.timerProjectId);
      if (proj) proj.trackedMinutes = (Number(proj.trackedMinutes) || 0) + mins;
      if (typeof dcCreditTask === 'function') dcCreditTask(ui.timerProjectId, ui.timerTaskId, mins);
      ui.timerTaskId = '';
      data.workSessions.unshift({
        id: uid('ws'),
        date: todayIso(),
        minutes: mins,
        projectName: proj ? proj.name : 'Без проекта'
      });

      ui.timerLeft = ui.timerMode === 'hour' ? getRemainingHourSeconds() : ui.timerTotal;
      saveData();
      renderAll();
      showToast(`✓ Сессия ${mins} мин завершена досрочно и сохранена`);
    }

    function setTimeblock(h, val) {
      if (!data.timeblocks) data.timeblocks = {};
      if (!val) delete data.timeblocks[h]; else data.timeblocks[h] = val;
      saveData(); renderAll();
    }

    function openTimeblockModal(h) {
      const cur = (data.timeblocks || {})[h] || '';
      const tasks = (data.tasks || []).filter(t => !t.done);
      const projs = (data.projects || []).filter(p => !isProjectDone(p));

      const taskBtns = tasks.map(t => `
        <button type="button" data-title="${esc(t.title)}" onclick="setTimeblock('${h}', this.dataset.title); closeModal();"
          class="panel px-2.5 py-1.5 text-left text-[11px] font-semibold hover:border-[var(--accent)] cursor-pointer truncate">
          ★ ${esc(t.title)}
        </button>
      `).join('');

      const projBtns = projs.map(p => {
        const dev = isDevProject(p);
        return `
          <button type="button" data-title="${esc(p.name)}" onclick="setTimeblock('${h}', this.dataset.title); closeModal();"
            class="panel px-2.5 py-1.5 text-left text-[11px] font-semibold hover:border-[var(--accent)] cursor-pointer truncate">
            ${dev ? '💻' : '🎬'} ${esc(p.name)}
          </button>
        `;
      }).join('');

      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold">Таймблок ${esc(h)}</h3>
            <button onclick="closeModal()" class="btn-icon">✕</button>
          </div>
          <form onsubmit="event.preventDefault(); setTimeblock('${h}', document.getElementById('tb-val').value.trim()); closeModal();" class="space-y-2.5">
            <input id="tb-val" type="text" value="${esc(cur)}" placeholder="Или введи свой текст..." class="input-field w-full px-3 py-2 text-sm" autofocus />
            <div class="flex gap-2">
              <button type="button" onclick="setTimeblock('${h}', ''); closeModal();" class="btn-secondary flex-1 py-2" style="color:var(--danger);">Очистить</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
          ${(taskBtns || projBtns) ? `
            <div class="pt-2 border-t space-y-2" style="border-color:var(--border);">
              ${taskBtns ? `<div class="space-y-1"><div class="text-[10px] font-bold uppercase" style="color:var(--muted);">Задачи на сегодня</div><div class="grid grid-cols-1 gap-1">${taskBtns}</div></div>` : ''}
              ${projBtns ? `<div class="space-y-1"><div class="text-[10px] font-bold uppercase" style="color:var(--muted);">Активные проекты</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-1">${projBtns}</div></div>` : ''}
            </div>
          ` : ''}
        </div>
      `);
    }

    function closeDay(forcedDate = null) {
      const t = forcedDate || data.currentDayDate || todayIso();
      const today = todayIso();
      const eff = calcTasksEff(data.tasks);
      const earned = parseNum(data.todayEarned) || 0;
      const comment = (data.todayComment || '').trim();
      const weed = !!data.todayWeed;

      if (!Array.isArray(data.diary)) data.diary = [];
      const idx = data.diary.findIndex(d => d.date === t);
      const entry = { date: t, efficiency: eff, earned, weed, comment };
      if (idx >= 0) data.diary[idx] = entry;
      else data.diary.unshift(entry);

      if (t < today) {
        data.currentDayDate = today;
        data.timeblocks = {};
        data.firstHourDone = false;
        data.todayEarned = '';
        data.todayWeed = false;
        data.todayComment = '';
        showToast(`✓ День ${fmtShort(t)} закрыт. Начат новый день ${fmtShort(today)}!`);
      } else {
        showToast(`✓ День ${fmtShort(t)} закрыт и сохранён в Дневник (${eff}%)`);
      }

      saveData();
      renderAll();
    }

    function openSessionDetailModal(sessionIndex) {
      if (!pcTracker || !Array.isArray(pcTracker.sessions)) return;
      const fmtDur = (sec) => sec < 60 ? `${sec} сек` : `${Math.round(sec / 60)} мин`;
      const parseAppsMap = (appsNode) => {
        const raw = (appsNode && appsNode.mapValue && appsNode.mapValue.fields)
          ? Object.fromEntries(Object.entries(appsNode.mapValue.fields).map(([k, v]) => [k, Number(v.integerValue || 0)]))
          : (appsNode || {});
        return Object.entries(raw)
          .map(([name, sec]) => [name, Number(sec) || 0])
          .filter(([, sec]) => sec > 0)
          .sort((a, b) => b[1] - a[1]);
      };

      const item = pcTracker.sessions[sessionIndex];
      if (!item) return;
      const f = item && item.mapValue && item.mapValue.fields ? item.mapValue.fields : item;
      const label = f.label?.stringValue ?? f.label ?? 'Блок';
      const workSec = Number(f.workSec?.integerValue ?? f.workSec ?? 0);
      const distractSec = Number(f.distractSec?.integerValue ?? f.distractSec ?? 0);
      const total = Math.max(1, workSec + distractSec);
      const rawPct = Number(f.focusPct?.integerValue ?? f.focusPct ?? Math.round((workSec / total) * 100));
      const maturity = Math.min(1, total / 300);
      const effectivePct = Math.round(rawPct * maturity);
      const startedAt = Number(f.startedAt?.integerValue ?? f.startedAt ?? 0);
      const endedAt = Number(f.endedAt?.integerValue ?? f.endedAt ?? 0);
      const fmtClock = (ms) => {
        if (!ms) return '—';
        const d = new Date(ms);
        return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
      };
      const apps = parseAppsMap(f.apps);

      openModal(`
        <div class="space-y-4 text-xs">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-mono-num text-[10px] uppercase tracking-wider" style="color:var(--muted);">История блока</div>
              <h3 class="text-base font-bold mt-0.5">${esc(label)}</h3>
              <div class="font-mono-num text-[11px] mt-0.5" style="color:var(--muted);">${fmtClock(startedAt)} — ${fmtClock(endedAt)}</div>
            </div>
            <button onclick="closeModal()" class="btn-icon">✕</button>
          </div>

          ${total < 30 ? `<div class="px-3 py-2 rounded-[8px] font-semibold" style="background:var(--warning-soft); color:var(--warning);">Короткий тест (${total} сек) — не считается полноценным блоком.</div>` : ''}

          <div class="grid grid-cols-3 gap-2">
            <div class="panel p-2.5"><div style="color:var(--muted);">Реальный КПД</div><div class="font-mono-num text-base font-bold mt-0.5" style="color:${effStyle(effectivePct).color};">${effectivePct}%</div><div class="text-[10px]" style="color:var(--muted);">чистый фокус ${rawPct}%</div></div>
            <div class="panel p-2.5"><div style="color:var(--muted);">Работа</div><div class="font-mono-num text-base font-bold mt-0.5" style="color:var(--success);">${fmtDur(workSec)}</div></div>
            <div class="panel p-2.5"><div style="color:var(--muted);">Отвлечения</div><div class="font-mono-num text-base font-bold mt-0.5" style="color:var(--warning);">${fmtDur(distractSec)}</div></div>
          </div>

          <div class="space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted);">Все окна в этом блоке</div>
            ${apps.length ? apps.map(([appName, sec]) => {
              const pct = Math.max(4, Math.round((sec / total) * 100));
              return `
                <div class="panel p-2.5 space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="font-semibold truncate pr-2">${esc(appName)}</span>
                    <span class="font-mono-num shrink-0" style="color:var(--muted);">${fmtDur(sec)} (${pct}%)</span>
                  </div>
                  <div class="w-full h-1.5 rounded-full overflow-hidden" style="background:var(--card);">
                    <div class="h-full rounded-full" style="width:${pct}%; background:var(--accent);"></div>
                  </div>
                </div>
              `;
            }).join('') : `<div class="panel p-3 text-center" style="color:var(--muted);">Нет данных по окнам</div>`}
          </div>

          <button onclick="closeModal()" class="btn-secondary w-full py-2">Закрыть</button>
        </div>
      `);
    }

    function openSessionDetailByHour(hourStr) {
      const targetHour = parseInt(String(hourStr).slice(0, 2), 10);
      const rawSessions = (pcTracker && Array.isArray(pcTracker.sessions)) ? pcTracker.sessions : [];
      const plannedTitle = (data.timeblocks || {})[hourStr] || '';

      const fmtDur = (sec) => sec < 60 ? `${sec} сек` : `${Math.round(sec / 60)} мин`;
      const parseAppsMap = (appsNode) => {
        const raw = (appsNode && appsNode.mapValue && appsNode.mapValue.fields)
          ? Object.fromEntries(Object.entries(appsNode.mapValue.fields).map(([k, v]) => [k, Number(v.integerValue || 0)]))
          : (appsNode || {});
        return Object.entries(raw).map(([name, sec]) => [name, Number(sec) || 0]).filter(([, sec]) => sec > 0);
      };

      const hourSessions = [];
      rawSessions.forEach((item, idx) => {
        const f = item && item.mapValue && item.mapValue.fields ? item.mapValue.fields : item;
        const startedAt = Number(f?.startedAt?.integerValue ?? f?.startedAt ?? 0);
        if (!startedAt || new Date(startedAt).getHours() !== targetHour) return;
        const workSec = Number(f.workSec?.integerValue ?? f.workSec ?? 0);
        const distractSec = Number(f.distractSec?.integerValue ?? f.distractSec ?? 0);
        const totalSec = workSec + distractSec;
        const dt = new Date(startedAt);
        hourSessions.push({
          idx,
          label: f.label?.stringValue ?? f.label ?? 'Блок',
          timeStr: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`,
          workSec,
          distractSec,
          totalSec,
          focusPct: totalSec > 0 ? Math.round((workSec / totalSec) * 100) : 0,
          apps: parseAppsMap(f.apps)
        });
      });

      if (!hourSessions.length) {
        showToast(`Завершённых блоков за ${hourStr} пока нет`);
        return;
      }

      const realSessions = hourSessions.filter(s => s.totalSec >= 30);
      const used = realSessions.length ? realSessions : hourSessions;
      const skippedCount = hourSessions.length - realSessions.length;

      let workSum = 0, distractSum = 0;
      const appsTotal = {};
      used.forEach(s => {
        workSum += s.workSec;
        distractSum += s.distractSec;
        s.apps.forEach(([n, sec]) => { appsTotal[n] = (appsTotal[n] || 0) + sec; });
      });

      const totalSum = Math.max(1, workSum + distractSum);
      const rawPct = Math.round((workSum / totalSum) * 100);
      const maturity = Math.min(1, totalSum / 1800);
      const effectivePct = Math.round(rawPct * maturity);
      const appEntries = Object.entries(appsTotal).sort((a, b) => b[1] - a[1]);

      openModal(`
        <div class="space-y-4 text-xs">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-mono-num text-[10px] uppercase tracking-wider" style="color:var(--muted);">Сводка часа ${esc(hourStr)}</div>
              <h3 class="text-base font-bold mt-0.5">${plannedTitle ? esc(plannedTitle) : 'Без плана'}</h3>
              <div class="text-[11px] mt-0.5" style="color:var(--muted);">Блоков: ${used.length}${skippedCount > 0 && realSessions.length ? ` · скрыто коротких (<30 сек): ${skippedCount}` : ''}</div>
            </div>
            <button onclick="closeModal()" class="btn-icon">✕</button>
          </div>

          ${!realSessions.length ? `<div class="px-3 py-2 rounded-[8px] font-semibold" style="background:var(--warning-soft); color:var(--warning);">За этот час есть только короткие тесты (&lt;30 сек).</div>` : ''}

          <div class="grid grid-cols-3 gap-2">
            <div class="panel p-2.5"><div style="color:var(--muted);">Реальный КПД</div><div class="font-mono-num text-base font-bold mt-0.5" style="color:${effStyle(effectivePct).color};">${effectivePct}%</div><div class="text-[10px]" style="color:var(--muted);">чистый фокус ${rawPct}%</div></div>
            <div class="panel p-2.5"><div style="color:var(--muted);">Работа</div><div class="font-mono-num text-base font-bold mt-0.5" style="color:var(--success);">${fmtDur(workSum)}</div></div>
            <div class="panel p-2.5"><div style="color:var(--muted);">Отвлечения</div><div class="font-mono-num text-base font-bold mt-0.5" style="color:var(--warning);">${fmtDur(distractSum)}</div></div>
          </div>

          <div class="space-y-1.5">
            <div class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted);">Все окна за этот час</div>
            ${appEntries.length ? appEntries.map(([appName, sec]) => {
              const pct = Math.max(4, Math.round((sec / totalSum) * 100));
              return `
                <div class="panel p-2.5 space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="font-semibold truncate pr-2">${esc(appName)}</span>
                    <span class="font-mono-num shrink-0" style="color:var(--muted);">${fmtDur(sec)} (${pct}%)</span>
                  </div>
                  <div class="w-full h-1.5 rounded-full overflow-hidden" style="background:var(--card);">
                    <div class="h-full rounded-full" style="width:${pct}%; background:var(--accent);"></div>
                  </div>
                </div>
              `;
            }).join('') : `<div class="panel p-3 text-center" style="color:var(--muted);">Нет данных по окнам</div>`}
          </div>

          <div class="space-y-1.5 pt-2 border-t" style="border-color:var(--border);">
            <div class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted);">Блоки внутри часа</div>
            ${hourSessions.map(s => `
              <button onclick="openSessionDetailModal(${s.idx})" class="w-full panel p-2 flex items-center justify-between text-left hover:border-[var(--accent)] cursor-pointer">
                <span class="truncate">${esc(s.label)} <span class="font-mono-num opacity-70">${s.timeStr}</span> · ${fmtDur(s.totalSec)}</span>
                <span class="font-mono-num font-bold shrink-0 ml-2" style="color:${effStyle(s.focusPct).color};">${s.focusPct}%</span>
              </button>
            `).join('')}
          </div>

          <button onclick="closeModal()" class="btn-secondary w-full py-2">Закрыть</button>
        </div>
      `);
    }

    const tbAlarm = {
      enabled: localStorage.getItem('pos_tb_alarm') !== '0',
      fired: {}
    };

    function playAlarmSound() {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.25, 0.5].forEach((delay) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 880;
          gain.gain.setValueAtTime(0.15, ctx.currentTime + delay);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + delay);
          osc.stop(ctx.currentTime + delay + 0.2);
        });
      } catch (e) {}
    }

    function toggleTimeblockAlarm() {
      tbAlarm.enabled = !tbAlarm.enabled;
      localStorage.setItem('pos_tb_alarm', tbAlarm.enabled ? '1' : '0');
      if (tbAlarm.enabled && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      renderAll();
      showToast(tbAlarm.enabled ? '🔔 Будильник таймблоков включён' : '🔕 Будильник выключен');
    }

    function triggerTimeblockAlarm(hour, title) {
      playAlarmSound();
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`⏰ Пора начать: ${hour}`, { body: title });
        } catch (e) {}
      }
      openModal(`
        <div class="text-center space-y-4 py-2">
          <div class="text-4xl">⏰</div>
          <div>
            <div class="font-mono-num text-xs font-bold uppercase tracking-widest" style="color:var(--accent);">Наступило ${hour}</div>
            <h3 class="text-lg font-extrabold mt-1">${esc(title)}</h3>
            <p class="text-xs mt-1" style="color:var(--muted);">Пора приступить к запланированному блоку.</p>
          </div>
          <div class="flex gap-2">
            <button onclick="closeModal()" class="btn-secondary flex-1 py-2.5 text-xs">Понял</button>
            <button onclick="closeModal(); setTab('today'); if(!ui.timerRunning) toggleTimer();" class="btn-primary flex-1 py-2.5 text-xs">▶ Начать (таймер)</button>
          </div>
        </div>
      `);
    }

    function checkTimeblockAlarms() {
      if (!tbAlarm.enabled || !data || !data.timeblocks) return;
      const now = new Date();
      const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
      const key = `${todayIso()}_${hhmm}`;
      if (tbAlarm.fired[key]) return;
      const title = data.timeblocks[hhmm];
      if (title) {
        tbAlarm.fired[key] = true;
        triggerTimeblockAlarm(hhmm, title);
      }
    }

    setInterval(checkTimeblockAlarms, 15000);

