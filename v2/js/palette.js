    // ===== v2: быстрое добавление («+») и поиск/команды (Ctrl+K) =====

    const QUICK_ACTIONS = [
      { id: 'task', name: 'Задача на сегодня', icon: 'task', run: () => openQuickText('task') },
      { id: 'inbox', name: 'Мысль в инбокс', icon: 'inbox', run: () => openQuickText('inbox') },
      { id: 'income', name: 'Доход', icon: 'arrowUp', run: () => openTransactionModal('income') },
      { id: 'expense', name: 'Расход', icon: 'arrowDown', run: () => openTransactionModal('expense') },
      { id: 'video', name: 'Видеопроект', icon: 'film', run: () => openNewProjectModal(null, 'video') },
      { id: 'dev', name: 'Проект разработки', icon: 'code', run: () => openNewProjectModal(null, 'dev') },
      { id: 'shoot', name: 'Съёмка', icon: 'clapper', run: () => openShootModal() },
      { id: 'client', name: 'Клиент', icon: 'users', run: () => openNewClientModal() },
      { id: 'event', name: 'Событие', icon: 'calendar', run: () => openNewEventModal() },
      { id: 'model', name: 'Модель', icon: 'camera', run: () => openModelModal() },
      { id: 'debt', name: 'Долг / счёт', icon: 'wallet', run: () => openDebtModal() },
      { id: 'timer', name: 'Запустить таймер', icon: 'timer', run: () => setTab('today') }
    ];

    function runQuickAction(id) {
      const a = QUICK_ACTIONS.find(x => x.id === id);
      if (!a) return;
      closeModal(); closePalette();
      a.run();
    }

    function openQuickAdd() {
      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold">Быстро добавить</h3>
            <button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button>
          </div>
          <div class="grid grid-cols-3 gap-2">
            ${QUICK_ACTIONS.map(a => `
              <button onclick="runQuickAction('${a.id}')" class="sheet-tile">${icon(a.icon, 22)}<span>${a.name}</span></button>`).join('')}
          </div>
        </div>
      `);
    }

    function openQuickText(kind) {
      const isTask = kind === 'task';
      const left = 3 - (data.tasks || []).length;
      openModal(`
        <form onsubmit="saveQuickText(event, '${kind}')" class="space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold">${isTask ? 'Задача на сегодня' : 'В инбокс'}</h3>
            <button type="button" onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button>
          </div>
          ${isTask ? `<p class="text-xs" style="color:var(--muted);">Главных задач на день — максимум 3. Осталось мест: ${Math.max(0, left)}.</p>` : `<p class="text-xs" style="color:var(--muted);">Запиши мысль, разберёшь позже в Инбоксе.</p>`}
          <input id="quick-text" type="text" required autocomplete="off" placeholder="${isTask ? 'Что важно сделать сегодня?' : 'Идея, дело, ссылка…'}" class="input-field w-full px-3 py-2.5 text-sm" />
          <button type="submit" class="btn-primary w-full py-2.5 text-sm">Добавить</button>
        </form>
      `);
      setTimeout(() => { const el = document.getElementById('quick-text'); if (el) el.focus(); }, 60);
    }

    function saveQuickText(e, kind) {
      e.preventDefault();
      const v = (document.getElementById('quick-text').value || '').trim();
      if (!v) return;
      if (kind === 'task') {
        if ((data.tasks || []).length >= 3) { showToast('Лимит — 3 главные задачи на день'); return; }
        data.tasks.push({ id: uid('t'), title: v, done: false });
        showToast('Задача добавлена в Сегодня');
      } else {
        data.inbox.unshift({ id: uid('in'), text: v });
        showToast('Записано в Инбокс');
      }
      closeModal(); saveData(); renderAll();
    }

    // ---------- Палитра команд ----------
    const palette = { open: false, query: '', items: [], active: 0 };

    function ensurePaletteEl() {
      let el = document.getElementById('palette');
      if (el) return el;
      el = document.createElement('div');
      el.id = 'palette';
      el.className = 'palette-backdrop no-print';
      el.innerHTML = `
        <div class="palette" role="dialog" aria-label="Поиск и команды">
          <div class="palette-input-row">
            ${icon('search', 18)}
            <input id="paletteInput" type="text" autocomplete="off" placeholder="Раздел, проект, клиент, модель или действие…" />
            <kbd class="kbd">Esc</kbd>
          </div>
          <div id="paletteList" class="palette-list"></div>
        </div>`;
      el.addEventListener('mousedown', (e) => { if (e.target === el) closePalette(); });
      document.body.appendChild(el);
      const inp = el.querySelector('#paletteInput');
      inp.addEventListener('input', () => { palette.query = inp.value; palette.active = 0; renderPaletteList(); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); movePalette(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); movePalette(-1); }
        else if (e.key === 'Enter') { e.preventDefault(); runPaletteItem(palette.active); }
        else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
      });
      return el;
    }

    function openPalette() {
      const el = ensurePaletteEl();
      palette.open = true; palette.query = ''; palette.active = 0;
      el.classList.add('open');
      const inp = el.querySelector('#paletteInput');
      inp.value = '';
      renderPaletteList();
      setTimeout(() => inp.focus(), 20);
    }

    function closePalette() {
      const el = document.getElementById('palette');
      if (el) el.classList.remove('open');
      palette.open = false;
    }

    function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е'); }

    function buildPaletteItems(q) {
      const nq = norm(q).trim();
      const match = (...parts) => !nq || parts.some(p => norm(p).includes(nq));
      const groups = [];

      const sections = [];
      NAV_GROUPS.forEach(g => g.items.forEach(it => { if (match(it.name, g.title)) sections.push({ icon: it.icon, title: it.name, sub: g.title, run: () => setTab(it.id) }); }));
      if (match('Настройки')) sections.push({ icon: 'settings', title: 'Настройки', sub: 'Система', run: () => setTab('settings') });

      const actions = QUICK_ACTIONS.filter(a => match(a.name, 'добавить новый новая создать')).map(a => ({ icon: a.icon, title: `Добавить: ${a.name}`, sub: 'Действие', run: a.run }));
      if (match('тема светлая тёмная темная')) actions.push({ icon: ui.theme === 'dark' ? 'sun' : 'moon', title: ui.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему', sub: 'Действие', run: () => toggleTheme() });

      if (nq) {
        const projects = (data.projects || []).filter(p => match(p.name, p.client, p.type, p.status)).slice(0, 6).map(p => ({
          icon: isDevProject(p) ? 'code' : 'film', title: p.name || 'Без названия', sub: [p.client, p.status].filter(Boolean).join(' · '),
          run: () => { setTab(isDevProject(p) ? 'dev' : 'projects'); ui.selectedProjectId = p.id; renderAll(); }
        }));
        const clients = (data.clients || []).filter(c => match(c.company, c.contact, c.phone, c.telegram, c.notes)).slice(0, 5).map(c => ({
          icon: 'users', title: c.company || c.contact || 'Клиент', sub: [c.contact, c.phone, c.status].filter(Boolean).join(' · ') || 'Клиент', run: () => { setTab('clients'); openNewClientModal(c.id); }
        }));
        const models = (data.models || []).filter(m => match(m.name, m.contact, m.note)).slice(0, 6).map(m => ({
          icon: 'camera', title: m.name, sub: `${fmtNum(m.price)} ֏`, run: () => { setTab('models'); openModelModal(m.id); }
        }));
        const shoots = (data.shoots || []).filter(s => match(s.title, s.location, s.notes)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map(s => ({
          icon: 'clapper', title: s.title, sub: `${fmtShort(s.date)}${s.location ? ' · ' + s.location : ''} · ${s.status || ''}`, run: () => openShoot(s.id)
        }));
        const calls = (data.calls || []).filter(c => match(c.title, c.who, c.summary, ...(c.agreements || []), ...(c.tasks || []), ...(c.money || []))).slice(0, 5).map(c => ({
          icon: 'phone', title: c.title || 'Звонок', sub: `${c.date ? fmtShort(c.date) : ''}${c.who ? ' · ' + c.who : ''}`, run: () => openCall(c.id)
        }));
        const devTasks = [];
        (data.projects || []).filter(p => p.devCenter).forEach(p => (p.devTasks || []).filter(t => match(t.title, t.notes)).slice(0, 6).forEach(t => devTasks.push({
          icon: 'code', title: t.title, sub: `${p.name} · ${DC_STATUS_NAME[t.status] || ''}`, run: () => { setTab('dev'); ui.selectedProjectId = p.id; ui.dcTab = 'tasks'; renderAll(); openDcForm(p.id, 'devTasks', t.id); }
        })));
        const tasks = [...(data.tasks || []), ...(data.tomorrowTasks || [])].filter(t => match(t.title)).slice(0, 5).map(t => ({
          icon: 'task', title: t.title, sub: t.done ? 'Задача · выполнена' : 'Задача', run: () => setTab('today')
        }));
        const inbox = (data.inbox || []).filter(i => match(i.text)).slice(0, 5).map(i => ({ icon: 'inbox', title: i.text, sub: 'Инбокс', run: () => setTab('inbox') }));
        const diary = (data.diary || []).filter(d => match(d.comment, d.date)).slice(0, 4).map(d => ({ icon: 'book', title: fmtLong(d.date), sub: d.comment || 'Дневник', run: () => setTab('diary') }));
        if (projects.length) groups.push(['Проекты', projects]);
        if (shoots.length) groups.push(['Съёмки', shoots]);
        if (calls.length) groups.push(['Звонки', calls]);
        if (devTasks.length) groups.push(['Задачи разработки', devTasks.slice(0, 8)]);
        if (clients.length) groups.push(['Клиенты', clients]);
        if (models.length) groups.push(['Модели', models]);
        if (tasks.length) groups.push(['Задачи', tasks]);
        if (inbox.length) groups.push(['Инбокс', inbox]);
        if (diary.length) groups.push(['Дневник', diary]);
      }
      if (actions.length) groups.unshift(['Действия', nq ? actions : actions.slice(0, 5)]);
      if (sections.length) groups.unshift(['Разделы', sections]);
      return groups;
    }

    function renderPaletteList() {
      const list = document.getElementById('paletteList');
      if (!list) return;
      const groups = buildPaletteItems(palette.query);
      palette.items = [];
      if (!groups.length) {
        list.innerHTML = `<div class="palette-empty">Ничего не найдено</div>`;
        return;
      }
      list.innerHTML = groups.map(([title, items]) => `
        <div class="palette-group">${title}</div>
        ${items.map(it => {
          const i = palette.items.push(it) - 1;
          return `<button class="palette-item ${i === palette.active ? 'active' : ''}" data-i="${i}" onmousemove="setPaletteActive(${i})" onclick="runPaletteItem(${i})">
            ${icon(it.icon, 17)}<span class="flex-1 min-w-0"><span class="block truncate font-semibold">${esc(it.title)}</span>${it.sub ? `<span class="block truncate text-[11px]" style="color:var(--muted);">${esc(it.sub)}</span>` : ''}</span>
          </button>`;
        }).join('')}`).join('');
    }

    function setPaletteActive(i) {
      if (palette.active === i) return;
      palette.active = i;
      document.querySelectorAll('#paletteList .palette-item').forEach(b => b.classList.toggle('active', Number(b.dataset.i) === i));
    }

    function movePalette(d) {
      if (!palette.items.length) return;
      const i = (palette.active + d + palette.items.length) % palette.items.length;
      setPaletteActive(i);
      const btn = document.querySelector(`#paletteList .palette-item[data-i="${i}"]`);
      if (btn) btn.scrollIntoView({ block: 'nearest' });
    }

    function runPaletteItem(i) {
      const it = palette.items[i];
      if (!it) return;
      closePalette();
      it.run();
    }

    // Горячие клавиши: Ctrl/Cmd+K или «/» — поиск; Esc — закрыть окно
    document.addEventListener('keydown', (e) => {
      const typing = e.target && e.target.matches && e.target.matches('input,textarea,select,[contenteditable]');
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) {
        e.preventDefault();
        if (!cloud.user) return;
        palette.open ? closePalette() : openPalette();
        return;
      }
      if (e.key === '/' && !typing && cloud.user && !palette.open) { e.preventDefault(); openPalette(); return; }
      if (e.key === 'Escape' && !palette.open) {
        const b = document.getElementById('modalBackdrop');
        if (b && !b.classList.contains('hidden')) closeModal();
      }
    });
