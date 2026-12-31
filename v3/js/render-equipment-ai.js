    function renderAiWorkspace() {
      return `
        <div class="space-y-5">
          <div class="flex items-center justify-between">
            <h1 class="text-2xl font-extrabold">AI Workspace</h1>
            <button onclick="openNewPromptModal()" class="btn-primary px-3.5 py-1.5 text-xs">+ Промпт</button>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            ${data.aiPrompts.length === 0 ? `<div class="card p-6 text-xs" style="color:var(--muted);">Промптов пока нет.</div>` : data.aiPrompts.map((a, idx) => `
              <div class="card p-4 space-y-2 text-xs">
                <div class="flex justify-between items-center"><span class="font-bold text-sm">${esc(a.title)}</span><span class="font-mono-num px-2 py-0.5 rounded" style="background:var(--violet-soft); color:var(--violet);">${esc(a.tool)}</span></div>
                <div class="panel p-2.5 font-mono-num text-[11px] leading-relaxed">${esc(a.prompt)}</div>
                <div class="flex justify-end"><button onclick="copyTextSafe(data.aiPrompts[${idx}].prompt)" class="btn-secondary px-2.5 py-1">Копировать</button></div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    function renderEquipment() {
      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 class="text-2xl font-extrabold">Техника и Студия</h1>
            <div class="flex gap-1 p-1 rounded-[9px] panel">
              <button onclick="ui.equipTab='gear'; renderAll();" class="px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer" style="${ui.equipTab==='gear'?'background:var(--accent);color:var(--accent-ink);':'color:var(--muted);'}">Оборудование (${data.equipment.length})</button>
              <button onclick="ui.equipTab='studio'; renderAll();" class="px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer" style="${ui.equipTab==='studio'?'background:var(--accent);color:var(--accent-ink);':'color:var(--muted);'}">Студия (${data.studioRooms.length})</button>
            </div>
          </div>
          ${ui.equipTab === 'gear' ? `
            <div class="space-y-4">
              ${EQUIP_CATS.map(cat => {
                const items = data.equipment.filter(e => (e.cat || e.category) === cat);
                if (!items.length) return '';
                return `
                  <div class="card p-4">
                    <h2 class="text-sm font-bold mb-3" style="color:var(--accent);">${cat} (${items.length})</h2>
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      ${items.map(eq => `
                        <div class="panel p-2.5 flex items-center justify-between gap-2 text-xs">
                          <label class="flex items-center gap-2 cursor-pointer min-w-0">
                            <input type="checkbox" class="chk" ${eq.packed?'checked':''} onchange="data.equipment.find(x=>x.id==='${eq.id}').packed=this.checked; saveData();" />
                            <span class="font-semibold truncate">${esc(eq.name)}</span>
                          </label>
                          <select onchange="data.equipment.find(x=>x.id==='${eq.id}').status=this.value; saveData();" class="input-field px-1.5 py-1 text-[10px]">
                            ${EQUIP_STATUSES.map(st => `<option ${eq.status===st?'selected':''}>${st}</option>`).join('')}
                          </select>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              ${data.studioRooms.map(rm => `
                <div class="card p-4 flex items-center justify-between gap-2 text-xs">
                  <div class="font-bold text-sm">${esc(rm.name)}</div>
                  <select onchange="data.studioRooms.find(x=>x.id==='${rm.id}').status=this.value; saveData();" class="input-field px-2 py-1 text-xs">
                    ${['Свободно','В работе','Забронировано','Готово'].map(st => `<option ${rm.status===st?'selected':''}>${st}</option>`).join('')}
                  </select>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      `;
    }

