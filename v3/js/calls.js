    // ===== v2: Звонки — база записей разговоров с расшифровкой и резюме =====
    // Записи приходят из Telegram-бота: краткая карточка лежит в data.calls,
    // полная расшифровка — в отдельном документе production_os/<id> (подгружается по запросу).

    const callTranscripts = {}; // id -> { loading, text, speakers, error }

    function getCall(id) { return (data.calls || []).find(c => c.id === id); }
    function fmtCallDur(sec) {
      sec = Number(sec) || 0;
      if (!sec) return '';
      const m = Math.floor(sec / 60), s = sec % 60;
      return m ? `${m} мин${s >= 30 && m < 10 ? ' ' + s + ' с' : ''}` : `${s} с`;
    }
    function openCall(id) { ui.tab = 'calls'; ui.callId = id; closeModal(); renderAll(); window.scrollTo(0, 0); loadCallTranscript(id); }

    async function loadCallTranscript(id, silent = false) {
      if (callTranscripts[id] && (callTranscripts[id].text || callTranscripts[id].loading)) return callTranscripts[id];
      callTranscripts[id] = { loading: true };
      try {
        const snap = await fbDb.collection('production_os').doc(id).get();
        const d = snap.exists ? snap.data() : null;
        callTranscripts[id] = d ? { text: d.transcript || '', speakers: Array.isArray(d.speakers) ? d.speakers : [], status: d.status } : { error: 'Расшифровка не найдена' };
      } catch (e) {
        callTranscripts[id] = { error: 'Не удалось загрузить расшифровку' };
      }
      if (!silent && ui.tab === 'calls') renderAll();
      return callTranscripts[id];
    }

    async function searchInTranscripts() {
      const list = data.calls || [];
      showToast(`Загружаю расшифровки (${list.length})…`);
      await Promise.all(list.map(c => loadCallTranscript(c.id, true)));
      ui.callsDeep = true; renderAll();
    }

    function setCallField(id, key, value) {
      const c = getCall(id); if (!c) return;
      c[key] = value; saveData(); renderAll();
    }

    function callTaskToInbox(id, idx) {
      const c = getCall(id); if (!c || !c.tasks || !c.tasks[idx]) return;
      data.inbox.unshift({ id: uid('in'), text: `${c.tasks[idx]} (звонок: ${c.title})` });
      c.tasksSent = c.tasksSent || [];
      if (!c.tasksSent.includes(idx)) c.tasksSent.push(idx);
      saveData(); renderAll(); showToast('Задача в Инбоксе');
    }

    function allCallTasksToInbox(id) {
      const c = getCall(id); if (!c || !c.tasks) return;
      c.tasksSent = c.tasksSent || [];
      c.tasks.forEach((t, i) => { if (!c.tasksSent.includes(i)) { data.inbox.unshift({ id: uid('in'), text: `${t} (звонок: ${c.title})` }); c.tasksSent.push(i); } });
      saveData(); renderAll(); showToast('Все задачи в Инбоксе');
    }

    async function deleteCall(id) {
      const c = getCall(id); if (!c) return;
      data.calls = data.calls.filter(x => x.id !== id);
      ui.callId = null; saveData(); renderAll();
      // расшифровку удаляем из облака только когда истечёт время на «Отменить»
      setTimeout(async () => {
        if ((data.calls || []).some(x => x.id === id)) return;
        try { await fbDb.collection('production_os').doc(id).delete(); } catch (e) {}
      }, 15000);
    }

    function callMatches(c, q) {
      if (!q) return true;
      const n = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
      const nq = n(q);
      const client = data.clients.find(x => x.id === c.clientId);
      const hay = [c.title, c.who, c.summary, ...(c.agreements || []), ...(c.tasks || []), ...(c.money || []), ...(c.dates || []), client && (client.company || client.contact)].map(n).join(' ');
      if (hay.includes(nq)) return true;
      const tr = callTranscripts[c.id];
      return !!(ui.callsDeep && tr && tr.text && n(tr.text).includes(nq));
    }

    function renderCalls() {
      if (ui.callId) {
        const c = getCall(ui.callId);
        if (c) return renderCallDetail(c);
        ui.callId = null;
      }
      const q = ui.callsQuery || '';
      const list = [...(data.calls || [])].sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
      const shown = list.filter(c => callMatches(c, q) && (!ui.callsClient || c.clientId === ui.callsClient));
      const totalMin = Math.round(list.reduce((a, c) => a + (Number(c.durationSec) || 0), 0) / 60);
      const openTasks = list.reduce((a, c) => a + Math.max(0, (c.tasks || []).length - (c.tasksSent || []).length), 0);

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 class="text-2xl font-extrabold">Звонки</h1>
              <div class="text-xs mt-0.5" style="color:var(--muted);">Записи разговоров с расшифровкой и резюме. Перешли запись звонка своему Telegram-боту.</div>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-3">
            <div class="card p-4"><div class="text-xs mb-1.5" style="color:var(--muted);">Звонков в базе</div><div class="font-mono-num text-[22px] font-bold">${list.length}</div></div>
            <div class="card p-4"><div class="text-xs mb-1.5" style="color:var(--muted);">Минут записано</div><div class="font-mono-num text-[22px] font-bold">${totalMin}</div></div>
            <div class="card p-4"><div class="text-xs mb-1.5" style="color:var(--muted);">Задач из звонков</div><div class="font-mono-num text-[22px] font-bold" style="color:${openTasks ? 'var(--warning)' : 'var(--text)'};">${openTasks}</div></div>
          </div>

          ${list.length ? `
          <div class="card p-3 sm:p-4 space-y-2">
            <div class="flex flex-col sm:flex-row gap-2">
              <input id="callsSearch" type="text" value="${esc(q)}" oninput="ui.callsQuery=this.value; renderAll();" placeholder="Поиск: тема, человек, сумма, договорённость…" class="input-field flex-1 px-3 py-2 text-sm" />
              <select onchange="ui.callsClient=this.value; renderAll();" class="input-field px-2.5 py-2 text-sm sm:w-56">
                <option value="">Все клиенты</option>
                ${data.clients.map(c => `<option value="${c.id}" ${ui.callsClient === c.id ? 'selected' : ''}>${esc(c.company || c.contact || 'Клиент')}</option>`).join('')}
              </select>
            </div>
            ${q.length >= 2 && !ui.callsDeep ? `<button onclick="searchInTranscripts()" class="text-xs font-semibold cursor-pointer" style="color:var(--accent);">Искать ещё и внутри полных расшифровок →</button>` : ''}
            ${ui.callsDeep ? `<div class="text-[11px]" style="color:var(--muted);">Поиск идёт и по полным расшифровкам</div>` : ''}
          </div>` : ''}

          ${list.length === 0 ? `
            <div class="card p-5 sm:p-6 space-y-3 text-sm">
              <div class="font-bold">Как начать базу звонков</div>
              <ol class="list-decimal pl-5 space-y-1.5 text-[13px]" style="color:var(--muted);">
                <li>На телефоне Xiaomi: <b style="color:var(--text);">Телефон → ⚙ Настройки → Запись вызовов → Записывать автоматически</b>.</li>
                <li>Предупреди собеседника, что разговор записывается.</li>
                <li>После звонка: запись в «Диктофоне» (или папка MIUI/sound_recorder/call_rec) → <b style="color:var(--text);">Поделиться → Telegram → твой бот</b>. В подписи можно указать, с кем разговор.</li>
                <li>Через 1–3 минуты бот пришлёт резюме, а звонок появится здесь с полной расшифровкой.</li>
              </ol>
            </div>` : shown.length === 0 ? `<div class="card p-6 text-center text-xs" style="color:var(--muted);">Ничего не найдено</div>` : `
            <div class="space-y-2">
              ${shown.map(c => {
                const client = data.clients.find(x => x.id === c.clientId);
                const open = Math.max(0, (c.tasks || []).length - (c.tasksSent || []).length);
                return `
                  <button onclick="openCall('${c.id}')" class="card kpi w-full p-3.5 flex items-start gap-3 text-left cursor-pointer">
                    <span class="w-10 h-10 rounded-[11px] shrink-0 flex items-center justify-center" style="background:var(--accent-soft); color:var(--accent);">${icon('phone', 18)}</span>
                    <span class="flex-1 min-w-0 space-y-1">
                      <span class="flex items-center gap-2"><span class="text-[13.5px] font-bold truncate">${esc(c.title || 'Звонок')}</span>${client ? `<span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-[6px] whitespace-nowrap" style="background:var(--blue-soft); color:var(--blue);">${esc(client.company || client.contact)}</span>` : ''}</span>
                      <span class="block text-[11.5px]" style="color:var(--muted);">${c.date ? fmtShort(c.date) : ''}${c.time ? ', ' + esc(c.time) : ''}${c.durationSec ? ' · ' + fmtCallDur(c.durationSec) : ''}${c.who ? ' · ' + esc(c.who) : ''}</span>
                      <span class="block text-[12.5px] leading-snug" style="display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${esc(c.summary || '')}</span>
                      ${open ? `<span class="inline-block text-[10.5px] font-semibold" style="color:var(--warning);">${open} задач(и) не в работе</span>` : ''}
                    </span>
                    ${icon('chevron', 16)}
                  </button>`;
              }).join('')}
            </div>`}
        </div>`;
    }

    function renderCallDetail(c) {
      const tr = callTranscripts[c.id];
      if (!tr) loadCallTranscript(c.id);
      const sent = c.tasksSent || [];
      const block = (title, items, color, withInbox) => items && items.length ? `
        <section class="card p-4 sm:p-5 space-y-2">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold">${title}</h2>
            ${withInbox && items.some((_, i) => !sent.includes(i)) ? `<button onclick="allCallTasksToInbox('${c.id}')" class="text-xs font-semibold cursor-pointer" style="color:var(--accent);">Все в Инбокс</button>` : ''}
          </div>
          <div class="space-y-1.5">${items.map((x, i) => `
            <div class="panel p-2.5 flex items-start gap-2.5 text-[13px]">
              <span class="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style="background:${color};"></span>
              <span class="flex-1">${esc(x)}</span>
              ${withInbox ? (sent.includes(i) ? `<span class="text-[11px] font-semibold shrink-0" style="color:var(--success);">✓ в Инбоксе</span>` : `<button onclick="callTaskToInbox('${c.id}', ${i})" class="text-[11px] font-semibold shrink-0 cursor-pointer" style="color:var(--accent);">→ Инбокс</button>`) : ''}
            </div>`).join('')}</div>
        </section>` : '';

      const colors = ['var(--accent)', 'var(--blue)', 'var(--violet)', 'var(--success)'];
      const transcriptHtml = !tr || tr.loading
        ? `<div class="text-xs" style="color:var(--muted);">Загружаю расшифровку…</div>`
        : tr.error ? `<div class="text-xs" style="color:var(--danger);">${esc(tr.error)}</div>`
        : (tr.speakers && tr.speakers.length > 1)
          ? `<div class="space-y-2.5">${tr.speakers.map(t => `
              <div class="text-[13px] leading-relaxed"><span class="font-bold text-[11.5px] mr-1.5" style="color:${colors[(Number(t.s) - 1) % colors.length]};">Собеседник ${t.s}${t.t !== undefined ? ` <span class="font-mono-num font-normal opacity-70">${pad2(Math.floor((Number(t.t) || 0) / 60))}:${pad2((Number(t.t) || 0) % 60)}</span>` : ''}</span>${esc(t.text)}</div>`).join('')}</div>`
          : `<div class="text-[13px] leading-relaxed whitespace-pre-wrap">${esc(tr.text || '')}</div>`;

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <button onclick="ui.callId=null; renderAll();" class="text-xs font-semibold flex items-center gap-1 mb-1.5 cursor-pointer" style="color:var(--muted);"><span style="display:inline-block; transform:rotate(180deg);">${icon('chevron', 14)}</span>Все звонки</button>
              <h1 class="text-2xl font-extrabold leading-tight">${esc(c.title || 'Звонок')}</h1>
              <div class="text-xs mt-1" style="color:var(--muted);">${c.date ? fmtLong(c.date) : ''}${c.time ? ', ' + esc(c.time) : ''}${c.durationSec ? ' · ' + fmtCallDur(c.durationSec) : ''}${c.who ? ' · ' + esc(c.who) : ''}</div>
            </div>
            <button onclick="deleteCall('${c.id}')" class="btn-icon btn-icon-danger" title="Удалить">${icon('x', 16)}</button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-5 space-y-5">
              <section class="card p-4 sm:p-5 space-y-3">
                <h2 class="text-sm font-bold">Резюме</h2>
                <p class="text-[13.5px] leading-relaxed">${esc(c.summary || '—')}</p>
                <div class="grid grid-cols-2 gap-2 pt-1">
                  <select onchange="setCallField('${c.id}', 'clientId', this.value)" class="input-field px-2.5 py-2 text-xs">
                    <option value="">Клиент не указан</option>
                    ${data.clients.map(x => `<option value="${x.id}" ${c.clientId === x.id ? 'selected' : ''}>${esc(x.company || x.contact || 'Клиент')}</option>`).join('')}
                  </select>
                  <select onchange="setCallField('${c.id}', 'projectId', this.value)" class="input-field px-2.5 py-2 text-xs">
                    <option value="">Проект не указан</option>
                    ${data.projects.map(x => `<option value="${x.id}" ${c.projectId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
                  </select>
                </div>
              </section>
              ${block('Задачи после звонка', c.tasks, 'var(--warning)', true)}
              ${block('Договорились', c.agreements, 'var(--success)', false)}
              ${block('Деньги', c.money, 'var(--accent)', false)}
              ${block('Сроки', c.dates, 'var(--blue)', false)}
            </div>
            <section class="lg:col-span-7 card p-4 sm:p-5 space-y-3">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold">Расшифровка</h2>
                ${tr && tr.text ? `<button onclick="copyTextSafe(callTranscripts['${c.id}'].text)" class="text-xs font-semibold cursor-pointer" style="color:var(--accent);">Скопировать</button>` : ''}
              </div>
              ${transcriptHtml}
            </section>
          </div>
        </div>`;
    }

    // Открыть звонок по ссылке из бота: …/v2/#call=call_xxx
    function openCallFromHash() {
      const m = location.hash.match(/call=([A-Za-z0-9_-]+)/);
      if (!m) return;
      const tryOpen = (n) => {
        if (getCall(m[1])) { openCall(m[1]); history.replaceState(null, '', location.pathname); }
        else if (n > 0) setTimeout(() => tryOpen(n - 1), 700);
      };
      tryOpen(15);
    }
    window.addEventListener('hashchange', openCallFromHash);
    setTimeout(openCallFromHash, 1200);
