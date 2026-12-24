    function openNewPromptModal() {
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Новый AI-промпт</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="savePromptForm(event)" class="space-y-2.5">
            <input id="ai-title" type="text" required placeholder="Название промпта" class="input-field w-full px-3 py-2 text-sm" />
            <select id="ai-tool" class="input-field w-full px-3 py-2"><option>VEO</option><option>ComfyUI</option><option>Runway</option><option>Wan</option><option>Midjourney</option><option>Kling</option></select>
            <textarea id="ai-prompt" rows="4" required placeholder="Текст промпта..." class="input-field w-full p-2.5"></textarea>
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
        </div>
      `);
    }

    function savePromptForm(e) {
      e.preventDefault();
      data.aiPrompts.unshift({
        id: uid('ai'), title: document.getElementById('ai-title').value.trim(),
        tool: document.getElementById('ai-tool').value, prompt: document.getElementById('ai-prompt').value.trim(), date: todayIso()
      });
      closeModal(); saveData(); renderAll(); showToast('Промпт сохранён');
    }

    function openMobileMoreModal() {
      const items = [
        ['analytics', '📊 Аналитика & KPI'],
        ['calendar', '📅 Календарь'],
        ['diary', '📓 Дневник'],
        ['clients', '👥 Client CRM'],
        ['finance', '💰 Финансы'],
        ['estimates', '📄 Сметы'],
        ['models', '📸 Модели'],
        ['archive', '💾 Медиа-архив'],
        ['ai', '✨ AI Workspace'],
        ['equipment', '🎥 Техника и Студия'],
        ['inbox', `📥 Инбокс (${(data.inbox||[]).length})`],
        ['settings', '⚙️ Настройки']
      ];
      openModal(`
        <div class="space-y-3">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">Все модули</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <div class="grid grid-cols-2 gap-2">
            ${items.map(([id, lbl]) => `<button onclick="setTab('${id}')" class="panel p-3 text-left text-xs font-semibold hover:border-[var(--accent)] cursor-pointer" style="${ui.tab===id?'border-color:var(--accent);color:var(--accent);':''}">${lbl}</button>`).join('')}
          </div>
        </div>
      `);
    }

