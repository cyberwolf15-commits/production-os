    function renderEstimates() {
      const totCost = ui.estDraft.items.reduce((a, b) => a + (Number(b.cost) || 0), 0);
      const totPrice = ui.estDraft.items.reduce((a, b) => a + (Number(b.price) || 0), 0);
      const margin = totPrice - totCost;
      const pct = totPrice > 0 ? Math.round((margin / totPrice) * 100) : 0;

      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2 no-print">
            <h1 class="text-2xl font-extrabold">Сметы</h1>
            <div class="flex flex-wrap gap-1.5">
              ${Object.keys(ESTIMATE_TEMPLATES).map(t => `<button onclick="ui.estDraft.title='Смета — ${t}'; ui.estDraft.items=JSON.parse(JSON.stringify(ESTIMATE_TEMPLATES['${t}'])); renderAll();" class="btn-secondary px-2.5 py-1.5 text-xs">${t}</button>`).join('')}
            </div>
          </div>
          <div id="printArea" class="card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <input type="text" value="${esc(ui.estDraft.title)}" onchange="ui.estDraft.title=this.value" class="input-field px-3 py-1.5 text-base font-bold flex-1" />
              <button onclick="window.print()" class="btn-primary px-3.5 py-1.5 text-xs no-print">Экспорт PDF</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-xs text-left">
                <thead><tr class="border-b" style="border-color:var(--border); color:var(--muted);"><th class="py-2">Статья</th><th class="py-2">Себестоимость</th><th class="py-2">Цена клиенту</th><th class="py-2 no-print"></th></tr></thead>
                <tbody>
                  ${ui.estDraft.items.map((it, i) => `
                    <tr class="border-b" style="border-color:var(--border);">
                      <td class="py-2 pr-2"><input type="text" value="${esc(it.name)}" onchange="ui.estDraft.items[${i}].name=this.value" class="input-field w-full px-2 py-1" /></td>
                      <td class="py-2 pr-2"><input type="number" value="${it.cost}" onchange="ui.estDraft.items[${i}].cost=Number(this.value)||0; renderAll();" class="input-field w-28 px-2 py-1 font-mono-num" /></td>
                      <td class="py-2 pr-2"><input type="number" value="${it.price}" onchange="ui.estDraft.items[${i}].price=Number(this.value)||0; renderAll();" class="input-field w-28 px-2 py-1 font-mono-num" /></td>
                      <td class="py-2 no-print"><button onclick="ui.estDraft.items.splice(${i},1); renderAll();" class="btn-icon btn-icon-danger">✕</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            <button onclick="ui.estDraft.items.push({name:'Новая позиция',cost:0,price:0}); renderAll();" class="btn-secondary px-3 py-1.5 text-xs no-print">+ Добавить позицию</button>
            <div class="grid grid-cols-3 gap-3 pt-3 border-t text-xs" style="border-color:var(--border);">
              <div class="panel p-3"><div style="color:var(--muted);">Себестоимость</div><div class="font-mono-num font-bold text-sm mt-0.5">${fmtNum(totCost)} ֏</div></div>
              <div class="panel p-3"><div style="color:var(--muted);">Итого клиенту</div><div class="font-mono-num font-bold text-sm mt-0.5" style="color:var(--accent);">${fmtNum(totPrice)} ֏</div></div>
              <div class="panel p-3"><div style="color:var(--muted);">Маржа</div><div class="font-mono-num font-bold text-sm mt-0.5" style="color:var(--success);">${fmtNum(margin)} ֏ (${pct}%)</div></div>
            </div>
          </div>
        </div>
      `;
    }

    function renderArchive() {
      const videoProjects = data.projects.filter(p => !isDevProject(p));
      return `
        <div class="space-y-5">
          <h1 class="text-2xl font-extrabold">Медиа-архив</h1>
          <div class="card p-4">
            <div class="text-xs font-bold mb-2">Стандарт структуры папок</div>
            <div class="flex flex-wrap gap-1.5 font-mono-num text-[11px]">${ARCHIVE_FOLDERS.map(f => `<span class="panel px-2 py-1">${f}</span>`).join('')}</div>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            ${videoProjects.map(p => {
              if (!p.archive) p.archive = { path: '', backup1: false, backup2: false };
              return `
                <div class="card p-4 space-y-3 text-xs">
                  <div class="font-bold text-sm">${esc(p.name)}</div>
                  <input type="text" value="${esc(p.archive.path || '')}" onchange="data.projects.find(x=>x.id==='${p.id}').archive.path=this.value; saveData();" placeholder="Путь на диске / RAID..." class="input-field w-full px-3 py-1.5" />
                  <div class="flex gap-4">
                    <label class="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" class="chk-green" ${p.archive.backup1?'checked':''} onchange="data.projects.find(x=>x.id==='${p.id}').archive.backup1=this.checked; saveData(); renderAll();" /><span>Backup 1</span></label>
                    <label class="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" class="chk-green" ${p.archive.backup2?'checked':''} onchange="data.projects.find(x=>x.id==='${p.id}').archive.backup2=this.checked; saveData(); renderAll();" /><span>Backup 2</span></label>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

