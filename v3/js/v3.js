    // ===== Production OS v3: новые механики поверх v2 =====
    const __closeModalRaw = closeModal;

    // ---------- Свои окна вместо системных confirm/prompt ----------
    function askConfirm(message, okLabel = 'Да', danger = false) {
      return new Promise(resolve => {
        window.__askResolve = (v) => { window.__askResolve = null; __closeModalRaw(); resolve(v); };
        openModal(`
          <div class="space-y-4">
            <p class="text-[14px] leading-relaxed whitespace-pre-wrap">${esc(message)}</p>
            <div class="grid grid-cols-2 gap-2">
              <button onclick="__askResolve(false)" class="btn-secondary py-2.5 text-sm">Отмена</button>
              <button onclick="__askResolve(true)" class="btn-primary py-2.5 text-sm" ${danger ? 'style="background:var(--danger);"' : ''}>${esc(okLabel)}</button>
            </div>
          </div>`);
      });
    }
    function askPrompt(message, value = '') {
      return new Promise(resolve => {
        window.__askResolve = (v) => { window.__askResolve = null; __closeModalRaw(); resolve(v); };
        openModal(`
          <form onsubmit="event.preventDefault(); __askResolve(document.getElementById('ask-input').value)" class="space-y-3">
            <p class="text-[14px] leading-relaxed whitespace-pre-wrap">${esc(message)}</p>
            <textarea id="ask-input" rows="3" class="input-field w-full px-3 py-2 text-sm">${esc(value)}</textarea>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" onclick="__askResolve(null)" class="btn-secondary py-2.5 text-sm">Отмена</button>
              <button type="submit" class="btn-primary py-2.5 text-sm">Сохранить</button>
            </div>
          </form>`);
        setTimeout(() => { const el = document.getElementById('ask-input'); if (el) el.focus(); }, 60);
      });
    }

    // ---------- «Отменить» после любого удаления ----------
    // Вопрос «Вы уверены?» больше не нужен: удаление происходит сразу, а 10 секунд его можно отменить.
    const __nativeConfirm = window.confirm.bind(window);
    window.confirm = (msg) => /удалит|удалени/i.test(String(msg)) ? true : __nativeConfirm(msg);

    const UNDO = { snap: null, timer: null };
    function showUndo(label) {
      let el = document.getElementById('undoToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'undoToast';
        el.className = 'undo-toast no-print';
        document.body.appendChild(el);
      }
      el.innerHTML = `<span>${esc(label)}</span><button onclick="runUndo()">${icon('undo', 15)}Отменить</button>`;
      el.classList.add('show');
      clearTimeout(UNDO.timer);
      UNDO.timer = setTimeout(() => { el.classList.remove('show'); UNDO.snap = null; }, 10000);
    }
    function runUndo() {
      if (!UNDO.snap) return;
      data = normalizeData(JSON.parse(UNDO.snap));
      UNDO.snap = null;
      const el = document.getElementById('undoToast'); if (el) el.classList.remove('show');
      saveData(); renderAll(); showToast('Восстановлено');
    }
    function wrapUndoable(name, label) {
      const fn = window[name];
      if (typeof fn !== 'function' || fn.__undo) return;
      const wrapped = function (...args) {
        const before = JSON.stringify(data);
        const done = () => { if (JSON.stringify(data) !== before) { UNDO.snap = before; showUndo(label); } };
        const r = fn.apply(this, args);
        if (r && typeof r.then === 'function') return r.then(v => { done(); return v; });
        done(); return r;
      };
      wrapped.__undo = true;
      window[name] = wrapped;
    }
    [
      ['deleteTask', 'Задача удалена'], ['deleteTransaction', 'Операция удалена'], ['deleteDebt', 'Долг удалён'],
      ['deleteModel', 'Модель удалена'], ['deleteProject', 'Проект удалён'], ['deleteClient', 'Клиент удалён'],
      ['deleteShoot', 'Съёмка удалена'], ['removeShootCrew', 'Удалено из группы'], ['deleteDiaryEntry', 'Запись дневника удалена'],
      ['deleteCall', 'Звонок удалён'], ['dcDelete', 'Удалено'], ['deleteInboxItem', 'Удалено из инбокса'],
      ['removeInbox', 'Удалено из инбокса'], ['deleteEvent', 'Событие удалено'], ['deleteEstimate', 'Смета удалена'],
      ['deleteEquipment', 'Техника удалена'], ['clearTodayTimeblocks', 'План дня очищен'], ['deletePlannedTask', 'Задача удалена']
    ].forEach(([n, l]) => wrapUndoable(n, l));

    // ---------- Свайпы на телефоне ----------
    (function initSwipe() {
      let st = null;
      document.addEventListener('touchstart', (e) => {
        const el = e.target.closest('[data-swipe-right],[data-swipe-left]');
        if (!el) return;
        st = { el, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: null };
      }, { passive: true });
      document.addEventListener('touchmove', (e) => {
        if (!st) return;
        const dx = e.touches[0].clientX - st.x, dy = e.touches[0].clientY - st.y;
        if (st.lock === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) st.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (st.lock !== 'x') return;
        st.dx = dx;
        st.el.style.transform = `translateX(${dx}px)`;
        st.el.style.background = dx > 0 ? 'var(--success-soft)' : 'var(--danger-soft)';
      }, { passive: true });
      document.addEventListener('touchend', () => {
        if (!st) return;
        const { el, dx, lock } = st; st = null;
        el.style.transition = 'transform .18s'; el.style.transform = ''; el.style.background = '';
        setTimeout(() => { el.style.transition = ''; }, 200);
        if (lock !== 'x' || Math.abs(dx) < 90) return;
        const code = el.getAttribute(dx > 0 ? 'data-swipe-right' : 'data-swipe-left');
        if (code) { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {} new Function(code)(); }
      });
    })();

    // ---------- Разбор фраз: «завтра в 15:00 созвон с Арамом по Nor Avan» ----------
    const NL_MONTHS = ['январ', 'феврал', 'март', 'апрел', 'ма', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
    const NL_DOW = [['понедельник', 'пн'], ['вторник', 'вт'], ['сред', 'ср'], ['четверг', 'чт'], ['пятниц', 'пт'], ['суббот', 'сб'], ['воскресень', 'вс']];
    function nlNorm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е'); }
    function nlIso(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }

    function parseNatural(text) {
      let t = ' ' + String(text || '').trim() + ' ';
      const out = { title: '', date: '', time: '', kind: 'task', amount: 0, projectId: '', clientId: '', matched: [] };
      const now = new Date(); now.setHours(12, 0, 0, 0);
      const cut = (re) => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m; };

      // деньги: «расход 15000 аренда света», «доход 250000 Nor Avan»
      let m = cut(/\s(расход|потратил[аи]?|заплатил[аи]?|купил[аи]?|доход|получил[аи]?|оплата от)\s+([\d\s]{2,})(?:\s*(?:драм|дрм|֏|amd))?\s/i);
      if (m) { out.kind = /доход|получил|оплата от/i.test(m[1]) ? 'income' : 'expense'; out.amount = Number(m[2].replace(/\s/g, '')); }

      // дата
      if ((m = cut(/\s(послезавтра)\s/i))) { const d = new Date(now); d.setDate(d.getDate() + 2); out.date = nlIso(d); }
      else if ((m = cut(/\s(завтра)\s/i))) { const d = new Date(now); d.setDate(d.getDate() + 1); out.date = nlIso(d); }
      else if ((m = cut(/\s(сегодня)\s/i))) out.date = nlIso(now);
      else if ((m = cut(/\sчерез\s+(\d+|неделю|день)\s*(дн[еяй]*|недел[июь]*)?\s/i))) {
        const n = /недел/i.test(m[1] + (m[2] || '')) ? 7 * (Number(m[1]) || 1) : (Number(m[1]) || 1);
        const d = new Date(now); d.setDate(d.getDate() + n); out.date = nlIso(d);
      } else if ((m = cut(/\s(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\s/))) {
        let y = m[3] ? Number(m[3]) : now.getFullYear(); if (y < 100) y += 2000;
        const d = new Date(y, Number(m[2]) - 1, Number(m[1]), 12);
        if (!m[3] && d < now) d.setFullYear(d.getFullYear() + 1);
        out.date = nlIso(d);
      } else if ((m = cut(new RegExp('\\s(\\d{1,2})\\s+(' + NL_MONTHS.join('|') + ')[а-я]*\\s', 'i')))) {
        const mi = NL_MONTHS.findIndex(x => nlNorm(m[2]).startsWith(x));
        const d = new Date(now.getFullYear(), mi, Number(m[1]), 12);
        if (d < now) d.setFullYear(d.getFullYear() + 1);
        out.date = nlIso(d);
      } else {
        for (let i = 0; i < 7 && !out.date; i++) {
          const re = new RegExp('\\s(?:в|во|к)?\\s*(' + NL_DOW[i][0] + '[а-я]*|' + NL_DOW[i][1] + ')\\.?\\s', 'i');
          if ((m = cut(re))) {
            const d = new Date(now); const cur = (d.getDay() + 6) % 7;
            let add = (i - cur + 7) % 7; if (add === 0) add = 7;
            d.setDate(d.getDate() + add); out.date = nlIso(d);
          }
        }
      }
      // время
      if ((m = cut(/\s(?:в|к|на)?\s*(\d{1,2})[:.](\d{2})\s/i))) out.time = `${pad2(Number(m[1]))}:${m[2]}`;
      else if ((m = cut(/\s(?:в|к)\s+(\d{1,2})\s*(?:ч|час[аов]*)?\s*(утра|дня|вечера|ночи)?\s/i))) {
        let h = Number(m[1]); if (/вечера|дня/i.test(m[2] || '') && h < 12) h += 12; if (!m[2] && h >= 1 && h <= 7) h += 12;
        if (h < 24) out.time = `${pad2(h)}:00`;
      }
      // проект и клиент — по началу слова (Арамом → Арам)
      const hay = nlNorm(t);
      const hit = (name) => {
        const n = nlNorm(name).trim(); if (n.length < 3) return 0;
        if (hay.includes(n)) return n.length + 10;
        const words = n.split(/[\s,.()«»"-]+/).filter(w => w.length >= 4);
        return words.length && words.every(w => hay.includes(w.slice(0, Math.max(4, w.length - 2)))) ? words.join('').length : 0;
      };
      let best = 0;
      (data.projects || []).filter(p => !isProjectDone(p)).forEach(p => { const sc = hit(p.name); if (sc > best) { best = sc; out.projectId = p.id; } });
      best = 0;
      (data.clients || []).forEach(c => { [c.company, c.contact].forEach(nm => { const sc = hit(nm); if (sc > best) { best = sc; out.clientId = c.id; } }); });
      if (!out.projectId && out.clientId) {
        const c = data.clients.find(x => x.id === out.clientId);
        const p = (data.projects || []).filter(p => !isProjectDone(p) && c && nlNorm(p.client) === nlNorm(c.company));
        if (p.length === 1) out.projectId = p[0].id;
      }
      out.title = t.replace(/\s+/g, ' ').trim().replace(/^[,.\-–—]+|[,.\-–—]+$/g, '').trim();
      out.title = out.title ? out.title[0].toUpperCase() + out.title.slice(1) : '';
      if (out.kind === 'task' && out.date && out.time) out.kind = 'event';
      return out;
    }

    function nlDescribe(r) {
      const kinds = { task: 'Задача', event: 'Событие в календаре', income: 'Доход', expense: 'Расход' };
      const parts = [kinds[r.kind]];
      if (r.amount) parts.push(`${fmtNum(r.amount)} ֏`);
      if (r.date) parts.push(r.date === todayIso() ? 'сегодня' : r.date === addDaysIso(todayIso(), 1) ? 'завтра' : fmtShort(r.date));
      if (r.time) parts.push(r.time);
      const p = r.projectId && data.projects.find(x => x.id === r.projectId);
      const c = r.clientId && data.clients.find(x => x.id === r.clientId);
      if (p) parts.push('проект ' + p.name);
      if (c) parts.push('клиент ' + (c.company || c.contact));
      return parts.join(' · ');
    }

    function nlCommit(text) {
      const r = parseNatural(text);
      if (!r.title && !r.amount) return false;
      const p = r.projectId && data.projects.find(x => x.id === r.projectId);
      if (r.kind === 'income' || r.kind === 'expense') {
        data.transactions.unshift({ id: uid('tr'), kind: r.kind, category: r.kind === 'income' ? 'Прочее' : 'Прочее', amount: r.amount, currency: 'AMD', rate: 1, amountAmd: r.amount, projectId: r.projectId || '', date: r.date || todayIso(), note: r.title });
      } else if (r.kind === 'event') {
        data.events.push({ id: uid('ev'), title: r.title, type: p ? p.name : 'Событие', date: r.date, time: r.time, projectId: r.projectId || '', clientId: r.clientId || '' });
      } else {
        data.plannedTasks = data.plannedTasks || [];
        data.plannedTasks.unshift({ id: uid('pt'), title: r.title, due: r.date || '', time: r.time || '', projectId: r.projectId || '', clientId: r.clientId || '', done: false, createdAt: Date.now() });
      }
      saveData(); renderAll();
      showToast('Добавлено: ' + nlDescribe(r));
      return true;
    }

    function openSmartAdd() {
      openModal(`
        <form onsubmit="event.preventDefault(); if (nlCommit(document.getElementById('nl-input').value)) closeModal();" class="space-y-3">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Напиши как есть</h3><button type="button" onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <input id="nl-input" type="text" autocomplete="off" oninput="nlPreview(this.value)" placeholder="завтра в 15:00 созвон с Арамом по Nor Avan" class="input-field w-full px-3 py-2.5 text-sm" />
          <div id="nl-preview" class="panel p-2.5 text-xs" style="color:var(--muted);">Примеры: «в пятницу смонтировать тизер», «расход 15000 аренда света», «доход 250000 Nor Avan», «25 января съёмка в 10»</div>
          <button type="submit" class="btn-primary w-full py-2.5 text-sm">Добавить</button>
          <button type="button" onclick="openQuickAddClassic()" class="w-full text-xs font-semibold py-1" style="color:var(--muted);">Другие формы: проект, клиент, смета…</button>
        </form>`);
      setTimeout(() => { const el = document.getElementById('nl-input'); if (el) el.focus(); }, 60);
    }
    function nlPreview(v) {
      const el = document.getElementById('nl-preview'); if (!el) return;
      if (!v.trim()) { el.textContent = ''; return; }
      const r = parseNatural(v);
      el.innerHTML = `<div style="color:var(--text);" class="font-semibold">${esc(r.title || '—')}</div><div class="mt-0.5" style="color:var(--accent);">${esc(nlDescribe(r))}</div>`;
    }
    // «+» теперь открывает умный ввод; прежнее меню форм — по ссылке
    const openQuickAddClassic = openQuickAdd;
    window.openQuickAdd = openSmartAdd;

    // Палитра: если в запросе есть дата/время/сумма — предлагаем создать
    const __buildPalette = buildPaletteItems;
    window.buildPaletteItems = function (q) {
      const groups = __buildPalette(q);
      if (q && q.trim().length >= 3) {
        const r = parseNatural(q);
        if (r.title || r.amount) groups.unshift(['Создать', [{ icon: 'plus', title: r.title || q, sub: nlDescribe(r), run: () => nlCommit(q) }]]);
      }
      return groups;
    };

    // ---------- Все задачи: одно место для задач из всех разделов ----------
    function collectAllTasks() {
      const t = todayIso(), tm = addDaysIso(t, 1);
      const out = [];
      (data.tasks || []).forEach(x => out.push({ src: 'today', id: x.id, title: x.title, done: !!x.done, due: t, srcName: 'Главные на сегодня' }));
      (data.tomorrowTasks || []).forEach(x => out.push({ src: 'tomorrow', id: x.id, title: x.text || x.title, done: !!x.done, due: tm, srcName: 'План на завтра' }));
      (data.plannedTasks || []).forEach(x => out.push({ src: 'planned', id: x.id, title: x.title, done: !!x.done, due: x.due || '', time: x.time || '', projectId: x.projectId, clientId: x.clientId, srcName: 'Задачи' }));
      (data.inbox || []).forEach(x => out.push({ src: 'inbox', id: x.id, title: x.text, done: false, due: '', srcName: 'Инбокс' }));
      (data.projects || []).forEach(p => {
        if (p.devCenter) (p.devTasks || []).filter(x => !(p.devTasks || []).some(c => c.parentId === x.id)).forEach(x => out.push({ src: 'dev', id: x.id, pid: p.id, title: x.title, done: x.status === 'done', due: x.due || '', projectId: p.id, srcName: 'Разработка', blocked: typeof dcIsBlocked === 'function' && dcIsBlocked(p, x) }));
        (p.timecodes || []).forEach(x => out.push({ src: 'tc', id: x.id, pid: p.id, title: `${x.tc ? x.tc + ' ' : ''}${x.text}`, done: !!x.done, due: p.deadline || '', projectId: p.id, srcName: isDevProject(p) ? 'Задачи/баги' : 'Правки' }));
      });
      return out;
    }
    function allTasksOverdueCount() { const t = todayIso(); return collectAllTasks().filter(x => !x.done && x.due && x.due < t && x.src !== 'tc').length; }

    function toggleAnyTask(src, id, pid) {
      if (src === 'today') return toggleTask(id);
      if (src === 'tomorrow') { const x = data.tomorrowTasks.find(y => y.id === id); if (x) x.done = !x.done; }
      if (src === 'planned') { const x = (data.plannedTasks || []).find(y => y.id === id); if (x) { x.done = !x.done; x.doneAt = x.done ? todayIso() : null; } }
      if (src === 'inbox') { data.inbox = data.inbox.filter(y => y.id !== id); showUndo('Из инбокса: выполнено'); }
      if (src === 'dev') { const p = dcP(pid); const x = p && dcTask(p, id); if (x) return dcSetTaskStatus(pid, id, x.status === 'done' ? 'todo' : 'done'); }
      if (src === 'tc') { const p = data.projects.find(y => y.id === pid); const x = p && (p.timecodes || []).find(y => y.id === id); if (x) x.done = !x.done; }
      saveData(); renderAll();
    }
    function deletePlannedTask(id) { data.plannedTasks = (data.plannedTasks || []).filter(x => x.id !== id); saveData(); renderAll(); }
    function openAnyTask(src, id, pid) {
      if (src === 'dev') { setTab('dev'); ui.selectedProjectId = pid; ui.dcTab = 'tasks'; renderAll(); openDcForm(pid, 'devTasks', id); return; }
      if (src === 'tc') { const p = data.projects.find(y => y.id === pid); setTab(p && isDevProject(p) ? 'dev' : 'projects'); ui.selectedProjectId = pid; renderAll(); return; }
      if (src === 'planned') return openPlannedTask(id);
      setTab(src === 'inbox' ? 'inbox' : 'today');
    }
    function openPlannedTask(id) {
      const x = (data.plannedTasks || []).find(y => y.id === id); if (!x) return;
      const projs = (data.projects || []).filter(p => !isProjectDone(p) || p.id === x.projectId);
      openModal(`
        <form onsubmit="savePlannedTask(event, '${id}')" class="space-y-2.5">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Задача</h3><button type="button" onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <input id="ptf-title" type="text" required value="${esc(x.title)}" class="input-field w-full px-3 py-2 text-sm" />
          <div class="grid grid-cols-2 gap-2">
            <input id="ptf-due" type="date" value="${x.due || ''}" class="input-field w-full px-3 py-2 text-sm font-mono-num" />
            <input id="ptf-time" type="time" value="${x.time || ''}" class="input-field w-full px-3 py-2 text-sm font-mono-num" />
          </div>
          <select id="ptf-proj" class="input-field w-full px-3 py-2 text-sm"><option value="">Без проекта</option>${projs.map(p => `<option value="${p.id}" ${p.id === x.projectId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
          <div class="flex gap-2 pt-1">
            <button type="button" onclick="closeModal(); deletePlannedTask('${id}')" class="btn-secondary px-3 py-2.5 text-sm" style="color:var(--danger);">Удалить</button>
            <button type="submit" class="btn-primary flex-1 py-2.5 text-sm">Сохранить</button>
          </div>
        </form>`);
    }
    function savePlannedTask(e, id) {
      e.preventDefault();
      const x = (data.plannedTasks || []).find(y => y.id === id); if (!x) return;
      x.title = document.getElementById('ptf-title').value.trim() || x.title;
      x.due = document.getElementById('ptf-due').value; x.time = document.getElementById('ptf-time').value;
      x.projectId = document.getElementById('ptf-proj').value;
      closeModal(); saveData(); renderAll();
    }

    function renderAllTasks() {
      const t = todayIso(), tm = addDaysIso(t, 1), wk = addDaysIso(t, 7);
      const f = ui.atFilter || 'open';
      const proj = ui.atProject || '';
      let list = collectAllTasks();
      if (f === 'open') list = list.filter(x => !x.done);
      if (f === 'done') list = list.filter(x => x.done);
      if (proj) list = list.filter(x => x.projectId === proj);
      if (!ui.atShowTc) list = list.filter(x => x.src !== 'tc');
      const groups = [
        ['Просрочено', x => x.due && x.due < t, 'var(--danger)'],
        ['Сегодня', x => x.due === t, 'var(--accent)'],
        ['Завтра', x => x.due === tm, 'var(--text)'],
        ['На неделе', x => x.due > tm && x.due <= wk, 'var(--text)'],
        ['Позже', x => x.due > wk, 'var(--muted)'],
        ['Без даты', x => !x.due, 'var(--muted)']
      ];
      const srcColor = { today: 'var(--accent)', tomorrow: 'var(--blue)', planned: 'var(--success)', inbox: 'var(--warning)', dev: 'var(--violet)', tc: 'var(--muted)' };
      const row = (x) => {
        const p = x.projectId && data.projects.find(y => y.id === x.projectId);
        const swipe = x.src === 'planned' ? `data-swipe-right="toggleAnyTask('planned','${x.id}')" data-swipe-left="deletePlannedTask('${x.id}')"` : `data-swipe-right="toggleAnyTask('${x.src}','${x.id}','${x.pid || ''}')"`;
        return `
          <div class="panel p-2.5 flex items-center gap-2.5" ${swipe}>
            <input type="checkbox" class="chk" ${x.done ? 'checked' : ''} onchange="toggleAnyTask('${x.src}','${x.id}','${x.pid || ''}')" />
            <button onclick="openAnyTask('${x.src}','${x.id}','${x.pid || ''}')" class="flex-1 min-w-0 text-left cursor-pointer">
              <div class="text-[13px] font-semibold truncate ${x.done ? 'line-through opacity-50' : ''}">${esc(x.title || '—')}</div>
              <div class="text-[11px] flex flex-wrap gap-x-2" style="color:var(--muted);">
                <span style="color:${srcColor[x.src]};">${x.srcName}</span>
                ${p ? `<span>${esc(p.name)}</span>` : ''}
                ${x.time ? `<span class="font-mono-num">${x.time}</span>` : ''}
                ${x.due && x.due !== t && x.due !== tm ? `<span class="font-mono-num">${fmtShort(x.due)}</span>` : ''}
                ${x.blocked ? '<span style="color:var(--warning);">ждёт зависимость</span>' : ''}
              </div>
            </button>
          </div>`;
      };
      const projOpts = (data.projects || []).filter(p => !isProjectDone(p));
      return `
        <div class="space-y-5 max-w-3xl">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div><h1 class="text-2xl font-extrabold">Все задачи</h1><div class="text-xs mt-0.5" style="color:var(--muted);">Сегодня, завтра, инбокс, разработка и задачи с датами — в одном списке</div></div>
          </div>
          <form onsubmit="event.preventDefault(); const i=this.querySelector('input'); if (nlCommit(i.value)) i.value=''; " class="card p-3 space-y-2">
            <div class="flex gap-2"><input type="text" id="at-add" oninput="document.getElementById('at-prev').textContent = this.value.trim() ? nlDescribe(parseNatural(this.value)) : ''" placeholder="Напиши задачу: «в пятницу отправить смету Араму»" class="input-field flex-1 px-3 py-2 text-sm" /><button class="btn-primary px-4 text-sm">+</button></div>
            <div id="at-prev" class="text-[11px] px-1" style="color:var(--accent);"></div>
          </form>
          <div class="flex flex-wrap gap-2">
            <select onchange="ui.atFilter=this.value; renderAll();" class="input-field px-2.5 py-1.5 text-xs"><option value="open" ${f === 'open' ? 'selected' : ''}>Открытые</option><option value="done" ${f === 'done' ? 'selected' : ''}>Выполненные</option><option value="all" ${f === 'all' ? 'selected' : ''}>Все</option></select>
            <select onchange="ui.atProject=this.value; renderAll();" class="input-field px-2.5 py-1.5 text-xs max-w-full"><option value="">Все проекты</option>${projOpts.map(p => `<option value="${p.id}" ${proj === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
            <label class="panel px-2.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"><input type="checkbox" class="chk" ${ui.atShowTc ? 'checked' : ''} onchange="ui.atShowTc=this.checked; renderAll();" />Правки по таймкодам</label>
          </div>
          ${groups.map(([name, fn, color]) => {
            const items = list.filter(fn).sort((a, b) => (a.due || '').localeCompare(b.due || '') || (a.time || '99').localeCompare(b.time || '99'));
            if (!items.length) return '';
            return `<section class="space-y-1.5"><div class="flex items-center justify-between px-1"><span class="text-xs font-bold" style="color:${color};">${name}</span><span class="font-mono-num text-[11px]" style="color:var(--muted);">${items.length}</span></div>${items.map(row).join('')}</section>`;
          }).join('') || `<div class="panel p-6 text-center text-xs" style="color:var(--muted);">Задач нет</div>`}
          <div class="text-[11px] text-center lg:hidden" style="color:var(--faint);">Свайп вправо — готово, влево — удалить</div>
        </div>`;
    }

    // ---------- План дня одним нажатием ----------
    function buildDayPlan() {
      const t = todayIso();
      const free = HOURS_LIST.filter(h => !String((data.timeblocks || {})[h] || '').trim());
      const plan = {};
      const take = (h, text, why) => { if (free.includes(h) && !plan[h]) plan[h] = { text, why }; };
      const hourOf = (time) => time && /^\d{1,2}:\d{2}$/.test(time) ? `${pad2(Number(time.split(':')[0]))}:00` : '';
      // фиксированное по времени
      (data.events || []).filter(e => e.date === t).forEach(e => { const h = hourOf(e.time); if (h) take(h, e.title, 'событие'); });
      (data.shoots || []).filter(s => s.date === t && s.status !== 'Отменена').forEach(s => {
        const a = hourOf(s.callTime), b = hourOf(s.endTime);
        HOURS_LIST.filter(h => a && h >= a && (!b || h < b)).forEach(h => take(h, 'Съёмка: ' + s.title, 'съёмка'));
      });
      (data.plannedTasks || []).filter(x => !x.done && x.due === t && x.time).forEach(x => take(hourOf(x.time), x.title, 'задача на время'));
      // гибкое — по важности
      const queue = [];
      (data.tasks || []).filter(x => !x.done).forEach((x, i) => queue.push([x.title, i === 0 ? 'главная задача' : 'задача дня']));
      (data.plannedTasks || []).filter(x => !x.done && x.due && x.due <= t && !x.time).forEach(x => queue.push([x.title, x.due < t ? 'просрочено' : 'на сегодня']));
      (data.projects || []).filter(p => !isDevProject(p) && !isProjectDone(p) && p.deadline && p.deadline <= addDaysIso(t, 3)).sort((a, b) => a.deadline.localeCompare(b.deadline))
        .forEach(p => { queue.push(['Монтаж: ' + p.name, `дедлайн ${fmtShort(p.deadline)}`]); if (p.deadline <= addDaysIso(t, 1)) queue.push(['Монтаж: ' + p.name, 'срочно']); });
      (data.projects || []).filter(p => p.devCenter && !isProjectDone(p)).forEach(p => { const n = dcNextTask(p); if (n) queue.push([`${p.name}: ${n.title}`, 'следующий шаг продукта']); });
      if ((data.inbox || []).length >= 5) queue.push(['Разобрать инбокс', `${data.inbox.length} записей`]);
      const work = free.filter(h => h >= '10:00' && h <= '19:00' && !plan[h]);
      queue.forEach(([text, why]) => { const h = work.shift(); if (h) take(h, text, why); });
      return plan;
    }
    function openDayPlan() {
      const plan = buildDayPlan();
      const hours = Object.keys(plan).sort();
      openModal(`
        <div class="space-y-3">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">План дня</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <p class="text-xs" style="color:var(--muted);">Собран из событий, съёмок, задач, дедлайнов монтажа и следующих шагов твоих продуктов. Занятые часы не трогаю. Сними галочку с лишнего.</p>
          ${hours.length ? `<div class="space-y-1.5">${hours.map(h => `
            <label class="panel p-2.5 flex items-center gap-2.5 cursor-pointer"><input type="checkbox" class="chk dp-chk" data-h="${h}" checked />
              <span class="font-mono-num text-xs font-bold w-11 shrink-0" style="color:var(--accent);">${h}</span>
              <span class="flex-1 min-w-0"><span class="block text-[13px] font-semibold truncate">${esc(plan[h].text)}</span><span class="block text-[11px]" style="color:var(--muted);">${esc(plan[h].why)}</span></span></label>`).join('')}</div>
            <button onclick="applyDayPlan()" class="btn-primary w-full py-2.5 text-sm">Поставить в таймблоки</button>`
          : `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">Нечего планировать: свободных часов нет или нет задач и дедлайнов.</div>`}
        </div>`);
      window.__dayPlan = plan;
    }
    function applyDayPlan() {
      const plan = window.__dayPlan || {};
      let n = 0;
      document.querySelectorAll('.dp-chk').forEach(c => { if (c.checked && plan[c.dataset.h]) { data.timeblocks[c.dataset.h] = plan[c.dataset.h].text; n++; } });
      closeModal(); saveData(); renderAll(); showToast(`В план дня добавлено блоков: ${n}`);
    }

    // ---------- Фокус: работа / нейтрально / отвлечение с учётом проекта ----------
    const DEFAULT_NEUTRAL_KEYWORDS = ['production os', 'telegram', 'проводник', 'file explorer', 'диспетчер задач', 'task manager'];
    function focusKind() {
      const p = ui.timerProjectId && data.projects.find(x => x.id === ui.timerProjectId);
      return p ? (isDevProject(p) ? 'dev' : 'video') : '';
    }
    function focusClassOf(name, kind) {
      const n = nlNorm(name);
      const has = (list) => (list || []).some(k => k && n.includes(nlNorm(k)));
      if (has(data.neutralKeywords || DEFAULT_NEUTRAL_KEYWORDS)) return 'neutral';
      const video = data.videoKeywords || DEFAULT_VIDEO_KEYWORDS, dev = data.devKeywords || DEFAULT_DEV_KEYWORDS;
      if (kind === 'video') return has(video) ? 'work' : 'distract';
      if (kind === 'dev') return has(dev) ? 'work' : 'distract';
      return has(video) || has(dev) ? 'work' : 'distract';
    }
    function focusReclassify(pc) {
      const kind = focusKind();
      const p = ui.timerProjectId && data.projects.find(x => x.id === ui.timerProjectId);
      const node = pc.apps || {};
      const rawApps = (node.mapValue && node.mapValue.fields) ? Object.fromEntries(Object.entries(node.mapValue.fields).map(([k, v]) => [k, Number(v.integerValue || 0)])) : node;
      const apps = Object.entries(rawApps).map(([n, s]) => [n, Number(s) || 0]).filter(([, s]) => s > 0);
      const trackerTotal = (Number(pc.workSec) || 0) + (Number(pc.distractSec) || 0);
      const appsTotal = apps.reduce((a, [, s]) => a + s, 0);
      const res = { kind, workSec: 0, neutralSec: 0, distractSec: 0, current: focusClassOf(pc.currentApp || '', kind) };
      if (appsTotal && appsTotal >= trackerTotal * 0.8) {
        apps.forEach(([nm, s]) => { const c = focusClassOf(nm, kind); res[c === 'work' ? 'workSec' : c === 'neutral' ? 'neutralSec' : 'distractSec'] += s; });
      } else {
        res.workSec = Number(pc.workSec) || 0; res.distractSec = Number(pc.distractSec) || 0;
      }
      res.label = p ? `Проект: ${p.name} · работа = ${kind === 'video' ? 'монтажные программы' : 'программы разработки'}` : 'Без проекта в таймере · работа = любые рабочие программы';
      return res;
    }
    function syncFocusContext() {
      if (!cloud.user) return;
      try { fbDb.collection('production_os').doc('pc_tracker').set({ neutralKeywords: data.neutralKeywords || DEFAULT_NEUTRAL_KEYWORDS, activeProjectKind: focusKind(), activeProjectId: ui.timerProjectId || '' }, { merge: true }); } catch (e) {}
    }
    function addNeutralKeyword() {
      const inp = document.getElementById('kw-inp-neutral'); const v = (inp ? inp.value : '').trim().toLowerCase(); if (!v) return;
      data.neutralKeywords = data.neutralKeywords || [...DEFAULT_NEUTRAL_KEYWORDS];
      if (!data.neutralKeywords.includes(v)) data.neutralKeywords.push(v);
      saveData(); syncFocusContext(); openFocusRules();
    }
    function removeNeutralKeyword(i) {
      data.neutralKeywords = data.neutralKeywords || [...DEFAULT_NEUTRAL_KEYWORDS];
      data.neutralKeywords.splice(i, 1); saveData(); syncFocusContext(); openFocusRules();
    }
    function focusKwBlock(title, sub, kind, list, color) {
      return `<div class="space-y-1.5"><div class="text-xs font-bold" style="color:${color};">${title}</div><div class="text-[11px]" style="color:var(--muted);">${sub}</div>
        <div class="flex flex-wrap gap-1">${list.map((k, i) => `<span class="text-[11px] px-2 py-0.5 rounded-[6px] flex items-center gap-1" style="background:var(--panel);">${esc(k)}<button onclick="${kind === 'neutral' ? `removeNeutralKeyword(${i})` : `removeTrackerKeyword('${kind}', ${i}); openFocusRules();`}" class="cursor-pointer" style="color:var(--muted);">✕</button></span>`).join('')}</div>
        <div class="flex gap-1.5"><input id="kw-inp-${kind}" type="text" placeholder="часть названия окна" class="input-field flex-1 px-2.5 py-1.5 text-xs" /><button onclick="${kind === 'neutral' ? 'addNeutralKeyword()' : `addTrackerKeyword('${kind}'); openFocusRules();`}" class="btn-secondary px-3 text-xs">+</button></div></div>`;
    }
    function openFocusRules() {
      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Правила фокуса</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <p class="text-xs" style="color:var(--muted);">Работой считается только то, что относится к проекту в таймере. Монтаж — монтажные программы, разработка — программы разработки. «Нейтральное» (Production OS, Telegram, Проводник) не идёт ни в работу, ни в отвлечения.</p>
          ${focusKwBlock('Монтаж и видео', 'считается работой, когда в таймере видеопроект', 'video', data.videoKeywords || DEFAULT_VIDEO_KEYWORDS, 'var(--success)')}
          ${focusKwBlock('Разработка', 'считается работой, когда в таймере проект разработки', 'dev', data.devKeywords || DEFAULT_DEV_KEYWORDS, 'var(--violet)')}
          ${focusKwBlock('Нейтрально', 'не работа и не отвлечение', 'neutral', data.neutralKeywords || DEFAULT_NEUTRAL_KEYWORDS, 'var(--blue)')}
        </div>`);
    }

    // ---------- Уведомления ----------
    const NOTIFY_KEY = 'pos3_notified';
    function notifyEnabled() { return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('pos3_notify') !== 'off'; }
    async function enableNotifications() {
      if (!('Notification' in window)) { showToast('Этот браузер не поддерживает уведомления'); return; }
      const r = await Notification.requestPermission();
      if (r === 'granted') { localStorage.setItem('pos3_notify', 'on'); sendNotify('Уведомления включены', 'Напомню о событиях, съёмках, дедлайнах и конце таймера', 'test-' + Date.now()); }
      else showToast('Уведомления запрещены в настройках браузера');
      renderAll();
    }
    function disableNotifications() { localStorage.setItem('pos3_notify', 'off'); renderAll(); }
    async function sendNotify(title, body, key) {
      if (!notifyEnabled()) return;
      let seen = {}; try { seen = JSON.parse(localStorage.getItem(NOTIFY_KEY) || '{}'); } catch (e) {}
      if (seen[key]) return;
      seen[key] = Date.now();
      Object.keys(seen).forEach(k => { if (Date.now() - seen[k] > 3 * 86400000) delete seen[k]; });
      localStorage.setItem(NOTIFY_KEY, JSON.stringify(seen));
      const opt = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: key };
      try {
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        if (reg) await reg.showNotification(title, opt); else new Notification(title, opt);
      } catch (e) { try { new Notification(title, opt); } catch (e2) {} }
    }
    function checkReminders() {
      if (!notifyEnabled() || !data) return;
      const now = new Date(), t = todayIso(), tm = addDaysIso(t, 1);
      const mins = (time) => { const [h, m] = String(time).split(':').map(Number); const d = new Date(); d.setHours(h, m || 0, 0, 0); return (d - now) / 60000; };
      (data.events || []).filter(e => e.date === t && /^\d{1,2}:\d{2}$/.test(e.time || '')).forEach(e => { const m = mins(e.time); if (m > 0 && m <= 30) sendNotify(`Через ${Math.round(m)} мин: ${e.title}`, `${e.time}`, 'ev-' + e.id + t); });
      (data.plannedTasks || []).filter(x => !x.done && x.due === t && x.time).forEach(x => { const m = mins(x.time); if (m > 0 && m <= 15) sendNotify(`Через ${Math.round(m)} мин: ${x.title}`, x.time, 'pt-' + x.id); });
      (data.shoots || []).filter(s => s.date === t && s.callTime && s.status !== 'Отменена').forEach(s => { const m = mins(s.callTime); if (m > 0 && m <= 120) sendNotify(`Съёмка через ${Math.round(m / 6) / 10} ч: ${s.title}`, `${s.callTime}${s.location ? ' · ' + s.location : ''}`, 'sh-' + s.id); });
      if (now.getHours() >= 9) {
        const due = (data.projects || []).filter(p => !isProjectDone(p) && p.deadline === tm);
        if (due.length) sendNotify('Завтра дедлайн', due.map(p => p.name).join(', '), 'dl-' + tm);
        const od = allTasksOverdueCount();
        if (od) sendNotify('Просроченные задачи', `${od} шт. — открой «Все задачи»`, 'od-' + t);
      }
    }
    setInterval(checkReminders, 60000);
    setTimeout(checkReminders, 5000);
    // конец таймера
    const __completeTimer = completeTimer;
    window.completeTimer = function (...a) {
      const r = __completeTimer.apply(this, a);
      sendNotify('Сессия фокуса завершена', 'Отметь результат и сделай перерыв', 'timer-' + Date.now());
      return r;
    };
    // контекст для трекера при старте/смене проекта в таймере
    const __toggleTimer = toggleTimer;
    window.toggleTimer = function (...a) { const r = __toggleTimer.apply(this, a); syncFocusContext(); return r; };

    // ---------- Продукты на главной + заказы vs продукты ----------
    function hoursSplit(days = 7) {
      const from = addDaysIso(todayIso(), -(days - 1));
      const r = { orders: 0, products: 0, other: 0 };
      (data.workSessions || []).filter(s => (s.date || '') >= from).forEach(s => {
        const p = (data.projects || []).find(x => x.name === s.projectName);
        const k = !p ? 'other' : isDevProject(p) ? 'products' : 'orders';
        r[k] += Number(s.minutes) || 0;
      });
      return r;
    }
    function renderProductsStrip() {
      const devs = (data.projects || []).filter(p => isDevProject(p) && !isProjectDone(p));
      const hs = hoursSplit(7);
      const tot = hs.orders + hs.products + hs.other;
      const pct = (v) => tot ? Math.round(v / tot * 100) : 0;
      const h = (m) => (Math.round(m / 6) / 10).toFixed(1);
      return `
        <section class="card p-4 sm:p-5 space-y-3">
          <div class="flex items-center justify-between gap-2"><h2 class="text-sm font-bold">Мои продукты</h2><button onclick="setTab('dev')" class="text-xs font-semibold cursor-pointer" style="color:var(--accent);">Все →</button></div>
          ${devs.length ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-2">${devs.map(p => {
            const prog = p.devCenter ? dcProgress(p) : ((p.stages || []).length ? Math.round((p.stages.filter(s => s.done).length / p.stages.length) * 100) : 0);
            const next = p.devCenter ? dcNextTask(p) : null;
            const nextStage = !p.devCenter ? (p.stages || []).find(s => !s.done) : null;
            return `<button onclick="setTab('dev'); ui.selectedProjectId='${p.id}'; ui.dcTab='overview'; renderAll();" class="panel p-3 text-left cursor-pointer space-y-1.5">
              <div class="flex items-center justify-between gap-2"><span class="text-[13.5px] font-bold truncate">${esc(p.name)}</span><span class="font-mono-num text-xs font-bold" style="color:var(--success);">${prog}%</span></div>
              <div class="h-1 rounded-full overflow-hidden" style="background:var(--card);"><div class="h-full rounded-full" style="width:${prog}%; background:var(--success);"></div></div>
              <div class="text-[11.5px] truncate" style="color:var(--muted);">${next ? 'Следующий шаг: <span style="color:var(--text);">' + esc(next.title) + '</span>' : nextStage ? 'Этап: ' + esc(nextStage.title) : p.devCenter ? 'Нет доступных задач' : 'Центр разработки не включён'}</div>
            </button>`;
          }).join('')}</div>` : `<div class="text-xs" style="color:var(--muted);">Проектов разработки пока нет.</div>`}
          <div class="space-y-1.5 pt-1">
            <div class="flex items-center justify-between text-[11px]" style="color:var(--muted);"><span>Время за 7 дней (таймер)</span><span class="font-mono-num">${h(tot)} ч</span></div>
            <div class="w-full h-2 rounded-full overflow-hidden flex" style="background:var(--panel);">
              <div style="width:${pct(hs.products)}%; background:var(--violet);"></div><div style="width:${pct(hs.orders)}%; background:var(--accent);"></div><div style="width:${pct(hs.other)}%; background:var(--border-strong);"></div>
            </div>
            <div class="flex flex-wrap gap-x-3 text-[11px]" style="color:var(--muted);">
              <span><b style="color:var(--violet);">Свои продукты</b> ${h(hs.products)} ч · ${pct(hs.products)}%</span>
              <span><b style="color:var(--accent);">Заказы</b> ${h(hs.orders)} ч · ${pct(hs.orders)}%</span>
              ${hs.other ? `<span>Без проекта ${h(hs.other)} ч</span>` : ''}
            </div>
          </div>
        </section>`;
    }

    // ---------- Настройки: хранилище, бэкапы, уведомления, фокус ----------
    const __renderSettings = renderSettings;
    window.renderSettings = function () {
      const html = __renderSettings();
      const notif = !('Notification' in window) ? 'не поддерживаются' : Notification.permission === 'denied' ? 'запрещены в браузере' : notifyEnabled() ? 'включены' : 'выключены';
      const card = `
          <div class="card p-4 space-y-3 text-xs">
            <div class="flex items-center justify-between"><div class="font-bold text-sm">Production OS v3</div><span class="font-mono-num text-[10px] font-bold px-2 py-1 rounded-[6px]" style="background:var(--success-soft); color:var(--success);">${cloud.status === 'synced' ? 'СИНХРОНИЗИРОВАНО' : String(cloud.status).toUpperCase()}</span></div>
            <div style="color:var(--muted);">Каждый раздел хранится отдельно и сохраняется сам по себе. Правки с телефона и компьютера объединяются, а не затирают друг друга. Без интернета всё работает и уйдёт в облако при подключении.</div>
            <div class="grid grid-cols-2 gap-2">
              <button onclick="openBackupsModal()" class="btn-secondary py-2">Бэкапы и восстановление</button>
              <button onclick="openFocusRules()" class="btn-secondary py-2">Правила фокуса</button>
              ${notifyEnabled() ? `<button onclick="disableNotifications()" class="btn-secondary py-2">Уведомления: вкл — выключить</button>` : `<button onclick="enableNotifications()" class="btn-primary py-2">Включить уведомления</button>`}
              <a href="../v2/" class="btn-secondary py-2 text-center no-underline">Открыть v2 (старая)</a>
            </div>
            <div style="color:var(--muted);">Уведомления: ${notif}. Приходят, пока Production OS открыт или свёрнут на телефоне.</div>
          </div>`;
      return html.replace('<h1 class="text-2xl font-extrabold">Настройки</h1>', '<h1 class="text-2xl font-extrabold">Настройки</h1>' + card);
    };

    // закрытие окна крестиком/фоном = «Отмена» для askConfirm/askPrompt
    const __closeModal = closeModal;
    window.closeModal = function () { const r = window.__askResolve; if (r) { window.__askResolve = null; r(null); return; } return __closeModal(); };
