    // v2: Главная — сводка дня, деньги за месяц, сроки и ближайшие дела
    function renderDashboard() {
      const t = todayIso();
      const active = data.projects.filter(p => !isProjectDone(p));
      const videoActive = active.filter(p => !isDevProject(p));
      const devActive = active.filter(p => isDevProject(p));

      const mk = t.slice(0, 7);
      const prevDate = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 2, 1);
      const pk = `${prevDate.getFullYear()}-${pad2(prevDate.getMonth() + 1)}`;
      const sumKind = (kind, key) => data.transactions.filter(x => x.kind === kind && String(x.date || '').startsWith(key)).reduce((a, x) => a + (Number(x.amountAmd) || 0), 0);
      const incM = sumKind('income', mk), expM = sumKind('expense', mk), incP = sumKind('income', pk);
      const delta = incP ? Math.round(((incM - incP) / incP) * 100) : null;
      const unpaid = (data.debts || []).filter(d => d.type === 'receivable' && !d.paid);
      const unpaidSum = unpaid.reduce((a, d) => a + (Number(d.amountAmd) || 0), 0);

      const done = data.tasks.filter(x => x.done).length;
      const eff = calcTasksEff(data.tasks);
      const es = effStyle(eff);

      const h = new Date().getHours();
      const hello = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
      const firstName = ((cloud.user && cloud.user.displayName) || '').split(' ')[0];

      const dueLabel = (iso) => {
        if (!iso) return { text: 'без срока', color: 'var(--faint)' };
        const d = diffDays(t, iso);
        if (d < 0) return { text: `просрочен ${-d} дн`, color: 'var(--danger)' };
        if (d === 0) return { text: 'сегодня', color: 'var(--danger)' };
        if (d === 1) return { text: 'завтра', color: 'var(--warning)' };
        return { text: `через ${d} дн`, color: d <= 3 ? 'var(--warning)' : 'var(--muted)' };
      };
      const sortedActive = [...active].sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));

      const horizon = addDaysIso(t, 7);
      const upcoming = [
        ...(data.events || []).filter(e => e.date && e.date >= t && e.date <= horizon).map(e => ({ date: e.date, time: e.time || '', title: e.title, icon: 'calendar', go: "setTab('calendar')" })),
        ...(data.shoots || []).filter(s => s.date >= t && s.date <= horizon && s.status !== 'Отменена').map(s => ({ date: s.date, time: s.callTime || '', title: `Съёмка: ${s.title}`, icon: 'clapper', go: `openShoot('${s.id}')` })),
        ...unpaid.filter(d => d.dueDate && d.dueDate <= horizon).map(d => ({ date: d.dueDate, time: '', title: `Оплата: ${d.who} — ${fmtNum(d.amountAmd)} ֏`, icon: 'wallet', go: "setTab('finance')" }))
      ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6);

      const kpi = (label, value, sub, color, go, ic) => `
        <button ${go ? `onclick="setTab('${go}')"` : ''} class="card kpi p-4 text-left ${go ? 'cursor-pointer' : 'cursor-default'}">
          <div class="flex items-center justify-between text-xs mb-2" style="color:var(--muted);"><span>${label}</span>${icon(ic, 16)}</div>
          <div class="font-mono-num text-[22px] font-bold leading-tight" style="color:${color};">${value}</div>
          <div class="text-[11px] mt-1" style="color:var(--muted);">${sub}</div>
        </button>`;

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div class="hidden sm:block text-xs font-semibold" style="color:var(--muted);">${fmtLong(t)}</div>
              <h1 class="text-[26px] font-extrabold tracking-tight leading-tight">${hello}${firstName ? ', ' + esc(firstName) : ''}</h1>
            </div>
            <div class="hidden sm:flex flex-wrap gap-1.5">
              <button onclick="setTab('today')" class="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5">${icon('timer', 15)}Таймер</button>
              <button onclick="openTransactionModal('income')" class="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5">${icon('arrowUp', 15)}Доход</button>
              <button onclick="openNewProjectModal(null, 'video')" class="btn-primary px-3 py-2 text-xs flex items-center gap-1.5">${icon('plus', 15)}Проект</button>
              <button onclick="coachSpeak()" class="btn-icon" title="ИИ-Коуч">${icon('mic', 17)}</button>
            </div>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            ${kpi('Доход за месяц', `${fmtNum(incM)} ֏`, delta === null ? `прибыль ${fmtNum(incM - expM)} ֏` : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% к прошлому месяцу`, 'var(--success)', 'finance', 'wallet')}
            ${kpi('Ждём оплаты', `${fmtNum(unpaidSum)} ֏`, unpaid.length ? `${unpaid.length} неоплач. счёт(а)` : 'всё оплачено', unpaidSum ? 'var(--warning)' : 'var(--text)', 'finance', 'file')}
            ${kpi('Монтаж в работе', videoActive.length, videoActive.length ? `ближайший срок: ${dueLabel([...videoActive].sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'))[0].deadline).text}` : 'нет активных', 'var(--accent)', 'projects', 'film')}
            ${kpi('Разработка', devActive.length, devActive.length ? 'активных проекта(ов)' : 'нет активных', 'var(--blue)', 'dev', 'code')}
          </div>

          ${renderProductsStrip()}

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section class="lg:col-span-5 card p-4 sm:p-5 space-y-4">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold">Фокус дня</h2>
                <button onclick="setTab('today')" class="text-xs font-semibold cursor-pointer flex items-center gap-0.5" style="color:var(--accent);">Сегодня${icon('chevron', 14)}</button>
              </div>
              <div class="flex items-center gap-3">
                <div class="flex-1 h-2 rounded-full overflow-hidden" style="background:var(--panel);"><div class="h-full rounded-full" style="width:${data.tasks.length ? Math.round(done / data.tasks.length * 100) : 0}%; background:${es.color};"></div></div>
                <span class="font-mono-num text-xs font-bold" style="color:${es.color};">${done}/${data.tasks.length || 3} · ${eff}%</span>
              </div>
              <div class="space-y-2">
                ${data.tasks.length === 0 ? `<button onclick="openQuickText('task')" class="panel w-full p-4 text-center text-xs cursor-pointer" style="color:var(--muted);">Нет задач. Добавь до 3 главных дел на сегодня</button>` : data.tasks.map((tk, i) => `
                  <label class="panel p-3 flex items-center gap-3 cursor-pointer text-[13px]" data-swipe-right="toggleTask('${tk.id}')" data-swipe-left="deleteTask('${tk.id}')">
                    <input type="checkbox" class="chk" ${tk.done ? 'checked' : ''} onchange="toggleTask('${tk.id}')" />
                    <span class="flex-1 min-w-0 ${tk.done ? 'line-through opacity-50' : ''}">${esc(tk.title)}</span>
                    ${i === 0 ? '<span class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--accent);">главная</span>' : ''}
                  </label>
                `).join('')}
                ${data.tasks.length > 0 && data.tasks.length < 3 ? `<button onclick="openQuickText('task')" class="w-full text-xs font-semibold py-2 rounded-[10px] cursor-pointer flex items-center justify-center gap-1" style="color:var(--muted); border:1px dashed var(--border-strong);">${icon('plus', 14)}Добавить задачу</button>` : ''}
              </div>
              ${(data.inbox || []).length ? `<button onclick="setTab('inbox')" class="panel w-full p-3 flex items-center gap-2.5 text-xs cursor-pointer text-left">${icon('inbox', 16)}<span class="flex-1">В инбоксе ждут разбора: <b>${data.inbox.length}</b></span>${icon('chevron', 14)}</button>` : ''}
            </section>

            <div class="lg:col-span-7 space-y-5">
              <section class="card p-4 sm:p-5">
                <div class="flex items-center justify-between mb-3">
                  <h2 class="text-sm font-bold">Активные проекты</h2>
                  <div class="flex gap-3 text-xs font-semibold">
                    <button onclick="setTab('projects')" class="cursor-pointer" style="color:var(--accent);">Монтаж</button>
                    <button onclick="setTab('dev')" class="cursor-pointer" style="color:var(--blue);">Разработка</button>
                  </div>
                </div>
                <div class="space-y-2">
                  ${sortedActive.length === 0 ? `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">Нет активных проектов</div>` : sortedActive.slice(0, 6).map(p => {
                    const dev = isDevProject(p);
                    const dl = dueLabel(p.deadline);
                    return `
                      <button onclick="ui.tab='${dev ? 'dev' : 'projects'}'; ui.selectedProjectId='${p.id}'; renderAll();" class="panel w-full p-3 flex items-center gap-3 cursor-pointer text-left">
                        <span class="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0" style="background:${dev ? 'var(--blue-soft)' : 'var(--accent-soft)'}; color:${dev ? 'var(--blue)' : 'var(--accent)'};">${icon(dev ? 'code' : 'film', 17)}</span>
                        <span class="min-w-0 flex-1">
                          <span class="block text-[13px] font-bold truncate">${esc(p.name)}</span>
                          <span class="block text-[11px] truncate" style="color:var(--muted);">${esc(p.client || '')}${p.type ? ' · ' + esc(p.type) : ''}</span>
                        </span>
                        <span class="flex flex-col items-end gap-1 shrink-0">
                          <span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-[6px]" style="background:${dev ? 'var(--blue-soft)' : 'var(--accent-soft)'}; color:${dev ? 'var(--blue)' : 'var(--accent)'};">${esc(p.status)}</span>
                          <span class="text-[10.5px] font-semibold" style="color:${dl.color};">${dl.text}</span>
                        </span>
                      </button>
                    `;
                  }).join('')}
                  ${sortedActive.length > 6 ? `<div class="text-[11px] text-center pt-1" style="color:var(--muted);">и ещё ${sortedActive.length - 6}</div>` : ''}
                </div>
              </section>

              <section class="card p-4 sm:p-5">
                <div class="flex items-center justify-between mb-3">
                  <h2 class="text-sm font-bold">Ближайшие 7 дней</h2>
                  <button onclick="openNewEventModal()" class="text-xs font-semibold cursor-pointer flex items-center gap-1" style="color:var(--accent);">${icon('plus', 14)}Событие</button>
                </div>
                ${upcoming.length === 0 ? `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">Ни событий, ни оплат на неделю</div>` : `<div class="space-y-1.5">${upcoming.map(u => `
                  <button onclick="${u.go}" class="w-full flex items-center gap-3 px-2 py-2 rounded-[10px] text-left cursor-pointer hover:bg-[var(--panel)]">
                    <span class="w-11 shrink-0 text-center leading-tight">
                      <span class="block font-mono-num text-[15px] font-bold">${Number(u.date.slice(8, 10))}</span>
                      <span class="block text-[10px] uppercase font-semibold" style="color:var(--muted);">${MONTHS_GEN[Number(u.date.slice(5, 7)) - 1].slice(0, 3)}</span>
                    </span>
                    <span class="flex-1 min-w-0 text-[13px] font-semibold truncate">${esc(u.title)}</span>
                    <span class="text-[11px] shrink-0 flex items-center gap-1.5" style="color:var(--muted);">${u.time ? esc(u.time) : ''}${icon(u.icon, 15)}</span>
                  </button>`).join('')}</div>`}
              </section>
            </div>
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
                    <button onclick="openDayPlan()" class="btn-primary px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1">${icon('wand', 13)}План дня</button>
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
                <select onchange="ui.timerProjectId=this.value; ui.timerTaskId='';" class="input-field w-full px-3 py-1.5 text-xs mb-2">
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

                    // v2: один час — одна строка; помечаем блоки, которые не остановили вовремя
                    const capFor = (label) => /^5 мин/.test(label) ? 300 : /50 мин/.test(label) ? 3000 : 3600;
                    const mergeSessions = (list) => {
                      const out = [];
                      const byKey = {};
                      list.forEach((s) => {
                        const key = /^Час /.test(s.label) ? s.label : `${s.label}|${s.id}`;
                        if (byKey[key]) {
                          const m = byKey[key];
                          m.workSec += s.workSec; m.distractSec += s.distractSec;
                          const apps = Object.fromEntries(m.apps);
                          s.apps.forEach(([n, sec]) => { apps[n] = (apps[n] || 0) + sec; });
                          m.apps = Object.entries(apps).sort((a, b) => b[1] - a[1]);
                          if (s.timeStr && (!m.timeStr || s.timeStr < m.timeStr)) m.timeStr = s.timeStr;
                          m.parts++;
                        } else {
                          byKey[key] = { ...s, apps: [...s.apps], parts: 1 };
                          out.push(byKey[key]);
                        }
                      });
                      out.forEach((m) => {
                        const total = m.workSec + m.distractSec;
                        m.total = total;
                        m.overflow = total > capFor(m.label) * 1.15;
                        m.lowData = total < 300;
                        m.focusPct = Math.round((m.workSec / Math.max(1, total)) * 100);
                      });
                      return out;
                    };

                    const fc = focusReclassify(pcTracker);
                    const workSec = fc.workSec;
                    const distractSec = fc.distractSec;
                    const totalSec = Math.max(1, workSec + distractSec + fc.neutralSec);
                    const workPct = Math.round((workSec / totalSec) * 100);
                    const appEntries = parseAppsMap(pcTracker.apps).slice(0, 6);
                    const sessions = mergeSessions(parseSessions(pcTracker.sessions));
                    const isTracking = !!pcTracker.trackingActive;

                    return `
                      <div class="panel px-2.5 py-2 flex items-center justify-between">
                        <span class="truncate">Сейчас: <strong>${esc(pcTracker.currentApp || '—')}</strong></span>
                        <span class="font-mono-num text-[10px] font-bold shrink-0 ml-2" style="color:${isTracking ? ({ work: 'var(--success)', neutral: 'var(--blue)', distract: 'var(--warning)' }[fc.current]) : 'var(--muted)'};">${isTracking ? ({ work: 'РАБОТА', neutral: 'НЕЙТРАЛЬНО', distract: 'ОТВЛЕЧЕНИЕ' }[fc.current]) : 'ПАУЗА'}</span>
                      </div>
                      <div class="flex items-center justify-between text-[10.5px]" style="color:var(--muted);"><span>${fc.label}</span><button onclick="openFocusRules()" class="font-semibold cursor-pointer" style="color:var(--accent);">Правила</button></div>

                      <div class="space-y-1">
                        <div class="flex justify-between text-[11px]" style="color:var(--muted);">
                          <span>Работа: <strong style="color:var(--success);">${fmtDur(workSec)}</strong></span>
                          ${fc.neutralSec ? `<span>Нейтрально: <strong style="color:var(--blue);">${fmtDur(fc.neutralSec)}</strong></span>` : ''}
                          <span>Отвлечения: <strong style="color:var(--warning);">${fmtDur(distractSec)}</strong></span>
                        </div>
                        <div class="w-full h-2 rounded-full overflow-hidden flex" style="background:var(--panel);">
                          <div style="width:${workPct}%; background:var(--success);"></div>
                          <div style="width:${Math.round(fc.neutralSec / totalSec * 100)}%; background:var(--blue);"></div>
                          <div style="width:${Math.max(0, 100 - workPct - Math.round(fc.neutralSec / totalSec * 100))}%; background:var(--warning);"></div>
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
                                  <div class="h-full rounded-full" style="width:${appPct}%; background:${({ work: 'var(--success)', neutral: 'var(--blue)', distract: 'var(--warning)' })[focusClassOf(appName, fc.kind)]};"></div>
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
                              <div onclick="${s.timeStr ? `openSessionDetailByHour('${s.timeStr.slice(0, 2)}:00')` : `openSessionDetailModal(${idx})`}" class="panel p-2 space-y-1 text-[11px] cursor-pointer hover:border-[var(--accent)]">
                                <div class="flex items-center justify-between">
                                  <span class="font-semibold">${esc(s.label)} ${s.timeStr ? `<span class="font-mono-num opacity-70">${s.timeStr}</span>` : ''}${s.parts > 1 ? ` <span class="opacity-60">· ${s.parts} захода</span>` : ''}</span>
                                  ${s.overflow
                                    ? `<span class="font-bold text-[10px] px-1.5 py-0.5 rounded-[5px]" style="color:var(--warning); background:var(--warning-soft);">⚠ не остановлен</span>`
                                    : s.lowData
                                      ? `<span class="text-[10px]" style="color:var(--muted);">мало данных</span>`
                                      : `<span class="font-mono-num font-bold" style="color:${effStyle(s.focusPct).color};">${s.focusPct}%</span>`}
                                </div>
                                ${s.overflow ? `<div class="text-[10px]" style="color:var(--warning);">Трекер считал ${fmtDur(s.total)} вместо часа — блок не был остановлен (компьютер работал без тебя). Теперь такие блоки останавливаются сами.</div>` : ''}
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

