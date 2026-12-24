    function renderAnalytics() {
      const t = todayIso();
      const d7 = (data.diary || []).filter(d => d.date >= addDaysIso(t, -6));
      const avgEff = d7.length ? Math.round(d7.reduce((a,b) => a + (b.efficiency || 0), 0) / d7.length) : calcTasksEff(data.tasks);
      const earned7 = d7.reduce((a,b) => a + (b.earned || 0), 0);
      const weed7 = d7.filter(d => d.weed).length;
      const totalMins = data.projects.reduce((a, b) => a + (b.trackedMinutes || 0), 0);

      return `
        <div class="space-y-5">
          <h1 class="text-2xl font-extrabold">Аналитика & KPI</h1>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Эффективность (7д)</div><div class="font-mono-num text-2xl font-bold mt-1" style="color:${effStyle(avgEff).color};">${avgEff}%</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Заработано (7д)</div><div class="font-mono-num text-xl font-bold mt-1" style="color:var(--success);">${fmtNum(earned7)} ֏</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Часы в фокусе</div><div class="font-mono-num text-2xl font-bold mt-1" style="color:var(--accent);">${(totalMins/60).toFixed(1)} ч</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Дней «${ICON_POTION}» (7д)</div><div class="font-mono-num text-2xl font-bold mt-1" style="color:var(--success);">${weed7}/7</div></div>
          </div>

          <div class="card p-5 space-y-3">
            <h2 class="text-sm font-bold">Прогресс по всем проектам (Монтаж + Разработка)</h2>
            ${data.projects.length === 0 ? `<div class="text-xs" style="color:var(--muted);">Нет проектов для анализа</div>` : data.projects.map(p => {
              const tot = (p.stages || []).length || 1;
              const dn = (p.stages || []).filter(s => s.done).length;
              const pct = Math.round((dn / tot) * 100);
              const dev = isDevProject(p);
              return `
                <div class="space-y-1 text-xs">
                  <div class="flex justify-between"><span class="font-semibold">${dev ? '💻 ' : '🎬 '}${esc(p.name)}</span><span class="font-mono-num" style="color:var(--muted);">${pct}% · ${((p.trackedMinutes||0)/60).toFixed(1)} ч</span></div>
                  <div class="w-full h-2 rounded-full" style="background:var(--panel);"><div class="h-full rounded-full" style="width:${pct}%; background:${dev ? 'var(--blue)' : 'var(--accent)'};"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    function renderCalendar() {
      const cells = getMonthMatrix(ui.calYear, ui.calMonth);
      const t = todayIso();
      const allEvs = [...(data.events || [])];
      (data.shoots || []).forEach(s => { if (s.date && s.status !== 'Отменена') allEvs.push({ id: 'sh-' + s.id, title: `Съёмка: ${s.title}`, type: 'Съёмка', date: s.date, time: s.callTime || '', shootId: s.id }); });
      data.projects.forEach(p => { if (p.deadline) allEvs.push({ id: 'dl-' + p.id, title: `Дедлайн: ${p.name}`, type: 'Дедлайн', date: p.deadline, time: '—' }); });
      const dayEvs = allEvs.filter(e => e.date === ui.calSelectedDate);

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 class="text-2xl font-extrabold">Календарь</h1>
            <div class="flex flex-wrap gap-1.5">
              <button onclick="syncGoogleCalendarEvents()" class="btn-secondary px-3 py-1.5 text-xs" style="color:var(--blue);">📅 ${cloud.gcalToken ? 'Синхр. Google' : 'Google Календарь'}</button>
              <button onclick="exportICS()" class="btn-secondary px-3 py-1.5 text-xs">Экспорт .ics</button>
              <label class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Импорт .ics<input type="file" accept=".ics" class="hidden" onchange="importICS(event)" /></label>
              <button onclick="openNewEventModal()" class="btn-primary px-3.5 py-1.5 text-xs">+ Событие</button>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-8 card p-4">
              <div class="flex items-center justify-between mb-3">
                <span class="font-bold text-base">${MONTHS_NOM[ui.calMonth]} ${ui.calYear}</span>
                <div class="flex items-center gap-1.5">
                  <button onclick="ui.calYear=new Date().getFullYear(); ui.calMonth=new Date().getMonth(); ui.calSelectedDate=todayIso(); renderAll();" class="btn-secondary px-2.5 py-1 text-xs">Сегодня</button>
                  <button onclick="ui.calMonth--; if(ui.calMonth<0){ui.calMonth=11;ui.calYear--;} renderAll();" class="btn-secondary px-2.5 py-1 text-xs">‹</button>
                  <button onclick="ui.calMonth++; if(ui.calMonth>11){ui.calMonth=0;ui.calYear++;} renderAll();" class="btn-secondary px-2.5 py-1 text-xs">›</button>
                </div>
              </div>
              <div class="grid grid-cols-7 gap-1 text-center font-mono-num text-[10px] mb-1" style="color:var(--muted);">${DAYS_SHORT.map(d => `<div>${d}</div>`).join('')}</div>
              <div class="grid grid-cols-7 gap-1">
                ${cells.map(c => {
                  const evs = allEvs.filter(e => e.date === c.iso);
                  return `
                    <button onclick="ui.calSelectedDate='${c.iso}'; renderAll();" class="min-h-[64px] p-1.5 rounded-[10px] text-left flex flex-col justify-between cursor-pointer"
                      style="background:${c.iso===ui.calSelectedDate?'var(--accent-soft)':'var(--panel)'}; border:1px solid ${c.iso===ui.calSelectedDate?'var(--accent)':'var(--border)'}; opacity:${c.inMonth?1:0.35};">
                      <span class="font-mono-num text-[11px] font-bold" style="${c.iso===t?'color:var(--accent);':''}">${c.day}</span>
                      <div class="space-y-0.5 w-full overflow-hidden">
                        ${evs.slice(0,2).map(e => `<div class="text-[9px] truncate px-1 rounded" style="background:var(--accent-soft); color:var(--accent);">${esc(e.title)}</div>`).join('')}
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            <aside class="lg:col-span-4 card p-4">
              <div class="text-xs font-bold mb-3">${fmtLong(ui.calSelectedDate)}</div>
              <div class="space-y-2">
                ${dayEvs.length === 0 ? `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">Нет событий</div>` : dayEvs.map(e => `
                  <div class="panel p-2.5 text-xs ${e.shootId ? 'cursor-pointer' : ''}" ${e.shootId ? `onclick="openShoot('${e.shootId}')"` : ''}>
                    <div class="flex justify-between"><span class="font-mono-num font-bold" style="color:var(--accent);">${esc(e.time || '')}</span><span style="color:var(--muted);">${esc(e.type || '')}${e.shootId ? ' →' : ''}</span></div>
                    <div class="font-semibold mt-0.5">${esc(e.title)}</div>
                  </div>
                `).join('')}
              </div>
            </aside>
          </div>
        </div>
      `;
    }

    function renderDiary() {
      const sorted = [...(data.diary || [])].sort((a,b) => b.date.localeCompare(a.date));
      return `
        <div class="space-y-5">
          <h1 class="text-2xl font-extrabold">Дневник</h1>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            ${sorted.length === 0 ? `<div class="card p-6 text-xs" style="color:var(--muted);">Закройте день во вкладке «Сегодня», чтобы запись появилась здесь.</div>` : sorted.map(d => {
              const st = effStyle(d.efficiency);
              const isEditing = ui.editingDiaryDate === d.date;
              if (isEditing) {
                return `
                  <article class="card p-4 space-y-2.5 text-xs" style="outline:1px solid var(--accent);">
                    <div class="flex justify-between items-center">
                      <span class="font-bold text-sm">${fmtLong(d.date)}</span>
                      <div class="flex items-center gap-1.5">
                        <span style="color:var(--muted);">%</span>
                        <input id="diary-eff-${d.date}" type="number" min="0" max="100" value="${d.efficiency}" class="input-field w-16 px-2 py-1 font-mono-num" />
                      </div>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span style="color:var(--muted);">Заработано:</span>
                      <input id="diary-earned-${d.date}" type="number" value="${d.earned}" class="input-field w-28 px-2 py-1 font-mono-num" />
                      <span style="color:var(--muted);">֏</span>
                      <label class="flex items-center gap-1.5 cursor-pointer ml-2">
                        <input id="diary-weed-${d.date}" type="checkbox" class="chk-green" ${d.weed ? 'checked' : ''} />
                        <span>✓ ${ICON_POTION}</span>
                      </label>
                    </div>
                    <textarea id="diary-comment-${d.date}" rows="2" placeholder="Комментарий..." class="input-field w-full px-2 py-1.5">${esc(d.comment || '')}</textarea>
                    <div class="flex gap-2 pt-1">
                      <button onclick="saveEditDiary('${d.date}')" class="btn-primary flex-1 py-1.5">Сохранить</button>
                      <button onclick="cancelEditDiary()" class="btn-secondary flex-1 py-1.5">Отмена</button>
                      <button onclick="deleteDiaryEntry('${d.date}')" class="btn-icon btn-icon-danger">✕</button>
                    </div>
                  </article>
                `;
              }
              return `
                <article class="card p-4 space-y-2 text-xs">
                  <div class="flex justify-between items-center">
                    <span class="font-bold text-sm">${fmtLong(d.date)}</span>
                    <div class="flex items-center gap-1.5">
                      <span class="font-mono-num font-bold px-2 py-0.5 rounded" style="color:${st.color}; background:${st.bg};">${d.efficiency}%</span>
                      <button onclick="startEditDiary('${d.date}')" class="btn-icon" title="Редактировать">✎</button>
                    </div>
                  </div>
                  <div class="flex gap-2"><span class="panel px-2 py-0.5 font-mono-num">Заработано: ${fmtNum(d.earned)} ֏</span>${d.weed ? `<span class="px-2 py-0.5 rounded font-bold" style="background:var(--success-soft); color:var(--success);">✓ ${ICON_POTION}</span>` : ''}</div>
                  <p style="color:var(--muted);">${esc(d.comment)}</p>
                </article>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    function renderClients() {
      const t = todayIso();
      return `
        <div class="space-y-5">
          <div class="flex items-center justify-between">
            <h1 class="text-2xl font-extrabold">Client CRM</h1>
            <button onclick="openNewClientModal()" class="btn-primary px-3.5 py-1.5 text-xs">+ Клиент</button>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            ${data.clients.length === 0 ? `<div class="card p-6 text-xs" style="color:var(--muted);">Клиентов пока нет.</div>` : data.clients.map(c => {
              const daysAgo = c.lastContact ? diffDays(c.lastContact, t) : 0;
              return `
                <article class="card p-4 space-y-2.5 text-xs">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <h3 class="text-base font-bold">${esc(c.company)}</h3>
                      <div style="color:var(--muted);">${esc(c.contact || 'Уточнить')} ${c.phone ? '· ' + esc(c.phone) : ''} ${c.telegram ? '· ' + esc(c.telegram) : ''}</div>
                    </div>
                    <span class="font-bold px-2 py-0.5 rounded-[6px] panel">${esc(c.status)}</span>
                  </div>
                  ${c.status !== 'Архив' && daysAgo > 14 ? `<div class="px-2.5 py-1 rounded-[7px] font-semibold" style="background:var(--warning-soft); color:var(--warning);">Нет контакта ${daysAgo} дн.</div>` : ''}
                  <p style="color:var(--muted);">${esc(c.notes || 'Нет заметок')}</p>
                  <div class="flex justify-end gap-1.5 pt-2 border-t" style="border-color:var(--border);">
                    <button onclick="openNewClientModal('${c.id}')" class="btn-secondary px-2.5 py-1">Изменить</button>
                    <button onclick="deleteClient('${c.id}')" class="btn-icon btn-icon-danger">✕</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

