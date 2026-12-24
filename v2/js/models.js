    // Каталог, перенесённый с reelmodels.netlify.app (фото лежат в images/models/, видео — на старом сайте)
    const REEL_MODELS_SEED = [
      { id: 'reel-m1', name: 'Մերի', price: 40000, photoUrl: 'images/models/m1.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m1.mp4', contact: '', note: '' },
      { id: 'reel-m2', name: 'Յանա', price: 30000, photoUrl: 'images/models/m2.jpg', videoUrl: '', contact: '', note: '' },
      { id: 'reel-m3', name: 'Մարիամ', price: 50000, photoUrl: 'images/models/m3.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m3.mp4', contact: '', note: '' },
      { id: 'reel-m4', name: 'Մանի', price: 15000, photoUrl: 'images/models/m4.jpg', videoUrl: '', contact: '', note: '' },
      { id: 'reel-m5', name: 'Ջուլիա', price: 30000, photoUrl: 'images/models/m5.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m5.mp4', contact: '', note: '' },
      { id: 'reel-m6', name: 'Մարինա', price: 40000, photoUrl: 'images/models/m6.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m6.mp4', contact: '', note: '' },
      { id: 'reel-m7', name: 'Վալի', price: 30000, photoUrl: 'images/models/m7.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m7.mp4', contact: '', note: '' },
      { id: 'reel-m8', name: 'Անի', price: 25000, photoUrl: 'images/models/m8.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m8.mp4', contact: '', note: '' },
      { id: 'reel-m9', name: 'Սիրվարդ', price: 30000, photoUrl: 'images/models/m9.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m9.mp4', contact: '', note: '' },
      { id: 'reel-m10', name: 'Շուշաննա', price: 20000, photoUrl: 'images/models/m10.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m10.mp4', contact: '', note: '' },
      { id: 'reel-m11', name: 'Գոհար', price: 15000, photoUrl: 'images/models/m11.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m11.mp4', contact: '', note: '' },
      { id: 'reel-m12', name: 'Սեդա', price: 10000, photoUrl: 'images/models/m12.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m12.mp4', contact: '', note: '' },
      { id: 'reel-m13', name: 'Սեդա', price: 13000, photoUrl: 'images/models/m13.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m13.mp4', contact: '', note: '' },
      { id: 'reel-m14', name: 'Քնարիկ', price: 10000, photoUrl: 'images/models/m14.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m14.mp4', contact: '', note: '' },
      { id: 'reel-m15', name: 'Դիանա', price: 15000, photoUrl: 'images/models/m15.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m15.mp4', contact: '', note: '' },
      { id: 'reel-m16', name: 'Արմինե', price: 30000, photoUrl: 'images/models/m16.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m16.mp4', contact: '', note: '' },
      { id: 'reel-m17', name: 'Սեդա', price: 20000, photoUrl: 'images/models/m17.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m17.mp4', contact: '', note: '' },
      { id: 'reel-m18', name: 'Արև', price: 20000, photoUrl: 'images/models/m18.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m18.mp4', contact: '', note: '' },
      { id: 'reel-m19', name: 'Կարինա', price: 40000, photoUrl: 'images/models/m19.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m19.mp4', contact: '', note: '' },
      { id: 'reel-m20', name: 'Լիլի', price: 30000, photoUrl: 'images/models/m20.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m20.mp4', contact: '', note: '' },
      { id: 'reel-m21', name: 'Մարտա', price: 35000, photoUrl: 'images/models/m21.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m21.mp4', contact: '', note: '' },
      { id: 'reel-m22', name: 'Սեդա', price: 15000, photoUrl: 'images/models/m22.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m22.mp4', contact: '', note: '' },
      { id: 'reel-m23', name: 'Սոնա', price: 30000, photoUrl: 'images/models/m23.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m23.mp4', contact: '', note: '' },
      { id: 'reel-m24', name: 'Նարե', price: 35000, photoUrl: 'images/models/m24.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m24.mp4', contact: '', note: '' },
      { id: 'reel-m25', name: 'Էմմա', price: 30000, photoUrl: 'images/models/m25.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m25.mp4', contact: '', note: '' },
      { id: 'reel-m26', name: 'Արիանա', price: 50000, photoUrl: 'images/models/m26.jpg', videoUrl: 'https://reelmodels.netlify.app/videos/m26.mp4', contact: '', note: '' },
    ];

    function importReelModels() {
      const have = new Set(data.models.map(m => m.id));
      const add = REEL_MODELS_SEED.filter(m => !have.has(m.id)).map(m => ({ ...m }));
      if (!add.length) { showToast('Каталог уже импортирован'); return; }
      data.models = [...data.models, ...add];
      saveData(); renderAll(); showToast(`Добавлено моделей: ${add.length}`);
    }

    const modelVideoShown = new Set();
    function toggleModelVideo(id) {
      if (modelVideoShown.has(id)) modelVideoShown.delete(id); else modelVideoShown.add(id);
      renderAll();
    }

    function openModelModal(editId = null) {
      const m = editId ? data.models.find(x => x.id === editId) : null;
      ui.editingModelId = m ? m.id : null;
      openModal(`
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between"><h3 class="text-base font-bold">${m ? 'Изменить модель' : 'Новая модель'}</h3><button onclick="closeModal()" class="btn-icon">✕</button></div>
          <form onsubmit="saveModelForm(event)" class="space-y-2.5">
            <input id="md-name" type="text" required value="${m ? esc(m.name) : ''}" placeholder="Имя" class="input-field w-full px-3 py-2 text-sm" />
            <input id="md-price" type="number" step="any" required value="${m ? m.price : ''}" placeholder="Цена за видео (֏)" class="input-field w-full px-3 py-2 font-mono-num" />
            <input id="md-photo" type="text" value="${m ? esc(m.photoUrl || '') : ''}" placeholder="Ссылка на фото (URL или images/models/имя.jpg)" class="input-field w-full px-3 py-2" />
            <input id="md-video" type="text" value="${m ? esc(m.videoUrl || '') : ''}" placeholder="Ссылка на видео-примеры (необязательно)" class="input-field w-full px-3 py-2" />
            <input id="md-contact" type="text" value="${m ? esc(m.contact || '') : ''}" placeholder="Контакт (телефон / telegram)" class="input-field w-full px-3 py-2" />
            <textarea id="md-note" rows="2" placeholder="Заметка..." class="input-field w-full px-3 py-1.5">${m ? esc(m.note || '') : ''}</textarea>
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="btn-secondary flex-1 py-2">Отмена</button>
              <button type="submit" class="btn-primary flex-1 py-2">Сохранить</button>
            </div>
          </form>
        </div>
      `);
    }

    function saveModelForm(e) {
      e.preventDefault();
      const payload = {
        name: document.getElementById('md-name').value.trim(),
        price: Number(document.getElementById('md-price').value) || 0,
        photoUrl: document.getElementById('md-photo').value.trim(),
        videoUrl: document.getElementById('md-video').value.trim(),
        contact: document.getElementById('md-contact').value.trim(),
        note: document.getElementById('md-note').value.trim()
      };
      if (ui.editingModelId) {
        const idx = data.models.findIndex(x => x.id === ui.editingModelId);
        if (idx >= 0) data.models[idx] = { ...data.models[idx], ...payload };
        ui.editingModelId = null;
        showToast('Модель обновлена');
      } else {
        data.models.unshift({ id: uid('md'), ...payload });
        showToast('Модель добавлена');
      }
      closeModal(); saveData(); renderAll();
    }

    function deleteModel(id) {
      data.models = data.models.filter(x => x.id !== id);
      saveData(); renderAll(); showToast('Модель удалена');
    }

    function setModelsMin(v) { ui.modelsMin = v; renderAll(); }
    function setModelsMax(v) { ui.modelsMax = v; renderAll(); }

    function getFilteredModels() {
      const min = ui.modelsMin !== '' ? Number(ui.modelsMin) : null;
      const max = ui.modelsMax !== '' ? Number(ui.modelsMax) : null;
      return data.models.filter(m => {
        if (min !== null && m.price < min) return false;
        if (max !== null && m.price > max) return false;
        return true;
      });
    }

    function renderModels() {
      const list = getFilteredModels().slice().sort((a, b) => (b.price || 0) - (a.price || 0));
      const haveIds = new Set(data.models.map(m => m.id));
      const missingSeed = REEL_MODELS_SEED.filter(m => !haveIds.has(m.id)).length;
      return `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 class="text-2xl font-extrabold">Модели</h1>
            <div class="flex gap-2">
              ${missingSeed ? `<button onclick="importReelModels()" class="btn-secondary px-3.5 py-1.5 text-xs">⬇ Импорт каталога (${missingSeed})</button>` : ''}
              <button onclick="openModelModal()" class="btn-primary px-3.5 py-1.5 text-xs">+ Модель</button>
            </div>
          </div>

          <div class="card p-4 space-y-2 text-xs">
            <div style="color:var(--muted);">Фильтр по цене за видео (֏)</div>
            <div class="flex items-center gap-2">
              <input type="number" value="${esc(ui.modelsMin)}" oninput="setModelsMin(this.value)" placeholder="От" class="input-field w-full px-3 py-1.5 font-mono-num" />
              <span style="color:var(--muted);">—</span>
              <input type="number" value="${esc(ui.modelsMax)}" oninput="setModelsMax(this.value)" placeholder="До" class="input-field w-full px-3 py-1.5 font-mono-num" />
            </div>
            <div style="color:var(--muted);">Найдено: ${list.length}</div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            ${list.length === 0 ? `<div class="card p-6 text-xs text-center col-span-full" style="color:var(--muted);">Моделей пока нет. Нажми «⬇ Импорт каталога» или «+ Модель».</div>` : list.map(m => `
              <div class="card overflow-hidden text-xs">
                <div class="w-full aspect-[3/4] flex items-center justify-center" style="background:var(--panel);">
                  ${m.videoUrl && modelVideoShown.has(m.id)
                    ? `<video src="${esc(assetUrl(m.videoUrl))}" controls playsinline preload="metadata" class="w-full h-full object-cover"></video>`
                    : m.photoUrl
                    ? `<img src="${esc(assetUrl(m.photoUrl))}" alt="${esc(m.name)}" class="w-full h-full object-cover" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
                       <div class="w-full h-full items-center justify-center text-2xl" style="display:none; color:var(--muted);">🖼</div>`
                    : `<div class="w-full h-full flex items-center justify-center text-2xl" style="color:var(--muted);">🖼</div>`}
                </div>
                <div class="p-2.5 space-y-1.5">
                  <div class="font-bold truncate">${esc(m.name)}</div>
                  <div class="font-mono-num font-bold" style="color:var(--accent);">${fmtNum(m.price)} ֏</div>
                  ${m.contact ? `<div class="truncate" style="color:var(--muted);">${esc(m.contact)}</div>` : ''}
                  ${(() => { const bk = modelUpcomingBookings(m.id); return bk.length ? `<button onclick="openShoot('${bk[0].id}')" class="block w-full text-left truncate text-[11px] font-semibold cursor-pointer" style="color:var(--blue);">Съёмка ${fmtShort(bk[0].date)}${bk.length > 1 ? ' +' + (bk.length - 1) : ''}</button>` : ''; })()}
                  ${m.videoUrl ? `<button onclick="toggleModelVideo('${m.id}')" class="btn-secondary w-full py-1">${modelVideoShown.has(m.id) ? '🖼 Фото' : '▶ Видео'}</button>` : ''}
                  <button onclick="openBookModelModal('${m.id}')" class="btn-primary w-full py-1 flex items-center justify-center gap-1">${icon('clapper', 14)}В съёмку</button>
                  <div class="flex gap-1 pt-1">
                    <button onclick="openModelModal('${m.id}')" class="btn-secondary flex-1 py-1">Изменить</button>
                    <button onclick="deleteModel('${m.id}')" class="btn-icon btn-icon-danger">✕</button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }
