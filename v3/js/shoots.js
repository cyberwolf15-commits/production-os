    // ===== v2: Съёмки — планировщик, бронирование моделей, техника, лист съёмки =====
    const SHOOT_STATUSES = ['Планируется', 'Подтверждена', 'Отснята', 'Отменена'];
    const SHOOT_STATUS_STYLE = {
      'Планируется': ['var(--warning-soft)', 'var(--warning)'],
      'Подтверждена': ['var(--success-soft)', 'var(--success)'],
      'Отснята': ['var(--blue-soft)', 'var(--blue)'],
      'Отменена': ['var(--panel)', 'var(--muted)']
    };

    function getShoot(id) { return (data.shoots || []).find(s => s.id === id); }
    function shootPlace(s) { return (s && s.lat && s.lon) ? { name: s.location || DEFAULT_PLACE.name, lat: s.lat, lon: s.lon } : { ...DEFAULT_PLACE, name: (s && s.location) || DEFAULT_PLACE.name }; }
    function statusChip(st) {
      const [bg, fg] = SHOOT_STATUS_STYLE[st] || SHOOT_STATUS_STYLE['Планируется'];
      return `<span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-[6px] whitespace-nowrap" style="background:${bg}; color:${fg};">${esc(st || 'Планируется')}</span>`;
    }
    function openShoot(id) { ui.tab = 'shoots'; ui.shootId = id; closeModal(); renderAll(); window.scrollTo(0, 0); }

    // Модель занята в другой съёмке в этот день?
    function modelBusyOn(modelId, date, exceptShootId) {
      return (data.shoots || []).find(s => s.id !== exceptShootId && s.date === date && s.status !== 'Отменена' && (s.models || []).some(b => b.modelId === modelId));
    }
    function modelUpcomingBookings(modelId) {
      const t = todayIso();
      return (data.shoots || []).filter(s => s.date >= t && s.status !== 'Отменена' && (s.models || []).some(b => b.modelId === modelId)).sort((a, b) => a.date.localeCompare(b.date));
    }
    function unpaidModelFees() {
      let sum = 0, n = 0;
      (data.shoots || []).forEach(s => { if (s.status === 'Отменена') return; (s.models || []).forEach(b => { if (!b.paid) { sum += Number(b.fee) || 0; n++; } }); });
      return { sum, n };
    }

    // ---------- Создание / редактирование ----------
    function openShootModal(editId = null, preset = {}) {
      const s = editId ? getShoot(editId) : null;
      ui.pendingShootModelId = (!editId && preset.modelId) || null;
      if (ui.pendingShootModelId && !preset.title) { const pm = data.models.find(x => x.id === preset.modelId); if (pm) preset.title = `Съёмка с ${pm.name}`; }
      const v = (k, d = '') => esc(s ? (s[k] ?? d) : (preset[k] ?? d));
      openModal(`
        <form onsubmit="saveShootForm(event, '${editId || ''}')" class="space-y-2.5 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${s ? 'Изменить съёмку' : 'Новая съёмка'}</h3><button type="button" onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <input id="sh-title" type="text" required value="${v('title')}" placeholder="Название (напр. Рил Nor Avan — интерьер)" class="input-field w-full px-3 py-2 text-sm" />
          <div class="grid grid-cols-3 gap-2">
            <label class="space-y-1"><span style="color:var(--muted);">Дата</span><input id="sh-date" type="date" required value="${v('date', todayIso())}" class="input-field w-full px-2.5 py-2 font-mono-num" /></label>
            <label class="space-y-1"><span style="color:var(--muted);">Сбор</span><input id="sh-call" type="time" value="${v('callTime', '10:00')}" class="input-field w-full px-2.5 py-2 font-mono-num" /></label>
            <label class="space-y-1"><span style="color:var(--muted);">Конец</span><input id="sh-end" type="time" value="${v('endTime', '14:00')}" class="input-field w-full px-2.5 py-2 font-mono-num" /></label>
          </div>
          <div class="space-y-1">
            <span style="color:var(--muted);">Локация</span>
            <div class="flex gap-2">
              <input id="sh-loc" type="text" value="${v('location')}" placeholder="Адрес или место" class="input-field flex-1 px-3 py-2" />
              <button type="button" onclick="findShootPlace()" class="btn-secondary px-3 py-2 flex items-center gap-1">${icon('search', 15)}Найти</button>
            </div>
            <input id="sh-lat" type="hidden" value="${v('lat')}" /><input id="sh-lon" type="hidden" value="${v('lon')}" />
            <div id="sh-geo" class="text-[11px]" style="color:var(--muted);">${(s && s.lat) ? `Координаты: ${Number(s.lat).toFixed(3)}, ${Number(s.lon).toFixed(3)}` : 'Нажми «Найти», чтобы точнее показать погоду и закат. Без этого — по Еревану.'}</div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <select id="sh-project" class="input-field px-2.5 py-2">
              <option value="">Без проекта</option>
              ${data.projects.filter(p => !isDevProject(p)).map(p => `<option value="${p.id}" ${(s ? s.projectId : preset.projectId) === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
            <select id="sh-status" class="input-field px-2.5 py-2">${SHOOT_STATUSES.map(x => `<option ${(s ? s.status : 'Планируется') === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
          </div>
          <textarea id="sh-notes" rows="3" placeholder="Сценарий / шот-лист / заметки" class="input-field w-full px-3 py-2">${v('notes')}</textarea>
          <div class="flex gap-2 pt-1">
            <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2.5">Отмена</button>
            <button type="submit" class="btn-primary flex-1 py-2.5">${s ? 'Сохранить' : 'Создать съёмку'}</button>
          </div>
        </form>
      `);
    }

    async function findShootPlace() {
      const q = document.getElementById('sh-loc').value.trim();
      const box = document.getElementById('sh-geo');
      if (!q) { box.textContent = 'Введи место, например «Каскад, Ереван» или «Гарни»'; return; }
      box.textContent = 'Ищу…';
      try {
        const list = await geocodePlace(q);
        if (!list.length) { box.textContent = 'Не нашлось. Попробуй короче: город или известное место.'; return; }
        box.innerHTML = list.map((r, i) => `<button type="button" data-i="${i}" class="block w-full text-left px-2 py-1.5 rounded-[8px] hover:bg-[var(--panel)] cursor-pointer" style="color:var(--text);">${esc(r.name)}</button>`).join('');
        box.querySelectorAll('button').forEach(b => b.onclick = () => {
          const r = list[Number(b.dataset.i)];
          document.getElementById('sh-lat').value = r.lat; document.getElementById('sh-lon').value = r.lon;
          if (!document.getElementById('sh-loc').value.includes(',')) document.getElementById('sh-loc').value = r.name;
          box.textContent = `Выбрано: ${r.name} (${r.lat.toFixed(3)}, ${r.lon.toFixed(3)})`;
        });
      } catch (e) { box.textContent = 'Нет связи с сервисом поиска. Погода будет по Еревану.'; }
    }

    function saveShootForm(e, editId) {
      e.preventDefault();
      const lat = parseFloat(document.getElementById('sh-lat').value), lon = parseFloat(document.getElementById('sh-lon').value);
      const payload = {
        title: document.getElementById('sh-title').value.trim(),
        date: document.getElementById('sh-date').value || todayIso(),
        callTime: document.getElementById('sh-call').value || '',
        endTime: document.getElementById('sh-end').value || '',
        location: document.getElementById('sh-loc').value.trim(),
        lat: isFinite(lat) ? lat : null, lon: isFinite(lon) ? lon : null,
        projectId: document.getElementById('sh-project').value || '',
        status: document.getElementById('sh-status').value,
        notes: document.getElementById('sh-notes').value.trim()
      };
      if (!payload.title) return;
      let s;
      if (editId) { s = getShoot(editId); Object.assign(s, payload); showToast('Съёмка обновлена'); }
      else {
        s = { id: uid('sh'), models: [], equipment: [], crew: [], createdDate: todayIso(), ...payload };
        const pm = ui.pendingShootModelId && data.models.find(x => x.id === ui.pendingShootModelId);
        if (pm) s.models.push({ modelId: pm.id, fee: Number(pm.price) || 0, paid: false, txId: '' });
        ui.pendingShootModelId = null;
        data.shoots.unshift(s); showToast('Съёмка создана');
        if (cloud.gcalToken && typeof pushEventToGoogleCalendar === 'function') pushEventToGoogleCalendar({ title: `Съёмка: ${s.title}`, date: s.date, time: s.callTime || '10:00' });
      }
      saveData(); openShoot(s.id);
    }

    function deleteShoot(id) {
      const s = getShoot(id); if (!s) return;
      if (!confirm(`Удалить съёмку «${s.title}»? Оплаты моделям в Финансах останутся.`)) return;
      data.shoots = data.shoots.filter(x => x.id !== id);
      ui.shootId = null; saveData(); renderAll(); showToast('Съёмка удалена');
    }

    function setShootField(id, key, value) {
      const s = getShoot(id); if (!s) return;
      s[key] = value; saveData(); renderAll();
    }

    // ---------- Модели в съёмке ----------
    function openPickModelModal(shootId) {
      const s = getShoot(shootId); if (!s) return;
      const booked = new Set((s.models || []).map(b => b.modelId));
      const list = [...(data.models || [])].sort((a, b) => (b.price || 0) - (a.price || 0));
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Модели на ${fmtShort(s.date)}</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          ${list.length === 0 ? `<div class="panel p-4 text-center" style="color:var(--muted);">Каталог пуст. Добавь моделей в разделе «Модели».</div>` : `
          <input type="text" placeholder="Поиск по имени…" oninput="document.querySelectorAll('[data-pick-name]').forEach(el => el.style.display = el.dataset.pickName.toLowerCase().includes(this.value.toLowerCase()) ? '' : 'none')" class="input-field w-full px-3 py-2" />
          <div class="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[55vh] overflow-y-auto">
            ${list.map(m => {
              const busy = modelBusyOn(m.id, s.date, s.id);
              const on = booked.has(m.id);
              return `<button data-pick-name="${esc(m.name)}" onclick="toggleShootModel('${s.id}', '${m.id}')" class="relative rounded-[12px] overflow-hidden text-left cursor-pointer" style="border:2px solid ${on ? 'var(--accent)' : 'var(--border)'}; background:var(--panel);">
                <div class="aspect-[3/4] w-full" style="background:var(--panel);">${m.photoUrl ? `<img src="${esc(assetUrl(m.photoUrl))}" class="w-full h-full object-cover" loading="lazy" onerror="this.style.display='none'" />` : ''}</div>
                <div class="p-1.5"><div class="font-bold truncate">${esc(m.name)}</div><div class="font-mono-num text-[10.5px]" style="color:var(--accent);">${fmtNum(m.price)} ֏</div>
                ${busy ? `<div class="text-[10px] font-semibold truncate" style="color:var(--danger);">занята: ${esc(busy.title)}</div>` : ''}</div>
                ${on ? `<span class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center" style="background:var(--accent); color:var(--accent-ink);">${icon('check', 14)}</span>` : ''}
              </button>`;
            }).join('')}
          </div>`}
          <button onclick="closeModal(); renderAll();" class="btn-primary w-full py-2.5">Готово</button>
        </div>
      `);
    }

    function toggleShootModel(shootId, modelId) {
      const s = getShoot(shootId); if (!s) return;
      s.models = s.models || [];
      const i = s.models.findIndex(b => b.modelId === modelId);
      if (i >= 0) {
        if (s.models[i].paid) { showToast('Оплата уже проведена — сначала сними отметку «Оплачено»'); return; }
        s.models.splice(i, 1);
      } else {
        const m = data.models.find(x => x.id === modelId);
        const busy = modelBusyOn(modelId, s.date, s.id);
        if (busy) {
          askConfirm(`${m ? m.name : 'Модель'} уже в съёмке «${busy.title}» в этот день. Всё равно добавить?`, 'Добавить').then(ok => {
            if (!ok) { openPickModelModal(shootId); return; }
            s.models.push({ modelId, fee: m ? Number(m.price) || 0 : 0, paid: false, txId: '' });
            saveData(); openPickModelModal(shootId);
          });
          return;
        }
        s.models.push({ modelId, fee: m ? Number(m.price) || 0 : 0, paid: false, txId: '' });
      }
      saveData();
      openPickModelModal(shootId);
    }

    function setShootModelFee(shootId, modelId, val) {
      const s = getShoot(shootId); const b = s && (s.models || []).find(x => x.modelId === modelId);
      if (!b) return;
      b.fee = Number(val) || 0;
      if (b.paid && b.txId) {
        const tx = data.transactions.find(t => t.id === b.txId);
        if (tx) { tx.amount = b.fee; tx.amountAmd = b.fee; }
      }
      saveData(); renderAll();
    }

    // Оплата модели = расход в Финансах (и обратно)
    function toggleShootModelPaid(shootId, modelId) {
      const s = getShoot(shootId); const b = s && (s.models || []).find(x => x.modelId === modelId);
      if (!b) return;
      const m = data.models.find(x => x.id === modelId);
      if (!b.paid) {
        const tx = { id: uid('tr'), kind: 'expense', category: 'Модели', amount: Number(b.fee) || 0, currency: 'AMD', rate: 1, amountAmd: Number(b.fee) || 0,
          projectId: s.projectId || '', date: todayIso(), note: `${m ? m.name : 'Модель'} — съёмка «${s.title}»`, shootId: s.id };
        data.transactions.unshift(tx);
        b.paid = true; b.txId = tx.id; b.paidDate = todayIso();
        showToast(`Расход ${fmtNum(tx.amountAmd)} ֏ записан в Финансы`);
      } else {
        data.transactions = data.transactions.filter(t => t.id !== b.txId);
        b.paid = false; b.txId = ''; b.paidDate = '';
        showToast('Оплата отменена, расход удалён');
      }
      saveData(); renderAll();
    }

    // Из каталога моделей: добавить в съёмку
    function openBookModelModal(modelId) {
      const m = data.models.find(x => x.id === modelId); if (!m) return;
      const t = todayIso();
      const upcoming = (data.shoots || []).filter(s => s.date >= t && s.status !== 'Отменена').sort((a, b) => a.date.localeCompare(b.date));
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${esc(m.name)} → в съёмку</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <div class="space-y-1.5">
            ${upcoming.length === 0 ? `<div class="panel p-4 text-center" style="color:var(--muted);">Нет предстоящих съёмок</div>` : upcoming.map(s => {
              const on = (s.models || []).some(b => b.modelId === m.id);
              const busy = !on && modelBusyOn(m.id, s.date, s.id);
              return `<button onclick="${on ? `openShoot('${s.id}')` : `bookModelInto('${s.id}', '${m.id}')`}" class="panel w-full p-3 flex items-center gap-3 text-left cursor-pointer">
                <span class="font-mono-num font-bold w-12 shrink-0">${fmtShort(s.date)}</span>
                <span class="flex-1 min-w-0"><span class="block font-semibold truncate">${esc(s.title)}</span>${busy ? `<span class="block text-[10.5px]" style="color:var(--danger);">в этот день уже в «${esc(busy.title)}»</span>` : ''}</span>
                ${on ? `<span class="font-semibold" style="color:var(--success);">уже в съёмке</span>` : icon('plus', 16)}
              </button>`;
            }).join('')}
          </div>
          <button onclick="openShootModal(null, { modelId: '${m.id}' })" class="btn-secondary w-full py-2.5 flex items-center justify-center gap-1.5">${icon('plus', 15)}Новая съёмка с этой моделью</button>
        </div>
      `);
    }

    async function bookModelInto(shootId, modelId) {
      const s = getShoot(shootId); const m = data.models.find(x => x.id === modelId);
      if (!s || !m) return;
      const busy = modelBusyOn(modelId, s.date, s.id);
      if (busy && !(await askConfirm(`${m.name} уже в съёмке «${busy.title}» в этот день. Всё равно добавить?`, 'Добавить'))) return;
      s.models = s.models || [];
      s.models.push({ modelId, fee: Number(m.price) || 0, paid: false, txId: '' });
      saveData(); closeModal(); renderAll(); showToast(`${m.name} добавлена в «${s.title}»`);
    }

    // ---------- Техника ----------
    function openPickEquipModal(shootId) {
      const s = getShoot(shootId); if (!s) return;
      const sel = new Set((s.equipment || []).map(x => x.equipId));
      const all = data.equipment || [];
      const cats = [...new Set(all.map(e => e.cat || e.category || 'Прочее'))];
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Техника на съёмку</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          ${all.length === 0 ? `<div class="panel p-4 text-center" style="color:var(--muted);">Список техники пуст. Добавь её в «Технике и студии».</div>` : `
          <div class="space-y-3 max-h-[55vh] overflow-y-auto">
            ${cats.map(c => `<div><div class="nav-group-title">${esc(c)}</div><div class="space-y-1">
              ${all.filter(e => (e.cat || e.category || 'Прочее') === c).map(e => `
                <label class="panel p-2.5 flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" class="chk" ${sel.has(e.id) ? 'checked' : ''} onchange="toggleShootEquip('${s.id}', '${e.id}', this.checked)" />
                  <span class="flex-1 font-semibold">${esc(e.name)}</span>
                  ${e.status && e.status !== 'Готово' ? `<span class="text-[10.5px]" style="color:var(--warning);">${esc(e.status)}</span>` : ''}
                </label>`).join('')}
            </div></div>`).join('')}
          </div>`}
          <button onclick="closeModal(); renderAll();" class="btn-primary w-full py-2.5">Готово</button>
        </div>
      `);
    }

    function toggleShootEquip(shootId, equipId, on) {
      const s = getShoot(shootId); if (!s) return;
      s.equipment = s.equipment || [];
      const i = s.equipment.findIndex(x => x.equipId === equipId);
      if (on && i < 0) s.equipment.push({ equipId, packed: false });
      if (!on && i >= 0) s.equipment.splice(i, 1);
      saveData();
    }

    function toggleShootPacked(shootId, equipId) {
      const s = getShoot(shootId); const it = s && (s.equipment || []).find(x => x.equipId === equipId);
      if (!it) return;
      it.packed = !it.packed; saveData(); renderAll();
    }

    // ---------- Команда ----------
    function addShootCrew(e, shootId) {
      e.preventDefault();
      const s = getShoot(shootId); if (!s) return;
      const name = document.getElementById('crew-name').value.trim();
      if (!name) return;
      s.crew = s.crew || [];
      s.crew.push({ id: uid('cr'), name, role: document.getElementById('crew-role').value.trim(), phone: document.getElementById('crew-phone').value.trim() });
      saveData(); renderAll();
    }
    function removeShootCrew(shootId, crewId) {
      const s = getShoot(shootId); if (!s) return;
      s.crew = (s.crew || []).filter(c => c.id !== crewId); saveData(); renderAll();
    }

    // ---------- Лист съёмки ----------
    function buildCallSheetText(s) {
      const proj = data.projects.find(p => p.id === s.projectId);
      const sun = shootSun(s);
      const lines = [];
      lines.push(`🎬 ЛИСТ СЪЁМКИ — ${s.title}`);
      lines.push(`📅 ${fmtLong(s.date)}${s.callTime ? ', сбор ' + s.callTime : ''}${s.endTime ? ' – ' + s.endTime : ''}`);
      if (s.location) lines.push(`📍 ${s.location}`);
      if (s.lat && s.lon) lines.push(`🗺 https://maps.google.com/?q=${s.lat},${s.lon}`);
      if (proj) lines.push(`📁 Проект: ${proj.name}${proj.client ? ' (' + proj.client + ')' : ''}`);
      lines.push(`🌅 Восход ${sun.sunrise} · Закат ${sun.sunset} · Золотой час ${sun.goldenEvening}`);
      const ms = (s.models || []).map(b => data.models.find(m => m.id === b.modelId)).filter(Boolean);
      if (ms.length) { lines.push(''); lines.push('👤 Модели:'); ms.forEach(m => lines.push(`• ${m.name}${m.contact ? ' — ' + m.contact : ''}`)); }
      if ((s.crew || []).length) { lines.push(''); lines.push('🎥 Команда:'); s.crew.forEach(c => lines.push(`• ${c.name}${c.role ? ' — ' + c.role : ''}${c.phone ? ' · ' + c.phone : ''}`)); }
      const eq = (s.equipment || []).map(x => data.equipment.find(e => e.id === x.equipId)).filter(Boolean);
      if (eq.length) { lines.push(''); lines.push('🎒 Техника:'); eq.forEach(e => lines.push(`• ${e.name}`)); }
      if (s.notes) { lines.push(''); lines.push('📝 ' + s.notes); }
      return lines.join('\n');
    }

    function openCallSheet(id) {
      const s = getShoot(id); if (!s) return;
      const text = buildCallSheetText(s);
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Лист съёмки</h3><button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button></div>
          <pre id="printArea" class="panel p-4 whitespace-pre-wrap text-[13px] leading-relaxed" style="font-family:inherit;">${esc(text)}</pre>
          <div class="grid grid-cols-2 gap-2">
            <button onclick="copyTextSafe(buildCallSheetText(getShoot('${s.id}')))" class="btn-primary py-2.5">Скопировать для Telegram</button>
            <button onclick="window.print()" class="btn-secondary py-2.5">Печать / PDF</button>
          </div>
        </div>
      `);
    }

    // Восход/закат/золотой час: из прогноза Open-Meteo, если он есть, иначе по формуле
    function shootSun(s) {
      const place = shootPlace(s);
      const sun = sunTimes(s.date, place.lat, place.lon);
      const w = wxCache[`${place.lat.toFixed(3)},${place.lon.toFixed(3)},${s.date}`];
      const d = w && w.data && w.data.daily;
      if (d && d.sunrise && d.sunset) {
        const sr = (d.sunrise[0] || '').slice(11, 16), ss = (d.sunset[0] || '').slice(11, 16);
        const f = (x) => `${pad2(Math.floor(((x % 1440) + 1440) % 1440 / 60))}:${pad2(((x % 60) + 60) % 60)}`;
        if (sr) { const [h, m] = sr.split(':').map(Number); sun.sunrise = sr; sun.goldenMorning = `${sr}–${f(h * 60 + m + 60)}`; }
        if (ss) { const [h, m] = ss.split(':').map(Number); sun.sunset = ss; sun.goldenEvening = `${f(h * 60 + m - 60)}–${ss}`; sun.blueEvening = `${ss}–${f(h * 60 + m + 24)}`; }
      }
      return sun;
    }

    // ---------- Погода ----------
    function weatherBlock(s, compact = false) {
      const place = shootPlace(s);
      const sun = shootSun(s);
      const key = `${place.lat.toFixed(3)},${place.lon.toFixed(3)},${s.date}`;
      const w = wxCache[key];
      if (!w) fetchWeather(place.lat, place.lon, s.date).then(() => { if (ui.tab === 'shoots') renderAll(); });

      let fc = '';
      if (w && w.data && w.data.daily && w.data.daily.time && w.data.daily.time.length) {
        const d = w.data.daily;
        const code = d.weather_code[0];
        if (compact) return `<span class="text-[11px] whitespace-nowrap" style="color:var(--muted);">${wmoIcon(code)} ${Math.round(d.temperature_2m_max[0])}° · ${d.precipitation_probability_max[0] ?? 0}%</span>`;
        const h = w.data.hourly || {};
        const from = Number((s.callTime || '09:00').slice(0, 2)), to = Math.max(from, Number((s.endTime || '18:00').slice(0, 2)));
        const hours = (h.time || []).map((tm, i) => ({ hr: Number(tm.slice(11, 13)), t: h.temperature_2m[i], c: h.weather_code[i], p: h.precipitation_probability[i] })).filter(x => x.hr >= from && x.hr <= to);
        fc = `
          <div class="flex items-center gap-3">
            <div class="text-[34px] leading-none">${wmoIcon(code)}</div>
            <div class="flex-1">
              <div class="text-sm font-bold">${wmoText(code)}</div>
              <div class="text-[11.5px]" style="color:var(--muted);">${Math.round(d.temperature_2m_min[0])}…${Math.round(d.temperature_2m_max[0])}° · осадки ${d.precipitation_probability_max[0] ?? 0}% · ветер до ${Math.round(d.wind_speed_10m_max[0])} км/ч</div>
            </div>
          </div>
          ${hours.length ? `<div class="flex gap-1.5 overflow-x-auto pb-1">${hours.map(x => `
            <div class="panel px-2 py-1.5 text-center shrink-0 min-w-[50px]"><div class="font-mono-num text-[10.5px]" style="color:var(--muted);">${pad2(x.hr)}:00</div><div>${wmoIcon(x.c)}</div><div class="font-mono-num text-[11px] font-bold">${Math.round(x.t)}°</div>${x.p ? `<div class="text-[10px]" style="color:var(--blue);">${x.p}%</div>` : ''}</div>`).join('')}</div>` : ''}`;
      } else if (compact) {
        return '';
      } else {
        const msg = !w || w.loading ? 'Загружаю прогноз…' : w.error === 'far' ? 'Прогноз появится за 16 дней до съёмки' : w.error === 'past' ? 'Съёмка уже прошла' : 'Нет связи с сервисом погоды';
        fc = `<div class="text-xs" style="color:var(--muted);">${msg}</div>`;
      }
      return `
        <div class="space-y-3">
          ${fc}
          <div class="grid grid-cols-2 gap-2 text-[11.5px]">
            <div class="panel p-2.5"><div style="color:var(--muted);">Восход · закат</div><div class="font-mono-num font-bold mt-0.5">${sun.sunrise} · ${sun.sunset}</div></div>
            <div class="panel p-2.5" style="border-color:rgba(234,179,8,.35);"><div style="color:var(--warning);">Золотой час (вечер)</div><div class="font-mono-num font-bold mt-0.5">${sun.goldenEvening}</div></div>
            <div class="panel p-2.5"><div style="color:var(--muted);">Золотой час (утро)</div><div class="font-mono-num font-bold mt-0.5">${sun.goldenMorning}</div></div>
            <div class="panel p-2.5" style="border-color:rgba(56,189,248,.3);"><div style="color:var(--blue);">Синий час</div><div class="font-mono-num font-bold mt-0.5">${sun.blueEvening}</div></div>
          </div>
          <div class="text-[10.5px]" style="color:var(--faint);">${esc(place.name)}${s.lat ? '' : ' (по умолчанию)'} · Open-Meteo</div>
        </div>`;
    }

    // ---------- Отрисовка ----------
    function renderShoots() {
      if (ui.shootId) {
        const s = getShoot(ui.shootId);
        if (s) return renderShootDetail(s);
        ui.shootId = null;
      }
      const t = todayIso();
      const all = data.shoots || [];
      const upcoming = all.filter(s => s.date >= t).sort((a, b) => (a.date + (a.callTime || '')).localeCompare(b.date + (b.callTime || '')));
      const past = all.filter(s => s.date < t).sort((a, b) => b.date.localeCompare(a.date));
      const owe = unpaidModelFees();

      const card = (s) => {
        const proj = data.projects.find(p => p.id === s.projectId);
        const ms = (s.models || []).map(b => data.models.find(m => m.id === b.modelId)).filter(Boolean);
        const eq = s.equipment || [];
        const packed = eq.filter(x => x.packed).length;
        const dd = diffDays(t, s.date);
        return `
          <button onclick="openShoot('${s.id}')" class="card w-full p-3.5 flex items-center gap-3.5 text-left cursor-pointer kpi" style="${s.status === 'Отменена' ? 'opacity:.55;' : ''}">
            <span class="w-14 shrink-0 text-center rounded-[12px] py-2" style="background:${dd === 0 ? 'var(--accent-soft)' : 'var(--panel)'};">
              <span class="block font-mono-num text-[19px] font-bold leading-none" style="${dd === 0 ? 'color:var(--accent);' : ''}">${Number(s.date.slice(8, 10))}</span>
              <span class="block text-[10px] uppercase font-semibold mt-1" style="color:var(--muted);">${MONTHS_GEN[Number(s.date.slice(5, 7)) - 1].slice(0, 3)}</span>
            </span>
            <span class="flex-1 min-w-0 space-y-1">
              <span class="flex items-center gap-2"><span class="text-[13.5px] font-bold truncate">${esc(s.title)}</span>${statusChip(s.status)}</span>
              <span class="block text-[11.5px] truncate" style="color:var(--muted);">${s.callTime ? esc(s.callTime) + (s.endTime ? '–' + esc(s.endTime) : '') + ' · ' : ''}${esc(s.location || 'Локация не указана')}${proj ? ' · ' + esc(proj.name) : ''}</span>
              <span class="flex items-center gap-3 text-[11px]" style="color:var(--muted);">
                ${ms.length ? `<span class="flex items-center -space-x-2">${ms.slice(0, 4).map(m => m.photoUrl ? `<img src="${esc(assetUrl(m.photoUrl))}" class="w-6 h-6 rounded-full object-cover" style="border:2px solid var(--card);" loading="lazy" />` : `<span class="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-bold" style="background:var(--panel); border:2px solid var(--card);">${esc(m.name[0])}</span>`).join('')}</span><span>${ms.length} мод.</span>` : ''}
                ${eq.length ? `<span class="flex items-center gap-1">${icon('box', 13)}${packed}/${eq.length}</span>` : ''}
                ${s.date >= t ? weatherBlock(s, true) : ''}
              </span>
            </span>
            ${icon('chevron', 16)}
          </button>`;
      };

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 class="text-2xl font-extrabold">Съёмки</h1>
              <div class="text-xs mt-0.5" style="color:var(--muted);">Модели, техника, погода и лист съёмки в одном месте</div>
            </div>
            <button onclick="openShootModal()" class="btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5">${icon('plus', 15)}Съёмка</button>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <div class="card p-4"><div class="text-xs mb-1.5" style="color:var(--muted);">Предстоящие</div><div class="font-mono-num text-[22px] font-bold">${upcoming.filter(s => s.status !== 'Отменена').length}</div></div>
            <div class="card p-4"><div class="text-xs mb-1.5" style="color:var(--muted);">Должен моделям</div><div class="font-mono-num text-[22px] font-bold" style="color:${owe.sum ? 'var(--warning)' : 'var(--text)'};">${fmtNum(owe.sum)} ֏</div><div class="text-[11px] mt-0.5" style="color:var(--muted);">${owe.n ? owe.n + ' неоплач.' : 'всё оплачено'}</div></div>
            <div class="card p-4 col-span-2 lg:col-span-1"><div class="text-xs mb-1.5" style="color:var(--muted);">Курс ЦБ сегодня</div><div class="font-mono-num text-[13px] font-bold leading-relaxed">$ ${fmtNum(fxRate('USD'))} · € ${fmtNum(fxRate('EUR'))} · ₽ ${fxRate('RUB')}</div><div class="text-[11px] mt-0.5" style="color:var(--muted);" data-fx-label>${fxLabel()}</div></div>
          </div>

          <section class="space-y-2">
            <div class="nav-group-title">Предстоящие</div>
            ${upcoming.length === 0 ? `<button onclick="openShootModal()" class="card w-full p-6 text-center text-xs cursor-pointer" style="color:var(--muted);">Нет запланированных съёмок. Нажми, чтобы создать первую.</button>` : upcoming.map(card).join('')}
          </section>

          ${past.length ? `<section class="space-y-2">
            <button onclick="ui.shootsShowPast=!ui.shootsShowPast; renderAll();" class="nav-group-title flex items-center gap-1 cursor-pointer">Прошедшие (${past.length}) ${ui.shootsShowPast ? '▴' : '▾'}</button>
            ${ui.shootsShowPast ? past.slice(0, 30).map(card).join('') : ''}
          </section>` : ''}
        </div>`;
    }

    function renderShootDetail(s) {
      const proj = data.projects.find(p => p.id === s.projectId);
      const bookings = (s.models || []).map(b => ({ b, m: data.models.find(x => x.id === b.modelId) })).filter(x => x.m);
      const feeSum = bookings.reduce((a, x) => a + (Number(x.b.fee) || 0), 0);
      const paidSum = bookings.filter(x => x.b.paid).reduce((a, x) => a + (Number(x.b.fee) || 0), 0);
      const eq = (s.equipment || []).map(x => ({ x, e: data.equipment.find(e => e.id === x.equipId) })).filter(y => y.e);
      const packed = eq.filter(y => y.x.packed).length;
      const mapUrl = s.lat && s.lon ? `https://maps.google.com/?q=${s.lat},${s.lon}` : (s.location ? `https://maps.google.com/?q=${encodeURIComponent(s.location)}` : '');

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <button onclick="ui.shootId=null; renderAll();" class="text-xs font-semibold flex items-center gap-1 mb-1.5 cursor-pointer" style="color:var(--muted);"><span style="display:inline-block; transform:rotate(180deg);">${icon('chevron', 14)}</span>Все съёмки</button>
              <h1 class="text-2xl font-extrabold leading-tight">${esc(s.title)}</h1>
              <div class="text-xs mt-1 flex flex-wrap items-center gap-2" style="color:var(--muted);">
                <span>${fmtLong(s.date)}${s.callTime ? ' · ' + esc(s.callTime) : ''}${s.endTime ? '–' + esc(s.endTime) : ''}</span>
                ${proj ? `<button onclick="ui.tab='projects'; ui.selectedProjectId='${proj.id}'; renderAll();" class="underline cursor-pointer">${esc(proj.name)}</button>` : ''}
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <select onchange="setShootField('${s.id}', 'status', this.value)" class="input-field px-2.5 py-1.5 text-xs font-semibold">${SHOOT_STATUSES.map(x => `<option ${s.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
              <button onclick="openCallSheet('${s.id}')" class="btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5">${icon('file', 15)}Лист съёмки</button>
              <button onclick="openShootModal('${s.id}')" class="btn-secondary px-3 py-1.5 text-xs">Изменить</button>
              <button onclick="deleteShoot('${s.id}')" class="btn-icon btn-icon-danger" title="Удалить">${icon('x', 16)}</button>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-7 space-y-5">
              <section class="card p-4 sm:p-5 space-y-3">
                <div class="flex items-center justify-between">
                  <h2 class="text-sm font-bold">Модели <span class="font-normal" style="color:var(--muted);">· ${bookings.length}</span></h2>
                  <button onclick="openPickModelModal('${s.id}')" class="text-xs font-semibold flex items-center gap-1 cursor-pointer" style="color:var(--accent);">${icon('plus', 14)}Выбрать из каталога</button>
                </div>
                ${bookings.length === 0 ? `<button onclick="openPickModelModal('${s.id}')" class="panel w-full p-4 text-center text-xs cursor-pointer" style="color:var(--muted);">Модели ещё не выбраны</button>` : `
                <div class="space-y-2">${bookings.map(({ b, m }) => `
                  <div class="panel p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
                    ${m.photoUrl ? `<img src="${esc(assetUrl(m.photoUrl))}" class="w-11 h-11 rounded-[10px] object-cover shrink-0" loading="lazy" />` : `<span class="w-11 h-11 rounded-[10px] shrink-0 flex items-center justify-center font-bold" style="background:var(--card);">${esc(m.name[0])}</span>`}
                    <div class="flex-1 min-w-[120px]">
                      <div class="text-[13px] font-bold truncate">${esc(m.name)}</div>
                      <div class="text-[11px] truncate" style="color:var(--muted);">${esc(m.contact || 'контакт не указан')}</div>
                    </div>
                    <div class="flex items-center gap-2 w-full sm:w-auto">
                    <input type="number" value="${Number(b.fee) || 0}" onchange="setShootModelFee('${s.id}', '${m.id}', this.value)" class="input-field flex-1 sm:flex-none sm:w-[92px] min-w-0 px-2 py-1.5 text-right font-mono-num text-xs" title="Гонорар, ֏" />
                    <button onclick="toggleShootModelPaid('${s.id}', '${m.id}')" class="px-2.5 py-1.5 rounded-[8px] text-[11px] font-bold cursor-pointer whitespace-nowrap" style="background:${b.paid ? 'var(--success-soft)' : 'var(--warning-soft)'}; color:${b.paid ? 'var(--success)' : 'var(--warning)'};">${b.paid ? '✓ Оплачено' : 'Не оплачено'}</button>
                    </div>
                  </div>`).join('')}
                </div>
                <div class="flex justify-between text-xs pt-1" style="color:var(--muted);"><span>Гонорары: <b class="font-mono-num" style="color:var(--text);">${fmtNum(feeSum)} ֏</b></span><span>Оплачено: <b class="font-mono-num" style="color:var(--success);">${fmtNum(paidSum)} ֏</b></span></div>
                <div class="text-[10.5px]" style="color:var(--faint);">Отметка «Оплачено» сама записывает расход «Модели» в Финансы${proj ? ' по проекту «' + esc(proj.name) + '»' : ''}.</div>`}
              </section>

              <section class="card p-4 sm:p-5 space-y-3">
                <div class="flex items-center justify-between">
                  <h2 class="text-sm font-bold">Техника <span class="font-normal" style="color:var(--muted);">· собрано ${packed}/${eq.length}</span></h2>
                  <button onclick="openPickEquipModal('${s.id}')" class="text-xs font-semibold flex items-center gap-1 cursor-pointer" style="color:var(--accent);">${icon('plus', 14)}Выбрать</button>
                </div>
                ${eq.length ? `<div class="h-1.5 rounded-full overflow-hidden" style="background:var(--panel);"><div class="h-full rounded-full" style="width:${Math.round(packed / eq.length * 100)}%; background:var(--success);"></div></div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${eq.map(({ x, e }) => `
                  <label class="panel p-2.5 flex items-center gap-2.5 cursor-pointer text-xs">
                    <input type="checkbox" class="chk-green" ${x.packed ? 'checked' : ''} onchange="toggleShootPacked('${s.id}', '${e.id}')" />
                    <span class="flex-1 font-semibold ${x.packed ? 'line-through opacity-60' : ''}">${esc(e.name)}</span>
                  </label>`).join('')}</div>` : `<button onclick="openPickEquipModal('${s.id}')" class="panel w-full p-4 text-center text-xs cursor-pointer" style="color:var(--muted);">Отметь технику — получишь чек-лист сборов</button>`}
              </section>

              <section class="card p-4 sm:p-5 space-y-3">
                <h2 class="text-sm font-bold">Команда</h2>
                ${(s.crew || []).length ? `<div class="space-y-1.5">${s.crew.map(c => `
                  <div class="panel p-2.5 flex items-center gap-3 text-xs">
                    <span class="flex-1 min-w-0"><span class="font-bold">${esc(c.name)}</span>${c.role ? ` <span style="color:var(--muted);">· ${esc(c.role)}</span>` : ''}</span>
                    ${c.phone ? `<a href="tel:${esc(c.phone)}" class="font-mono-num" style="color:var(--accent);">${esc(c.phone)}</a>` : ''}
                    <button onclick="removeShootCrew('${s.id}', '${c.id}')" class="btn-icon btn-icon-danger" style="width:28px;height:28px;">${icon('x', 14)}</button>
                  </div>`).join('')}</div>` : ''}
                <form onsubmit="addShootCrew(event, '${s.id}')" class="grid grid-cols-2 sm:grid-cols-[1.2fr_1fr_1fr_auto] gap-1.5">
                  <input id="crew-name" type="text" placeholder="Имя" class="input-field min-w-0 px-2.5 py-1.5 text-xs" />
                  <input id="crew-role" type="text" placeholder="Роль (свет, звук…)" class="input-field min-w-0 px-2.5 py-1.5 text-xs" />
                  <input id="crew-phone" type="tel" placeholder="Телефон" class="input-field min-w-0 px-2.5 py-1.5 text-xs" />
                  <button type="submit" class="btn-secondary px-3 py-1.5 text-xs flex items-center justify-center gap-1">${icon('plus', 14)}<span class="sm:hidden">Добавить</span></button>
                </form>
              </section>
            </div>

            <div class="lg:col-span-5 space-y-5">
              <section class="card p-4 sm:p-5 space-y-3">
                <div class="flex items-center justify-between">
                  <h2 class="text-sm font-bold">Погода и свет</h2>
                  ${mapUrl ? `<a href="${mapUrl}" target="_blank" rel="noopener" class="text-xs font-semibold flex items-center gap-1" style="color:var(--accent);">Карта${icon('chevron', 14)}</a>` : ''}
                </div>
                ${s.location ? `<div class="text-xs font-semibold">${esc(s.location)}</div>` : ''}
                ${weatherBlock(s)}
              </section>

              <section class="card p-4 sm:p-5 space-y-2">
                <h2 class="text-sm font-bold">Сценарий и шот-лист</h2>
                <textarea rows="7" onchange="setShootField('${s.id}', 'notes', this.value)" placeholder="Сцены, кадры, реквизит, референсы…" class="input-field w-full px-3 py-2 text-[13px] leading-relaxed">${esc(s.notes || '')}</textarea>
              </section>
            </div>
          </div>
        </div>`;
    }

