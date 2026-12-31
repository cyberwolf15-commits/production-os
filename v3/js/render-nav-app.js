    // ===== v2: навигация =====
    function navBadge(it) {
      const n = it.badge ? it.badge() : 0;
      return n ? `<span class="nav-badge">${n}</span>` : '';
    }

    function renderNav() {
      document.documentElement.setAttribute('data-theme', ui.theme);
      const tc = document.getElementById('metaThemeColor');
      if (tc) tc.setAttribute('content', ui.theme === 'dark' ? '#09090B' : '#F4F5F8');

      const lbl = fmtLong(todayIso());
      const sd = document.getElementById('sidebarDate');
      if (sd) sd.textContent = lbl;
      const cur = navItemById(ui.tab);
      const md = document.getElementById('mobileHeaderDate');
      if (md) md.textContent = cur.name;
      const mt = document.getElementById('mobileHeaderSub');
      if (mt) mt.textContent = lbl;
      document.title = `${cur.name} · Production OS`;

      const themeIco = ui.theme === 'dark' ? icon('sun', 17) : icon('moon', 17);
      const dtb = document.getElementById('desktopThemeBtn');
      const mtb = document.getElementById('mobileThemeBtn');
      if (dtb) dtb.innerHTML = `${themeIco}<span>${ui.theme === 'dark' ? 'Светлая' : 'Тёмная'}</span>`;
      if (mtb) mtb.innerHTML = themeIco;

      const su = document.getElementById('sidebarUserCard');
      if (su && cloud.user) {
        const name = cloud.user.displayName || 'Владелец';
        const email = cloud.user.email || '';
        const av = cloud.user.photoURL
          ? `<img src="${esc(cloud.user.photoURL)}" class="w-8 h-8 rounded-full object-cover shrink-0" referrerpolicy="no-referrer" />`
          : `<div class="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0" style="background:var(--accent-soft);color:var(--accent);">${esc((name || email || 'U')[0].toUpperCase())}</div>`;
        su.innerHTML = `${av}<div class="min-w-0 flex-1"><div class="font-bold truncate text-[12px]">${esc(name)}</div><div class="truncate text-[11px]" style="color:var(--muted);">${esc(email)}</div></div>`;
      }

      const dNav = document.getElementById('desktopNav');
      if (dNav) {
        dNav.innerHTML = NAV_GROUPS.map(g => `
          <div>
            <div class="nav-group-title">${g.title}</div>
            <div class="space-y-0.5">
              ${g.items.map(it => `
                <button onclick="setTab('${it.id}')" class="nav-item ${ui.tab === it.id ? 'active' : ''}">
                  ${icon(it.icon, 17)}<span class="flex-1 text-left truncate">${it.name}</span>${navBadge(it)}
                </button>`).join('')}
            </div>
          </div>`).join('');
      }

      const mNav = document.getElementById('mobileNav');
      if (mNav) {
        const tabBtn = (id, name, ic) => `
          <button onclick="setTab('${id}')" class="tabbar-btn ${ui.tab === id ? 'active' : ''}">
            ${icon(ic, 21)}<span>${name}</span>
          </button>`;
        const inMenu = !['dashboard', 'today', 'projects'].includes(ui.tab);
        mNav.innerHTML = tabBtn('dashboard', 'Главная', 'home') + tabBtn('today', 'Сегодня', 'sun')
          + `<button onclick="openQuickAdd()" class="tabbar-fab" aria-label="Быстро добавить">${icon('plus', 24)}</button>`
          + tabBtn('projects', 'Монтаж', 'film')
          + `<button onclick="openMobileMoreModal()" class="tabbar-btn ${inMenu ? 'active' : ''}">${icon('grid', 21)}<span>Меню</span></button>`;
      }
    }

    // Перерисовка с сохранением фокуса, курсора и прокрутки
    // (в v1 при вводе в поле фильтра курсор слетал после каждого символа)
    function renderAll() {
      renderNav();
      const main = document.getElementById('appMain');
      if (!main) return;
      const map = {
        dashboard: renderDashboard,
        today: renderToday,
        projects: renderProjects,
        dev: renderDev,
        analytics: renderAnalytics,
        calendar: renderCalendar,
        diary: renderDiary,
        clients: renderClients,
        finance: renderFinance,
        estimates: renderEstimates,
        models: renderModels,
        shoots: renderShoots,
        calls: renderCalls,
        archive: renderArchive,
        ai: renderAiWorkspace,
        equipment: renderEquipment,
        inbox: renderInbox,
        settings: renderSettings,
        alltasks: renderAllTasks
      };

      const sameTab = main.dataset.tab === ui.tab;
      const fields = 'input,textarea,select';
      let focusKey = null, selStart = null, selEnd = null;
      const ae = document.activeElement;
      if (sameTab && ae && main.contains(ae) && ae.matches(fields)) {
        focusKey = { id: ae.id, idx: Array.from(main.querySelectorAll(fields)).indexOf(ae) };
        try { selStart = ae.selectionStart; selEnd = ae.selectionEnd; } catch (e) {}
      }
      const scrollY = window.scrollY;

      const html = (map[ui.tab] || renderDashboard)();
      // v3: на той же вкладке меняем только то, что изменилось (morphdom) — без прыжков и потери ввода
      if (sameTab && window.morphdom) {
        const next = document.createElement('main');
        next.innerHTML = html;
        morphdom(main, next, {
          childrenOnly: true,
          onBeforeElUpdated(fromEl, toEl) {
            if (fromEl === document.activeElement && fromEl.matches(fields)) {
              // поле, в котором печатают: не трогаем значение, обновляем только атрибуты вида
              if (toEl.getAttribute('class') !== null) fromEl.setAttribute('class', toEl.getAttribute('class'));
              return false;
            }
            if (fromEl.tagName === 'DETAILS' && fromEl.open) toEl.setAttribute('open', '');
            return !fromEl.isEqualNode(toEl);
          }
        });
        focusKey = null;
      } else {
        main.innerHTML = html;
      }

      if (!sameTab) {
        main.dataset.tab = ui.tab;
        main.classList.remove('page-enter'); void main.offsetWidth; main.classList.add('page-enter');
      } else {
        window.scrollTo(0, scrollY);
      }
      if (focusKey) {
        const el = (focusKey.id && document.getElementById(focusKey.id)) || main.querySelectorAll(fields)[focusKey.idx];
        if (el) {
          el.focus({ preventScroll: true });
          let placed = false;
          try { if (selStart !== null && selStart !== undefined) { el.setSelectionRange(selStart, selEnd); placed = true; } } catch (e) {}
          // Числовые поля не дают управлять курсором — ставим его в конец
          if (!placed && 'value' in el && el.tagName !== 'SELECT') { const v = el.value; el.value = ''; el.value = v; }
        }
      }
    }

    const PWA_SVG_ICON = "data:image/svg+xml," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0E0E12"/><path d="M84 156V84h72M356 84h72v72M84 356v72h72M356 428h72v-72" fill="none" stroke="#F4F4F6" stroke-opacity="0.28" stroke-width="14" stroke-linecap="round"/><circle cx="256" cy="244" r="114" fill="none" stroke="#FF6B2B" stroke-width="22"/><circle cx="256" cy="244" r="46" fill="#FF6B2B"/><text x="256" y="432" text-anchor="middle" fill="#F4F4F6" font-family="sans-serif" font-weight="800" font-size="56">POS</text></svg>`
    );

    function initPWA() {
      if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      });
    }

    function downloadAppIcon() {
      try {
        const size = 512;
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const ctx = c.getContext('2d');
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, size, size);
          const a = document.createElement('a');
          a.href = c.toDataURL('image/png');
          a.download = 'production-os-icon-512.png';
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          showToast('Иконка 512×512 скачана');
        };
        img.src = PWA_SVG_ICON;
      } catch (e) { showToast('Не удалось скачать иконку'); }
    }
