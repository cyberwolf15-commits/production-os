    // ===== v2: единый набор SVG-иконок (вместо эмодзи) =====
    const ICON_PATHS = {
      home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
      calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
      book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
      inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
      film: '<rect x="2.5" y="3" width="19" height="18" rx="2.5"/><path d="M7 3v18M17 3v18M2.5 8H7M2.5 12h19M2.5 16H7M17 8h4.5M17 16h4.5"/>',
      code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
      users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2A6.5 6.5 0 0 1 21.5 20"/>',
      file: '<path d="M14 2.5H6.5A2 2 0 0 0 4.5 4.5v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h5"/>',
      camera: '<path d="M3 8.5A2 2 0 0 1 5 6.5h2.5L9 4h6l1.5 2.5H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>',
      wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r="1.2"/>',
      chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
      box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
      folder: '<path d="M3 6.5A2 2 0 0 1 5 4.5h4.5l2 2.5H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
      spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
      grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
      mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
      cloud: '<path d="M17.5 19a4.5 4.5 0 1 0-1.1-8.9A6 6 0 0 0 5 12a4 4 0 0 0 .5 7z"/>',
      check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
      task: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m8 12 3 3 5-6"/>',
      arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
      arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
      timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/>',
      chevron: '<path d="m9 6 6 6-6 6"/>',
      x: '<path d="M6 6l12 12M18 6 6 18"/>',
      logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
      clapper: '<path d="M4 11h16v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/><path d="m4 11-.6-3.4a1.5 1.5 0 0 1 1.2-1.7l12.8-2.3a1.5 1.5 0 0 1 1.7 1.2l.5 2.6z"/><path d="m8.5 5.6 2 4.2M13.5 4.7l2 4.2"/>',
      phone: '<path d="M21 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 1.1 4.2 2 2 0 0 1 3.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
      bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
      undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
      wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M3 21l9-9M12.2 6.2 11 5"/>',
      sidebar: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>'
    };

    function icon(name, size = 18, extra = '') {
      const p = ICON_PATHS[name] || ICON_PATHS.grid;
      return `<svg class="ico ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    }

    // Пути к файлам репозитория (фото моделей и т.п.). v2 живёт в /v2/, поэтому
    // относительные ссылки из данных ('images/models/m1.jpg') ведут на уровень выше.
    function assetUrl(u) {
      if (!u) return '';
      if (/^(https?:|data:|blob:|\/)/i.test(u)) return u;
      return (window.ASSET_ROOT || '') + u;
    }

    // Структура разделов: одна точка правды для меню, мобильного листа и поиска
    const NAV_GROUPS = [
      { title: 'Фокус', items: [
        { id: 'dashboard', name: 'Главная', icon: 'home' },
        { id: 'today', name: 'Сегодня', icon: 'sun' },
        { id: 'alltasks', name: 'Все задачи', icon: 'task', badge: () => (typeof allTasksOverdueCount === 'function' ? allTasksOverdueCount() : 0) },
        { id: 'calendar', name: 'Календарь', icon: 'calendar' },
        { id: 'inbox', name: 'Инбокс', icon: 'inbox', badge: () => (data.inbox || []).length }
      ]},
      { title: 'Работа', items: [
        { id: 'projects', name: 'Монтаж', icon: 'film', badge: () => (data.projects || []).filter(p => !isDevProject(p) && !isProjectDone(p)).length },
        { id: 'shoots', name: 'Съёмки', icon: 'clapper', badge: () => (data.shoots || []).filter(s => s.date >= todayIso() && s.status !== 'Отменена').length },
        { id: 'dev', name: 'Продукты и разработка', icon: 'code', badge: () => (data.projects || []).filter(p => isDevProject(p) && !isProjectDone(p)).length }
      ]},
      { title: 'Люди', items: [
        { id: 'clients', name: 'Клиенты', icon: 'users' },
        { id: 'calls', name: 'Звонки', icon: 'phone' },
        { id: 'models', name: 'Модели', icon: 'camera' }
      ]},
      { title: 'Деньги', items: [
        { id: 'finance', name: 'Финансы', icon: 'wallet' },
        { id: 'estimates', name: 'Сметы', icon: 'file' },
        { id: 'analytics', name: 'Аналитика & KPI', icon: 'chart' }
      ]},
      { title: 'Студия', items: [
        { id: 'equipment', name: 'Техника и студия', icon: 'box' },
        { id: 'archive', name: 'Медиа-архив', icon: 'folder' },
        { id: 'ai', name: 'AI Workspace', icon: 'spark' },
        { id: 'diary', name: 'Дневник', icon: 'book' }
      ]}
    ];

    function navItemById(id) {
      if (id === 'settings') return { id: 'settings', name: 'Настройки', icon: 'settings' };
      for (const g of NAV_GROUPS) { const it = g.items.find(i => i.id === id); if (it) return it; }
      return { id, name: 'Production OS', icon: 'grid' };
    }
