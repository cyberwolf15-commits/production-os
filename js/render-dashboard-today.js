    function renderDashboard() {
      const videoActive = data.projects.filter(p => !isDevProject(p) && !isProjectDone(p));
      const devActive = data.projects.filter(p => isDevProject(p) && !isProjectDone(p));
      const totalInc = data.transactions.filter(x => x.kind === 'income').reduce((a, b) => a + (b.amountAmd || 0), 0);
      const totalExp = data.transactions.filter(x => x.kind === 'expense').reduce((a, b) => a + (b.amountAmd || 0), 0);

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div class="font-mono-num text-[11px] font-bold uppercase tracking-widest" style="color:var(--accent);">Personal Production OS</div>
              <h1 class="text-2xl font-extrabold">Главная панель</h1>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button onclick="coachSpeak()" class="btn-primary px-3 py-1.5 text-xs">🎙 ИИ-Коуч</button>
              <button onclick="openNewProjectModal(null, 'video')" class="btn-primary px-3 py-1.5 text-xs">+ Монтаж</button>
              <button onclick="openNewProjectModal(null, 'dev')" class="btn-secondary px-3 py-1.5 text-xs" style="color:var(--blue);">+ Разработка</button>
              <button onclick="openTransactionModal('income')" class="btn-secondary px-3 py-1.5 text-xs">+ Доход</button>
              <button onclick="setTab('today')" class="btn-secondary px-3 py-1.5 text-xs">⏱ Таймер</button>
            </div>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div onclick="setTab('projects')" class="card p-4 cursor-pointer hover:border-[var(--accent)]"><div class="text-xs mb-1" style="color:var(--muted);">Монтаж (актив.)</div><div class="font-mono-num text-2xl font-bold">${videoActive.length}</div></div>
            <div onclick="setTab('dev')" class="card p-4 cursor-pointer hover:border-[var(--blue)]"><div class="text-xs mb-1" style="color:var(--muted);">Разработка (актив.)</div><div class="font-mono-num text-2xl font-bold" style="color:var(--blue);">${devActive.length}</div></div>
            <div class="card p-4"><div class="text-xs mb-1" style="color:var(--muted);">Доход (всего)</div><div class="font-mono-num text-xl font-bold" style="color:var(--success);">${fmtNum(totalInc)} ֏</div></div>
            <div class="card p-4"><div class="text-xs mb-1" style="color:var(--muted);">Чистая прибыль</div><div class="font-mono-num text-xl font-bold" style="color:var(--accent);">${fmtNum(totalInc - totalExp)} ֏</div></div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section class="lg:col-span-5 card p-4 sm:p-5">
              <div class="flex items-center justify-between mb-3">
                <h2 class="text-sm font-bold">Сегодняшние задачи</h2>
                <button onclick="setTab('today')" class="text-xs font-semibold cursor-pointer" style="color:var(--accent);">Открыть →</button>
              </div>
              <div class="space-y-2">
                ${data.tasks.length === 0 ? `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">Нет задач на сегодня</div>` : data.tasks.map((tk, i) => `
                  <label class="panel p-2.5 flex items-center gap-2.5 cursor-pointer text-xs">
                    <input type="checkbox" class="chk" ${tk.done ? 'checked' : ''} onchange="toggleTask('${tk.id}')" />
                    <span class="${tk.done ? 'line-through opacity-50' : ''}">${i === 0 ? '<span style="color:var(--accent);">★</span> ' : ''}${esc(tk.title)}</span>
                  </label>
                `).join('')}
              </div>
            </section>

            <section class="lg:col-span-7 card p-4 sm:p-5">
              <div class="flex items-center justify-between mb-3">
                <h2 class="text-sm font-bold">Все активные проекты</h2>
                <div class="flex gap-3 text-xs font-semibold">
                  <button onclick="setTab('projects')" class="cursor-pointer" style="color:var(--accent);">Монтаж →</button>
                  <button onclick="setTab('dev')" class="cursor-pointer" style="color:var(--blue);">Разработка →</button>
                </div>
              </div>
              <div class="space-y-2">
                ${data.projects.length === 0 ? `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">Нет активных проектов</div>` : data.projects.map(p => {
                  const dev = isDevProject(p);
                  return `
                    <div onclick="ui.tab='${dev ? 'dev' : 'projects'}'; ui.selectedProjectId='${p.id}'; renderAll();" class="panel p-3 flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--accent)]">
                      <div class="min-w-0">
                        <div class="text-sm font-bold truncate">${dev ? '💻 ' : '🎬 '}${esc(p.name)}</div>
                        <div class="text-[11px]" style="color:var(--muted);">${esc(p.client || '')} · ${esc(p.type || '')}</div>
                      </div>
                      <div class="flex items-center gap-2 shrink-0">
                        <span class="text-[11px] font-semibold px-2 py-0.5 rounded-[6px]" style="background:${dev ? 'var(--blue-soft)' : 'var(--accent-soft)'}; color:${dev ? 'var(--blue)' : 'var(--accent)'};">${esc(p.status)}</span>
                        <span class="font-mono-num text-[11px]" style="color:${p.deadline && p.deadline <= todayIso() ? 'var(--danger)' : 'var(--muted)'};">${fmtShort(p.deadline)}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          </div>
        </div>
      `;
    }

    function renderToday() {
      const t = todayIso();
      const pendingCloseDate = (data.currentDayDate && data.currentDayDate < t) ? data.currentDayDate : null;

      return `
        <div class="space-y-5">
          <div>
            <div class="font-mono-num text-[11px] font-bold uppercase tracking-widest" style="color:var(--accent);">Фокус дня</div>
            <h1 class="text-2xl font-extrabold">${fmtLong(t)}</h1>
          </div>

          ${pendingCloseDate ? `
            <div class="card p-4 sm:p-5 space-y-3" style="border-color:var(--danger); background:var(--danger-soft);">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="font-mono-num text-[11px] font-bold uppercase tracking-wider" style="color:var(--danger);">День не закрыт</div>
                  <h2 class="text-base font-extrabold mt-0.5">Сначала закрой ${fmtLong(pendingCloseDate)}</h2>
                  <p class="text-xs mt-0.5" style="color:var(--muted);">Пока прошлый день не сохранён в Дневник, новый рабочий день не начнётся и данные не пропадут.</p>
                </div>
                <span class="font-mono-num text-xs font-bold px-2.5 py-1 rounded-[8px] panel" style="color:${effStyle(calcTasksEff(data.tasks)).color};">Эффективность: ${calcTasksEff(data.tasks)}%</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input type="text" value="${esc(data.todayEarned || '')}" oninput="data.todayEarned=this.value" onchange="saveData()" placeholder="Заработано за ${fmtShort(pendingCloseDate)} (֏)" class="input-field px-3 py-2 font-mono-num" />
                <label class="panel px-3 py-2 flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" class="chk-green" ${data.todayWeed ? 'checked' : ''} onchange="data.todayWeed=this.checked; saveData(); renderAll();" />
                  <span class="font-semibold">${ICON_POTION}</span>
                </label>
              </div>
              <textarea rows="2" oninput="data.todayComment=this.value" onchange="saveData()" placeholder="Короткий итог дня (${fmtShort(pendingCloseDate)})..." class="input-field w-full p-2.5 text-xs resize-none">${esc(data.todayComment || '')}</textarea>
              <button onclick="closeDay('${pendingCloseDate}')" class="btn-primary w-full py-2.5 text-xs">Закрыть ${fmtShort(pendingCloseDate)} и начать новый день</button>
            </div>
          ` : ''}

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-7 space-y-5">
              <section class="card p-4 sm:p-5">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 class="text-sm font-bold">Таймблокинг дня</h2>
                  <div class="flex items-center gap-1.5">
                    ${lastClearedTimeblocks ? `
                      <button onclick="undoClearTimeblocks()" class="btn-secondary px-2.5 py-1 text-[11px] font-semibold" style="border-color:var(--warning); color:var(--warning);">↩ Отменить</button>
                    ` : ''}
                    <button onclick="clearTodayTimeblocks()" class="btn-secondary px-2.5 py-1 text-[11px] font-semibold" style="color:var(--muted);" title="Очистить все часы">Очистить</button>
                    <button onclick="toggleTimeblockAlarm()" class="btn-secondary px-2.5 py-1 text-[11px] font-semibold" style="${tbAlarm.enabled ? 'border-color:var(--accent); color:var(--accent);' : 'color:var(--muted);'}">
                      ${tbAlarm.enabled ? '🔔 Будильник вкл' : '🔕 Будильник выкл'}
                    </button>
                  </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  ${HOURS_LIST.map(h => {
                    const v = (data.timeblocks || {})[h] || '';
                    return `
                      <div class="panel px-3 py-2 flex items-center justify-between gap-2 text-xs" style="${v?'border-color:var(--accent);background:var(--accent-soft);':''}">
                        <button onclick="openTimeblockModal('${h}')" class="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer">
                          <span class="font-mono-num font-bold shrink-0" style="color:${v?'var(--accent)':'var(--muted)'};">${h}</span>
                          <span class="truncate">${v?esc(v):'Свободно'}</span>
                        </button>
                        <div class="flex items-center gap-1 shrink-0">
                          <button onclick="openTimeblockModal('${h}')" class="btn-icon w-6 h-6 text-[11px]" title="Изменить блок">✎</button>
                          <button onclick="openSessionDetailByHour('${h}')" class="btn-icon w-6 h-6 text-[11px]" title="История блока">📊</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </section>

              <section class="card p-4 sm:p-5 space-y-3">
                <div class="flex items-center justify-between">
                  <h2 class="text-sm font-bold">Закрыть день</h2>
                  <span class="font-mono-num text-xs font-bold px-2 py-0.5 rounded-[6px]" style="color:${effStyle(calcTasksEff(data.tasks)).color}; background:${effStyle(calcTasksEff(data.tasks)).bg};">Эффективность: ${calcTasksEff(data.tasks)}%</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input type="text" value="${esc(data.todayEarned || '')}" oninput="data.todayEarned=this.value" onchange="saveData()" placeholder="Заработано сегодня (֏)" class="input-field px-3 py-2 font-mono-num" />
                  <label class="panel px-3 py-2 flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" class="chk-green" ${data.todayWeed ? 'checked' : ''} onchange="data.todayWeed=this.checked; saveData(); renderAll();" />
                    <span class="font-semibold">${ICON_POTION}</span>
                  </label>
                </div>
                <textarea rows="2" oninput="data.todayComment=this.value" onchange="saveData()" placeholder="Короткий итог дня..." class="input-field w-full p-2.5 text-xs resize-none">${esc(data.todayComment || '')}</textarea>
                <button onclick="closeDay()" class="btn-primary w-full py-2.5 text-xs">Закрыть день и сохранить в Дневник</button>
              </section>
            </div>

            <div class="lg:col-span-5 space-y-5">
              <section class="card p-4 sm:p-5">
                <div class="flex items-center justify-between mb-2">
                  <h2 class="text-sm font-bold">${ui.timerMode==='5'?'Микро-старт 5 мин':(ui.timerMode==='hour'?`До конца часа (${ui.timerHourLabel || getCurrentHourSlotLabel()})`:'Фокус 50 минут')}</h2>
                  <span class="font-mono-num text-[11px] font-bold" style="color:var(--accent);">${ui.timerRunning?'REC ИДЁТ':'ГОТОВ'}</span>
                </div>
                <select onchange="ui.timerProjectId=this.value" class="input-field w-full px-3 py-1.5 text-xs mb-2">
                  <option value="">Без привязки к проекту</option>
                  ${data.projects.map(p => `<option value="${p.id}" ${ui.timerProjectId===p.id?'selected':''}>${isDevProject(p) ? '💻 ' : '🎬 '}${esc(p.name)}</option>`).join('')}
                </select>
                ${(() => {
                  const leftInHour = getRemainingHourSeconds();
                  const displaySec = (!ui.timerRunning && ui.timerMode === '50' && ui.timerLeft === ui.timerTotal && leftInHour < 2940)
                    ? leftInHour
                    : ui.timerLeft;
                  return `<div id="timerDisplay" class="font-mono-num text-[44px] font-bold text-center py-3 leading-none">${formatTimer(displaySec)}</div>`;
                })()}
                <div class="flex gap-2 mb-2">
                  <button onclick="toggleTimer()" class="btn-primary flex-1 py-2 text-xs">${ui.timerRunning?'Пауза':'Старт'}</button>
                  <button onclick="finishTimerEarly()" class="btn-secondary px-3 py-2 text-xs" style="border-color:var(--success); color:var(--success);" title="Завершить и сохранить отработанное время">✓ Завершить</button>
                  <button onclick="resetTimer()" class="btn-secondary px-3 py-2 text-xs">Сброс</button>
                </div>
                <div class="grid grid-cols-3 gap-2 mb-3">
                  <button onclick="startMicroSprint()" class="btn-secondary py-1.5 text-xs" style="color:var(--accent);">⚡ 5 мин</button>
                  <button onclick="startHourRemainderTimer()" class="btn-secondary py-1.5 text-xs" style="color:var(--blue);">🕒 До конца часа</button>
                  <button onclick="setStandard50()" class="btn-secondary py-1.5 text-xs">50 мин</button>
                </div>
                <label class="panel p-2.5 flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" class="chk" ${data.firstHourDone?'checked':''} onchange="data.firstHourDone=!data.firstHourDone; saveData(); renderAll();" />
                  <span class="font-semibold">Первый час отработан</span>
                </label>

                <div class="mt-3 pt-3 border-t space-y-2.5 text-xs" style="border-color:var(--border);">
                  <div class="flex items-center justify-between">
                    <span class="font-bold">🖥 Фокус на ПК</span>
                    ${pcTracker && pcTracker.date === todayIso()
                      ? `<span class="font-mono-num font-bold px-2 py-0.5 rounded-[6px]" style="color:${effStyle(Number(pcTracker.focusPct)||0).color}; background:${effStyle(Number(pcTracker.focusPct)||0).bg};">${pcTracker.focusPct || 0}%</span>`
                      : `<span class="text-[10px]" style="color:var(--muted);">tracker.py не запущен</span>`}
                  </div>
                  ${pcTracker && pcTracker.date === todayIso() ? (() => {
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
                    const parseSessions = (rawSessions) => {
                      if (!Array.isArray(rawSessions)) return [];
                      return rawSessions.map((item) => {
                        const f = item && item.mapValue && item.mapValue.fields ? item.mapValue.fields : item;
                        if (!f) return null;
                        const workSec = Number(f.workSec?.integerValue ?? f.workSec ?? 0);
                        const distractSec = Number(f.distractSec?.integerValue ?? f.distractSec ?? 0);
                        const total = Math.max(1, workSec + distractSec);
                        const focusPct = Number(f.focusPct?.integerValue ?? f.focusPct ?? Math.round((workSec / total) * 100));
                        const startedAt = Number(f.startedAt?.integerValue ?? f.startedAt ?? 0);
                        const dt = startedAt ? new Date(startedAt) : null;
                        const timeStr = dt ? `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}` : '';
                        return {
                          id: f.id?.stringValue ?? f.id ?? uid('s'),
                          label: f.label?.stringValue ?? f.label ?? 'Блок',
                          timeStr,
                          workSec,
                          distractSec,
                          focusPct,
                          apps: parseAppsMap(f.apps)
                        };
                      }).filter(Boolean);
                    };

                    const workSec = Number(pcTracker.workSec) || 0;
                    const distractSec = Number(pcTracker.distractSec) || 0;
                    const totalSec = Math.max(1, workSec + distractSec);
                    const workPct = Math.round((workSec / totalSec) * 100);
                    const appEntries = parseAppsMap(pcTracker.apps).slice(0, 6);
                    const sessions = parseSessions(pcTracker.sessions);
                    const isTracking = !!pcTracker.trackingActive;

                    return `
                      <div class="panel px-2.5 py-2 flex items-center justify-between">
                        <span class="truncate">Сейчас: <strong>${esc(pcTracker.currentApp || '—')}</strong></span>
                        <span class="font-mono-num text-[10px] font-bold shrink-0 ml-2" style="color:${isTracking ? (pcTracker.isWork ? 'var(--success)' : 'var(--warning)') : 'var(--muted)'};">${isTracking ? (pcTracker.isWork ? 'РАБОТА' : 'ОТВЛЕЧЕНИЕ') : 'ПАУЗА'}</span>
                      </div>

                      <div class="space-y-1">
                        <div class="flex justify-between text-[11px]" style="color:var(--muted);">
                          <span>Работа: <strong style="color:var(--success);">${fmtDur(workSec)}</strong></span>
                          <span>Отвлечения: <strong style="color:var(--warning);">${fmtDur(distractSec)}</strong></span>
                        </div>
                        <div class="w-full h-2 rounded-full overflow-hidden flex" style="background:var(--panel);">
                          <div style="width:${workPct}%; background:var(--success);"></div>
                          <div style="width:${100 - workPct}%; background:var(--warning);"></div>
                        </div>
                      </div>

                      ${appEntries.length ? `
                        <div class="space-y-1.5 pt-1">
                          <div class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted);">На что ушло время</div>
                          ${appEntries.map(([appName, sec]) => {
                            const appPct = Math.max(4, Math.round((sec / totalSec) * 100));
                            return `
                              <div class="space-y-0.5">
                                <div class="flex items-center justify-between text-[11px]">
                                  <span class="truncate pr-2">${esc(appName)}</span>
                                  <span class="font-mono-num shrink-0" style="color:var(--muted);">${fmtDur(sec)}</span>
                                </div>
                                <div class="w-full h-1 rounded-full overflow-hidden" style="background:var(--panel);">
                                  <div class="h-full rounded-full" style="width:${appPct}%; background:var(--accent);"></div>
                                </div>
                              </div>
                            `;
                          }).join('')}
                        </div>
                      ` : ''}

                      ${sessions.length ? `
                        <div class="space-y-1.5 pt-2 border-t" style="border-color:var(--border);">
                          <div class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted);">Завершённые блоки (${sessions.length})</div>
                          ${sessions.slice(0, 5).map((s, idx) => {
                            const topApps = s.apps.slice(0, 3).map(([n, sec]) => `${esc(n)} ${fmtDur(sec)}`).join(' · ');
                            return `
                              <div onclick="openSessionDetailModal(${idx})" class="panel p-2 space-y-1 text-[11px] cursor-pointer hover:border-[var(--accent)]">
                                <div class="flex items-center justify-between">
                                  <span class="font-semibold">${esc(s.label)} ${s.timeStr ? `<span class="font-mono-num opacity-70">${s.timeStr}</span>` : ''}</span>
                                  <span class="font-mono-num font-bold" style="color:${effStyle(s.focusPct).color};">${s.focusPct}%</span>
                                </div>
                                <div class="flex justify-between opacity-80">
                                  <span>Работа: ${fmtDur(s.workSec)}</span>
                                  <span>Отвлечения: ${fmtDur(s.distractSec)}</span>
                                </div>
                                ${topApps ? `<div class="text-[10px] truncate" style="color:var(--muted);">${topApps}</div>` : ''}
                              </div>
                            `;
                          }).join('')}
                        </div>
                      ` : ''}
                    `;
                  })() : ''}
                </div>
              </section>
            </div>
          </div>
        </div>
      `;
    }

