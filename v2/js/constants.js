    const MONTHS_NOM = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
    const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
    const DAYS_FULL = ['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
    const DAYS_SHORT = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
    const HOURS_LIST = ['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','21:00','22:00'];

    const KANBAN_COLS = ['Ожидает материал', 'В монтаже', 'На проверке', 'Правки', 'Сдано'];
    const DEV_KANBAN_COLS = ['Бэклог', 'В разработке', 'Тестирование', 'Правки / Баги', 'Релиз'];

    const PROJECT_TYPES = ['Реклама', 'Рил', 'Свадьба', 'Пакет', 'Клип', 'Авторский'];
    const DEV_TYPES = ['Сайт / Web', 'Приложение', 'Игра (Unity)', 'AI / Автоматизация', 'Скрипт / Бот'];

    const CLIENT_STATUSES = ['Потенциальный', 'Переговоры', 'Активный', 'Постоянный', 'Архив'];
    const INCOME_CATS = ['Рекламные заказы', 'Reels', 'Свадьбы', 'Пакетные клиенты', 'Монтаж', 'Разработка', 'Прочее'];
    const EXPENSE_CATS = ['Аренда студии', 'Оборудование', 'Транспорт', 'Ассистенты', 'Модели', 'Аренда техники', 'Реклама', 'ПО / Серверы', 'Прочее'];
    const EQUIP_CATS = ['Камеры', 'Оптика', 'Свет', 'Стабилизация', 'Аксессуары'];
    const EQUIP_STATUSES = ['Готово', 'На съёмке', 'В аренде', 'Требует проверки', 'В ремонте', 'Неисправен'];
    const ARCHIVE_FOLDERS = ['01_BRIEF','02_PREPRODUCTION','03_FOOTAGE','04_AUDIO','05_PROJECT_FILES','06_PROXIES','07_EXPORTS','08_CLIENT_REVIEW','09_ARCHIVE'];
    const ICON_POTION = `<svg width="15" height="15" viewBox="0 0 24 24" style="display:inline-block;vertical-align:-3px;" xmlns="http://www.w3.org/2000/svg"><rect x="9" y="1.5" width="6" height="3.5" rx="1" fill="#a9794f"/><path d="M9 5h6l1.6 3.4a7 7 0 1 1-9.2 0L9 5z" fill="#15503b" stroke="#0a2e21" stroke-width="1"/><path d="M6.6 13.2c.5 2.9 2.9 4.7 5.4 4.7s4.9-1.8 5.4-4.7" stroke="#6CE38F" stroke-width="1.1" fill="none" opacity="0.75"/></svg>`;

    const DEFAULT_VIDEO_KEYWORDS = ['premiere pro', 'after effects', 'davinci resolve', 'photoshop', 'illustrator', 'audition', 'media encoder', 'blender', 'comfyui'];
    const DEFAULT_DEV_KEYWORDS = ['visual studio code', 'vs code', 'unity', 'production os', 'github', 'gemini'];

    const ESTIMATE_TEMPLATES = {
      'Рекламный ролик': [
        { name: 'Режиссура и концепция', cost: 80000, price: 150000 },
        { name: 'Операторская работа', cost: 70000, price: 130000 },
        { name: 'Монтаж и цвет', cost: 50000, price: 110000 },
        { name: 'Аренда техники', cost: 60000, price: 60000 }
      ],
      'Reels': [
        { name: 'Съёмка', cost: 15000, price: 35000 },
        { name: 'Монтаж и субтитры', cost: 15000, price: 35000 },
        { name: 'Цветокоррекция и звук', cost: 5000, price: 15000 }
      ],
      'Свадьба': [
        { name: 'Съёмочный день (2 камеры)', cost: 90000, price: 180000 },
        { name: 'Монтаж фильма + клип', cost: 60000, price: 140000 },
        { name: 'Цветокоррекция', cost: 20000, price: 40000 }
      ],
      'Разработка (Web/App)': [
        { name: 'Архитектура и UI/UX дизайн', cost: 40000, price: 90000 },
        { name: 'Frontend / Backend разработка', cost: 100000, price: 220000 },
        { name: 'Тестирование и деплой', cost: 20000, price: 50000 }
      ]
    };

    const isDevProject = (p) => p && (p.kind === 'dev' || DEV_TYPES.includes(p.type) || DEV_KANBAN_COLS.includes(p.status));
    const isProjectDone = (p) => p && (p.status === 'Сдано' || p.status === 'Релиз');

    const pad2 = n => String(n).padStart(2, '0');
    const toIso = dt => `${dt.getFullYear()}-${pad2(dt.getMonth()+1)}-${pad2(dt.getDate())}`;
    const todayIso = () => toIso(new Date());
    const parseIso = iso => { const [y,m,d] = iso.split('-').map(Number); return new Date(y, m-1, d); };
    const addDaysIso = (iso, delta) => { const dt = parseIso(iso); dt.setDate(dt.getDate() + delta); return toIso(dt); };
    const diffDays = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 86400000);
    const fmtLong = iso => { if (!iso) return '—'; const dt = parseIso(iso); return `${DAYS_FULL[dt.getDay()]}, ${dt.getDate()} ${MONTHS_GEN[dt.getMonth()]}`; };
    const fmtShort = iso => { if (!iso) return 'Уточнить'; const dt = parseIso(iso); return `${dt.getDate()} ${MONTHS_GEN[dt.getMonth()].slice(0,3)}`; };
    const fmtNum = n => (n === null || n === undefined || n === '') ? 'Уточнить' : Math.round(Number(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const parseNum = s => { const d = String(s ?? '').replace(/[^\d.]/g, ''); return d ? Number(d) : null; };
    const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const uid = p => `${p}-${Date.now()}-${Math.floor(Math.random()*9999)}`;
