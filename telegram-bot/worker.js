// Production OS — Telegram-бот (Cloudflare Worker)
// • любой текст боту → в Инбокс приложения
// • /task текст → в главные задачи на сегодня (если их меньше 3)
// • /plan — план на сегодня, /tomorrow — что завтра, /money — деньги за месяц
// • каждое утро (09:00 по Еревану) — план дня; вечером (20:00) — напоминание о завтрашнем
//
// Секреты задаются в настройках Worker (не в коде!):
//   BOT_TOKEN       — токен от @BotFather
//   WEBHOOK_SECRET  — любая длинная случайная строка
//   FIREBASE_SA     — содержимое JSON-ключа сервисного аккаунта Firebase
//   OWNER_CHAT_ID   — твой chat id (бот сам подскажет его на /start)

const PROJECT_ID = 'production-os-ed70a';
const DB = `projects/${PROJECT_ID}/databases/(default)/documents`;
const DOC = `${DB}/production_os/main_state`;
const FS = 'https://firestore.googleapis.com/v1/';
const TZ_OFFSET_H = 4; // Армения, UTC+4 без перехода на летнее время

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const DAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);

    // Одноразовая настройка: открыть https://<worker>/setup?key=<WEBHOOK_SECRET>
    if (url.pathname === '/setup') {
      if (url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      const hook = await tg(env, 'setWebhook', { url: `${url.origin}/tg`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] });
      const cmds = await tg(env, 'setMyCommands', { commands: [
        { command: 'plan', description: 'План на сегодня' },
        { command: 'tomorrow', description: 'Что завтра' },
        { command: 'task', description: 'Добавить главную задачу на сегодня' },
        { command: 'money', description: 'Деньги за месяц' },
        { command: 'help', description: 'Как пользоваться' }
      ] });
      return json({ webhook: hook, commands: cmds });
    }

    if (url.pathname === '/tg' && req.method === 'POST') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      const update = await req.json();
      ctx.waitUntil(handleUpdate(update, env).catch(err => console.error(err)));
      return new Response('ok');
    }

    return new Response('Production OS bot is running');
  },

  async scheduled(event, env, ctx) {
    const evening = event.cron.includes(' 16 ');
    ctx.waitUntil((async () => {
      const data = await readState(env);
      const text = evening ? buildTomorrow(data, true) : buildPlan(data, true);
      if (text) await send(env, env.OWNER_CHAT_ID, text);
    })());
  }
};

// ---------- Сообщения ----------
async function handleUpdate(update, env) {
  const msg = update.message;
  if (!msg || typeof msg.text !== 'string') return;
  const chatId = String(msg.chat.id);
  const text = msg.text.trim();

  if (chatId !== String(env.OWNER_CHAT_ID || '')) {
    await send(env, chatId, `Это личный бот Production OS.\nТвой chat id: ${chatId}\n(вставь его в OWNER_CHAT_ID в настройках Worker)`);
    return;
  }

  const [cmdRaw, ...rest] = text.split(' ');
  const cmd = cmdRaw.startsWith('/') ? cmdRaw.split('@')[0].toLowerCase() : '';
  const arg = rest.join(' ').trim();

  if (cmd === '/start' || cmd === '/help') {
    return send(env, chatId, 'Production OS 🤝\n\n• Просто напиши мысль — она попадёт в Инбокс\n• /task текст — главная задача на сегодня\n• /plan — план на сегодня\n• /tomorrow — что завтра\n• /money — деньги за месяц\n\nКаждое утро в 9:00 пришлю план дня, а в 20:00 — напоминание о завтрашнем.');
  }
  if (cmd === '/plan' || cmd === '/today') return send(env, chatId, buildPlan(await readState(env), false));
  if (cmd === '/tomorrow') return send(env, chatId, buildTomorrow(await readState(env), false) || 'Завтра ничего не запланировано 🙌');
  if (cmd === '/money') return send(env, chatId, buildMoney(await readState(env)));
  if (cmd === '/task') {
    if (!arg) return send(env, chatId, 'Напиши так: /task Отправить смету клиенту');
    const data = await readState(env);
    if ((data.tasks || []).length >= 3) {
      await appendTo(env, 'inbox', { id: uid('in'), text: arg, source: 'telegram' });
      return send(env, chatId, 'На сегодня уже 3 главные задачи — записал в Инбокс.');
    }
    await appendTo(env, 'tasks', { id: uid('t'), title: arg, done: false });
    return send(env, chatId, `✅ Задача на сегодня: ${arg}`);
  }
  if (cmd) return send(env, chatId, 'Не знаю такую команду. /help — список.');

  await appendTo(env, 'inbox', { id: uid('in'), text, source: 'telegram' });
  return send(env, chatId, '📥 Записал в Инбокс');
}

