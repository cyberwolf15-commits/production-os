    function switchProjectModalKind(kind) {
      const typeSel = document.getElementById('pm-type');
      const statusSel = document.getElementById('pm-status');
      const repoWrap = document.getElementById('pm-repo-wrap');
      if (!typeSel || !statusSel) return;
      const types = kind === 'dev' ? DEV_TYPES : PROJECT_TYPES;
      const cols = kind === 'dev' ? DEV_KANBAN_COLS : KANBAN_COLS;
      typeSel.innerHTML = types.map(t => `<option>${t}</option>`).join('');
      statusSel.innerHTML = cols.map(c => `<option>${c}</option>`).join('');
      if (repoWrap) repoWrap.classList.toggle('hidden', kind !== 'dev');
    }

    function openNewProjectModal(projId = null, defaultKind = null) {
      const p = projId ? data.projects.find(x => x.id === projId) : null;
      const kind = p ? (isDevProject(p) ? 'dev' : 'video') : (defaultKind || (ui.tab === 'dev' ? 'dev' : 'video'));
      const types = kind === 'dev' ? DEV_TYPES : PROJECT_TYPES;
      const cols = kind === 'dev' ? DEV_KANBAN_COLS : KANBAN_COLS;

      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${p ? 'Редактировать проект' : (kind === 'dev' ? 'Новый проект разработки' : 'Новый видеопроект')}</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="saveProjectForm(event, '${projId || ''}')" class="space-y-2.5">
            <select id="pm-kind" class="input-field w-full px-3 py-2 font-semibold" onchange="switchProjectModalKind(this.value)">
              <option value="video" ${kind==='video'?'selected':''}>🎬 Монтаж / Видеопродакшн</option>
              <option value="dev" ${kind==='dev'?'selected':''}>💻 Разработка (Web / App / AI / Unity)</option>
            </select>
            <input id="pm-name" type="text" required value="${esc(p ? p.name : '')}" placeholder="Название проекта" class="input-field w-full px-3 py-2 text-sm" />
            <div class="grid grid-cols-2 gap-2">
              <input id="pm-client" type="text" value="${esc(p ? p.client || '' : '')}" placeholder="Клиент / Для себя" class="input-field px-3 py-2" />
              <select id="pm-type" class="input-field px-2.5 py-2">${types.map(t => `<option ${p && p.type===t?'selected':''}>${t}</option>`).join('')}</select>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <select id="pm-status" class="input-field px-2.5 py-2">${cols.map(c => `<option ${p && p.status===c?'selected':''}>${c}</option>`).join('')}</select>
              <input id="pm-dead" type="date" value="${p && p.deadline ? p.deadline : ''}" class="input-field px-2.5 py-2 font-mono-num" />
            </div>
            <div id="pm-repo-wrap" class="${kind==='dev'?'':'hidden'}">
              <input id="pm-repo" type="text" value="${esc(p ? p.repoUrl || '' : '')}" placeholder="Ссылка на GitHub / Сайт / Стек (необязательно)" class="input-field w-full px-3 py-2" />
            </div>
            <div class="grid grid-cols-3 gap-2">
              <input id="pm-budget" type="text" value="${p && p.budget !== null ? p.budget : ''}" placeholder="Бюджет (AMD)" class="input-field px-2.5 py-2 font-mono-num" />
              <input id="pm-dep" type="text" value="${p && p.deposit !== null ? p.deposit : ''}" placeholder="Аванс" class="input-field px-2.5 py-2 font-mono-num" />
              <input id="pm-exp" type="text" value="${p ? p.expenses || 0 : 0}" placeholder="Расходы" class="input-field px-2.5 py-2 font-mono-num" />
            </div>
            <div class="flex gap-2 pt-1">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
        </div>
      `);
    }

    function saveProjectForm(e, projId) {
      e.preventDefault();
      const kind = document.getElementById('pm-kind').value;
      const obj = {
        kind,
        name: document.getElementById('pm-name').value.trim(),
        client: document.getElementById('pm-client').value.trim() || (kind === 'dev' ? 'Свой продукт' : 'Уточнить'),
        type: document.getElementById('pm-type').value,
        status: document.getElementById('pm-status').value,
        deadline: document.getElementById('pm-dead').value || null,
        repoUrl: (document.getElementById('pm-repo')?.value || '').trim(),
        budget: parseNum(document.getElementById('pm-budget').value),
        deposit: parseNum(document.getElementById('pm-dep').value),
        expenses: parseNum(document.getElementById('pm-exp').value) || 0
      };
      if (!obj.name) return;
      if (projId) {
        const p = data.projects.find(x => x.id === projId);
        if (p) Object.assign(p, obj);
      } else {
        const defaultStages = kind === 'dev'
          ? [
              { id: uid('st'), title: 'Архитектура / ТЗ', dueDate: todayIso(), done: false },
              { id: uid('st'), title: 'UI/UX дизайн', dueDate: null, done: false },
              { id: uid('st'), title: 'Разработка', dueDate: null, done: false },
              { id: uid('st'), title: 'Тестирование и баги', dueDate: null, done: false },
              { id: uid('st'), title: 'Деплой / Релиз', dueDate: obj.deadline, done: false }
            ]
          : [
              { id: uid('st'), title: 'Отбор материала', dueDate: todayIso(), done: false },
              { id: uid('st'), title: 'Черновая сборка', dueDate: null, done: false },
              { id: uid('st'), title: 'Правки, цвет, звук', dueDate: null, done: false },
              { id: uid('st'), title: 'Экспорт и сдача', dueDate: obj.deadline, done: false }
            ];
        data.projects.unshift({
          id: uid('p'), ...obj, startDate: todayIso(), trackedMinutes: 0, revisions: 0,
          stages: defaultStages, timecodes: [], archive: { path: '', backup1: false, backup2: false }
        });
      }
      closeModal();
      saveData();
      if (!projId) ui.tab = kind === 'dev' ? 'dev' : 'projects';
      renderAll();
      showToast(kind === 'dev' ? 'Проект разработки сохранён' : 'Видеопроект сохранён');
    }

    function deleteProject(id) {
      data.projects = data.projects.filter(x => x.id !== id);
      if (ui.selectedProjectId === id) ui.selectedProjectId = null;
      saveData(); renderAll(); showToast('Проект удалён');
    }

    function toggleProjectStage(projId, stId) {
      const p = data.projects.find(x => x.id === projId);
      if (!p) return;
      const s = (p.stages || []).find(x => x.id === stId);
      if (s) s.done = !s.done;
      saveData(); renderAll();
    }

    function addProjectStage(e, projId) {
      e.preventDefault();
      const inp = document.getElementById('new-stage-title');
      if (!inp || !inp.value.trim()) return;
      const p = data.projects.find(x => x.id === projId);
      if (!p) return;
      if (!p.stages) p.stages = [];
      p.stages.push({ id: uid('st'), title: inp.value.trim(), dueDate: null, done: false });
      saveData(); renderAll();
    }

    function addProjectTimecode(e, projId) {
      e.preventDefault();
      const tc = document.getElementById('tc-t').value.trim() || 'v1.0';
      const text = document.getElementById('tc-txt').value.trim();
      if (!text) return;
      const p = data.projects.find(x => x.id === projId);
      if (!p) return;
      if (!p.timecodes) p.timecodes = [];
      p.timecodes.push({ id: uid('tc'), tc, text, done: false });
      saveData(); renderAll();
    }

    function openNewClientModal(clientId = null) {
      const c = clientId ? data.clients.find(x => x.id === clientId) : null;
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${c ? 'Редактировать клиента' : 'Новый клиент'}</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="saveClientForm(event, '${clientId || ''}')" class="space-y-2.5">
            <input id="cl-company" type="text" required value="${esc(c ? c.company : '')}" placeholder="Компания" class="input-field w-full px-3 py-2 text-sm" />
            <input id="cl-contact" type="text" value="${esc(c ? c.contact : '')}" placeholder="Контактное лицо" class="input-field w-full px-3 py-2" />
            <div class="grid grid-cols-2 gap-2">
              <input id="cl-phone" type="text" value="${esc(c ? c.phone : '')}" placeholder="Телефон" class="input-field px-3 py-2" />
              <input id="cl-tg" type="text" value="${esc(c ? c.telegram : '')}" placeholder="Telegram" class="input-field px-3 py-2" />
            </div>
            <select id="cl-status" class="input-field w-full px-3 py-2">${CLIENT_STATUSES.map(st => `<option ${c && c.status===st?'selected':''}>${st}</option>`).join('')}</select>
            <textarea id="cl-notes" rows="3" placeholder="Заметки" class="input-field w-full p-2.5 resize-none">${esc(c ? c.notes : '')}</textarea>
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
        </div>
      `);
    }

    function saveClientForm(e, clientId) {
      e.preventDefault();
      const obj = {
        company: document.getElementById('cl-company').value.trim(),
        contact: document.getElementById('cl-contact').value.trim() || 'Уточнить',
        phone: document.getElementById('cl-phone').value.trim(),
        telegram: document.getElementById('cl-tg').value.trim(),
        status: document.getElementById('cl-status').value,
        notes: document.getElementById('cl-notes').value.trim(),
        lastContact: todayIso()
      };
      if (!obj.company) return;
      if (clientId) { const c = data.clients.find(x => x.id === clientId); if (c) Object.assign(c, obj); }
      else data.clients.unshift({ id: uid('c'), ...obj });
      closeModal(); saveData(); renderAll(); showToast('Клиент сохранён');
    }

    function deleteClient(id) { data.clients = data.clients.filter(x => x.id !== id); saveData(); renderAll(); showToast('Клиент удалён'); }

    function openNewEventModal() {
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Новое событие</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="saveEventForm(event)" class="space-y-2.5">
            <input id="ev-title" type="text" required placeholder="Название события" class="input-field w-full px-3 py-2 text-sm" />
            <div class="grid grid-cols-2 gap-2">
              <input id="ev-date" type="date" value="${ui.calSelectedDate}" class="input-field px-3 py-2 font-mono-num" />
              <input id="ev-time" type="time" value="12:00" class="input-field px-3 py-2 font-mono-num" />
            </div>
            <select id="ev-type" class="input-field w-full px-3 py-2">
              <option>Съёмка</option><option>Монтаж</option><option>Разработка</option><option>Встреча</option><option>Дедлайн</option><option>Оплата</option><option>Личное</option>
            </select>
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Добавить</button>
            </div>
          </form>
        </div>
      `);
    }

    function saveEventForm(e) {
      e.preventDefault();
      const ev = {
        id: uid('ev'),
        title: document.getElementById('ev-title').value.trim(),
        date: document.getElementById('ev-date').value || todayIso(),
        time: document.getElementById('ev-time').value || '12:00',
        type: document.getElementById('ev-type').value
      };
      if (!ev.title) return;
      data.events.push(ev);
      closeModal(); saveData(); renderAll(); showToast('Событие добавлено');
      if (cloud.gcalToken) pushEventToGoogleCalendar(ev);
    }

