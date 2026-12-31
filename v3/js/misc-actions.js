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

    // v2: мобильное меню — лист со всеми разделами, сгруппированными как в боковом меню
    function openMobileMoreModal() {
      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold">Все разделы</h3>
            <button onclick="closeModal()" class="btn-icon">${icon('x', 18)}</button>
          </div>
          <button onclick="closeModal(); openPalette()" class="input-field w-full px-3 py-2.5 flex items-center gap-2 text-sm" style="color:var(--muted);">${icon('search', 17)}<span>Поиск и команды…</span></button>
          ${NAV_GROUPS.map(g => `
            <div>
              <div class="nav-group-title">${g.title}</div>
              <div class="grid grid-cols-3 gap-2">
                ${g.items.map(it => `
                  <button onclick="setTab('${it.id}')" class="sheet-tile ${ui.tab === it.id ? 'active' : ''}">
                    ${icon(it.icon, 22)}<span>${it.name}</span>${navBadge(it)}
                  </button>`).join('')}
              </div>
            </div>`).join('')}
          <div class="grid grid-cols-2 gap-2 pt-1">
            <button onclick="setTab('settings')" class="btn-secondary py-2.5 flex items-center justify-center gap-2 text-sm">${icon('settings', 17)}Настройки</button>
            <button onclick="closeModal(); coachSpeak()" class="btn-secondary py-2.5 flex items-center justify-center gap-2 text-sm">${icon('mic', 17)}ИИ-Коуч</button>
          </div>
        </div>
      `);
    }

