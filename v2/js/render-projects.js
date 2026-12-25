    function renderProjectsSection(kind) {
      const isDev = kind === 'dev';
      const title = isDev ? 'Разработка' : 'Проекты (Монтаж)';
      const cols = isDev ? DEV_KANBAN_COLS : KANBAN_COLS;
      const viewKey = isDev ? 'devView' : 'projView';
      const viewMode = ui[viewKey];
      const accent = isDev ? 'var(--blue)' : 'var(--accent)';
      const accentSoft = isDev ? 'var(--blue-soft)' : 'var(--accent-soft)';
      const list = data.projects.filter(p => isDev ? isDevProject(p) : !isDevProject(p));

      if (ui.selectedProjectId) {
        const p = data.projects.find(x => x.id === ui.selectedProjectId);
        if (!p) { ui.selectedProjectId = null; return renderProjectsSection(kind); }
        const pDev = isDevProject(p);
        if (pDev && p.devCenter) return renderDevCenter(p);
        const hours = (p.trackedMinutes || 0) / 60;
        const profit = p.budget !== null ? (p.budget - (p.expenses || 0)) : null;
        const rate = profit !== null && hours > 0 ? Math.round(profit / hours) : null;

        return `
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <button onclick="ui.selectedProjectId=null; renderAll();" class="btn-secondary px-3 py-1.5 text-xs">← ${pDev ? 'Вся разработка' : 'Все видеопроекты'}</button>
              <div class="flex gap-2">
                ${pDev ? `<button onclick="dcEnable('${p.id}')" class="btn-primary px-3 py-1.5 text-xs">Открыть центр разработки</button>` : ''}
                <button onclick="openNewProjectModal('${p.id}')" class="btn-secondary px-3 py-1.5 text-xs">Изменить</button>
                <button onclick="deleteProject('${p.id}')" class="btn-secondary px-3 py-1.5 text-xs" style="color:var(--danger);">Удалить</button>
              </div>
            </div>

            <div class="card p-5 space-y-5">
              <div>
                <div class="flex flex-wrap gap-1.5 mb-1">
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded-[6px]" style="background:${pDev ? 'var(--blue-soft)' : 'var(--accent-soft)'}; color:${pDev ? 'var(--blue)' : 'var(--accent)'};">${esc(p.type)}</span>
                  <span class="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] panel">${esc(p.status)}</span>
                </div>
                <h1 class="text-xl font-extrabold">${pDev ? '💻 ' : '🎬 '}${esc(p.name)}</h1>
                <div class="text-xs mt-0.5" style="color:var(--muted);">Клиент: ${esc(p.client || 'Уточнить')} · Дедлайн: ${fmtShort(p.deadline)}</div>
                ${p.repoUrl ? `<div class="text-xs mt-1 font-mono-num" style="color:var(--blue);">${esc(p.repoUrl)}</div>` : ''}
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div class="panel p-3"><div style="color:var(--muted);">Бюджет</div><div class="font-mono-num font-bold text-sm mt-0.5">${fmtNum(p.budget)} ֏</div></div>
                <div class="panel p-3"><div style="color:var(--muted);">Аванс</div><div class="font-mono-num font-bold text-sm mt-0.5">${fmtNum(p.deposit)} ֏</div></div>
                <div class="panel p-3"><div style="color:var(--muted);">Часы</div><div class="font-mono-num font-bold text-sm mt-0.5">${hours.toFixed(1)} ч</div></div>
                <div class="panel p-3"><div style="color:var(--muted);">Ставка в час</div><div class="font-mono-num font-bold text-sm mt-0.5" style="color:${accent};">${rate !== null ? fmtNum(rate) + ' ֏/ч' : 'Уточнить'}</div></div>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div class="space-y-2">
                  <h3 class="text-xs font-bold uppercase" style="color:var(--muted);">Этапы пайплайна</h3>
                  ${(p.stages||[]).map((s, idx) => `
                    <label class="panel p-2.5 flex items-center justify-between text-xs cursor-pointer">
                      <span class="flex items-center gap-2"><input type="checkbox" class="chk" ${s.done?'checked':''} onchange="toggleProjectStage('${p.id}','${s.id}')" /><span class="${s.done?'line-through opacity-50':''}">${idx+1}. ${esc(s.title)}</span></span>
                      <span class="font-mono-num text-[10px]" style="color:var(--muted);">${fmtShort(s.dueDate)}</span>
                    </label>
                  `).join('')}
                  <form onsubmit="addProjectStage(event,'${p.id}')" class="flex gap-1.5 pt-1">
                    <input id="new-stage-title" type="text" placeholder="Новый этап..." class="input-field flex-1 px-2.5 py-1.5 text-xs" />
                    <button type="submit" class="btn-primary px-3 py-1.5 text-xs">+</button>
                  </form>
                </div>

                <div class="space-y-2">
                  <h3 class="text-xs font-bold uppercase" style="color:var(--muted);">${pDev ? 'Задачи / Баги / Релизы' : 'Правки по таймкодам'}</h3>
                  ${(p.timecodes||[]).map((n, idx) => `
                    <label class="panel p-2.5 flex items-center gap-2 text-xs cursor-pointer">
                      <input type="checkbox" class="chk" ${n.done?'checked':''} onchange="data.projects.find(x=>x.id==='${p.id}').timecodes[${idx}].done=!data.projects.find(x=>x.id==='${p.id}').timecodes[${idx}].done; saveData(); renderAll();" />
                      <span class="font-mono-num font-bold" style="color:${accent};">${esc(n.tc)}</span>
                      <span class="${n.done?'line-through opacity-50':''}">${esc(n.text)}</span>
                    </label>
                  `).join('')}
                  <form onsubmit="addProjectTimecode(event,'${p.id}')" class="flex gap-1.5 pt-1">
                    <input id="tc-t" type="text" placeholder="${pDev ? 'v1.0' : '00:42'}" class="input-field w-16 px-2 py-1.5 text-xs font-mono-num" />
                    <input id="tc-txt" type="text" placeholder="${pDev ? 'Фича или баг...' : 'Описание правки...'}" class="input-field flex-1 px-2.5 py-1.5 text-xs" />
                    <button type="submit" class="btn-primary px-3 py-1.5 text-xs">+</button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        `;
      }

      const activeCol = isDev ? 'В разработке' : 'В монтаже';
      const wip = list.filter(p => p.status === activeCol).length;

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h1 class="text-2xl font-extrabold">${title}</h1>
            <div class="flex gap-2">
              <div class="flex gap-1 p-1 rounded-[9px] panel">
                <button onclick="ui.${viewKey}='list'; renderAll();" class="px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer" style="${viewMode==='list'?'background:var(--accent);color:var(--accent-ink);':'color:var(--muted);'}">Список</button>
                <button onclick="ui.${viewKey}='kanban'; renderAll();" class="px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer" style="${viewMode==='kanban'?'background:var(--accent);color:var(--accent-ink);':'color:var(--muted);'}">Канбан</button>
              </div>
              <button onclick="openNewProjectModal(null, '${kind}')" class="btn-primary px-3.5 py-1.5 text-xs">+ ${isDev ? 'Разработка' : 'Проект'}</button>
            </div>
          </div>

          ${!isDev && wip > 3 ? `<div class="p-3 rounded-[10px] text-xs font-bold" style="background:var(--danger-soft); border:1px solid var(--danger); color:var(--danger);">⚠ WIP-лимит превышен: в монтаже ${wip} проекта (рекомендуется не более 3).</div>` : ''}

          ${viewMode === 'kanban' ? `
            <div class="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
              ${cols.map(col => {
                const items = list.filter(p => p.status === col);
                return `
                  <div class="card p-3 min-h-[240px]">
                    <div class="flex justify-between text-xs font-bold pb-2 mb-2 border-b" style="border-color:var(--border);"><span>${col}</span><span class="font-mono-num" style="color:var(--muted);">${items.length}</span></div>
                    <div class="space-y-2">
                      ${items.map(p => `
                        <div onclick="ui.selectedProjectId='${p.id}'; renderAll();" class="panel p-2.5 cursor-pointer hover:border-[var(--accent)]">
                          <div class="text-[10px] font-bold" style="color:${accent};">${esc(p.type)}</div>
                          <div class="text-xs font-bold mt-0.5">${esc(p.name)}</div>
                          <div class="font-mono-num text-[10px] mt-1" style="color:var(--muted);">${fmtShort(p.deadline)}</div>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              ${list.length === 0 ? `<div class="card p-6 text-xs" style="color:var(--muted);">${isDev ? 'Проектов разработки пока нет. Нажмите «+ Разработка».' : 'Видеопроектов пока нет. Нажмите «+ Проект».'}</div>` : list.map(p => {
                const totalSt = (p.stages || []).length;
                const doneSt = (p.stages || []).filter(s => s.done).length;
                const pct = p.devCenter ? dcProgress(p) : (totalSt ? Math.round((doneSt / totalSt) * 100) : 0);
                const dcNext = p.devCenter ? dcNextTask(p) : null;
                return `
                  <article onclick="ui.selectedProjectId='${p.id}'; renderAll();" class="card p-4 cursor-pointer hover:border-[var(--accent)] space-y-3">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-[5px]" style="background:${accentSoft}; color:${accent};">${esc(p.type)}</span>
                        <span class="text-[10px] font-semibold px-2 py-0.5 rounded-[5px] panel ml-1">${esc(p.status)}</span>
                        <h3 class="text-base font-bold mt-1.5">${esc(p.name)}</h3>
                        <div class="text-xs" style="color:var(--muted);">${esc(p.client || '')}</div>
                      </div>
                      <span class="font-mono-num text-xs" style="color:${p.deadline && p.deadline <= todayIso() ? 'var(--danger)' : 'var(--muted)'};">${fmtShort(p.deadline)}</span>
                    </div>
                    <div>
                      <div class="flex justify-between text-[11px] mb-1" style="color:var(--muted);"><span>${p.devCenter ? 'Готовность (центр разработки)' : 'Прогресс этапов'}</span><span class="font-mono-num">${p.devCenter ? pct + '%' : `${doneSt}/${totalSt} (${pct}%)`}</span></div>
                      <div class="w-full h-1.5 rounded-full" style="background:var(--panel);"><div class="h-full rounded-full" style="width:${pct}%; background:${accent};"></div></div>
                    </div>
                    ${dcNext ? `<div class="text-[11.5px]" style="color:var(--muted);">Следующая задача: <span style="color:var(--text);">${esc(dcNext.title)}</span></div>` : ''}
                  </article>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    }

    function renderProjects() { return renderProjectsSection('video'); }
    function renderDev() { return renderProjectsSection('dev'); }

