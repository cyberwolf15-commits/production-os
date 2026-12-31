    function openTransactionModal(defaultKind = 'income', editId = null, preset = {}) {
      const editing = editId ? data.transactions.find(x => x.id === editId) : null;
      const presetProject = editing ? (editing.projectId || '') : (preset.projectId || '');
      ui.editingTransactionId = editing ? editing.id : null;
      const kind = editing ? editing.kind : defaultKind;
      const cats = kind === 'income' ? INCOME_CATS : EXPENSE_CATS;
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${editing ? 'Изменить операцию' : (kind==='income'?'Записать доход':'Записать расход')}</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="saveTransactionForm(event)" class="space-y-2.5">
            <div class="grid grid-cols-2 gap-2">
              <select id="tr-kind" class="input-field px-3 py-2" onchange="updateTrCats(this.value)">
                <option value="income" ${kind==='income'?'selected':''}>Доход</option>
                <option value="expense" ${kind==='expense'?'selected':''}>Расход</option>
              </select>
              <select id="tr-cat" class="input-field px-3 py-2">
                ${cats.map(c => `<option ${editing && editing.category===c?'selected':''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <input id="tr-amt" type="number" step="any" required value="${editing ? editing.amount : ''}" placeholder="Сумма" class="input-field px-3 py-2 font-mono-num" />
              <select id="tr-cur" class="input-field px-2 py-2" onchange="applyFxToForm('tr-cur','tr-rate')">
                <option value="AMD" ${(!editing||editing.currency==='AMD')?'selected':''}>AMD</option>
                <option value="USD" ${editing && editing.currency==='USD'?'selected':''}>USD</option>
                <option value="EUR" ${editing && editing.currency==='EUR'?'selected':''}>EUR</option>
                <option value="RUB" ${editing && editing.currency==='RUB'?'selected':''}>RUB</option>
              </select>
              <input id="tr-rate" type="number" step="any" value="${editing ? editing.rate : 1}" placeholder="Курс" class="input-field px-2.5 py-2 font-mono-num" />
            </div>
            <div class="text-[11px] -mt-1 flex items-center gap-1.5" style="color:var(--muted);">Курс к драму: <span data-fx-label>${fxLabel()}</span>${fx.rates ? '' : ' · <button type="button" onclick="refreshFx(true)" class="underline cursor-pointer">обновить</button>'}</div>
            <select id="tr-project" class="input-field w-full px-3 py-2" onchange="trRenderPhaseSelect(this.value, '')">
              <option value="">Без проекта</option>
              ${data.projects.map(p => `<option value="${p.id}" ${presetProject===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}
            </select>
            <div id="tr-phase-wrap">${trPhaseSelectHtml(presetProject, editing ? (editing.phaseId || '') : (preset.phaseId || ''))}</div>
            <input id="tr-date" type="date" value="${editing ? editing.date : todayIso()}" class="input-field w-full px-3 py-2 font-mono-num" />
            <input id="tr-note" type="text" value="${editing ? esc(editing.note || '') : ''}" placeholder="Комментарий" class="input-field w-full px-3 py-2" />
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
        </div>
      `);
    }

    // v2: для проектов с центром разработки расход можно привязать к этапу roadmap
    function trPhaseSelectHtml(projectId, phaseId) {
      const p = data.projects.find(x => x.id === projectId);
      if (!p || !p.devCenter || !(p.stages || []).length) return '';
      return `<select id="tr-phase" class="input-field w-full px-3 py-2"><option value="">Этап: не указан</option>${p.stages.map((s, i) => `<option value="${s.id}" ${phaseId === s.id ? 'selected' : ''}>Этап ${i + 1}. ${esc(s.title)}</option>`).join('')}</select>`;
    }
    function trRenderPhaseSelect(projectId, phaseId) {
      const w = document.getElementById('tr-phase-wrap');
      if (w) w.innerHTML = trPhaseSelectHtml(projectId, phaseId);
    }

    function updateTrCats(kind) {
      const sel = document.getElementById('tr-cat');
      if (sel) sel.innerHTML = (kind === 'income' ? INCOME_CATS : EXPENSE_CATS).map(c => `<option>${c}</option>`).join('');
    }

    function saveTransactionForm(e) {
      e.preventDefault();
      const kind = document.getElementById('tr-kind').value;
      const amount = Number(document.getElementById('tr-amt').value) || 0;
      const currency = document.getElementById('tr-cur').value;
      const rate = Number(document.getElementById('tr-rate').value) || 1;
      const payload = {
        kind, category: document.getElementById('tr-cat').value,
        amount, currency, rate, amountAmd: Math.round(amount * rate),
        projectId: document.getElementById('tr-project').value || '',
        phaseId: (document.getElementById('tr-phase') || {}).value || '',
        date: document.getElementById('tr-date').value || todayIso(),
        note: document.getElementById('tr-note').value.trim()
      };
      if (ui.editingTransactionId) {
        const idx = data.transactions.findIndex(x => x.id === ui.editingTransactionId);
        if (idx >= 0) data.transactions[idx] = { ...data.transactions[idx], ...payload };
        ui.editingTransactionId = null;
        showToast('Операция обновлена');
      } else {
        data.transactions.unshift({ id: uid('tr'), ...payload });
        showToast('Операция записана');
      }
      closeModal(); saveData(); renderAll();
    }

    function deleteTransaction(id) {
      data.transactions = data.transactions.filter(x => x.id !== id);
      saveData(); renderAll(); showToast('Операция удалена');
    }

    function setFinanceView(v) { ui.financeView = v; renderAll(); }
    function setFinanceMonth(v) { ui.financeMonth = v; renderAll(); }
    function setFinanceProject(v) { ui.financeProjectId = v; renderAll(); }

    function monthKey(iso) { return (iso || '').slice(0, 7); }

    function getAvailableFinanceMonths() {
      const keys = new Set(data.transactions.map(t => monthKey(t.date)).filter(Boolean));
      return [...keys].sort().reverse();
    }

    function getFilteredTransactions() {
      return data.transactions.filter(t => {
        if (ui.financeMonth !== 'all' && monthKey(t.date) !== ui.financeMonth) return false;
        if (ui.financeProjectId && t.projectId !== ui.financeProjectId) return false;
        return true;
      });
    }

    function monthLabel(key) {
      if (!key) return '';
      const [y, m] = key.split('-').map(Number);
      return `${MONTHS_NOM[m-1]} ${y}`;
    }

    function openDebtModal(editId = null) {
      const d = editId ? data.debts.find(x => x.id === editId) : null;
      ui.editingDebtId = d ? d.id : null;
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${d ? 'Изменить запись' : 'Новый долг / счёт'}</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="saveDebtForm(event)" class="space-y-2.5">
            <select id="db-type" class="input-field w-full px-3 py-2">
              <option value="receivable" ${(!d || d.type==='receivable')?'selected':''}>Клиент должен мне</option>
              <option value="payable" ${d && d.type==='payable'?'selected':''}>Я должен</option>
            </select>
            <input id="db-who" type="text" required value="${d ? esc(d.who) : ''}" placeholder="Клиент / контрагент" class="input-field w-full px-3 py-2" />
            <div class="grid grid-cols-3 gap-2">
              <input id="db-amt" type="number" step="any" required value="${d ? d.amount : ''}" placeholder="Сумма" class="input-field px-3 py-2 font-mono-num" />
              <select id="db-cur" class="input-field px-2 py-2" onchange="applyFxToForm('db-cur','db-rate')">
                <option value="AMD" ${(!d||d.currency==='AMD')?'selected':''}>AMD</option>
                <option value="USD" ${d && d.currency==='USD'?'selected':''}>USD</option>
                <option value="EUR" ${d && d.currency==='EUR'?'selected':''}>EUR</option>
                <option value="RUB" ${d && d.currency==='RUB'?'selected':''}>RUB</option>
              </select>
              <input id="db-rate" type="number" step="any" value="${d ? d.rate : 1}" placeholder="Курс" class="input-field px-2.5 py-2 font-mono-num" />
            </div>
            <div class="text-[11px] -mt-1 flex items-center gap-1.5" style="color:var(--muted);">Курс к драму: <span data-fx-label>${fxLabel()}</span>${fx.rates ? '' : ' · <button type="button" onclick="refreshFx(true)" class="underline cursor-pointer">обновить</button>'}</div>
            <input id="db-due" type="date" value="${d ? (d.dueDate||'') : ''}" placeholder="Срок оплаты" class="input-field w-full px-3 py-2 font-mono-num" />
            <input id="db-note" type="text" value="${d ? esc(d.note||'') : ''}" placeholder="Комментарий" class="input-field w-full px-3 py-2" />
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
        </div>
      `);
    }

    function saveDebtForm(e) {
      e.preventDefault();
      const amount = Number(document.getElementById('db-amt').value) || 0;
      const currency = document.getElementById('db-cur').value;
      const rate = Number(document.getElementById('db-rate').value) || 1;
      const payload = {
        type: document.getElementById('db-type').value,
        who: document.getElementById('db-who').value.trim(),
        amount, currency, rate, amountAmd: Math.round(amount * rate),
        dueDate: document.getElementById('db-due').value || '',
        note: document.getElementById('db-note').value.trim()
      };
      if (ui.editingDebtId) {
        const idx = data.debts.findIndex(x => x.id === ui.editingDebtId);
        if (idx >= 0) data.debts[idx] = { ...data.debts[idx], ...payload };
        ui.editingDebtId = null;
        showToast('Запись обновлена');
      } else {
        data.debts.unshift({ id: uid('db'), paid: false, createdDate: todayIso(), ...payload });
        showToast('Запись добавлена');
      }
      closeModal(); saveData(); renderAll();
    }

    function toggleDebtPaid(id) {
      const d = data.debts.find(x => x.id === id);
      if (d) d.paid = !d.paid;
      saveData(); renderAll();
    }

    function deleteDebt(id) {
      data.debts = data.debts.filter(x => x.id !== id);
      saveData(); renderAll(); showToast('Запись удалена');
    }

    function renderFinanceChart() {
      const months = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push(`${d.getFullYear()}-${pad2(d.getMonth()+1)}`);
      }
      const txs = ui.financeProjectId ? data.transactions.filter(t => t.projectId === ui.financeProjectId) : data.transactions;
      const byMonth = months.map(key => {
        const inc = txs.filter(t => t.kind === 'income' && monthKey(t.date) === key).reduce((a,b) => a + (b.amountAmd||0), 0);
        const exp = txs.filter(t => t.kind === 'expense' && monthKey(t.date) === key).reduce((a,b) => a + (b.amountAmd||0), 0);
        return { key, inc, exp };
      });
      const maxVal = Math.max(1, ...byMonth.map(m => Math.max(m.inc, m.exp)));
      return `
        <div class="card p-4 space-y-4 text-xs">
          <h2 class="text-sm font-bold">Доходы / расходы — последние 6 месяцев</h2>
          <div class="grid grid-cols-6 gap-2 items-end" style="height:160px;">
            ${byMonth.map(m => `
              <div class="flex flex-col items-center justify-end h-full gap-1">
                <div class="flex items-end gap-0.5 h-full">
                  <div style="width:10px; height:${Math.max(2, Math.round(m.inc / maxVal * 130))}px; background:var(--success); border-radius:3px 3px 0 0;" title="Доход: ${fmtNum(m.inc)} ֏"></div>
                  <div style="width:10px; height:${Math.max(2, Math.round(m.exp / maxVal * 130))}px; background:var(--danger); border-radius:3px 3px 0 0;" title="Расход: ${fmtNum(m.exp)} ֏"></div>
                </div>
                <div class="font-mono-num text-[9px]" style="color:var(--muted);">${MONTHS_GEN[Number(m.key.slice(5,7))-1].slice(0,3)}</div>
              </div>
            `).join('')}
          </div>
          <div class="flex gap-4 text-[11px]" style="color:var(--muted);">
            <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:var(--success);"></span> Доход</span>
            <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:var(--danger);"></span> Расход</span>
          </div>
        </div>
      `;
    }

    function renderFinanceDebts() {
      const sorted = [...(data.debts || [])].sort((a,b) => (a.paid === b.paid ? 0 : a.paid ? 1 : -1) || (a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
      const unpaidReceivable = data.debts.filter(d => d.type==='receivable' && !d.paid).reduce((a,b)=>a+(b.amountAmd||0),0);
      const unpaidPayable = data.debts.filter(d => d.type==='payable' && !d.paid).reduce((a,b)=>a+(b.amountAmd||0),0);
      const t = todayIso();
      return `
        <div class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="card p-4"><div style="color:var(--muted);">Ожидается от клиентов</div><div class="font-mono-num text-lg font-bold mt-1" style="color:var(--success);">${fmtNum(unpaidReceivable)} ֏</div></div>
            <div class="card p-4"><div style="color:var(--muted);">Я должен</div><div class="font-mono-num text-lg font-bold mt-1" style="color:var(--danger);">${fmtNum(unpaidPayable)} ֏</div></div>
          </div>
          <div class="space-y-2">
            ${sorted.length === 0 ? `<div class="card p-6 text-xs text-center" style="color:var(--muted);">Долгов и счетов пока нет.</div>` : sorted.map(d => {
              const overdue = !d.paid && d.dueDate && d.dueDate < t;
              return `
                <div class="card p-3 text-xs flex items-center gap-2.5 ${d.paid?'opacity-60':''}">
                  <input type="checkbox" class="chk-green" ${d.paid?'checked':''} onchange="toggleDebtPaid('${d.id}')" />
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="font-bold truncate">${esc(d.who)}</span>
                      <span class="px-1.5 py-0.5 rounded font-semibold" style="background:${d.type==='receivable'?'var(--success-soft)':'var(--danger-soft)'}; color:${d.type==='receivable'?'var(--success)':'var(--danger)'};">${d.type==='receivable'?'мне должны':'я должен'}</span>
                      ${overdue ? `<span class="px-1.5 py-0.5 rounded font-semibold" style="background:var(--danger-soft); color:var(--danger);">Просрочено</span>` : ''}
                    </div>
                    <div style="color:var(--muted);">${d.dueDate ? 'до ' + fmtShort(d.dueDate) : 'без срока'} ${d.note ? '· ' + esc(d.note) : ''}</div>
                  </div>
                  <div class="text-right font-mono-num font-bold shrink-0">${fmtNum(d.amountAmd)} ֏</div>
                  <div class="flex gap-1 shrink-0">
                    <button onclick="openDebtModal('${d.id}')" class="btn-icon" title="Изменить">✎</button>
                    <button onclick="deleteDebt('${d.id}')" class="btn-icon btn-icon-danger">✕</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    function renderFinance() {
      const filtered = getFilteredTransactions();
      const inc = filtered.filter(x => x.kind === 'income').reduce((a,b) => a + (b.amountAmd || 0), 0);
      const exp = filtered.filter(x => x.kind === 'expense').reduce((a,b) => a + (b.amountAmd || 0), 0);
      const months = getAvailableFinanceMonths();
      const view = ui.financeView || 'ops';
      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 class="text-2xl font-extrabold">Финансы</h1>
            <div class="flex gap-2 flex-wrap">
              <button onclick="openTransactionModal('income')" class="btn-primary px-3.5 py-1.5 text-xs">+ Доход</button>
              <button onclick="openTransactionModal('expense')" class="btn-secondary px-3.5 py-1.5 text-xs">+ Расход</button>
              <button onclick="openDebtModal()" class="btn-secondary px-3.5 py-1.5 text-xs">+ Долг / счёт</button>
            </div>
          </div>

          <div class="flex gap-1.5 text-xs">
            ${[['ops','Операции'],['chart','График'],['debts','Долги']].map(([k,lbl]) => `
              <button onclick="setFinanceView('${k}')" class="btn-secondary px-3 py-1.5 ${view===k?'font-bold':''}" ${view===k?`style="border-color:var(--accent); color:var(--accent);"`:''}>${lbl}</button>
            `).join('')}
          </div>

          ${view !== 'debts' ? `
            <div class="flex flex-wrap gap-2 text-xs">
              <select onchange="setFinanceMonth(this.value)" class="input-field px-3 py-1.5">
                <option value="all" ${ui.financeMonth==='all'?'selected':''}>Все месяцы</option>
                ${months.map(m => `<option value="${m}" ${ui.financeMonth===m?'selected':''}>${monthLabel(m)}</option>`).join('')}
              </select>
              <select onchange="setFinanceProject(this.value)" class="input-field px-3 py-1.5">
                <option value="">Все проекты</option>
                ${data.projects.map(p => `<option value="${p.id}" ${ui.financeProjectId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          ${view !== 'debts' ? `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Доходы</div><div class="font-mono-num text-xl font-bold mt-1" style="color:var(--success);">${fmtNum(inc)} ֏</div></div>
              <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Расходы</div><div class="font-mono-num text-xl font-bold mt-1" style="color:var(--danger);">${fmtNum(exp)} ֏</div></div>
              <div class="card p-4"><div class="text-xs" style="color:var(--muted);">Чистая прибыль</div><div class="font-mono-num text-xl font-bold mt-1" style="color:var(--accent);">${fmtNum(inc - exp)} ֏</div></div>
            </div>
          ` : ''}

          ${view === 'chart' ? renderFinanceChart() : ''}
          ${view === 'debts' ? renderFinanceDebts() : ''}
          ${view === 'ops' ? `
            <div class="card p-4 space-y-2 text-xs">
              <h2 class="text-sm font-bold mb-2">История операций</h2>
              ${filtered.length === 0 ? `<div style="color:var(--muted);">Операций не найдено.</div>` : filtered.map(tr => {
                const proj = tr.projectId ? data.projects.find(p => p.id === tr.projectId) : null;
                return `
                <div class="panel p-3 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold truncate">${esc(tr.category)}</div>
                    <div class="truncate" style="color:var(--muted);">${fmtShort(tr.date)}${proj ? ' · ' + esc(proj.name) : ''}${tr.note ? ' · ' + esc(tr.note) : ''}</div>
                  </div>
                  <div class="text-right font-mono-num font-bold shrink-0" style="color:${tr.kind==='income'?'var(--success)':'var(--danger)'};">${tr.kind==='income'?'+':'-'}${tr.amount} ${tr.currency}</div>
                  <div class="flex gap-1 shrink-0">
                    <button onclick="openTransactionModal('${tr.kind}', '${tr.id}')" class="btn-icon" title="Изменить">✎</button>
                    <button onclick="deleteTransaction('${tr.id}')" class="btn-icon btn-icon-danger">✕</button>
                  </div>
                </div>
              `;}).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }
