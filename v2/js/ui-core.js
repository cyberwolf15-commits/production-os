    function showToast(msg) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.remove('show'), 2500);
    }

    function openModal(html) {
      document.getElementById('modalContent').innerHTML = html;
      const b = document.getElementById('modalBackdrop');
      b.classList.remove('hidden'); b.classList.add('flex');
    }

    function closeModal() {
      const b = document.getElementById('modalBackdrop');
      b.classList.add('hidden'); b.classList.remove('flex');
    }

    function toggleTheme() {
      ui.theme = ui.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('pos_theme', ui.theme);
      renderNav();
    }

    function setTab(id) {
      ui.tab = id;
      ui.selectedProjectId = null;
      ui.shootId = null;
      ui.callId = null;
      closeModal();
      renderAll();
      window.scrollTo(0, 0);
    }

    function copyTextSafe(text) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); showToast('Скопировано в буфер'); } catch (e) {}
      document.body.removeChild(ta);
    }

    function buildCoachQueue() {
      const activeProjs = (data.projects || []).filter(p => !isProjectDone(p));
      const undone = (data.tasks || []).filter(t => !t.done);
      const lines = [`Привет! Сегодня ${fmtLong(todayIso())}.`];
      if (undone.length > 0) lines.push(`У тебя ${undone.length} активных задач. Главная задача: ${undone[0].title}.`);
      else lines.push('Все задачи на сегодня выполнены. Отличная работа!');
      lines.push(`В работе сейчас ${activeProjs.length} проектов. Запусти таймер на 5 или 50 минут и сфокусируйся на первом шаге.`);
      return lines;
    }

    function coachSpeak() {
      if (!('speechSynthesis' in window)) { showToast('Голосовой синтез не поддерживается'); return; }
      if (ui.coachSpeaking) { coachStop(); return; }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(buildCoachQueue().join(' '));
      u.lang = 'ru-RU'; u.rate = 1.03;
      u.onstart = () => { ui.coachSpeaking = true; showToast('🎙 ИИ-Коуч говорит…'); };
      u.onend = () => { ui.coachSpeaking = false; };
      u.onerror = () => { ui.coachSpeaking = false; };
      window.speechSynthesis.speak(u);
    }

    function coachStop() {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      ui.coachSpeaking = false;
      showToast('ИИ-Коуч остановлен');
    }

    function exportICS() {
      const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ProductionOS//RU'];
      (data.events || []).forEach(ev => {
        const d = (ev.date || todayIso()).replace(/-/g, '');
        const t = ev.time && ev.time.includes(':') ? ev.time.replace(':', '') + '00' : '100000';
        lines.push('BEGIN:VEVENT', `UID:${ev.id}@pos`, `SUMMARY:${ev.title}`, `DTSTART:${d}T${t}`, 'END:VEVENT');
      });
      lines.push('END:VCALENDAR');
      const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `production-os-${todayIso()}.ics`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
      showToast('Календарь экспортирован (.ics)');
    }

    function importICS(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = (ev) => {
        const blocks = String(ev.target.result || '').split('BEGIN:VEVENT').slice(1);
        let added = 0;
        blocks.forEach(b => {
          const sum = (b.match(/SUMMARY:(.*)/) || [])[1];
          const dt = (b.match(/DTSTART[^:]*:(\d{4})(\d{2})(\d{2})/) || []);
          if (sum && dt.length >= 4) {
            data.events.push({ id: uid('ev'), title: sum.trim(), type: 'Импорт .ics', date: `${dt[1]}-${dt[2]}-${dt[3]}`, time: '10:00' });
            added++;
          }
        });
        saveData(); renderAll(); showToast(`Импортировано событий: ${added}`);
      };
      r.readAsText(file);
    }

    function parseFlexibleJson(rawText) {
      let clean = String(rawText || '').replace(/^\uFEFF/, '').trim();
      const fenceMatch = clean.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenceMatch && fenceMatch[1]) clean = fenceMatch[1].trim();
      const firstBrace = clean.indexOf('{');
      const lastBrace = clean.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) clean = clean.slice(firstBrace, lastBrace + 1);
      return JSON.parse(clean);
    }

    function exportJsonBackup() {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `production-os-backup-${todayIso()}.json`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
      showToast('JSON бэкап скачан');
    }

    function importJsonFile(e) {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => {
        try { data = normalizeData(parseFlexibleJson(ev.target.result)); saveData(); renderAll(); showToast('База загружена и синхронизирована'); }
        catch (err) { showToast('Ошибка JSON: проверьте формат файла'); }
      };
      r.readAsText(f);
    }

    function openPasteJsonModal() {
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Вставить JSON текстом</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <p style="color:var(--muted);">Вставьте скопированный JSON-код базы данных — система синхронизирует данные с Firebase.</p>
          <textarea id="pasteJsonArea" rows="10" placeholder='{ "tasks": [...], "projects": [...] }' class="input-field w-full p-3 font-mono-num text-[11px]"></textarea>
          <div class="flex gap-2">
            <button onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
            <button onclick="applyPastedJson()" class="btn-primary flex-1 py-2">Загрузить в базу</button>
          </div>
        </div>
      `);
    }

    function applyPastedJson() {
      try {
        data = normalizeData(parseFlexibleJson(document.getElementById('pasteJsonArea')?.value || ''));
        closeModal(); saveData(); renderAll(); showToast('База загружена и синхронизирована с облаком');
      } catch (err) { showToast('Неверный формат JSON'); }
    }