// ---------- Тексты ----------
function today(offsetDays = 0) {
  return new Date(Date.now() + TZ_OFFSET_H * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
}
function longDate(iso) { const d = new Date(iso + 'T12:00:00Z'); return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; }
function shortDate(iso) { return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`; }
function days(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400e3); }
function money(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏'; }
const isDone = p => ['Сдано', 'Релиз'].includes(p.status);

function shootLine(s, data) {
  const ms = (s.models || []).map(b => (data.models || []).find(m => m.id === b.modelId)).filter(Boolean).map(m => m.name);
  const eq = s.equipment || [];
  const notPacked = eq.filter(x => !x.packed).length;
  return `🎬 ${s.title}${s.callTime ? ' — сбор ' + s.callTime : ''}${s.location ? ', ' + s.location : ''}`
    + (ms.length ? `\n   модели: ${ms.join(', ')}` : '')
    + (eq.length ? `\n   техника: собрано ${eq.length - notPacked}/${eq.length}` : '');
}

function buildPlan(data, isCron) {
  const t = today();
  const out = [`☀️ ${isCron ? 'Доброе утро! ' : ''}${longDate(t)}`];

  const tasks = data.tasks || [];
  out.push('', tasks.length ? '🎯 Главные задачи:' : '🎯 Главных задач пока нет — выбери до трёх.');
  tasks.forEach(x => out.push(`${x.done ? '✅' : '▫️'} ${x.title}`));

  const shoots = (data.shoots || []).filter(s => s.date === t && s.status !== 'Отменена');
  if (shoots.length) { out.push('', 'Съёмки сегодня:'); shoots.forEach(s => out.push(shootLine(s, data))); }

  const evs = (data.events || []).filter(e => e.date === t).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  if (evs.length) { out.push('', '📅 События:'); evs.forEach(e => out.push(`• ${e.time ? e.time + ' ' : ''}${e.title}`)); }

  const dl = (data.projects || []).filter(p => p.deadline && !isDone(p) && days(t, p.deadline) <= 3).sort((a, b) => a.deadline.localeCompare(b.deadline));
  if (dl.length) {
    out.push('', '⏰ Дедлайны:');
    dl.forEach(p => { const d = days(t, p.deadline); out.push(`• ${p.name} — ${d < 0 ? 'просрочен на ' + (-d) + ' дн' : d === 0 ? 'сегодня' : d === 1 ? 'завтра' : 'через ' + d + ' дн'}`); });
  }

  const due = (data.debts || []).filter(d => d.type === 'receivable' && !d.paid && d.dueDate && days(t, d.dueDate) <= 3);
  if (due.length) { out.push('', '💰 Ждём оплату:'); due.forEach(d => out.push(`• ${d.who} — ${money(d.amountAmd)} (${days(t, d.dueDate) < 0 ? 'просрочено' : 'до ' + shortDate(d.dueDate)})`)); }

  let owe = 0; (data.shoots || []).forEach(s => { if (s.status !== 'Отменена') (s.models || []).forEach(b => { if (!b.paid) owe += Number(b.fee) || 0; }); });
  if (owe) out.push('', `📸 Должен моделям: ${money(owe)}`);

  const inbox = (data.inbox || []).length;
  if (inbox) out.push('', `📥 В инбоксе: ${inbox}`);
  return out.join('\n');
}

function buildTomorrow(data, isCron) {
  const t = today(), tm = today(1);
  const out = [`🌙 Завтра, ${longDate(tm)}`];
  let any = false;

  const shoots = (data.shoots || []).filter(s => s.date === tm && s.status !== 'Отменена');
  if (shoots.length) { any = true; out.push('', 'Съёмки:'); shoots.forEach(s => out.push(shootLine(s, data))); out.push('Проверь технику и зарядку аккумуляторов 🔋'); }

  const evs = (data.events || []).filter(e => e.date === tm);
  if (evs.length) { any = true; out.push('', '📅 События:'); evs.forEach(e => out.push(`• ${e.time ? e.time + ' ' : ''}${e.title}`)); }

  const dl = (data.projects || []).filter(p => p.deadline === tm && !isDone(p));
  if (dl.length) { any = true; out.push('', '⏰ Дедлайн завтра:'); dl.forEach(p => out.push(`• ${p.name}`)); }

  const due = (data.debts || []).filter(d => d.type === 'receivable' && !d.paid && d.dueDate === tm);
  if (due.length) { any = true; out.push('', '💰 Срок оплаты завтра:'); due.forEach(d => out.push(`• ${d.who} — ${money(d.amountAmd)}`)); }

  if (!any) return '';
  return out.join('\n');
}

function buildMoney(data) {
  const mk = today().slice(0, 7);
  const tx = (data.transactions || []).filter(x => String(x.date || '').startsWith(mk));
  const inc = tx.filter(x => x.kind === 'income').reduce((a, x) => a + (Number(x.amountAmd) || 0), 0);
  const exp = tx.filter(x => x.kind === 'expense').reduce((a, x) => a + (Number(x.amountAmd) || 0), 0);
  const unpaid = (data.debts || []).filter(d => d.type === 'receivable' && !d.paid).reduce((a, d) => a + (Number(d.amountAmd) || 0), 0);
  return `💰 ${MONTHS_NOM[Number(mk.slice(5, 7)) - 1]} ${mk.slice(0, 4)}\n\nДоход: ${money(inc)}\nРасход: ${money(exp)}\nПрибыль: ${money(inc - exp)}\n\nЖдём оплаты: ${money(unpaid)}`;
}

// ---------- Firestore ----------
async function readState(env) {
  const fields = ['tasks', 'inbox', 'events', 'shoots', 'projects', 'debts', 'transactions', 'models'];
  const qs = fields.map(f => 'mask.fieldPaths=' + f).join('&');
  const res = await fetch(`${FS}${DOC}?${qs}`, { headers: { Authorization: 'Bearer ' + await accessToken(env) } });
  if (!res.ok) throw new Error('firestore read ' + res.status + ' ' + await res.text());
  const doc = await res.json();
  return fromFields(doc.fields || {});
}

// Атомарно дописать элемент в массив (inbox / tasks) и сменить _writeId,
// чтобы открытое приложение сразу подтянуло изменение
async function appendTo(env, field, item) {
  item.createdAt = new Date().toISOString();
  const body = { writes: [{
    update: { name: DOC, fields: { _writeId: { stringValue: uid('tg') }, _updatedAt: { integerValue: String(Date.now()) } } },
    updateMask: { fieldPaths: ['_writeId', '_updatedAt'] },
    updateTransforms: [{ fieldPath: field, appendMissingElements: { values: [toValue(item)] } }]
  }] };
  const res = await fetch(`${FS}${DB}:commit`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await accessToken(env), 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('firestore write ' + res.status + ' ' + await res.text());
}

function fromValue(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields || {});
  return null;
}
function fromFields(f) { const o = {}; for (const k in f) o[k] = fromValue(f[k]); return o; }
function toValue(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(toValue) } };
  if (typeof x === 'object') { const fields = {}; for (const k in x) fields[k] = toValue(x[k]); return { mapValue: { fields } }; }
  return { stringValue: String(x) };
}

// ---------- Доступ Google (сервисный аккаунт → OAuth-токен) ----------
let tokenCache = { token: '', exp: 0 };
async function accessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache.token && tokenCache.exp - 60 > now) return tokenCache.token;
  const sa = JSON.parse(env.FIREBASE_SA);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  })}`;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${b64url(sig)}`
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('google auth failed: ' + JSON.stringify(j));
  tokenCache = { token: j.access_token, exp: now + (j.expires_in || 3600) };
  return tokenCache.token;
}
function b64url(bytes) { let s = ''; bytes.forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }

// ---------- Telegram ----------
async function tg(env, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  return res.json();
}
function send(env, chatId, text) { return tg(env, 'sendMessage', { chat_id: chatId, text, disable_web_page_preview: true }); }
function uid(p) { return `${p}-${Date.now()}-${Math.floor(Math.random() * 10000)}`; }
function json(o) { return new Response(JSON.stringify(o, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8' } }); }
