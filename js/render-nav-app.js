    function renderNav() {
      document.documentElement.setAttribute('data-theme', ui.theme);
      const tc = document.getElementById('metaThemeColor');
      if (tc) tc.setAttribute('content', ui.theme === 'dark' ? '#0A0A0C' : '#F3F4F6');

      const lbl = fmtLong(todayIso());
      const sd = document.getElementById('sidebarDate');
      const md = document.getElementById('mobileHeaderDate');
      if (sd) sd.textContent = lbl;
      if (md) md.textContent = lbl;

      const dtb = document.getElementById('desktopThemeBtn');
      const mtb = document.getElementById('mobileThemeBtn');
      if (dtb) dtb.textContent = ui.theme === 'dark' ? '☀️ Светлая' : '🌙 Тёмная';
      if (mtb) mtb.textContent = ui.theme === 'dark' ? '☀️' : '🌙';

      const su = document.getElementById('sidebarUserCard');
      if (su && cloud.user) {
        const name = cloud.user.displayName || 'Владелец';
        const email = cloud.user.email || '';
        const av = cloud.user.photoURL
          ? `<img src="${esc(cloud.user.photoURL)}" class="w-7 h-7 rounded-full object-cover shrink-0" referrerpolicy="no-referrer" />`
          : `<div class="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0" style="background:var(--accent-soft);color:var(--accent);">${esc((email||'U')[0].toUpperCase())}</div>`;
        su.innerHTML = `<div class="flex items-center gap-2 min-w-0">${av}<div class="min-w-0"><div class="font-bold truncate text-[11px]">${esc(name)}</div><div class="truncate text-[10px]" style="color:var(--muted);">${esc(email)}</div></div></div>`;
      }

      const groups = [
        { title: 'Основное', items: [['dashboard','Главная'],['today','Сегодня'],['projects','🎬 Проекты (Монтаж)'],['dev','💻 Разработка'],['analytics','Аналитика & KPI']] },
        { title: 'Модули', items: [['calendar','Календарь'],['diary','Дневник'],['clients','Client CRM'],['finance','Финансы'],['estimates','Сметы'],['models','Модели'],['archive','Медиа-архив'],['ai','AI Workspace'],['equipment','Техника и Студия'],['inbox',`Инбокс (${(data.inbox||[]).length})`]] }
      ];

      const dNav = document.getElementById('desktopNav');
      if (dNav) {
        dNav.innerHTML = groups.map(g => `
          <div>
            <div class="px-2.5 mb-1 text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted);">${g.title}</div>
            <div class="space-y-0.5">
              ${g.items.map(([id, name]) => `
                <button onclick="setTab('${id}')" class="w-full text-left px-2.5 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer"
                  style="${ui.tab===id ? 'background:var(--accent-soft); color:var(--accent);' : 'color:var(--text);'}">${name}</button>
              `).join('')}
            </div>
          </div>
        `).join('');
      }

      const mNav = document.getElementById('mobileNav');
      if (mNav) {
        const mobItems = [['dashboard','Главная','⊞'],['today','Сегодня','⏱'],['projects','Монтаж','🎬'],['dev','Разработка','💻']];
        mNav.innerHTML = mobItems.map(([id, name, ic]) => `
          <button onclick="setTab('${id}')" class="flex flex-col items-center py-1 rounded-[8px] cursor-pointer" style="${ui.tab===id ? 'background:var(--accent-soft); color:var(--accent);' : 'color:var(--muted);'}">
            <span class="text-base leading-none">${ic}</span><span class="text-[10px] font-semibold mt-1">${name}</span>
          </button>
        `).join('') + `
          <button onclick="openMobileMoreModal()" class="flex flex-col items-center py-1 rounded-[8px] cursor-pointer" style="color:var(--muted);">
            <span class="text-base leading-none">☰</span><span class="text-[10px] font-semibold mt-1">Ещё</span>
          </button>
        `;
      }
    }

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
        archive: renderArchive,
        ai: renderAiWorkspace,
        equipment: renderEquipment,
        inbox: renderInbox,
        settings: renderSettings
      };
      main.innerHTML = (map[ui.tab] || renderDashboard)();
    }

    const PWA_SVG_ICON = "data:image/svg+xml," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0E0E12"/><path d="M84 156V84h72M356 84h72v72M84 356v72h72M356 428h72v-72" fill="none" stroke="#F4F4F6" stroke-opacity="0.28" stroke-width="14" stroke-linecap="round"/><circle cx="256" cy="244" r="114" fill="none" stroke="#FF6B2B" stroke-width="22"/><circle cx="256" cy="244" r="46" fill="#FF6B2B"/><text x="256" y="432" text-anchor="middle" fill="#F4F4F6" font-family="sans-serif" font-weight="800" font-size="56">POS</text></svg>`
    );

    function initPWA() {}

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
