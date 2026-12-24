    function renderInbox() {
      return `
        <div class="space-y-5">
          <h1 class="text-2xl font-extrabold">Инбокс (Парковка идей)</h1>
          <form onsubmit="event.preventDefault(); const v=document.getElementById('in-add').value.trim(); if(v){data.inbox.unshift({id:uid('in'),text:v}); saveData(); renderAll();}" class="flex gap-2">
            <input id="in-add" type="text" placeholder="Новая идея..." class="input-field flex-1 px-3 py-2 text-sm" />
            <button type="submit" class="btn-primary px-4 py-2 text-xs">Добавить</button>
          </form>
          <div class="space-y-2">
            ${[...data.inbox].sort((a, b) => (b.createdAt ? 1 : 0) - (a.createdAt ? 1 : 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map(i => `
              <div class="card p-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span>${esc(i.text)}${i.source === 'telegram' ? ' <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] align-middle" style="background:var(--blue-soft); color:var(--blue);">Telegram</span>' : ''}</span>
                <div class="flex gap-1.5 shrink-0">
                  <button onclick="if(data.tasks.length>=3){showToast('В Сегодня уже 3 задачи');return;} data.tasks.push({id:uid('t'),title:data.inbox.find(x=>x.id==='${i.id}').text,done:false}); data.inbox=data.inbox.filter(x=>x.id!=='${i.id}'); saveData(); renderAll(); showToast('Перенесено в Сегодня');" class="btn-secondary px-2.5 py-1 text-xs">В Сегодня</button>
                  <button onclick="data.inbox=data.inbox.filter(x=>x.id!=='${i.id}'); saveData(); renderAll();" class="btn-icon btn-icon-danger text-xs">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    function renderSettings() {
      const userEmail = cloud.user ? cloud.user.email : '';
      const userName = cloud.user ? (cloud.user.displayName || 'Владелец') : '';
      const userPhoto = cloud.user && cloud.user.photoURL
        ? `<img src="${esc(cloud.user.photoURL)}" alt="" class="w-9 h-9 rounded-full object-cover shrink-0" referrerpolicy="no-referrer" />`
        : `<div class="w-9 h-9 rounded-full flex items-center justify-center font-bold shrink-0" style="background:var(--accent-soft);color:var(--accent);">${esc((userEmail || 'U')[0].toUpperCase())}</div>`;

      return `
        <div class="space-y-5 max-w-xl">
          <h1 class="text-2xl font-extrabold">Настройки</h1>

          <div class="card p-4 space-y-3 text-xs">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-12 h-12 rounded-[12px] shrink-0 flex items-center justify-center shadow-md" style="background:#0E0E12; border:1px solid var(--border);">
                  <div class="w-6 h-6 rounded-full flex items-center justify-center" style="border:2px solid var(--accent);"><div class="w-2.5 h-2.5 rounded-full" style="background:var(--accent);"></div></div>
                </div>
                <div class="min-w-0">
                  <div class="font-bold text-sm">Ярлык на телефон</div>
                  <div style="color:var(--muted);">Безопасный режим без динамического PWA-манифеста</div>
                </div>
              </div>
              <span class="font-mono-num text-[10px] font-bold px-2 py-1 rounded-[6px] shrink-0" style="background:var(--success-soft); color:var(--success);">SAFE</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button onclick="downloadAppIcon()" class="btn-secondary px-3 py-2">Скачать иконку (512×512 PNG)</button>
            </div>
          </div>

          <div class="card p-4 space-y-3 text-xs">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-3 min-w-0">
                ${userPhoto}
                <div class="min-w-0">
                  <div class="font-bold text-sm truncate">${esc(userName)}</div>
                  <div class="truncate" style="color:var(--muted);">${esc(userEmail)}</div>
                </div>
              </div>
              <button onclick="signOutApp()" class="btn-secondary px-3 py-1.5 shrink-0" style="color:var(--danger);">Выйти</button>
            </div>
          </div>

          <div class="card p-4 space-y-3 text-xs">
            <div class="font-bold text-sm">Резервное копирование и импорт (JSON)</div>
            <p style="color:var(--muted);">Экспортируйте базу в JSON или загрузите данные файлом / текстом. После загрузки данные автоматически синхронизируются с Firebase.</p>
            <div class="flex flex-wrap gap-2">
              <button onclick="exportJsonBackup()" class="btn-primary px-3.5 py-2">Экспорт JSON</button>
              <label class="btn-secondary px-3.5 py-2 cursor-pointer">Импорт файла<input type="file" accept=".json,.md,.txt" class="hidden" onchange="importJsonFile(event)" /></label>
              <button onclick="openPasteJsonModal()" class="btn-secondary px-3.5 py-2">Вставить JSON</button>
            </div>
          </div>

          <div class="card p-4 space-y-4 text-xs">
            <div>
              <div class="font-bold text-sm">🖥 Источники работы (Windows-трекер)</div>
              <p class="mt-0.5" style="color:var(--muted);">Ключевые слова из заголовков окон. Автоматически синхронизируются с <code>tracker.py</code>.</p>
            </div>

            <div class="space-y-2">
              <div class="font-bold" style="color:var(--accent);">🎬 Видео / Монтаж</div>
              <div class="flex flex-wrap gap-1.5">
                ${(data.videoKeywords || DEFAULT_VIDEO_KEYWORDS).map((kw, i) => `
                  <span class="panel px-2 py-1 inline-flex items-center gap-1.5 font-mono-num text-[11px]">
                    <span>${esc(kw)}</span>
                    <button onclick="removeTrackerKeyword('video', ${i})" class="opacity-60 hover:opacity-100 cursor-pointer" style="color:var(--danger);">✕</button>
                  </span>
                `).join('')}
              </div>
              <form onsubmit="event.preventDefault(); addTrackerKeyword('video');" class="flex gap-2">
                <input id="kw-inp-video" type="text" placeholder="Например: capcut, lightroom…" class="input-field flex-1 px-2.5 py-1.5" />
                <button type="submit" class="btn-primary px-3 py-1.5">Добавить</button>
              </form>
            </div>

            <div class="space-y-2 pt-2 border-t" style="border-color:var(--border);">
              <div class="font-bold" style="color:var(--blue);">💻 Разработка / Dev</div>
              <div class="flex flex-wrap gap-1.5">
                ${(data.devKeywords || DEFAULT_DEV_KEYWORDS).map((kw, i) => `
                  <span class="panel px-2 py-1 inline-flex items-center gap-1.5 font-mono-num text-[11px]">
                    <span>${esc(kw)}</span>
                    <button onclick="removeTrackerKeyword('dev', ${i})" class="opacity-60 hover:opacity-100 cursor-pointer" style="color:var(--danger);">✕</button>
                  </span>
                `).join('')}
              </div>
              <form onsubmit="event.preventDefault(); addTrackerKeyword('dev');" class="flex gap-2">
                <input id="kw-inp-dev" type="text" placeholder="Например: figma, notion, chatgpt…" class="input-field flex-1 px-2.5 py-1.5" />
                <button type="submit" class="btn-primary px-3 py-1.5">Добавить</button>
              </form>
            </div>
          </div>
        </div>
      `;
    }

