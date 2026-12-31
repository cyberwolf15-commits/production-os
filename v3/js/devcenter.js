    // ===== v2: Центр разработки — управление собственными программными продуктами =====
    // Живёт внутри карточки проекта «Разработка». Переиспользует:
    //   • p.stages — этапы roadmap (расширены: статус, даты, контрольная точка, план часов/бюджета, зависимости)
    //   • таймер фокуса → p.trackedMinutes (+ время пишется в задачу)
    //   • data.transactions с projectId → фактические расходы (+ phaseId — привязка к этапу)
    // Все данные лежат в самом проекте и синхронизируются в облако вместе с базой.

    const DC_STATUSES = [['backlog', 'Бэклог'], ['todo', 'К работе'], ['doing', 'В работе'], ['review', 'На проверке'], ['done', 'Готово']];
    const DC_STATUS_NAME = Object.fromEntries(DC_STATUSES);
    const DC_AREAS = [['core', 'Ядро'], ['video', 'Video Reels'], ['plan', 'Plan2Video'], ['ui', 'Интерфейс'], ['infra', 'Инфраструктура'], ['biz', 'Монетизация'], ['mkt', 'Маркетинг'], ['qa', 'Тестирование'], ['docs', 'Документация']];
    const DC_AREA_NAME = Object.fromEntries(DC_AREAS);
    const DC_PRIORITY = [['high', 'Высокий'], ['med', 'Средний'], ['low', 'Низкий']];
    const DC_PHASE_STATUS = [['planned', 'Запланирован'], ['active', 'Идёт'], ['done', 'Завершён']];
    const DC_TABS = [['overview', 'Обзор'], ['roadmap', 'Roadmap'], ['gantt', 'Gantt'], ['kanban', 'Kanban'], ['tasks', 'Задачи'], ['qa', 'Баги и тесты'], ['risks', 'Риски'], ['budget', 'Бюджет и время'], ['docs', 'Документы и решения'], ['releases', 'Релизы'], ['ailog', 'AI Log']];
    const DC_COLLS = ['devTasks', 'devIssues', 'devTests', 'devRisks', 'devDocs', 'devDecisions', 'devReleases', 'devGoals', 'aiLog', 'devHistory'];

    // ---------- Данные ----------
    function dcP(pid) { return data.projects.find(x => x.id === pid); }
    function dcEnsure(p) {
      p.devCenter = true;
      p.dev = p.dev || {};
      DC_COLLS.forEach(k => { if (!Array.isArray(p[k])) p[k] = []; });
      (p.stages || []).forEach(s => {
        if (!s.status) s.status = s.done ? 'done' : 'planned';
        if (!Array.isArray(s.dependsOn)) s.dependsOn = [];
      });
      return p;
    }
    function dcLog(p, text) {
      p.devHistory = p.devHistory || [];
      p.devHistory.unshift({ id: uid('h'), ts: Date.now(), text });
      if (p.devHistory.length > 400) p.devHistory.length = 400;
    }
    function dcSave(p, logText) { if (logText) dcLog(p, logText); saveData(); renderAll(); }

    function dcPhases(p) { return p.stages || []; }
    function dcPhaseIdx(p, id) { return dcPhases(p).findIndex(s => s.id === id); }
    function dcPhaseName(p, id) { const i = dcPhaseIdx(p, id); return i >= 0 ? `${i + 1}. ${dcPhases(p)[i].title}` : 'Без этапа'; }
    function dcTask(p, id) { return (p.devTasks || []).find(t => t.id === id); }
    function dcChildren(p, id) { return (p.devTasks || []).filter(t => t.parentId === id); }
    function dcIsLeaf(p, t) { return !dcChildren(p, t.id).length; }
    function dcDepsDone(p, t) { return (t.dependsOn || []).every(id => { const d = dcTask(p, id); return !d || d.status === 'done'; }); }
    function dcIsBlocked(p, t) { return t.status !== 'done' && (t.blocked || !dcDepsDone(p, t)); }
    function dcOverdue(t) { return t.status !== 'done' && t.due && t.due < todayIso(); }

    // Сколько задач (транзитивно) ждут эту задачу
    function dcDependents(p, id, seen = new Set()) {
      (p.devTasks || []).forEach(t => {
        if ((t.dependsOn || []).includes(id) && !seen.has(t.id)) { seen.add(t.id); dcDependents(p, t.id, seen); }
      });
      return seen;
    }

    function dcPhaseProgress(p, s) {
      if (s.status === 'done' || s.done) return 100;
      const leaves = (p.devTasks || []).filter(t => t.phaseId === s.id && dcIsLeaf(p, t));
      if (!leaves.length) return 0;
      const w = (t) => Number(t.plannedHours) || 1;
      const total = leaves.reduce((a, t) => a + w(t), 0);
      const done = leaves.filter(t => t.status === 'done').reduce((a, t) => a + w(t), 0);
      return Math.round(done / total * 100);
    }
    function dcProgress(p) {
      const ph = dcPhases(p);
      if (!ph.length) return 0;
      return Math.round(ph.reduce((a, s) => a + dcPhaseProgress(p, s), 0) / ph.length);
    }
    function dcCurrentPhase(p) {
      const ph = dcPhases(p);
      return ph.find(s => s.status === 'active') || ph.find(s => s.status !== 'done' && !s.done) || null;
    }
    const DC_PRI_W = { high: 0, med: 1, low: 2 };
    function dcNextTask(p) {
      const ph = dcPhases(p);
      const cand = (p.devTasks || []).filter(t => t.status !== 'done' && dcIsLeaf(p, t) && !dcIsBlocked(p, t));
      const cur = dcCurrentPhase(p);
      const curIdx = cur ? ph.indexOf(cur) : 0;
      const key = (t) => {
        const pi = dcPhaseIdx(p, t.phaseId);
        return [
          t.status === 'doing' ? 0 : 1,
          pi < 0 ? 99 : Math.abs(pi - curIdx) + (pi < curIdx ? 0 : 0.5),
          t.critical ? 0 : 1,
          DC_PRI_W[t.priority] ?? 1,
          t.due || '9999'
        ];
      };
      cand.sort((a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) { if (ka[i] < kb[i]) return -1; if (ka[i] > kb[i]) return 1; } return 0; });
      return cand[0] || null;
    }
    // Задачи, которые задерживают проект: заблокированы или просрочены и на них завязаны другие
    function dcDelaying(p) {
      return (p.devTasks || []).filter(t => t.status !== 'done' && (dcIsBlocked(p, t) || dcOverdue(t) || t.critical))
        .map(t => ({ t, deps: dcDependents(p, t.id).size }))
        .filter(x => x.t.blocked || dcOverdue(x.t) || (x.t.critical && x.deps > 0 && dcDepsDone(p, x.t)))
        .sort((a, b) => b.deps - a.deps);
    }
    function dcNextMilestone(p) { return dcPhases(p).find(s => s.milestone && s.status !== 'done' && !s.done) || null; }
    function dcExpenses(p, phaseId) {
      return data.transactions.filter(x => x.kind === 'expense' && x.projectId === p.id && (phaseId === undefined || (x.phaseId || '') === phaseId));
    }
    function dcSum(list) { return list.reduce((a, x) => a + (Number(x.amountAmd) || 0), 0); }
    function dcTaskMinutes(p, phaseId) { return (p.devTasks || []).filter(t => phaseId === undefined || t.phaseId === phaseId).reduce((a, t) => a + (Number(t.actualMinutes) || 0), 0); }
    function dcHours(min) { return (Math.round((Number(min) || 0) / 6) / 10).toFixed(1); }
    function dcNeedsMe(p) {
      const out = [];
      (p.aiLog || []).filter(l => l.needsDecision && !l.resolved).forEach(l => out.push({ kind: 'ai', id: l.id, text: l.decisionQuestion || l.title, sub: `AI Log · ${l.agent || 'агент'}` }));
      (p.devDecisions || []).filter(d => d.needsMe && d.status === 'discussion').forEach(d => out.push({ kind: 'decision', id: d.id, text: d.title, sub: 'Решение на обсуждении' }));
      (p.devTasks || []).filter(t => t.needsMe && t.status !== 'done').forEach(t => out.push({ kind: 'task', id: t.id, text: t.title, sub: 'Задача ждёт твоего участия' }));
      return out;
    }

    // ---------- Общие элементы ----------
    function dcChip(text, bg, fg) { return `<span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-[6px] whitespace-nowrap" style="background:${bg}; color:${fg};">${text}</span>`; }
    function dcStatusChip(st) {
      const m = { backlog: ['var(--panel)', 'var(--muted)'], todo: ['var(--blue-soft)', 'var(--blue)'], doing: ['var(--accent-soft)', 'var(--accent)'], review: ['var(--violet-soft)', 'var(--violet)'], done: ['var(--success-soft)', 'var(--success)'] }[st] || ['var(--panel)', 'var(--muted)'];
      return dcChip(DC_STATUS_NAME[st] || st, m[0], m[1]);
    }
    function dcPhaseChip(st) {
      const m = { planned: ['var(--panel)', 'var(--muted)', 'Запланирован'], active: ['var(--accent-soft)', 'var(--accent)', 'Идёт'], done: ['var(--success-soft)', 'var(--success)', 'Завершён'] }[st] || ['var(--panel)', 'var(--muted)', st];
      return dcChip(m[2], m[0], m[1]);
    }
    function dcBar(pct, color = 'var(--success)', h = 'h-1.5') {
      return `<div class="${h} w-full rounded-full overflow-hidden" style="background:var(--panel);"><div class="h-full rounded-full" style="width:${Math.max(0, Math.min(100, pct))}%; background:${color};"></div></div>`;
    }
    function dcEmpty(text) { return `<div class="panel p-4 text-center text-xs" style="color:var(--muted);">${text}</div>`; }
    function dcSection(title, right, body, extra = '') {
      return `<section class="card p-4 sm:p-5 space-y-3 ${extra}"><div class="flex items-center justify-between gap-2"><h2 class="text-sm font-bold">${title}</h2>${right || ''}</div>${body}</section>`;
    }
    function dcLink(text, onclick) { return `<button onclick="${onclick}" class="text-xs font-semibold cursor-pointer whitespace-nowrap" style="color:var(--accent);">${text}</button>`; }
    function dcTaskBadges(p, t) {
      const b = [];
      if (t.critical) b.push(dcChip('критично', 'var(--danger-soft)', 'var(--danger)'));
      if (t.blocked) b.push(dcChip('⛔ блокер', 'var(--danger-soft)', 'var(--danger)'));
      else if (dcIsBlocked(p, t)) b.push(dcChip('ждёт зависимость', 'var(--warning-soft)', 'var(--warning)'));
      if (dcOverdue(t)) b.push(dcChip('просрочена', 'var(--danger-soft)', 'var(--danger)'));
      if (t.assignee === 'ai') b.push(dcChip('AI', 'var(--violet-soft)', 'var(--violet)'));
      if (t.needsMe) b.push(dcChip('нужен я', 'var(--warning-soft)', 'var(--warning)'));
      return b.join(' ');
    }

    // ---------- Формы (одна универсальная форма для всех записей) ----------
    const DC_SCHEMAS = {
      devTasks: { name: 'Задача', fields: [
        ['title', 'text', 'Название', { required: true }], ['phaseId', 'phase', 'Этап'], ['parentId', 'parent', 'Родительская задача (для подзадачи)'],
        ['status', 'select', 'Статус', DC_STATUSES], ['priority', 'select', 'Приоритет', DC_PRIORITY], ['area', 'select', 'Область', DC_AREAS],
        ['assignee', 'select', 'Исполнитель', [['me', 'Я'], ['ai', 'AI-агент']]],
        ['critical', 'check', 'Критическая задача'], ['needsMe', 'check', 'Требует моего участия / согласования'],
        ['blocked', 'check', 'Заблокирована (блокер)'], ['blockedReason', 'text', 'Причина блокировки'],
        ['dependsOn', 'tasks', 'Зависит от задач (начать после них)'],
        ['plannedHours', 'number', 'План, часов'], ['actualMinutes', 'number', 'Факт, минут (таймер добавляет сам)'],
        ['start', 'date', 'Начало'], ['due', 'date', 'Срок'],
        ['docIds', 'docs', 'Связанные документы'], ['notes', 'textarea', 'Заметки / критерий готовности']
      ] },
      devIssues: { name: 'Баг / техдолг', fields: [
        ['kind', 'select', 'Тип', [['bug', 'Баг'], ['debt', 'Технический долг']]], ['title', 'text', 'Название', { required: true }],
        ['severity', 'select', 'Важность', [['critical', 'Критично'], ['high', 'Высокая'], ['med', 'Средняя'], ['low', 'Низкая']]],
        ['status', 'select', 'Статус', [['open', 'Открыт'], ['fixing', 'Исправляется'], ['fixed', 'Исправлен']]],
        ['area', 'select', 'Область', DC_AREAS], ['taskId', 'task', 'Связанная задача'], ['notes', 'textarea', 'Описание / как воспроизвести']
      ] },
      devTests: { name: 'Тест', fields: [
        ['title', 'text', 'Что проверяем', { required: true }], ['area', 'select', 'Область', DC_AREAS],
        ['status', 'select', 'Результат', [['untested', 'Не проверено'], ['pass', 'Пройден'], ['fail', 'Не пройден']]],
        ['taskId', 'task', 'Связанная задача'], ['notes', 'textarea', 'Шаги / заметки']
      ] },
      devRisks: { name: 'Риск / блокер', fields: [
        ['title', 'text', 'Риск', { required: true }],
        ['impact', 'select', 'Влияние', [['3', 'Высокое'], ['2', 'Среднее'], ['1', 'Низкое']]],
        ['probability', 'select', 'Вероятность', [['3', 'Высокая'], ['2', 'Средняя'], ['1', 'Низкая']]],
        ['status', 'select', 'Статус', [['open', 'Открыт'], ['blocker', 'Блокер — мешает сейчас'], ['closed', 'Закрыт']]],
        ['taskId', 'task', 'Связанная задача'], ['mitigation', 'textarea', 'Что делаем / план снижения']
      ] },
      devDocs: { name: 'Документ', fields: [
        ['title', 'text', 'Название', { required: true }],
        ['kind', 'select', 'Тип', [['spec', 'ТЗ / требования'], ['arch', 'Архитектура'], ['api', 'API / интеграции'], ['guide', 'Инструкция'], ['research', 'Исследование'], ['other', 'Другое']]],
        ['url', 'text', 'Ссылка (GitHub, Google Docs…)'], ['taskIds', 'tasks', 'Связанные задачи'], ['body', 'textarea', 'Текст / конспект']
      ] },
      devDecisions: { name: 'Решение', fields: [
        ['title', 'text', 'Решение', { required: true }], ['date', 'date', 'Дата'],
        ['status', 'select', 'Статус', [['accepted', 'Принято'], ['discussion', 'На обсуждении'], ['cancelled', 'Отменено']]],
        ['needsMe', 'check', 'Требует моего решения'],
        ['context', 'textarea', 'Контекст / почему'], ['alternatives', 'textarea', 'Рассмотренные варианты'], ['taskIds', 'tasks', 'Связанные задачи']
      ] },
      devReleases: { name: 'Релиз / версия', fields: [
        ['version', 'text', 'Версия (например v0.1)', { required: true }],
        ['status', 'select', 'Статус', [['planned', 'Запланирован'], ['progress', 'Готовится'], ['released', 'Выпущен']]],
        ['date', 'date', 'Дата'], ['taskIds', 'tasks', 'Что входит (задачи)'], ['notes', 'textarea', 'Изменения / заметки к релизу']
      ] },
      devGoals: { name: 'Цель', fields: [
        ['text', 'text', 'Цель', { required: true }], ['metric', 'text', 'Как измеряем (метрика)'],
        ['target', 'text', 'Целевое значение'], ['current', 'text', 'Текущее значение'], ['done', 'check', 'Достигнута']
      ] },
      aiLog: { name: 'Запись AI Log', fields: [
        ['agent', 'text', 'Агент (Claude, Codex, Cursor…)'], ['title', 'text', 'Задача сессии', { required: true }],
        ['summary', 'textarea', 'Что сделано'], ['files', 'lines', 'Изменённые файлы (по одному в строке)'],
        ['tests', 'lines', 'Тесты (✓ пройден / ✗ упал — по одному в строке)'], ['problems', 'lines', 'Найденные проблемы'],
        ['todo', 'lines', 'Что осталось сделать'], ['needsDecision', 'check', 'Требуется моё решение'],
        ['decisionQuestion', 'textarea', 'Вопрос ко мне'], ['decisionAnswer', 'textarea', 'Моё решение'], ['resolved', 'check', 'Решение принято'],
        ['taskIds', 'tasks', 'Связанные задачи']
      ] },
      phase: { name: 'Этап', fields: [
        ['title', 'text', 'Этап', { required: true }], ['status', 'select', 'Статус', DC_PHASE_STATUS],
        ['milestone', 'check', 'Контрольная точка (milestone)'], ['milestoneName', 'text', 'Что должно быть готово к контрольной точке'],
        ['plannedStart', 'date', 'Плановое начало'], ['dueDate', 'date', 'Плановое окончание'],
        ['plannedHours', 'number', 'План, часов'], ['plannedBudget', 'number', 'План бюджета, ֏'],
        ['dependsOn', 'phases', 'Начинается после этапов'], ['description', 'textarea', 'Описание / критерий завершения']
      ] }
    };

    function dcFieldHtml(p, coll, item, f, preset) {
      const [key, type, label, opt] = f;
      const id = `dcf-${key}`;
      const val = item ? item[key] : (preset[key] !== undefined ? preset[key] : (opt && opt.default));
      const lab = `<span class="block text-[11px] font-semibold mb-1" style="color:var(--muted);">${label}</span>`;
      const tasks = (p.devTasks || []).filter(t => !item || (t.id !== item.id && !(coll === 'devTasks' && dcIsAncestor(p, item.id, t.id))));
      switch (type) {
        case 'text': return `<label class="block">${lab}<input id="${id}" type="text" ${opt && opt.required ? 'required' : ''} value="${esc(val ?? '')}" class="input-field w-full px-3 py-2 text-sm" /></label>`;
        case 'number': return `<label class="block">${lab}<input id="${id}" type="number" min="0" step="any" value="${val ?? ''}" placeholder="—" class="input-field w-full px-3 py-2 text-sm font-mono-num" /></label>`;
        case 'date': return `<label class="block">${lab}<input id="${id}" type="date" value="${esc(val || '')}" class="input-field w-full px-3 py-2 text-sm font-mono-num" /></label>`;
        case 'textarea': return `<label class="block">${lab}<textarea id="${id}" rows="3" class="input-field w-full px-3 py-2 text-sm">${esc(val || '')}</textarea></label>`;
        case 'lines': return `<label class="block">${lab}<textarea id="${id}" rows="3" class="input-field w-full px-3 py-2 text-sm font-mono-num">${esc((val || []).join('\n'))}</textarea></label>`;
        case 'check': return `<label class="panel p-2.5 flex items-center gap-2.5 text-sm cursor-pointer"><input id="${id}" type="checkbox" class="chk" ${val ? 'checked' : ''} /><span>${label}</span></label>`;
        case 'select': return `<label class="block">${lab}<select id="${id}" class="input-field w-full px-3 py-2 text-sm">${opt.map(([v, n]) => `<option value="${v}" ${String(val ?? opt[0][0]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
        case 'phase': return `<label class="block">${lab}<select id="${id}" class="input-field w-full px-3 py-2 text-sm"><option value="">Без этапа</option>${dcPhases(p).map((s, i) => `<option value="${s.id}" ${val === s.id ? 'selected' : ''}>${i + 1}. ${esc(s.title)}</option>`).join('')}</select></label>`;
        case 'parent': return `<label class="block">${lab}<select id="${id}" class="input-field w-full px-3 py-2 text-sm"><option value="">— это основная задача —</option>${tasks.filter(t => !t.parentId).map(t => `<option value="${t.id}" ${val === t.id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}</select></label>`;
        case 'task': return `<label class="block">${lab}<select id="${id}" class="input-field w-full px-3 py-2 text-sm"><option value="">—</option>${(p.devTasks || []).map(t => `<option value="${t.id}" ${val === t.id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}</select></label>`;
        case 'tasks':
        case 'docs':
        case 'phases': {
          const list = type === 'tasks' ? tasks : type === 'docs' ? (p.devDocs || []) : dcPhases(p).filter(s => !item || s.id !== item.id);
          const sel = new Set(val || []);
          const nameOf = (x) => type === 'phases' ? `${dcPhaseIdx(p, x.id) + 1}. ${x.title}` : (x.title || x.version);
          return `<div>${lab}<input type="text" placeholder="Фильтр…" oninput="dcFilterChecks('${id}', this.value)" class="input-field w-full px-3 py-1.5 text-xs mb-1.5" />
            <div id="${id}" class="max-h-44 overflow-y-auto space-y-1 panel p-1.5">${list.length ? list.map(x => `<label data-n="${esc(nameOf(x).toLowerCase())}" class="flex items-center gap-2 text-xs px-1.5 py-1 rounded cursor-pointer"><input type="checkbox" class="chk" value="${x.id}" ${sel.has(x.id) ? 'checked' : ''} /><span class="truncate">${esc(nameOf(x))}</span></label>`).join('') : `<div class="text-[11px] p-1.5" style="color:var(--muted);">Пока пусто</div>`}</div></div>`;
        }
      }
      return '';
    }
    function dcIsAncestor(p, ancestorId, id) { let t = dcTask(p, id); let n = 0; while (t && t.parentId && n++ < 50) { if (t.parentId === ancestorId) return true; t = dcTask(p, t.parentId); } return false; }
    function dcFilterChecks(id, q) {
      q = q.toLowerCase();
      document.querySelectorAll(`#${id} label`).forEach(l => { l.style.display = l.dataset.n.includes(q) ? '' : 'none'; });
    }

    function openDcForm(pid, coll, itemId = null, preset = {}) {
      const p = dcP(pid); if (!p) return;
      const sch = DC_SCHEMAS[coll];
      const item = itemId ? (coll === 'phase' ? dcPhases(p).find(s => s.id === itemId) : (p[coll] || []).find(x => x.id === itemId)) : null;
      openModal(`
        <form onsubmit="saveDcForm(event, '${pid}', '${coll}', '${itemId || ''}')" class="space-y-2.5">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${item ? 'Изменить' : 'Добавить'}: ${sch.name.toLowerCase()}</h3><button type="button" onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          ${sch.fields.map(f => dcFieldHtml(p, coll, item, f, preset)).join('')}
          <div class="flex gap-2 pt-1">
            ${item && coll !== 'phase' ? `<button type="button" onclick="dcDelete('${pid}', '${coll}', '${itemId}')" class="btn-secondary px-3 py-2.5 text-sm" style="color:var(--danger);">Удалить</button>` : ''}
            <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2.5 text-sm">Отмена</button>
            <button type="submit" class="btn-primary flex-1 py-2.5 text-sm">Сохранить</button>
          </div>
        </form>`);
    }

    function saveDcForm(e, pid, coll, itemId) {
      e.preventDefault();
      const p = dcEnsure(dcP(pid)); if (!p) return;
      const sch = DC_SCHEMAS[coll];
      const vals = {};
      sch.fields.forEach(([key, type]) => {
        const el = document.getElementById(`dcf-${key}`);
        if (!el) return;
        if (type === 'check') vals[key] = el.checked;
        else if (type === 'number') vals[key] = el.value === '' ? null : Number(el.value);
        else if (type === 'lines') vals[key] = el.value.split('\n').map(s => s.trim()).filter(Boolean);
        else if (['tasks', 'docs', 'phases'].includes(type)) vals[key] = Array.from(el.querySelectorAll('input:checked')).map(x => x.value);
        else vals[key] = el.value.trim ? el.value.trim() : el.value;
      });
      let item, verb;
      if (coll === 'phase') {
        item = dcPhases(p).find(s => s.id === itemId);
        const before = item.status;
        Object.assign(item, vals);
        item.done = item.status === 'done';
        verb = before !== item.status ? `Этап «${item.title}»: ${DC_PHASE_STATUS.find(x => x[0] === item.status)[1].toLowerCase()}` : `Изменён этап «${item.title}»`;
      } else if (itemId) {
        item = p[coll].find(x => x.id === itemId);
        const before = item.status;
        Object.assign(item, vals, { updatedAt: Date.now() });
        verb = coll === 'devTasks' && before !== item.status ? `Задача «${item.title}» → ${DC_STATUS_NAME[item.status]}` : `Изменено: ${sch.name.toLowerCase()} «${item.title || item.version || item.text}»`;
      } else {
        item = { id: uid(coll.slice(0, 3)), createdAt: Date.now(), ...vals };
        if (coll === 'aiLog') item.ts = Date.now();
        if (coll === 'devDecisions' && !item.date) item.date = todayIso();
        p[coll].unshift(item);
        verb = `Добавлено: ${sch.name.toLowerCase()} «${item.title || item.version || item.text}»`;
      }
      if (coll === 'devTasks' && item.status === 'done' && !item.doneAt) item.doneAt = todayIso();
      if (coll === 'devTasks' && item.status !== 'done') item.doneAt = null;
      closeModal(); dcSave(p, verb); showToast('Сохранено');
    }

    function dcDelete(pid, coll, id) {
      const p = dcP(pid); if (!p) return;
      const item = (p[coll] || []).find(x => x.id === id); if (!item) return;
      if (!confirm(`Удалить «${item.title || item.version || item.text}»?`)) return;
      p[coll] = p[coll].filter(x => x.id !== id);
      if (coll === 'devTasks') p.devTasks.forEach(t => {
        if (t.parentId === id) t.parentId = '';
        if (t.dependsOn) t.dependsOn = t.dependsOn.filter(x => x !== id);
      });
      closeModal(); dcSave(p, `Удалено: ${DC_SCHEMAS[coll].name.toLowerCase()} «${item.title || item.version || item.text}»`);
    }

    function dcSetTaskStatus(pid, tid, st) {
      const p = dcP(pid); const t = p && dcTask(p, tid); if (!t || t.status === st) return;
      t.status = st; t.updatedAt = Date.now();
      t.doneAt = st === 'done' ? todayIso() : null;
      dcSave(p, `Задача «${t.title}» → ${DC_STATUS_NAME[st]}`);
    }
    function dcToggleDone(pid, tid) { const p = dcP(pid); const t = p && dcTask(p, tid); if (t) dcSetTaskStatus(pid, tid, t.status === 'done' ? 'todo' : 'done'); }
    function dcSetPhaseStatus(pid, sid, st) {
      const p = dcP(pid); const s = p && dcPhases(p).find(x => x.id === sid); if (!s) return;
      s.status = st; s.done = st === 'done';
      dcSave(p, `Этап «${s.title}»: ${DC_PHASE_STATUS.find(x => x[0] === st)[1].toLowerCase()}`);
    }
    function dcQuickAdd(e, pid, phaseId) {
      e.preventDefault();
      const inp = e.target.querySelector('input'); const v = (inp.value || '').trim(); if (!v) return;
      const p = dcEnsure(dcP(pid));
      p.devTasks.push({ id: uid('dt'), title: v, phaseId: phaseId || '', status: 'backlog', priority: 'med', area: 'core', assignee: 'me', dependsOn: [], createdAt: Date.now() });
      dcSave(p, `Добавлена задача «${v}»`);
    }
    function dcSetField(pid, key, value) { const p = dcP(pid); if (!p) return; p.dev = p.dev || {}; p.dev[key] = value; dcSave(p); }
    function dcEnable(pid) {
      const p = dcP(pid); if (!p) return;
      dcEnsure(p); ui.dcTab = 'overview';
      dcSave(p, 'Включён центр разработки');
    }
    function dcGo(tab) { ui.dcTab = tab; renderAll(); window.scrollTo(0, 0); }

    // Таймер прямо с задачи: время уходит и в проект, и в задачу
    function dcStartTaskTimer(pid, tid) {
      const p = dcP(pid); const t = p && dcTask(p, tid); if (!t) return;
      if (ui.timerRunning) { showToast('Сначала останови текущий таймер в «Сегодня»'); return; }
      ui.timerProjectId = pid; ui.timerTaskId = tid;
      if (['backlog', 'todo'].includes(t.status)) { t.status = 'doing'; dcLog(p, `Задача «${t.title}» → В работе (запущен таймер)`); }
      setStandard50(); toggleTimer();
      showToast(`⏱ Таймер: ${t.title}`);
    }
    function dcCreditTask(projId, taskId, mins) {
      const p = dcP(projId); const t = p && taskId && dcTask(p, taskId); if (!t) return;
      t.actualMinutes = (Number(t.actualMinutes) || 0) + mins;
    }

    // ---------- AI: отчёты агентов и контекст между сессиями ----------
    const DC_AI_TEMPLATE = `В конце работы выдай отчёт строго в этом формате:

## AI-REPORT
Агент: <название инструмента>
Задача: <что было поручено, одной строкой>
Сделано: <кратко, что сделано>
Файлы:
- <путь к изменённому файлу>
Тесты:
- ✓ <что проверено и прошло>
- ✗ <что упало>
Проблемы:
- <найденные проблемы>
Осталось:
- <что не доделано>
Нужно решение: <нет | да — вопрос ко мне>`;

    function dcParseReport(txt) {
      const out = { agent: '', title: '', summary: '', files: [], tests: [], problems: [], todo: [], needsDecision: false, decisionQuestion: '' };
      const map = { 'агент': 'agent', 'задача': 'title', 'сделано': 'summary', 'файлы': 'files', 'тесты': 'tests', 'проблемы': 'problems', 'осталось': 'todo', 'нужно решение': 'decision' };
      let cur = null;
      txt.split('\n').forEach(raw => {
        const line = raw.trim();
        if (!line || /^##/.test(line)) return;
        const m = line.match(/^([А-Яа-яЁё ]+):\s*(.*)$/);
        if (m && map[m[1].toLowerCase().trim()]) {
          cur = map[m[1].toLowerCase().trim()];
          const v = m[2].trim();
          if (cur === 'decision') { if (v && !/^нет/i.test(v)) { out.needsDecision = true; out.decisionQuestion = v.replace(/^да\s*[—\-:]?\s*/i, ''); } }
          else if (Array.isArray(out[cur])) { if (v) out[cur].push(v.replace(/^[-•*]\s*/, '')); }
          else out[cur] = v;
          return;
        }
        if (!cur) return;
        const item = line.replace(/^[-•*]\s*/, '');
        if (cur === 'decision') { out.needsDecision = true; out.decisionQuestion += (out.decisionQuestion ? ' ' : '') + item; }
        else if (Array.isArray(out[cur])) out[cur].push(item);
        else out[cur] += (out[cur] ? ' ' : '') + item;
      });
      return out;
    }
    function openDcPasteReport(pid) {
      openModal(`
        <div class="space-y-3">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Вставить отчёт AI-агента</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <p class="text-xs" style="color:var(--muted);">Вставь отчёт в формате AI-REPORT — поля разложатся сами. Формат можно скопировать кнопкой «Инструкция для агента».</p>
          <textarea id="dc-report" rows="12" class="input-field w-full px-3 py-2 text-xs font-mono-num" placeholder="## AI-REPORT&#10;Агент: Claude Code&#10;Задача: …"></textarea>
          <div class="grid grid-cols-2 gap-2">
            <button onclick="copyTextSafe(DC_AI_TEMPLATE)" class="btn-secondary py-2.5 text-sm">Инструкция для агента</button>
            <button onclick="dcImportReport('${pid}')" class="btn-primary py-2.5 text-sm">Разобрать и сохранить</button>
          </div>
        </div>`);
    }
    function dcImportReport(pid) {
      const txt = (document.getElementById('dc-report').value || '').trim();
      if (!txt) return;
      const r = dcParseReport(txt);
      if (!r.title && !r.summary) { showToast('Не нашёл полей «Задача» и «Сделано» — проверь формат'); return; }
      const p = dcEnsure(dcP(pid));
      p.aiLog.unshift({ id: uid('ai'), ts: Date.now(), createdAt: Date.now(), ...r, title: r.title || 'Сессия AI-агента', resolved: false, taskIds: [] });
      closeModal(); dcSave(p, `AI Log: ${r.agent || 'агент'} — ${r.title || 'сессия'}`); showToast('Отчёт сохранён в AI Log');
    }
    async function dcResolveDecision(pid, logId) {
      const p = dcP(pid); const l = p && p.aiLog.find(x => x.id === logId); if (!l) return;
      const ans = await askPrompt(`Твоё решение:\n${l.decisionQuestion || l.title}`, l.decisionAnswer || '');
      if (ans === null) return;
      l.decisionAnswer = ans.trim(); l.resolved = true;
      if (l.decisionAnswer) p.devDecisions.unshift({ id: uid('dec'), date: todayIso(), title: l.decisionAnswer.slice(0, 120), status: 'accepted', context: `Ответ на вопрос AI-агента (${l.agent || 'агент'}): ${l.decisionQuestion || l.title}`, alternatives: '', needsMe: false, taskIds: l.taskIds || [], createdAt: Date.now() });
      dcSave(p, `Принято решение по вопросу AI: ${(l.decisionQuestion || l.title).slice(0, 80)}`);
    }

    // Бриф для новой AI-сессии — чтобы не терять контекст между инструментами
    function dcContextBrief(pid) {
      const p = dcP(pid); if (!p) return '';
      const d = p.dev || {};
      const cur = dcCurrentPhase(p);
      const next = dcNextTask(p);
      const L = [];
      L.push(`# Контекст проекта: ${p.name}`);
      if (d.tagline) L.push(d.tagline);
      if (d.goal) L.push(`Цель: ${d.goal}`);
      (d.modules || []).forEach(m => L.push(`\n## Модуль ${m.name}\n${(m.features || []).map(f => '- ' + f).join('\n')}`));
      if (d.shared) L.push(`\n${d.shared}`);
      L.push(`\n## Состояние (${fmtLong(todayIso())})`);
      L.push(`Готовность: ${dcProgress(p)}%. Текущий этап: ${cur ? dcPhaseName(p, cur.id) : '—'}.`);
      if (next) L.push(`Следующая задача: ${next.title}${next.notes ? ' — ' + next.notes : ''}`);
      const open = (p.devTasks || []).filter(t => t.status !== 'done' && cur && t.phaseId === cur.id);
      if (open.length) L.push(`Открытые задачи текущего этапа:\n${open.map(t => `- [${DC_STATUS_NAME[t.status]}] ${t.title}`).join('\n')}`);
      const blockers = dcDelaying(p);
      if (blockers.length) L.push(`Блокеры:\n${blockers.slice(0, 8).map(x => `- ${x.t.title}${x.t.blockedReason ? ' — ' + x.t.blockedReason : ''}`).join('\n')}`);
      const dec = (p.devDecisions || []).filter(x => x.status === 'accepted').slice(0, 12);
      if (dec.length) L.push(`\n## Принятые решения (не пересматривать без согласования)\n${dec.map(x => `- ${x.date || ''} ${x.title}`).join('\n')}`);
      const logs = (p.aiLog || []).slice(0, 3);
      if (logs.length) L.push(`\n## Последние сессии AI\n${logs.map(l => `- ${new Date(l.ts || l.createdAt).toLocaleDateString('ru-RU')} ${l.agent || ''}: ${l.title}. ${l.summary || ''}${(l.todo || []).length ? ' Осталось: ' + l.todo.join('; ') : ''}`).join('\n')}`);
      const docs = (p.devDocs || []).filter(x => x.url);
      if (docs.length) L.push(`\n## Документы\n${docs.map(x => `- ${x.title}: ${x.url}`).join('\n')}`);
      if (p.repoUrl) L.push(`\nРепозиторий: ${p.repoUrl}`);
      L.push(`\n## Правила\n- Не придумывай сроки, бюджеты и результаты.\n- Не меняй принятые решения без согласования.\n- Если нужно моё решение — спроси явно.\n\n${DC_AI_TEMPLATE}`);
      return L.join('\n');
    }

    // ---------- Отрисовка ----------
    function renderDevCenter(p) {
      dcEnsure(p);
      const tab = DC_TABS.some(t => t[0] === ui.dcTab) ? ui.dcTab : 'overview';
      const views = { overview: dcOverview, roadmap: dcRoadmap, gantt: dcGantt, kanban: dcKanban, tasks: dcTasksView, qa: dcQa, risks: dcRisks, budget: dcBudget, docs: dcDocs, releases: dcReleases, ailog: dcAiLog };
      const timerHere = ui.timerRunning && ui.timerProjectId === p.id;
      const tt = timerHere && ui.timerTaskId ? dcTask(p, ui.timerTaskId) : null;
      return `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <button onclick="ui.selectedProjectId=null; renderAll();" class="btn-secondary px-3 py-1.5 text-xs">← Вся разработка</button>
            <div class="flex flex-wrap gap-1.5">
              <button onclick="copyTextSafe(dcContextBrief('${p.id}'))" class="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5" title="Скопировать сводку проекта для новой сессии с AI">${icon('spark', 14)}Контекст для AI</button>
              <button onclick="openNewProjectModal('${p.id}')" class="btn-secondary px-3 py-1.5 text-xs">Изменить</button>
              <button onclick="openDcForm('${p.id}', 'devTasks', null, { phaseId: '${(dcCurrentPhase(p) || {}).id || ''}' })" class="btn-primary px-3 py-1.5 text-xs flex items-center gap-1">${icon('plus', 14)}Задача</button>
            </div>
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-1.5 mb-1">${dcChip(esc(p.type || 'Разработка'), 'var(--blue-soft)', 'var(--blue)')} ${dcChip(esc(p.status || ''), 'var(--panel)', 'var(--muted)')}</div>
            <h1 class="text-2xl font-extrabold leading-tight">${esc(p.name)}${p.dev && p.dev.tagline ? ` <span class="text-base font-semibold" style="color:var(--muted);">— ${esc(p.dev.tagline)}</span>` : ''}</h1>
            ${timerHere ? `<button onclick="setTab('today')" class="mt-2 text-xs font-semibold px-2.5 py-1 rounded-[8px] cursor-pointer" style="background:var(--accent-soft); color:var(--accent);">⏱ Идёт таймер${tt ? ': ' + esc(tt.title) : ''} → открыть</button>` : ''}
          </div>
          <div class="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1 no-print" style="scrollbar-width:none;">
            ${DC_TABS.map(([k, n]) => `<button onclick="dcGo('${k}')" class="shrink-0 px-3 py-1.5 rounded-[9px] text-xs font-semibold cursor-pointer" style="${tab === k ? 'background:var(--accent); color:var(--accent-ink);' : 'background:var(--panel); color:var(--muted); border:1px solid var(--border);'}">${n}${k === 'ailog' && dcNeedsMe(p).some(x => x.kind === 'ai') ? ' •' : ''}</button>`).join('')}
          </div>
          ${views[tab](p)}
        </div>`;
    }

    function dcOverview(p) {
      const d = p.dev || {};
      const prog = dcProgress(p);
      const cur = dcCurrentPhase(p);
      const next = dcNextTask(p);
      const ms = dcNextMilestone(p);
      const spent = Number(p.trackedMinutes) || 0;
      const planH = dcPhases(p).reduce((a, s) => a + (Number(s.plannedHours) || 0), 0) + (p.devTasks || []).filter(t => !dcPhases(p).some(s => s.id === t.phaseId && s.plannedHours)).reduce((a, t) => a + (Number(t.plannedHours) || 0), 0);
      const exp = dcSum(dcExpenses(p)) + (Number(p.expenses) || 0);
      const planB = Number(p.budget) || dcPhases(p).reduce((a, s) => a + (Number(s.plannedBudget) || 0), 0);
      const delaying = dcDelaying(p);
      const risks = (p.devRisks || []).filter(r => r.status === 'blocker');
      const bugs = (p.devIssues || []).filter(i => i.kind === 'bug' && i.status !== 'fixed' && i.severity === 'critical');
      const needs = dcNeedsMe(p);
      const tasksTotal = (p.devTasks || []).filter(t => dcIsLeaf(p, t)).length;
      const tasksDone = (p.devTasks || []).filter(t => dcIsLeaf(p, t) && t.status === 'done').length;

      const kpi = (label, value, sub, color = 'var(--text)', go = '') => `
        <button ${go ? `onclick="dcGo('${go}')"` : ''} class="card kpi p-4 text-left ${go ? 'cursor-pointer' : 'cursor-default'}">
          <div class="text-xs mb-1.5" style="color:var(--muted);">${label}</div>
          <div class="font-mono-num text-[22px] font-bold leading-tight" style="color:${color};">${value}</div>
          <div class="text-[11px] mt-1 leading-snug" style="color:var(--muted);">${sub}</div>
        </button>`;

      return `
        <div class="space-y-5">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="card p-4"><div class="text-xs mb-1.5" style="color:var(--muted);">Готовность</div><div class="font-mono-num text-[22px] font-bold" style="color:var(--success);">${prog}%</div><div class="mt-2">${dcBar(prog)}</div><div class="text-[11px] mt-1.5" style="color:var(--muted);">задач готово: ${tasksDone} из ${tasksTotal}</div></div>
            ${kpi('Текущий этап', cur ? `${dcPhaseIdx(p, cur.id) + 1}/${dcPhases(p).length}` : '—', cur ? esc(cur.title) + ` · ${dcPhaseProgress(p, cur)}%` : 'все этапы завершены', 'var(--accent)', 'roadmap')}
            ${kpi('Затрачено времени', `${dcHours(spent)} ч`, planH ? `план: ${planH} ч` : 'план часов не задан — укажи в этапах', 'var(--text)', 'budget')}
            ${kpi('Расходы', `${fmtNum(exp)} ֏`, planB ? `план: ${fmtNum(planB)} ֏` : 'бюджет не задан', exp && planB && exp > planB ? 'var(--danger)' : 'var(--text)', 'budget')}
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-7 space-y-5">
              ${dcSection('Следующая задача', dcLink('Все задачи →', "dcGo('tasks')"), next ? `
                <div class="panel p-3.5 space-y-2">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0"><div class="text-[14px] font-bold">${esc(next.title)}</div><div class="text-[11.5px] mt-0.5" style="color:var(--muted);">${esc(dcPhaseName(p, next.phaseId))} · ${DC_AREA_NAME[next.area] || ''}</div></div>
                    ${dcStatusChip(next.status)}
                  </div>
                  ${next.notes ? `<div class="text-xs" style="color:var(--muted);">${esc(next.notes)}</div>` : ''}
                  <div class="flex flex-wrap gap-1.5 pt-1">
                    <button onclick="dcStartTaskTimer('${p.id}', '${next.id}')" class="btn-primary px-3 py-1.5 text-xs flex items-center gap-1">${icon('timer', 14)}Начать (таймер)</button>
                    <button onclick="openDcForm('${p.id}', 'devTasks', '${next.id}')" class="btn-secondary px-3 py-1.5 text-xs">Открыть</button>
                    <button onclick="dcSetTaskStatus('${p.id}', '${next.id}', 'done')" class="btn-secondary px-3 py-1.5 text-xs">Готово</button>
                  </div>
                  <div class="text-[10.5px]" style="color:var(--faint);">Выбрана автоматически: не заблокирована, зависимости выполнены, ближе всего к текущему этапу, выше приоритет.</div>
                </div>` : dcEmpty('Нет доступных задач: всё готово или всё заблокировано'))}

              ${dcSection('Требует моего участия', '', needs.length ? `<div class="space-y-1.5">${needs.map(x => `
                <button onclick="${x.kind === 'ai' ? "dcGo('ailog')" : x.kind === 'decision' ? "dcGo('docs')" : `openDcForm('${p.id}', 'devTasks', '${x.id}')`}" class="panel w-full p-2.5 text-left cursor-pointer">
                  <div class="text-[13px] font-semibold">${esc(x.text)}</div><div class="text-[11px]" style="color:var(--warning);">${x.sub}</div>
                </button>`).join('')}</div>` : dcEmpty('Ничего не ждёт твоего решения'))}

              ${dcSection('Блокеры и задачи, которые задерживают проект', dcLink('Риски →', "dcGo('risks')"), (delaying.length || risks.length || bugs.length) ? `<div class="space-y-1.5">
                ${risks.map(r => `<div class="panel p-2.5 text-[13px]"><span class="font-semibold">⛔ ${esc(r.title)}</span><div class="text-[11px]" style="color:var(--muted);">Риск-блокер${r.mitigation ? ' · ' + esc(r.mitigation) : ''}</div></div>`).join('')}
                ${bugs.map(b => `<div class="panel p-2.5 text-[13px]"><span class="font-semibold">🐞 ${esc(b.title)}</span><div class="text-[11px]" style="color:var(--danger);">Критичный баг</div></div>`).join('')}
                ${delaying.slice(0, 8).map(({ t, deps }) => `<button onclick="openDcForm('${p.id}', 'devTasks', '${t.id}')" class="panel w-full p-2.5 text-left cursor-pointer"><div class="flex items-center justify-between gap-2"><span class="text-[13px] font-semibold truncate">${esc(t.title)}</span>${deps ? `<span class="text-[11px] font-bold shrink-0" style="color:var(--warning);">ждут ${deps} задач</span>` : ''}</div><div class="mt-1 flex flex-wrap gap-1">${dcTaskBadges(p, t)}</div>${t.blockedReason ? `<div class="text-[11px] mt-1" style="color:var(--muted);">${esc(t.blockedReason)}</div>` : ''}</button>`).join('')}
              </div>` : dcEmpty('Блокеров нет'))}

              ${dcSection('Последние действия AI-агентов', dcLink('AI Log →', "dcGo('ailog')"), (p.aiLog || []).length ? `<div class="space-y-2">${p.aiLog.slice(0, 3).map(l => dcAiCard(p, l, true)).join('')}</div>` : dcEmpty('Пока нет записей. После каждой сессии с AI добавляй отчёт в AI Log.'))}
            </div>

            <div class="lg:col-span-5 space-y-5">
              ${dcSection('Ближайшая контрольная точка', dcLink('Roadmap →', "dcGo('roadmap')"), ms ? `
                <div class="panel p-3 space-y-1.5">
                  <div class="text-[13.5px] font-bold">◆ ${esc(ms.milestoneName || ms.title)}</div>
                  <div class="text-[11.5px]" style="color:var(--muted);">Этап ${dcPhaseIdx(p, ms.id) + 1}: ${esc(ms.title)}</div>
                  <div class="text-[11.5px] font-semibold" style="color:${ms.dueDate ? 'var(--text)' : 'var(--warning)'};">${ms.dueDate ? 'Срок: ' + fmtLong(ms.dueDate) : 'Дата не задана — укажи в этапе'}</div>
                  ${dcBar(dcPhaseProgress(p, ms), 'var(--accent)')}
                </div>` : dcEmpty('Контрольные точки не заданы'))}

              ${dcSection('Прогресс по этапам', '', `<div class="space-y-2">${dcPhases(p).map((s, i) => `
                <button onclick="openDcForm('${p.id}', 'phase', '${s.id}')" class="w-full text-left cursor-pointer space-y-1">
                  <div class="flex items-center justify-between gap-2 text-[12px]"><span class="truncate ${s.status === 'active' ? 'font-bold' : ''}" style="${s.status === 'done' ? 'color:var(--muted);' : ''}">${i + 1}. ${s.milestone ? '◆ ' : ''}${esc(s.title)}</span><span class="font-mono-num shrink-0" style="color:var(--muted);">${dcPhaseProgress(p, s)}%</span></div>
                  ${dcBar(dcPhaseProgress(p, s), s.status === 'active' ? 'var(--accent)' : 'var(--success)', 'h-1')}
                </button>`).join('')}</div>`)}

              ${dcSection('Цели и измеримые результаты', dcLink('+ Цель', `openDcForm('${p.id}', 'devGoals')`), (p.devGoals || []).length ? `<div class="space-y-1.5">${p.devGoals.map(g => `
                <button onclick="openDcForm('${p.id}', 'devGoals', '${g.id}')" class="panel w-full p-2.5 text-left cursor-pointer">
                  <div class="text-[13px] font-semibold ${g.done ? 'line-through opacity-60' : ''}">${g.done ? '✓ ' : ''}${esc(g.text)}</div>
                  <div class="text-[11px] mt-0.5" style="color:${g.metric ? 'var(--muted)' : 'var(--warning)'};">${g.metric ? `${esc(g.metric)}: ${esc(g.current || '—')} / цель ${esc(g.target || '—')}` : 'Метрика и цель не заданы — заполни'}</div>
                </button>`).join('')}</div>` : dcEmpty('Цели не заданы'))}

              ${dcSection('О продукте', '', `
                <div class="space-y-2 text-[13px] leading-relaxed">
                  ${d.type ? `<div><span style="color:var(--muted);">Тип:</span> ${esc(d.type)}</div>` : ''}
                  ${d.goal ? `<div><span style="color:var(--muted);">Цель:</span> ${esc(d.goal)}</div>` : ''}
                  ${(d.modules || []).map(m => `<details class="panel p-2.5"><summary class="font-semibold cursor-pointer">${esc(m.name)} <span class="text-[11px] font-normal" style="color:var(--muted);">· ${(m.features || []).length} функций</span></summary><ul class="mt-2 space-y-0.5 text-[12.5px] list-disc pl-5">${(m.features || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul></details>`).join('')}
                  ${d.shared ? `<div class="text-[12.5px]" style="color:var(--muted);">${esc(d.shared)}</div>` : ''}
                </div>`)}

              ${dcSection('Маркетинг и коммерциализация', '', `<div class="space-y-2">${[['audience', 'Целевая аудитория'], ['pricing', 'Модель монетизации / тарифы'], ['channels', 'Каналы продвижения'], ['competitors', 'Конкуренты']].map(([k, n]) => `
                <label class="block"><span class="block text-[11px] font-semibold mb-1" style="color:var(--muted);">${n}</span><textarea rows="2" onchange="dcSetField('${p.id}', '${k}', this.value)" placeholder="Заполнить" class="input-field w-full px-3 py-2 text-[13px]">${esc(d[k] || '')}</textarea></label>`).join('')}</div>`)}
            </div>
          </div>
        </div>`;
    }

    function dcRoadmap(p) {
      const ph = dcPhases(p);
      return `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs" style="color:var(--muted);">Этапы и контрольные точки (◆). Нажми на этап, чтобы задать даты, план часов и бюджета, зависимости.</div>
            <form onsubmit="addProjectStage(event, '${p.id}')" class="flex gap-1.5"><input id="new-stage-title" type="text" placeholder="Новый этап…" class="input-field px-2.5 py-1.5 text-xs" /><button type="submit" class="btn-primary px-3 py-1.5 text-xs">+</button></form>
          </div>
          <div class="relative space-y-2.5">
            ${ph.map((s, i) => {
              const prog = dcPhaseProgress(p, s);
              const tasks = (p.devTasks || []).filter(t => t.phaseId === s.id);
              const open = tasks.filter(t => t.status !== 'done').length;
              const deps = (s.dependsOn || []).map(id => dcPhaseIdx(p, id) + 1).filter(n => n > 0);
              return `
                <div class="card p-3.5 sm:p-4 flex gap-3" style="${s.status === 'active' ? 'border-color:var(--accent);' : ''}">
                  <div class="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center font-mono-num font-bold text-sm" style="background:${s.status === 'done' ? 'var(--success-soft)' : s.status === 'active' ? 'var(--accent-soft)' : 'var(--panel)'}; color:${s.status === 'done' ? 'var(--success)' : s.status === 'active' ? 'var(--accent)' : 'var(--muted)'};">${s.status === 'done' ? '✓' : i + 1}</div>
                  <div class="flex-1 min-w-0 space-y-1.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <button onclick="openDcForm('${p.id}', 'phase', '${s.id}')" class="text-[14px] font-bold text-left cursor-pointer">${esc(s.title)}</button>
                      ${s.milestone ? dcChip('◆ контрольная точка', 'var(--warning-soft)', 'var(--warning)') : ''}
                    </div>
                    ${s.milestone && s.milestoneName ? `<div class="text-[11.5px]" style="color:var(--warning);">◆ ${esc(s.milestoneName)}</div>` : ''}
                    ${s.description ? `<div class="text-[12px]" style="color:var(--muted);">${esc(s.description)}</div>` : ''}
                    <div class="flex flex-wrap gap-x-3 gap-y-1 text-[11px]" style="color:var(--muted);">
                      <span>${s.plannedStart || s.dueDate ? `📅 ${s.plannedStart ? fmtShort(s.plannedStart) : '…'} – ${s.dueDate ? fmtShort(s.dueDate) : '…'}` : 'даты не заданы'}</span>
                      <span>задач: ${tasks.length}${open ? `, открыто ${open}` : ''}</span>
                      ${s.plannedHours ? `<span>план ${s.plannedHours} ч · факт ${dcHours(dcTaskMinutes(p, s.id))} ч</span>` : ''}
                      ${s.plannedBudget ? `<span>бюджет ${fmtNum(s.plannedBudget)} ֏</span>` : ''}
                      ${deps.length ? `<span>после этапа ${deps.join(', ')}</span>` : ''}
                    </div>
                    <div class="flex items-center gap-2">${dcBar(prog, s.status === 'active' ? 'var(--accent)' : 'var(--success)')}<span class="font-mono-num text-[11px] shrink-0" style="color:var(--muted);">${prog}%</span></div>
                  </div>
                  <div class="shrink-0 flex flex-col items-end gap-1.5">
                    <select onchange="dcSetPhaseStatus('${p.id}', '${s.id}', this.value)" class="input-field px-2 py-1 text-[11px]">${DC_PHASE_STATUS.map(([v, n]) => `<option value="${v}" ${s.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
                    <button onclick="ui.dcFilterPhase='${s.id}'; dcGo('tasks')" class="text-[11px] font-semibold cursor-pointer" style="color:var(--accent);">Задачи →</button>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    // Gantt: бары по датам задач и этапов, стрелки зависимостей, линия «сегодня»
    function dcGantt(p) {
      const DAY = 86400000;
      const ph = dcPhases(p);
      const rows = [];
      ph.forEach((s, i) => {
        const tasks = (p.devTasks || []).filter(t => t.phaseId === s.id && (t.start || t.due));
        const tStarts = tasks.map(t => t.start || t.due).sort(), tEnds = tasks.map(t => t.due || t.start).sort();
        const start = s.plannedStart || tStarts[0] || null;
        const end = s.dueDate || tEnds[tEnds.length - 1] || null;
        if (start || end || tasks.length) rows.push({ kind: 'phase', id: s.id, label: `${i + 1}. ${s.title}`, start: start || end, end: end || start, milestone: s.milestone, status: s.status, deps: s.dependsOn || [] });
        tasks.forEach(t => rows.push({ kind: 'task', id: t.id, label: t.title, start: t.start || t.due, end: t.due || t.start, status: t.status, deps: t.dependsOn || [], critical: t.critical, blocked: dcIsBlocked(p, t) }));
      });
      const orphan = (p.devTasks || []).filter(t => dcPhaseIdx(p, t.phaseId) < 0 && (t.start || t.due));
      orphan.forEach(t => rows.push({ kind: 'task', id: t.id, label: t.title, start: t.start || t.due, end: t.due || t.start, status: t.status, deps: t.dependsOn || [], critical: t.critical, blocked: dcIsBlocked(p, t) }));
      const undated = (p.devTasks || []).filter(t => !t.start && !t.due && t.status !== 'done');
      if (!rows.length) {
        return `<div class="space-y-4">
          ${dcEmpty('На диаграмме пока пусто: ни у этапов, ни у задач нет дат. Даты я не придумывал — задай их в этапах (Roadmap → нажми на этап) или в задачах, и Gantt построится сам. Зависимости уже учитываются.')}
          ${dcDepList(p)}
        </div>`;
      }
      const minD = rows.reduce((a, r) => r.start < a ? r.start : a, rows[0].start);
      const maxD = rows.reduce((a, r) => r.end > a ? r.end : a, rows[0].end);
      const t0 = parseIso(minD).getTime() - 2 * DAY, t1 = parseIso(maxD).getTime() + 3 * DAY;
      const days = Math.round((t1 - t0) / DAY);
      const W = days > 120 ? 10 : days > 60 ? 18 : 28, RH = 30, LW = 0;
      const x = (iso) => Math.round((parseIso(iso).getTime() - t0) / DAY) * W;
      const width = days * W;
      const pos = {};
      rows.forEach((r, i) => { pos[r.id] = { x0: x(r.start), x1: x(r.end) + W, y: i * RH + RH / 2 }; });
      const todayX = x(todayIso());
      const months = [];
      for (let t = t0; t <= t1; t += DAY) { const d = new Date(t); if (d.getDate() === 1 || t === t0) months.push({ x: Math.round((t - t0) / DAY) * W, label: `${MONTHS_GEN[d.getMonth()].slice(0, 3)} ${d.getFullYear() % 100}` }); }
      const arrows = [];
      rows.forEach(r => (r.deps || []).forEach(dep => { const a = pos[dep], b = pos[r.id]; if (a && b) arrows.push(`<path d="M${a.x1},${a.y} C${a.x1 + 14},${a.y} ${b.x0 - 14},${b.y} ${b.x0},${b.y}" fill="none" stroke="var(--muted)" stroke-width="1.3" marker-end="url(#dcArrow)" opacity=".75" />`); }));
      return `
        <div class="space-y-4">
          <div class="card p-0 overflow-hidden">
            <div class="flex">
              <div class="shrink-0 w-[150px] sm:w-[240px] border-r" style="border-color:var(--border);">
                <div class="h-7 border-b" style="border-color:var(--border);"></div>
                ${rows.map(r => `<div class="h-[30px] px-3 flex items-center text-[11.5px] truncate ${r.kind === 'phase' ? 'font-bold' : 'pl-5'}" title="${esc(r.label)}" style="${r.status === 'done' ? 'color:var(--muted);' : ''}">${r.kind === 'phase' && r.milestone ? '◆ ' : ''}${esc(r.label)}</div>`).join('')}
              </div>
              <div class="overflow-x-auto flex-1">
                <div class="relative" style="width:${width}px;">
                  <div class="h-7 border-b relative" style="border-color:var(--border);">${months.map(m => `<span class="absolute top-1.5 text-[10px] font-semibold" style="left:${m.x + 4}px; color:var(--muted);">${m.label}</span>`).join('')}</div>
                  <div class="relative" style="height:${rows.length * RH}px;">
                    ${months.map(m => `<div class="absolute top-0 bottom-0" style="left:${m.x}px; border-left:1px dashed var(--border);"></div>`).join('')}
                    ${todayX >= 0 && todayX <= width ? `<div class="absolute top-0 bottom-0" style="left:${todayX}px; border-left:2px solid var(--danger); opacity:.6;"></div>` : ''}
                    ${rows.map((r, i) => {
                      const a = pos[r.id];
                      const color = r.status === 'done' ? 'var(--success)' : r.blocked ? 'var(--danger)' : r.critical ? 'var(--warning)' : r.kind === 'phase' ? 'var(--accent)' : 'var(--blue)';
                      return `<div onclick="${r.kind === 'phase' ? `openDcForm('${p.id}', 'phase', '${r.id}')` : `openDcForm('${p.id}', 'devTasks', '${r.id}')`}" class="absolute rounded-[6px] cursor-pointer" title="${esc(r.label)}: ${r.start} – ${r.end}" style="left:${a.x0}px; width:${Math.max(W, a.x1 - a.x0)}px; top:${i * RH + (r.kind === 'phase' ? 8 : 10)}px; height:${r.kind === 'phase' ? 14 : 10}px; background:${color}; opacity:${r.kind === 'phase' ? .35 : .9};"></div>`;
                    }).join('')}
                    <svg class="absolute inset-0 pointer-events-none" width="${width}" height="${rows.length * RH}"><defs><marker id="dcArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 z" fill="var(--muted)" /></marker></defs>${arrows.join('')}</svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap gap-3 text-[11px]" style="color:var(--muted);"><span><span class="inline-block w-3 h-2 rounded align-middle" style="background:var(--blue);"></span> задача</span><span><span class="inline-block w-3 h-2 rounded align-middle" style="background:var(--warning);"></span> критичная</span><span><span class="inline-block w-3 h-2 rounded align-middle" style="background:var(--danger);"></span> заблокирована</span><span><span class="inline-block w-3 h-2 rounded align-middle" style="background:var(--success);"></span> готово</span><span>красная линия — сегодня · стрелки — зависимости</span></div>
          ${undated.length ? dcSection(`Без дат (${undated.length})`, '', `<div class="text-xs" style="color:var(--muted);">${undated.slice(0, 30).map(t => esc(t.title)).join(' · ')}${undated.length > 30 ? ' …' : ''}</div>`) : ''}
          ${dcDepList(p)}
        </div>`;
    }
    function dcDepList(p) {
      const withDeps = (p.devTasks || []).filter(t => (t.dependsOn || []).length);
      if (!withDeps.length) return '';
      return dcSection('Цепочки зависимостей', '', `<div class="space-y-1.5">${withDeps.map(t => `
        <div class="text-[12px] flex flex-wrap items-center gap-1.5">${(t.dependsOn || []).map(id => { const d = dcTask(p, id); return d ? `<span class="px-1.5 py-0.5 rounded-[5px]" style="background:var(--panel); ${d.status === 'done' ? 'color:var(--success);' : ''}">${esc(d.title)}</span>` : ''; }).join('<span style="color:var(--muted);">+</span>')}<span style="color:var(--muted);">→</span><button onclick="openDcForm('${p.id}', 'devTasks', '${t.id}')" class="font-semibold cursor-pointer" style="${dcIsBlocked(p, t) ? 'color:var(--warning);' : ''}">${esc(t.title)}</button></div>`).join('')}</div>`);
    }

    function dcKanban(p) {
      const ph = ui.dcFilterPhase || '';
      const tasks = (p.devTasks || []).filter(t => dcIsLeaf(p, t) && (!ph || t.phaseId === ph));
      return `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <select onchange="ui.dcFilterPhase=this.value; renderAll();" class="input-field px-2.5 py-1.5 text-xs max-w-full"><option value="">Все этапы</option>${dcPhases(p).map((s, i) => `<option value="${s.id}" ${ph === s.id ? 'selected' : ''}>${i + 1}. ${esc(s.title)}</option>`).join('')}</select>
            <span class="text-[11px]" style="color:var(--muted);">Перетаскивай карточки между колонками (на телефоне — выбери статус на карточке)</span>
          </div>
          <div class="flex gap-3 overflow-x-auto pb-2">
            ${DC_STATUSES.map(([st, name]) => {
              const col = tasks.filter(t => t.status === st);
              return `<div class="shrink-0 w-[260px] sm:w-[240px] lg:flex-1 lg:min-w-[200px] card p-2.5 space-y-2" ondragover="event.preventDefault(); this.style.borderColor='var(--accent)'" ondragleave="this.style.borderColor=''" ondrop="event.preventDefault(); dcSetTaskStatus('${p.id}', event.dataTransfer.getData('text'), '${st}')">
                <div class="flex items-center justify-between px-1"><span class="text-xs font-bold">${name}</span><span class="font-mono-num text-[11px]" style="color:var(--muted);">${col.length}</span></div>
                ${col.map(t => `
                  <div draggable="true" ondragstart="event.dataTransfer.setData('text', '${t.id}')" class="panel p-2.5 space-y-1.5 cursor-grab">
                    <button onclick="openDcForm('${p.id}', 'devTasks', '${t.id}')" class="text-[12.5px] font-semibold text-left cursor-pointer leading-snug">${esc(t.title)}</button>
                    <div class="text-[10.5px]" style="color:var(--muted);">${esc(dcPhaseName(p, t.phaseId))}${t.parentId && dcTask(p, t.parentId) ? ' · ' + esc(dcTask(p, t.parentId).title) : ''}</div>
                    <div class="flex flex-wrap gap-1">${dcTaskBadges(p, t)}</div>
                    <select onchange="dcSetTaskStatus('${p.id}', '${t.id}', this.value)" class="input-field w-full px-2 py-1 text-[11px] lg:hidden">${DC_STATUSES.map(([v, n]) => `<option value="${v}" ${t.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
                  </div>`).join('') || `<div class="text-[11px] text-center py-3" style="color:var(--faint);">пусто</div>`}
              </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    function dcTaskRow(p, t, depth = 0) {
      const kids = dcChildren(p, t.id);
      const kidsDone = kids.filter(k => k.status === 'done').length;
      return `
        <div class="panel p-2.5 flex items-start gap-2.5" style="margin-left:${depth * 18}px;">
          <input type="checkbox" class="chk mt-0.5" ${t.status === 'done' ? 'checked' : ''} onchange="dcToggleDone('${p.id}', '${t.id}')" />
          <div class="flex-1 min-w-0 space-y-1">
            <button onclick="openDcForm('${p.id}', 'devTasks', '${t.id}')" class="text-[13px] font-semibold text-left cursor-pointer ${t.status === 'done' ? 'line-through opacity-50' : ''}">${esc(t.title)}</button>
            <div class="flex flex-wrap items-center gap-1">${dcStatusChip(t.status)} ${t.area ? dcChip(DC_AREA_NAME[t.area] || t.area, 'var(--panel)', 'var(--muted)') : ''} ${dcTaskBadges(p, t)}
              ${kids.length ? `<span class="text-[10.5px]" style="color:var(--muted);">подзадачи ${kidsDone}/${kids.length}</span>` : ''}
              ${t.due ? `<span class="text-[10.5px] font-mono-num" style="color:${dcOverdue(t) ? 'var(--danger)' : 'var(--muted)'};">до ${fmtShort(t.due)}</span>` : ''}
              ${t.plannedHours || t.actualMinutes ? `<span class="text-[10.5px] font-mono-num" style="color:var(--muted);">${dcHours(t.actualMinutes)} / ${t.plannedHours ?? '—'} ч</span>` : ''}
              ${(t.docIds || []).length ? `<span class="text-[10.5px]" style="color:var(--blue);">📄 ${t.docIds.length}</span>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            ${t.status !== 'done' && !kids.length ? `<button onclick="dcStartTaskTimer('${p.id}', '${t.id}')" class="btn-icon" style="width:30px;height:30px;" title="Начать с таймером">${icon('timer', 15)}</button>` : ''}
            <button onclick="openDcForm('${p.id}', 'devTasks', null, { phaseId: '${t.phaseId || ''}', parentId: '${t.id}', area: '${t.area || 'core'}' })" class="btn-icon" style="width:30px;height:30px;" title="Подзадача">${icon('plus', 15)}</button>
          </div>
        </div>
        ${kids.map(k => dcTaskRow(p, k, depth + 1)).join('')}`;
    }

    function dcTasksView(p) {
      const f = { phase: ui.dcFilterPhase || '', area: ui.dcFilterArea || '', status: ui.dcFilterStatus || '', only: ui.dcFilterOnly || '' };
      const pass = (t) => (!f.area || t.area === f.area) && (!f.status || (f.status === 'open' ? t.status !== 'done' : t.status === f.status))
        && (!f.only || (f.only === 'critical' ? t.critical : f.only === 'blocked' ? dcIsBlocked(p, t) : f.only === 'me' ? t.needsMe : f.only === 'ai' ? t.assignee === 'ai' : true));
      const visible = (t) => pass(t) || dcChildren(p, t.id).some(visible);
      const ph = dcPhases(p).filter(s => !f.phase || s.id === f.phase);
      const sel = (key, opts, val, all) => `<select onchange="ui.${key}=this.value; renderAll();" class="input-field px-2.5 py-1.5 text-xs max-w-full">${`<option value="">${all}</option>` + opts.map(([v, n]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      const block = (title, phaseId, list) => `
        <section class="space-y-1.5">
          <div class="flex items-center justify-between gap-2 px-1"><div class="text-xs font-bold">${title}</div>${phaseId !== null ? `<span class="font-mono-num text-[11px]" style="color:var(--muted);">${phaseId ? dcPhaseProgress(p, dcPhases(p).find(s => s.id === phaseId)) + '%' : ''}</span>` : ''}</div>
          ${list.filter(t => !t.parentId || !dcTask(p, t.parentId)).filter(visible).map(t => dcTaskRow(p, t)).join('') || `<div class="text-[11px] px-1" style="color:var(--faint);">Задач нет</div>`}
          <form onsubmit="dcQuickAdd(event, '${p.id}', '${phaseId || ''}')" class="flex gap-1.5"><input type="text" placeholder="+ быстро добавить задачу в этот этап" class="input-field flex-1 px-2.5 py-1.5 text-xs" /><button type="submit" class="btn-secondary px-3 py-1.5 text-xs">+</button></form>
        </section>`;
      const noPhase = (p.devTasks || []).filter(t => !dcPhases(p).some(s => s.id === t.phaseId));
      return `
        <div class="space-y-4">
          <div class="flex flex-wrap gap-2">
            ${sel('dcFilterPhase', dcPhases(p).map((s, i) => [s.id, `${i + 1}. ${s.title}`]), f.phase, 'Все этапы')}
            ${sel('dcFilterArea', DC_AREAS, f.area, 'Все области')}
            ${sel('dcFilterStatus', [['open', 'Только открытые'], ...DC_STATUSES], f.status, 'Любой статус')}
            ${sel('dcFilterOnly', [['critical', 'Критичные'], ['blocked', 'Заблокированные'], ['me', 'Требуют меня'], ['ai', 'Для AI-агента']], f.only, 'Все задачи')}
          </div>
          ${ph.map((s) => block(`${dcPhaseIdx(p, s.id) + 1}. ${s.milestone ? '◆ ' : ''}${esc(s.title)}`, s.id, (p.devTasks || []).filter(t => t.phaseId === s.id))).join('')}
          ${!f.phase && noPhase.length ? block('Без этапа', '', noPhase) : ''}
          ${(p.timecodes || []).length ? dcSection('Старые записи «Задачи / Баги / Релизы»', '', `<div class="space-y-1">${p.timecodes.map(n => `<div class="text-xs"><span class="font-mono-num font-bold" style="color:var(--blue);">${esc(n.tc)}</span> ${esc(n.text)} ${n.done ? '✓' : ''}</div>`).join('')}</div>`) : ''}
        </div>`;
    }

    function dcQa(p) {
      const issues = p.devIssues || [], tests = p.devTests || [];
      const sev = { critical: ['var(--danger-soft)', 'var(--danger)', 'Критично'], high: ['var(--warning-soft)', 'var(--warning)', 'Высокая'], med: ['var(--blue-soft)', 'var(--blue)', 'Средняя'], low: ['var(--panel)', 'var(--muted)', 'Низкая'] };
      const tst = { pass: ['✓', 'var(--success)'], fail: ['✗', 'var(--danger)'], untested: ['○', 'var(--muted)'] };
      const cnt = (k, v) => tests.filter(t => t[k] === v).length;
      return `
        <div class="space-y-5">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Открытые баги</div><div class="font-mono-num text-[22px] font-bold" style="color:var(--danger);">${issues.filter(i => i.kind === 'bug' && i.status !== 'fixed').length}</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Технический долг</div><div class="font-mono-num text-[22px] font-bold" style="color:var(--warning);">${issues.filter(i => i.kind === 'debt' && i.status !== 'fixed').length}</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Тесты пройдены</div><div class="font-mono-num text-[22px] font-bold" style="color:var(--success);">${cnt('status', 'pass')}/${tests.length}</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Тесты упали</div><div class="font-mono-num text-[22px] font-bold" style="color:${cnt('status', 'fail') ? 'var(--danger)' : 'var(--text)'};">${cnt('status', 'fail')}</div></div>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            ${dcSection('Баги и технический долг', dcLink('+ Добавить', `openDcForm('${p.id}', 'devIssues')`), issues.length ? `<div class="space-y-1.5">${[...issues].sort((a, b) => (a.status === 'fixed') - (b.status === 'fixed')).map(i => `
              <button onclick="openDcForm('${p.id}', 'devIssues', '${i.id}')" class="panel w-full p-2.5 text-left cursor-pointer ${i.status === 'fixed' ? 'opacity-55' : ''}">
                <div class="flex items-center justify-between gap-2"><span class="text-[13px] font-semibold truncate">${i.kind === 'debt' ? '🧱' : '🐞'} ${esc(i.title)}</span>${dcChip((sev[i.severity] || sev.med)[2], (sev[i.severity] || sev.med)[0], (sev[i.severity] || sev.med)[1])}</div>
                <div class="text-[11px] mt-0.5" style="color:var(--muted);">${{ open: 'Открыт', fixing: 'Исправляется', fixed: 'Исправлен' }[i.status] || ''}${i.area ? ' · ' + (DC_AREA_NAME[i.area] || '') : ''}${i.taskId && dcTask(p, i.taskId) ? ' · ' + esc(dcTask(p, i.taskId).title) : ''}</div>
              </button>`).join('')}</div>` : dcEmpty('Багов пока не записано'))}
            ${dcSection('Тестирование и контроль качества', dcLink('+ Тест', `openDcForm('${p.id}', 'devTests')`), tests.length ? `<div class="space-y-1.5">${tests.map(t => `
              <div class="panel p-2.5 flex items-center gap-2.5">
                <span class="font-bold w-4 text-center" style="color:${(tst[t.status] || tst.untested)[1]};">${(tst[t.status] || tst.untested)[0]}</span>
                <button onclick="openDcForm('${p.id}', 'devTests', '${t.id}')" class="flex-1 text-left text-[13px] cursor-pointer truncate">${esc(t.title)}</button>
                <div class="flex gap-1 shrink-0">${['pass', 'fail'].map(v => `<button onclick="dcSetTest('${p.id}', '${t.id}', '${v}')" class="text-[11px] px-2 py-0.5 rounded-[6px] cursor-pointer" style="background:${t.status === v ? (v === 'pass' ? 'var(--success-soft)' : 'var(--danger-soft)') : 'var(--card)'}; color:${v === 'pass' ? 'var(--success)' : 'var(--danger)'};">${v === 'pass' ? '✓' : '✗'}</button>`).join('')}</div>
              </div>`).join('')}</div>` : dcEmpty('Тест-кейсов пока нет. Добавляй то, что нужно проверять перед каждым релизом.'))}
          </div>
        </div>`;
    }
    function dcSetTest(pid, tid, st) {
      const p = dcP(pid); const t = p && p.devTests.find(x => x.id === tid); if (!t) return;
      t.status = t.status === st ? 'untested' : st; t.lastRun = todayIso();
      dcSave(p, `Тест «${t.title}»: ${{ pass: 'пройден', fail: 'не пройден', untested: 'сброшен' }[t.status]}`);
    }

    function dcRisks(p) {
      const risks = p.devRisks || [];
      const auto = (p.devTasks || []).filter(t => t.status !== 'done' && (t.blocked || t.critical));
      const score = (r) => (Number(r.impact) || 1) * (Number(r.probability) || 1);
      return `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          ${dcSection('Риски и блокеры', dcLink('+ Риск', `openDcForm('${p.id}', 'devRisks')`), risks.length ? `<div class="space-y-1.5">${[...risks].sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || score(b) - score(a)).map(r => `
            <button onclick="openDcForm('${p.id}', 'devRisks', '${r.id}')" class="panel w-full p-2.5 text-left cursor-pointer ${r.status === 'closed' ? 'opacity-55' : ''}" style="${r.status === 'blocker' ? 'border-color:var(--danger);' : ''}">
              <div class="flex items-center justify-between gap-2"><span class="text-[13px] font-semibold">${r.status === 'blocker' ? '⛔ ' : ''}${esc(r.title)}</span><span class="font-mono-num text-[11px] font-bold shrink-0" style="color:${score(r) >= 6 ? 'var(--danger)' : score(r) >= 3 ? 'var(--warning)' : 'var(--muted)'};">риск ${score(r)}/9</span></div>
              ${r.mitigation ? `<div class="text-[11.5px] mt-0.5" style="color:var(--muted);">${esc(r.mitigation)}</div>` : ''}
            </button>`).join('')}</div>` : dcEmpty('Рисков не записано'))}
          ${dcSection('Критичные и заблокированные задачи', '', auto.length ? `<div class="space-y-1.5">${auto.map(t => `
            <button onclick="openDcForm('${p.id}', 'devTasks', '${t.id}')" class="panel w-full p-2.5 text-left cursor-pointer"><div class="text-[13px] font-semibold">${esc(t.title)}</div><div class="mt-1 flex flex-wrap gap-1">${dcTaskBadges(p, t)}</div>${t.blockedReason ? `<div class="text-[11px] mt-1" style="color:var(--muted);">${esc(t.blockedReason)}</div>` : ''}</button>`).join('')}</div>` : dcEmpty('Нет критичных или заблокированных задач'))}
        </div>`;
    }

    function dcBudget(p) {
      const ph = dcPhases(p);
      const all = dcExpenses(p);
      const legacy = Number(p.expenses) || 0;
      const totalFact = dcSum(all) + legacy;
      const planB = Number(p.budget) || 0;
      const sumPlanB = ph.reduce((a, s) => a + (Number(s.plannedBudget) || 0), 0);
      const sumPlanH = ph.reduce((a, s) => a + (Number(s.plannedHours) || 0), 0);
      const taskMin = dcTaskMinutes(p);
      const unassigned = dcSum(all.filter(x => !x.phaseId || !ph.some(s => s.id === x.phaseId)));
      return `
        <div class="space-y-5">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Время всего (таймер)</div><div class="font-mono-num text-[22px] font-bold">${dcHours(p.trackedMinutes)} ч</div><div class="text-[11px]" style="color:var(--muted);">из них по задачам: ${dcHours(taskMin)} ч</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">План времени</div><div class="font-mono-num text-[22px] font-bold">${sumPlanH ? sumPlanH + ' ч' : '—'}</div><div class="text-[11px]" style="color:var(--muted);">${sumPlanH ? 'сумма по этапам' : 'не задан'}</div></div>
            <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Расходы факт</div><div class="font-mono-num text-[22px] font-bold" style="color:${planB && totalFact > planB ? 'var(--danger)' : 'var(--text)'};">${fmtNum(totalFact)} ֏</div><div class="text-[11px]" style="color:var(--muted);">из Финансов${legacy ? ` + ${fmtNum(legacy)} ֏ из карточки` : ''}</div></div>
            <label class="card p-4 block"><div class="text-xs" style="color:var(--muted);">Плановый бюджет, ֏</div><input type="number" min="0" value="${p.budget ?? ''}" placeholder="не задан" onchange="dcSetBudget('${p.id}', this.value)" class="input-field w-full px-2.5 py-1.5 mt-1 font-mono-num text-base font-bold" />${sumPlanB ? `<div class="text-[11px] mt-1" style="color:var(--muted);">по этапам: ${fmtNum(sumPlanB)} ֏</div>` : ''}</label>
          </div>
          ${dcSection('План и факт по этапам', `<button onclick="openTransactionModal('expense', null, { projectId: '${p.id}' })" class="btn-primary px-3 py-1.5 text-xs">+ Расход</button>`, `
            <div class="overflow-x-auto"><table class="w-full text-[12px]">
              <thead><tr style="color:var(--muted);" class="text-left"><th class="py-1.5 pr-2 font-semibold">Этап</th><th class="py-1.5 px-2 font-semibold text-right">Часы план</th><th class="py-1.5 px-2 font-semibold text-right">Часы факт</th><th class="py-1.5 px-2 font-semibold text-right">Бюджет план</th><th class="py-1.5 px-2 font-semibold text-right">Расход факт</th><th class="py-1.5 pl-2 font-semibold text-right">Готово</th></tr></thead>
              <tbody>${ph.map((s, i) => {
                const fact = dcSum(dcExpenses(p, s.id));
                const over = s.plannedBudget && fact > s.plannedBudget;
                const hFact = dcTaskMinutes(p, s.id);
                return `<tr class="border-t cursor-pointer" style="border-color:var(--border);" onclick="openDcForm('${p.id}', 'phase', '${s.id}')">
                  <td class="py-2 pr-2">${i + 1}. ${esc(s.title)}</td>
                  <td class="py-2 px-2 text-right font-mono-num">${s.plannedHours ?? '—'}</td>
                  <td class="py-2 px-2 text-right font-mono-num" style="${s.plannedHours && hFact / 60 > s.plannedHours ? 'color:var(--danger);' : ''}">${dcHours(hFact)}</td>
                  <td class="py-2 px-2 text-right font-mono-num">${s.plannedBudget ? fmtNum(s.plannedBudget) : '—'}</td>
                  <td class="py-2 px-2 text-right font-mono-num" style="${over ? 'color:var(--danger);' : ''}">${fact ? fmtNum(fact) : '—'}</td>
                  <td class="py-2 pl-2 text-right font-mono-num">${dcPhaseProgress(p, s)}%</td></tr>`;
              }).join('')}
              ${unassigned ? `<tr class="border-t" style="border-color:var(--border);"><td class="py-2 pr-2" style="color:var(--muted);">Не привязано к этапу</td><td></td><td></td><td></td><td class="py-2 px-2 text-right font-mono-num">${fmtNum(unassigned)}</td><td></td></tr>` : ''}
              </tbody></table></div>
            <div class="text-[11px]" style="color:var(--muted);">Расходы берутся из «Финансов» (операции с этим проектом). Время — из таймера: запускай его кнопкой ⏱ у задачи, и минуты попадут и в задачу, и в проект.</div>`)}
          ${dcSection('Расходы проекта', '', all.length ? `<div class="space-y-1">${all.map(x => `<button onclick="openTransactionModal('expense', '${x.id}')" class="w-full flex items-center justify-between gap-2 text-[12.5px] py-1.5 border-b text-left cursor-pointer" style="border-color:var(--border);"><span class="truncate">${fmtShort(x.date)} · ${esc(x.category)}${x.note ? ' — ' + esc(x.note) : ''}${x.phaseId ? ` <span style="color:var(--muted);">(${esc(dcPhaseName(p, x.phaseId))})</span>` : ''}</span><span class="font-mono-num font-semibold shrink-0">${fmtNum(x.amountAmd)} ֏</span></button>`).join('')}</div>` : dcEmpty('Расходов по проекту ещё нет'))}
        </div>`;
    }
    function dcSetBudget(pid, v) { const p = dcP(pid); if (!p) return; p.budget = v === '' ? null : Number(v); dcSave(p, `Плановый бюджет: ${v === '' ? 'не задан' : fmtNum(v) + ' ֏'}`); }

    function dcDocs(p) {
      const kinds = { spec: 'ТЗ', arch: 'Архитектура', api: 'API', guide: 'Инструкция', research: 'Исследование', other: 'Документ' };
      const decSt = { accepted: ['var(--success-soft)', 'var(--success)', 'Принято'], discussion: ['var(--warning-soft)', 'var(--warning)', 'Обсуждается'], cancelled: ['var(--panel)', 'var(--muted)', 'Отменено'] };
      return `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div class="space-y-5">
            ${dcSection('Документация', dcLink('+ Документ', `openDcForm('${p.id}', 'devDocs')`), (p.devDocs || []).length ? `<div class="space-y-1.5">${p.devDocs.map(d => {
              const linked = (p.devTasks || []).filter(t => (t.docIds || []).includes(d.id) || (d.taskIds || []).includes(t.id));
              return `<div class="panel p-2.5 space-y-1">
                <div class="flex items-center justify-between gap-2"><button onclick="openDcForm('${p.id}', 'devDocs', '${d.id}')" class="text-[13px] font-semibold text-left cursor-pointer">📄 ${esc(d.title)}</button>${dcChip(kinds[d.kind] || 'Документ', 'var(--blue-soft)', 'var(--blue)')}</div>
                ${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener" class="block text-[11.5px] truncate" style="color:var(--accent);">${esc(d.url)}</a>` : ''}
                ${d.body ? `<details><summary class="text-[11.5px] cursor-pointer" style="color:var(--muted);">Текст</summary><div class="text-[12px] whitespace-pre-wrap mt-1">${esc(d.body)}</div></details>` : ''}
                ${linked.length ? `<div class="text-[11px]" style="color:var(--muted);">Задачи: ${linked.map(t => esc(t.title)).join(', ')}</div>` : ''}
              </div>`;
            }).join('')}</div>` : dcEmpty('Документов нет'))}
            ${(p.legacyStages || []).length ? dcSection('Прежние этапы проекта (до перехода на roadmap)', '', `<div class="space-y-1">${p.legacyStages.map(s => `<div class="text-[12px]">${s.done ? '✓' : '·'} ${esc(s.title)}</div>`).join('')}</div>`) : ''}
          </div>
          <div class="space-y-5">
            ${dcSection('Принятые решения', dcLink('+ Решение', `openDcForm('${p.id}', 'devDecisions')`), (p.devDecisions || []).length ? `<div class="space-y-1.5">${p.devDecisions.map(d => `
              <button onclick="openDcForm('${p.id}', 'devDecisions', '${d.id}')" class="panel w-full p-2.5 text-left cursor-pointer ${d.status === 'cancelled' ? 'opacity-55' : ''}">
                <div class="flex items-start justify-between gap-2"><span class="text-[13px] font-semibold">${esc(d.title)}</span>${dcChip((decSt[d.status] || decSt.accepted)[2], (decSt[d.status] || decSt.accepted)[0], (decSt[d.status] || decSt.accepted)[1])}</div>
                <div class="text-[11px] mt-0.5" style="color:var(--muted);">${d.date ? fmtShort(d.date) : ''}${d.context ? ' · ' + esc(d.context) : ''}</div>
              </button>`).join('')}</div>` : dcEmpty('Решений не записано'))}
            ${dcSection('История изменений', '', (p.devHistory || []).length ? `<div class="space-y-1 max-h-[420px] overflow-y-auto">${p.devHistory.slice(0, 120).map(h => `<div class="text-[11.5px] flex gap-2"><span class="font-mono-num shrink-0" style="color:var(--faint);">${new Date(h.ts).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${new Date(h.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span><span>${esc(h.text)}</span></div>`).join('')}</div>` : dcEmpty('История пуста'))}
          </div>
        </div>`;
    }

    function dcReleases(p) {
      const st = { planned: ['var(--panel)', 'var(--muted)', 'Запланирован'], progress: ['var(--accent-soft)', 'var(--accent)', 'Готовится'], released: ['var(--success-soft)', 'var(--success)', 'Выпущен'] };
      return `
        <div class="space-y-5">
          ${dcSection('Контроль версий', `<button onclick="openNewProjectModal('${p.id}')" class="text-xs font-semibold cursor-pointer" style="color:var(--accent);">Изменить</button>`, p.repoUrl
            ? `<a href="${esc(p.repoUrl.startsWith('http') ? p.repoUrl : 'https://' + p.repoUrl)}" target="_blank" rel="noopener" class="text-[13px] font-mono-num" style="color:var(--blue);">${esc(p.repoUrl)}</a>`
            : dcEmpty('Ссылка на репозиторий не указана — добавь через «Изменить» (поле репозитория)'))}
          ${dcSection('Релизы', dcLink('+ Релиз', `openDcForm('${p.id}', 'devReleases')`), (p.devReleases || []).length ? `<div class="space-y-2">${p.devReleases.map(r => {
            const tasks = (r.taskIds || []).map(id => dcTask(p, id)).filter(Boolean);
            const done = tasks.filter(t => t.status === 'done').length;
            const s = st[r.status] || st.planned;
            return `<button onclick="openDcForm('${p.id}', 'devReleases', '${r.id}')" class="panel w-full p-3 text-left cursor-pointer space-y-1.5">
              <div class="flex items-center justify-between gap-2"><span class="font-mono-num text-[14px] font-bold">${esc(r.version)}</span>${dcChip(s[2], s[0], s[1])}</div>
              <div class="text-[11.5px]" style="color:var(--muted);">${r.date ? fmtLong(r.date) : 'дата не задана'}${tasks.length ? ` · задач готово ${done}/${tasks.length}` : ''}</div>
              ${tasks.length ? dcBar(Math.round(done / tasks.length * 100)) : ''}
              ${r.notes ? `<div class="text-[12px] whitespace-pre-wrap">${esc(r.notes)}</div>` : ''}
            </button>`;
          }).join('')}</div>` : dcEmpty('Релизов пока нет. Создай версию и отметь задачи, которые в неё входят.'))}
        </div>`;
    }

    function dcAiCard(p, l, compact = false) {
      const tests = l.tests || [];
      const ok = tests.filter(t => /^✓|^\+|pass|ok/i.test(t)).length, bad = tests.filter(t => /^✗|^x\b|fail|упал/i.test(t)).length;
      return `
        <div class="panel p-3 space-y-1.5" style="${l.needsDecision && !l.resolved ? 'border-color:var(--warning);' : ''}">
          <div class="flex items-start justify-between gap-2">
            <button onclick="openDcForm('${p.id}', 'aiLog', '${l.id}')" class="text-[13px] font-bold text-left cursor-pointer">${esc(l.title)}</button>
            ${dcChip(esc(l.agent || 'AI'), 'var(--violet-soft)', 'var(--violet)')}
          </div>
          <div class="text-[11px]" style="color:var(--muted);">${new Date(l.ts || l.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${(l.files || []).length ? ` · файлов: ${l.files.length}` : ''}${tests.length ? ` · тесты ✓${ok}${bad ? ' ✗' + bad : ''}` : ''}</div>
          ${l.summary ? `<div class="text-[12.5px] ${compact ? '' : 'whitespace-pre-wrap'}" style="${compact ? 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;' : ''}">${esc(l.summary)}</div>` : ''}
          ${!compact && (l.files || []).length ? `<details><summary class="text-[11.5px] cursor-pointer font-semibold">Изменённые файлы (${l.files.length})</summary><div class="mt-1 space-y-0.5">${l.files.map(f => `<div class="font-mono-num text-[11px]">${esc(f)}</div>`).join('')}</div></details>` : ''}
          ${!compact && tests.length ? `<details><summary class="text-[11.5px] cursor-pointer font-semibold">Тесты (${tests.length})</summary><div class="mt-1 space-y-0.5">${tests.map(t => `<div class="text-[11.5px]" style="color:${/^✗|fail|упал/i.test(t) ? 'var(--danger)' : 'var(--text)'};">${esc(t)}</div>`).join('')}</div></details>` : ''}
          ${!compact && (l.problems || []).length ? `<div class="text-[11.5px]"><span class="font-semibold" style="color:var(--warning);">Проблемы:</span> ${l.problems.map(esc).join(' · ')}</div>` : ''}
          ${(l.todo || []).length ? `<div class="text-[11.5px]"><span class="font-semibold">Осталось:</span> ${l.todo.map(esc).join(' · ')}</div>` : ''}
          ${l.needsDecision ? (l.resolved
            ? `<div class="text-[11.5px]" style="color:var(--success);">✓ Решение: ${esc(l.decisionAnswer || 'принято')}</div>`
            : `<div class="rounded-[8px] p-2 text-[12px] space-y-1.5" style="background:var(--warning-soft);"><div><b style="color:var(--warning);">Нужно твоё решение:</b> ${esc(l.decisionQuestion || '')}</div><button onclick="dcResolveDecision('${p.id}', '${l.id}')" class="btn-primary px-3 py-1 text-[11px]">Ответить</button></div>`) : ''}
        </div>`;
    }

    function dcAiLog(p) {
      const logs = p.aiLog || [];
      return `
        <div class="space-y-4">
          <div class="card p-4 space-y-2.5">
            <div class="text-sm font-bold">Как работать с AI-агентами</div>
            <ol class="list-decimal pl-5 space-y-1 text-[12.5px]" style="color:var(--muted);">
              <li>Перед сессией нажми <b style="color:var(--text);">«Контекст для AI»</b> вверху и вставь его агенту: он сразу узнает продукт, этап, решения и что делали прошлые сессии.</li>
              <li>Агент в конце выдаёт отчёт в формате AI-REPORT (формат входит в контекст).</li>
              <li>Вставь отчёт кнопкой <b style="color:var(--text);">«Вставить отчёт»</b>: файлы, тесты, проблемы и вопросы к тебе разложатся сами.</li>
            </ol>
            <div class="flex flex-wrap gap-2 pt-1">
              <button onclick="openDcPasteReport('${p.id}')" class="btn-primary px-3 py-1.5 text-xs">Вставить отчёт</button>
              <button onclick="openDcForm('${p.id}', 'aiLog')" class="btn-secondary px-3 py-1.5 text-xs">+ Запись вручную</button>
              <button onclick="copyTextSafe(dcContextBrief('${p.id}'))" class="btn-secondary px-3 py-1.5 text-xs">Контекст для AI</button>
              <button onclick="copyTextSafe(DC_AI_TEMPLATE)" class="btn-secondary px-3 py-1.5 text-xs">Формат отчёта</button>
            </div>
          </div>
          ${logs.length ? `<div class="space-y-2">${logs.map(l => dcAiCard(p, l)).join('')}</div>` : dcEmpty('Записей пока нет')}
        </div>`;
    }
