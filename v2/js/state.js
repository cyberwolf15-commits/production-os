    function calcTasksEff(tasks) {
      if (!tasks || !tasks.length) return 0;
      let tw = 0, ew = 0;
      tasks.forEach((t, i) => { const w = i === 0 ? 2 : 1; tw += w; if (t.done) ew += w; });
      return tw ? Math.round((ew / tw) * 100) : 0;
    }

    function effStyle(val) {
      if (val >= 70) return { color: 'var(--success)', bg: 'var(--success-soft)' };
      if (val < 40) return { color: 'var(--danger)', bg: 'var(--danger-soft)' };
      return { color: 'var(--warning)', bg: 'var(--warning-soft)' };
    }

    function getMonthMatrix(year, month) {
      const first = new Date(year, month, 1);
      const startOffset = (first.getDay() + 6) % 7;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const prevDays = new Date(year, month, 0).getDate();
      const cells = [];
      for (let i = startOffset - 1; i >= 0; i--) {
        const d = prevDays - i, pm = month === 0 ? 11 : month - 1, py = month === 0 ? year - 1 : year;
        cells.push({ iso: `${py}-${pad2(pm+1)}-${pad2(d)}`, day: d, inMonth: false });
      }
      for (let d = 1; d <= daysInMonth; d++) cells.push({ iso: `${year}-${pad2(month+1)}-${pad2(d)}`, day: d, inMonth: true });
      while (cells.length % 7 !== 0) {
        const nextD = cells.length - (startOffset + daysInMonth) + 1, nm = month === 11 ? 0 : month + 1, ny = month === 11 ? year + 1 : year;
        cells.push({ iso: `${ny}-${pad2(nm+1)}-${pad2(nextD)}`, day: nextD, inMonth: false });
      }
      return cells;
    }

    function createEmptyData() {
      return {
        currentDayDate: todayIso(),
        tasks: [],
        tomorrowTasks: [],
        timeblocks: {},
        firstHourDone: false,
        todayEarned: '',
        todayWeed: false,
        todayComment: '',
        workSessions: [],
        clients: [],
        projects: [],
        transactions: [],
        debts: [],
        models: [],
        shoots: [],
        calls: [],
        events: [],
        diary: [],
        aiPrompts: [],
        equipment: [],
        studioRooms: [],
        inbox: [],
        videoKeywords: [...DEFAULT_VIDEO_KEYWORDS],
        devKeywords: [...DEFAULT_DEV_KEYWORDS]
      };
    }

    function normalizeData(raw) {
      const base = createEmptyData();
      if (!raw || typeof raw !== 'object') return base;
      const merged = {
        ...base,
        ...raw,
        tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
        tomorrowTasks: Array.isArray(raw.tomorrowTasks) ? raw.tomorrowTasks : [],
        timeblocks: raw.timeblocks && typeof raw.timeblocks === 'object' ? raw.timeblocks : {},
        workSessions: Array.isArray(raw.workSessions) ? raw.workSessions : [],
        clients: Array.isArray(raw.clients) ? raw.clients : [],
        projects: Array.isArray(raw.projects) ? raw.projects : [],
        transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
        debts: Array.isArray(raw.debts) ? raw.debts : [],
        models: Array.isArray(raw.models) ? raw.models : [],
        shoots: Array.isArray(raw.shoots) ? raw.shoots : [],
        calls: Array.isArray(raw.calls) ? raw.calls : [],
        events: Array.isArray(raw.events) ? raw.events : [],
        diary: Array.isArray(raw.diary) ? raw.diary : [],
        aiPrompts: Array.isArray(raw.aiPrompts) ? raw.aiPrompts : [],
        equipment: Array.isArray(raw.equipment) ? raw.equipment : [],
        studioRooms: Array.isArray(raw.studioRooms) ? raw.studioRooms : [],
        inbox: Array.isArray(raw.inbox) ? raw.inbox : [],
        videoKeywords: Array.isArray(raw.videoKeywords) && raw.videoKeywords.length ? raw.videoKeywords : [...DEFAULT_VIDEO_KEYWORDS],
        devKeywords: Array.isArray(raw.devKeywords) && raw.devKeywords.length ? raw.devKeywords : [...DEFAULT_DEV_KEYWORDS]
      };
      const t = todayIso();
      // Жёсткая система: прошлый день не сбрасывается сам, пока пользователь явно не закроет его
      if (!merged.currentDayDate) {
        merged.currentDayDate = t;
      }
      return merged;
    }

    let lastClearedTimeblocks = null;

    function clearTodayTimeblocks() {
      const cur = data.timeblocks || {};
      if (!Object.keys(cur).length) {
        showToast('Таймблокинг уже пуст');
        return;
      }
      lastClearedTimeblocks = JSON.parse(JSON.stringify(cur));
      data.timeblocks = {};
      saveData();
      renderAll();
      showToast('Таймблокинг очищен — можно нажать «Отменить»');
    }

    function undoClearTimeblocks() {
      if (!lastClearedTimeblocks) return;
      data.timeblocks = JSON.parse(JSON.stringify(lastClearedTimeblocks));
      lastClearedTimeblocks = null;
      saveData();
      renderAll();
      showToast('Таймблокинг восстановлен');
    }

    let data = createEmptyData();

    const ui = {
      tab: 'dashboard',
      theme: localStorage.getItem('pos_theme') || 'dark',
      editingTaskId: null,
      editingDiaryDate: null,
      newTaskDraft: '',
      timerMode: '50',
      timerEndsAt: 0,
      timerTotal: 3000,
      timerLeft: 3000,
      timerRunning: false,
      timerInterval: null,
      timerProjectId: '',
      timerTaskId: '',
      dcTab: 'overview',
      dcFilterPhase: '',
      dcFilterArea: '',
      dcFilterStatus: '',
      dcFilterOnly: '',
      timerHourLabel: '',
      projView: 'list',
      devView: 'list',
      selectedProjectId: null,
      calYear: new Date().getFullYear(),
      calMonth: new Date().getMonth(),
      calSelectedDate: todayIso(),
      equipTab: 'gear',
      financeView: 'ops',
      financeMonth: 'all',
      financeProjectId: '',
      editingTransactionId: null,
      editingDebtId: null,
      editingModelId: null,
      modelsMin: '',
      modelsMax: '',
      shootId: null,
      callId: null,
      callsQuery: '',
      callsClient: '',
      callsDeep: false,
      shootsShowPast: false,
      estDraft: {
        title: 'Смета — Новый проект',
        prepaymentPct: 50,
        items: JSON.parse(JSON.stringify(ESTIMATE_TEMPLATES['Рекламный ролик']))
      },
      coachSpeaking: false
    };
