// Production OS — Telegram-бот (Cloudflare Worker), версия 2
//
// Тебе (владельцу):
//   • любой текст → в Инбокс;  /task текст → главная задача на сегодня
//   • /plan, /tomorrow, /money — сводки;  в 9:00 план дня, в 20:00 — что завтра
//   • запись звонка (аудио/голосовое/файл) → расшифровка + резюме → раздел «Звонки»
//   • /send Папа текст — бот напишет контакту с подписью «отправлено через Production OS»
//   • ответ (reply) на пересланное сообщение контакта → уйдёт ему же;  /contacts — список
// Другим людям: приветствие; их сообщения бот пересылает тебе.
// Каждую минуту: обработка очереди звонков + сторож трекера фокуса.
//
// Секреты Worker (Settings → Variables and secrets):
//   BOT_TOKEN, WEBHOOK_SECRET, FIREBASE_SA, OWNER_CHAT_ID       — обязательные
//   ELEVENLABS_API_KEY   — расшифровка звонков (ElevenLabs Scribe)
//   ANTHROPIC_API_KEY    — резюме звонков (Claude)
//   OWNER_NAME           — подпись в сообщениях (по умолчанию «Пето»)
// Расписания (Settings → Trigger events → Cron): 0 5 * * *  ·  0 16 * * *  ·  * * * * *

const PROJECT_ID = 'production-os-ed70a';
const DB = `projects/${PROJECT_ID}/databases/(default)/documents`;
const DOC = `${DB}/production_os/main_state`;
const TRACKER = `${DB}/production_os/pc_tracker`;
const FS = 'https://firestore.googleapis.com/v1/';
const APP_URL = 'https://cyberwolf15-commits.github.io/production-os/v2/';
const TZ_OFFSET_H = 4; // Армения, UTC+4 без перехода на летнее время
const STT_MODEL = 'scribe_v3';
const STT_LANGUAGE = 'hy';
const CLAUDE_MODEL = 'claude-sonnet-5-6';
const TG_FILE_LIMIT = 20 * 1024 * 1024; // боты Telegram скачивают файлы до 20 МБ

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
      await tg(env, 'deleteMyCommands', {}); // гостям не показываем меню команд владельца
      const cmds = await tg(env, 'setMyCommands', { commands: [
        { command: 'plan', description: 'План на сегодня' },
        { command: 'tomorrow', description: 'Что завтра' },
        { command: 'task', description: 'Главная задача на сегодня' },
        { command: 'money', description: 'Деньги за месяц' },
        { command: 'send', description: 'Написать контакту: /send Папа текст' },
        { command: 'contacts', description: 'Мои контакты' },
        { command: 'help', description: 'Как пользоваться' }
      ], scope: { type: 'chat', chat_id: Number(env.OWNER_CHAT_ID) || 0 } });
      return json({ webhook: hook, commands: cmds });
    }

    if (url.pathname === '/tg' && req.method === 'POST') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      const update = await req.json();
      ctx.waitUntil(handleUpdate(update, env).catch(async (err) => {
        console.error(err);
        try { await send(env, env.OWNER_CHAT_ID, '⚠️ Ошибка бота: ' + String(err && err.message || err).slice(0, 300)); } catch (e) {}
      }));
      return new Response('ok');
    }

    return new Response('Production OS bot is running');
  },

  async scheduled(event, env, ctx) {
    if (event.cron === '* * * * *') {
      ctx.waitUntil(everyMinute(env).catch(err => console.error(err)));
      return;
    }
    const evening = event.cron.includes(' 16 ');
    ctx.waitUntil((async () => {
      const data = await readState(env);
      const text = evening ? buildTomorrow(data, true) : buildPlan(data, true);
      if (text) await send(env, env.OWNER_CHAT_ID, text);
    })());
  }
};

// ---------- Входящие сообщения ----------
async function handleUpdate(update, env) {
  const msg = update.message;
  if (!msg) return;
  const chatId = String(msg.chat.id);
  const isOwner = chatId === String(env.OWNER_CHAT_ID || '');

  if (!isOwner) return handleGuest(msg, env);

  const audio = pickAudio(msg);
  if (audio) return queueCall(msg, audio, env);
  if (typeof msg.text !== 'string') return;
  const text = msg.text.trim();

  // Ответ на сообщение бота с меткой #id… — подписать новый контакт или ответить контакту
  const replied = msg.reply_to_message && (msg.reply_to_message.text || msg.reply_to_message.caption || '');
  const idMatch = replied && replied.match(/#id(-?\d+)/);
  if (idMatch && !text.startsWith('/')) {
    const targetId = idMatch[1];
    if (/Новый контакт/.test(replied)) return labelContact(env, chatId, targetId, text);
    return sendToContact(env, chatId, targetId, text);
  }

  const [cmdRaw, ...rest] = text.split(/\s+/);
  const cmd = cmdRaw.startsWith('/') ? cmdRaw.split('@')[0].toLowerCase() : '';
  const arg = text.slice(cmdRaw.length).trim();

  if (cmd === '/start' || cmd === '/help') {
    return send(env, chatId, 'Production OS 🤝\n\n• Просто напиши мысль — она попадёт в Инбокс\n• /task текст — главная задача на сегодня\n• /plan, /tomorrow, /money — сводки\n• Перешли запись звонка — пришлю расшифровку и резюме, сохраню в «Звонки»\n• /send Папа текст — напишу контакту от тебя\n• Ответь (reply) на пересланное сообщение контакта — отправлю ему\n• /contacts — список контактов\n\nКаждое утро в 9:00 — план дня, в 20:00 — напоминание о завтрашнем.');
  }
  if (cmd === '/plan' || cmd === '/today') return send(env, chatId, buildPlan(await readState(env), false));
  if (cmd === '/tomorrow') return send(env, chatId, buildTomorrow(await readState(env), false) || 'Завтра ничего не запланировано 🙌');
  if (cmd === '/money') return send(env, chatId, buildMoney(await readState(env)));
  if (cmd === '/contacts') return listContacts(env, chatId);
  if (cmd === '/send') return sendByLabel(env, chatId, arg);
  if (cmd === '/name') {
    const [id, ...lbl] = rest;
    if (!id || !lbl.length) return send(env, chatId, 'Так: /name 123456789 Папа');
    return labelContact(env, chatId, id, lbl.join(' '));
  }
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

// ---------- Контакты ----------
function personName(from) {
  return [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || 'Без имени';
}

async function getContacts(env) {
  const d = await readState(env, ['botContacts']);
  return Array.isArray(d.botContacts) ? d.botContacts : [];
}

async function saveContacts(env, list) {
  await patchDoc(env, DOC, { botContacts: list, _writeId: uid('tg'), _updatedAt: Date.now() });
}

async function handleGuest(msg, env) {
  const from = msg.from || msg.chat;
  const id = String(msg.chat.id);
  const owner = env.OWNER_NAME || 'Пето';
  const contacts = await getContacts(env);
  let c = contacts.find(x => String(x.chatId) === id);
  if (!c) {
    c = { chatId: id, name: personName(from), username: from.username || '', label: '', addedAt: new Date().toISOString() };
    contacts.push(c);
    await saveContacts(env, contacts);
    await send(env, env.OWNER_CHAT_ID, `👤 Новый контакт: ${c.name}${c.username ? ' (@' + c.username + ')' : ''}\n#id${id}\n\nОтветь на это сообщение именем (например «Папа»), чтобы подписать.`);
  }
  const text = msg.text || msg.caption || '';
  if (text.startsWith('/start')) {
    return send(env, id, `Здравствуйте! Это бот ${owner} 🤖 (Production OS).\nСюда ${owner} может присылать вам сообщения. Если напишете сюда — он получит.`);
  }
  const who = c.label || c.name;
  if (text) await send(env, env.OWNER_CHAT_ID, `💬 ${who}: ${text}\n#id${id}\n(ответь на это сообщение — отправлю ${who})`);
  else await send(env, env.OWNER_CHAT_ID, `💬 ${who} прислал(а) файл или фото — бот пересылает только текст.\n#id${id}`);
  return send(env, id, `Передал ${owner} 👍`);
}

async function labelContact(env, ownerChat, targetId, label) {
  label = label.trim().slice(0, 40);
  const contacts = await getContacts(env);
  const c = contacts.find(x => String(x.chatId) === String(targetId));
  if (!c) return send(env, ownerChat, 'Не нашёл такой контакт.');
  if (contacts.some(x => x !== c && (x.label || '').toLowerCase() === label.toLowerCase())) return send(env, ownerChat, `Имя «${label}» уже занято другим контактом.`);
  c.label = label;
  await saveContacts(env, contacts);
  return send(env, ownerChat, `✅ ${c.name} теперь «${label}». Пиши: /send ${label.split(' ')[0]} текст`);
}

async function listContacts(env, ownerChat) {
  const contacts = await getContacts(env);
  if (!contacts.length) return send(env, ownerChat, 'Контактов пока нет. Попроси человека открыть твоего бота и нажать Start.');
  return send(env, ownerChat, '👥 Контакты:\n' + contacts.map(c => `• ${c.label || '(без имени)'} — ${c.name}${c.username ? ' @' + c.username : ''}`).join('\n'));
}

async function sendByLabel(env, ownerChat, arg) {
  if (!arg) return send(env, ownerChat, 'Так: /send Папа Новый LAN-кабель не работает');
  const contacts = await getContacts(env);
  const low = arg.toLowerCase();
  // самое длинное подходящее имя в начале текста («Папа», «Мама Аня»…)
  const c = contacts.filter(x => x.label && (low === x.label.toLowerCase() || low.startsWith(x.label.toLowerCase() + ' ')))
    .sort((a, b) => b.label.length - a.label.length)[0];
  if (!c) {
    const names = contacts.filter(x => x.label).map(x => x.label).join(', ');
    return send(env, ownerChat, `Не нашёл контакт. ${names ? 'Есть: ' + names : 'Сначала человек должен нажать Start у бота, а ты — подписать его.'}`);
  }
  const text = arg.slice(c.label.length).trim();
  if (!text) return send(env, ownerChat, `Что написать ${c.label}? Так: /send ${c.label} текст`);
  return sendToContact(env, ownerChat, c.chatId, text);
}

async function sendToContact(env, ownerChat, targetId, text) {
  const contacts = await getContacts(env);
  const c = contacts.find(x => String(x.chatId) === String(targetId));
  const who = c ? (c.label || c.name) : targetId;
  const owner = env.OWNER_NAME || 'Пето';
  const res = await send(env, targetId, `${text}\n\n— ${owner} 🤖 отправлено через Production OS`);
  if (!res || !res.ok) return send(env, ownerChat, `❌ Не отправилось ${who}: ${res && res.description ? res.description : 'ошибка Telegram'}`);
  return send(env, ownerChat, `✅ Отправлено: ${who}`);
}

// ---------- Звонки ----------
function pickAudio(msg) {
  if (msg.voice) return { ...msg.voice, file_name: 'voice.ogg', mime_type: msg.voice.mime_type || 'audio/ogg' };
  if (msg.audio) return msg.audio;
  const d = msg.document;
  if (d && ((d.mime_type || '').startsWith('audio/') || /\.(mp3|m4a|aac|amr|wav|ogg|opus|3gp|flac|mp4)$/i.test(d.file_name || ''))) return d;
  return null;
}

async function queueCall(msg, audio, env) {
  const chatId = String(msg.chat.id);
  if (audio.file_size && audio.file_size > TG_FILE_LIMIT) {
    return send(env, chatId, `Файл ${(audio.file_size / 1048576).toFixed(1)} МБ — Telegram даёт ботам скачивать только до 20 МБ. Сожми запись или раздели на части.`);
  }
  if (!env.ELEVENLABS_API_KEY) return send(env, chatId, 'Для расшифровки звонков добавь секрет ELEVENLABS_API_KEY в настройках Worker.');
  const id = 'call_' + String(audio.file_unique_id || Date.now()).replace(/[^A-Za-z0-9_-]/g, '');
  const existing = await getDoc(env, `${DB}/production_os/${id}`, ['status']);
  if (existing) return send(env, chatId, existing.status === 'done' ? 'Эта запись уже есть в «Звонках».' : 'Эта запись уже в очереди.');
  await patchDoc(env, `${DB}/production_os/${id}`, {
    kind: 'call', status: 'queued', fileId: audio.file_id, fileName: audio.file_name || audio.title || 'audio',
    mime: audio.mime_type || '', durationSec: Number(audio.duration) || 0, fileSize: Number(audio.file_size) || 0,
    caption: msg.caption || '', chatId, createdAt: new Date().toISOString()
  });
  const mins = audio.duration ? ` (${Math.max(1, Math.round(audio.duration / 60))} мин)` : '';
  return send(env, chatId, `🎧 Получил запись${mins}. Расшифрую в течение 1–3 минут и пришлю резюме.${msg.caption ? '' : '\nСовет: в подписи к файлу можно указать, с кем разговор — так точнее привяжу к клиенту.'}`);
}

async function everyMinute(env) {
  await trackerWatchdog(env).catch(e => console.error('watchdog', e));
  await processNextCall(env).catch(e => console.error('calls', e));
}

async function trackerWatchdog(env) {
  const t = await getDoc(env, TRACKER, ['trackingActive', 'sessionEndsAt', 'sessionStartedAt']);
  if (!t || !t.trackingActive) return;
  const now = Date.now();
  const ends = Number(t.sessionEndsAt) || 0;
  const started = Number(t.sessionStartedAt) || 0;
  const overdue = ends ? now > ends + 2 * 60 * 1000 : (started && now - started > 2 * 3600 * 1000);
  if (overdue) {
    await patchDoc(env, TRACKER, { trackingActive: false, sessionEndsAt: null, autoStoppedAt: now });
    console.log('tracker auto-stopped');
  }
}

async function processNextCall(env) {
  if (!env.ELEVENLABS_API_KEY) return;
  const job = await queryOne(env, 'status', 'queued');
  if (!job) return;
  const path = `${DB}/production_os/${job.id}`;
  await patchDoc(env, path, { status: 'processing', startedAt: new Date().toISOString() });
  try {
    const transcript = await transcribe(env, job);
    const data = await readState(env, ['clients', 'projects', 'botContacts']);
    const summary = env.ANTHROPIC_API_KEY ? await summarize(env, transcript, job, data) : null;
    const now = new Date(Date.now() + TZ_OFFSET_H * 3600e3);
    const entry = {
      id: job.id,
      date: now.toISOString().slice(0, 10),
      time: now.toISOString().slice(11, 16),
      durationSec: transcript.durationSec || job.durationSec || 0,
      title: (summary && summary.title) || job.caption || 'Звонок',
      who: (summary && summary.who) || job.caption || '',
      summary: (summary && summary.summary) || transcript.text.slice(0, 400),
      agreements: (summary && summary.agreements) || [],
      tasks: (summary && summary.tasks) || [],
      money: (summary && summary.money) || [],
      dates: (summary && summary.dates) || [],
      clientId: (summary && summary.clientId) || '',
      projectId: (summary && summary.projectId) || '',
      language: transcript.language || ''
    };
    await patchDoc(env, path, { status: 'done', processedAt: new Date().toISOString(), transcript: transcript.text, speakers: transcript.speakers, entry });
    await appendTo(env, 'calls', entry);
    const lines = [`📞 ${entry.title}`, entry.who ? `👤 ${entry.who}` : '', '', entry.summary];
    if (entry.agreements.length) lines.push('', '🤝 Договорились:', ...entry.agreements.map(x => '• ' + x));
    if (entry.money.length) lines.push('', '💰 Деньги:', ...entry.money.map(x => '• ' + x));
    if (entry.dates.length) lines.push('', '📅 Сроки:', ...entry.dates.map(x => '• ' + x));
    if (entry.tasks.length) lines.push('', '✅ Задачи:', ...entry.tasks.map(x => '• ' + x));
    if (!summary) lines.push('', '(Резюме не сделано: добавь секрет ANTHROPIC_API_KEY)');
    lines.push('', `Полная расшифровка: ${APP_URL}#call=${job.id}`);
    await send(env, job.chatId, lines.filter((x, i) => x !== '' || i > 0).join('\n').slice(0, 4000));
  } catch (e) {
    await patchDoc(env, path, { status: 'error', error: String(e && e.message || e).slice(0, 500) });
    await send(env, job.chatId, '⚠️ Не получилось расшифровать запись: ' + String(e && e.message || e).slice(0, 300));
  }
}

// Скачать файл из Telegram и потоком отдать в ElevenLabs (без копирования в память)
async function transcribe(env, job) {
  const f = await tg(env, 'getFile', { file_id: job.fileId });
  if (!f.ok) throw new Error('Telegram getFile: ' + (f.description || 'ошибка'));
  const dl = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
  if (!dl.ok) throw new Error('скачивание из Telegram: ' + dl.status);

  const enc = new TextEncoder();
  const boundary = '----pos' + Date.now();
  const fields = { model_id: env.STT_MODEL || STT_MODEL, language_code: env.STT_LANGUAGE || STT_LANGUAGE, diarize: 'true', tag_audio_events: 'false', timestamps_granularity: 'word' };
  let head = '';
  for (const k in fields) head += `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${fields[k]}\r\n`;
  const fname = (job.fileName || 'audio').replace(/["\r\n]/g, '');
  head += `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fname}"\r\nContent-Type: ${job.mime || 'application/octet-stream'}\r\n\r\n`;
  const headB = enc.encode(head), tailB = enc.encode(`\r\n--${boundary}--\r\n`);
  const size = Number(dl.headers.get('content-length')) || Number(f.result.file_size) || 0;
  const { readable, writable } = (typeof FixedLengthStream === 'function' && size)
    ? new FixedLengthStream(headB.length + size + tailB.length) : new TransformStream();
  (async () => {
    const w = writable.getWriter(); await w.write(headB); w.releaseLock();
    await dl.body.pipeTo(writable, { preventClose: true });
    const w2 = writable.getWriter(); await w2.write(tailB); await w2.close();
  })().catch(e => console.error('stream', e));

  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'POST',
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: readable
  });
  if (!res.ok) throw new Error('ElevenLabs ' + res.status + ': ' + (await res.text()).slice(0, 200));
  const j = await res.json();

  // Склеиваем слова по говорящим: «Собеседник 1: …»
  const words = Array.isArray(j.words) ? j.words.filter(w => w.type !== 'spacing' || w.text) : [];
  const turns = [];
  let lastEnd = 0;
  words.forEach(w => {
    if (w.type === 'audio_event') return;
    const sp = w.speaker_id || 'speaker_0';
    if (!turns.length || turns[turns.length - 1].speaker !== sp) turns.push({ speaker: sp, start: w.start || 0, text: '' });
    turns[turns.length - 1].text += w.text;
    if (w.end) lastEnd = Math.max(lastEnd, w.end);
  });
  const ids = [...new Set(turns.map(t => t.speaker))];
  const speakers = turns.map(t => ({ s: ids.indexOf(t.speaker) + 1, t: Math.round(t.start), text: t.text.trim() })).filter(t => t.text);
  const text = speakers.length > 1 || ids.length > 1
    ? speakers.map(t => `Собеседник ${t.s}: ${t.text}`).join('\n')
    : (j.text || '').trim();
  if (!text) throw new Error('в записи не распознана речь');
  return { text, speakers, language: j.language_code || '', durationSec: Math.round(lastEnd) };
}

async function summarize(env, transcript, job, data) {
  const clients = (data.clients || []).map(c => ({ id: c.id, name: c.company || c.contact || '' })).filter(c => c.name).slice(0, 80);
  const projects = (data.projects || []).map(p => ({ id: p.id, name: p.name, client: p.client || '' })).slice(0, 80);
  const prompt = `Это расшифровка телефонного разговора (скорее всего на армянском, возможны русские слова). Владелец записи — видеограф/продюсер Пето.
${job.caption ? `Подпись владельца к записи: «${job.caption}».\n` : ''}Клиенты в его базе: ${JSON.stringify(clients)}
Проекты: ${JSON.stringify(projects)}

Расшифровка:
"""
${transcript.text.slice(0, 60000)}
"""

Ответь ТОЛЬКО JSON-объектом на русском языке:
{"title": "короткая тема разговора, до 60 символов",
 "who": "с кем разговор (имя/компания, если понятно, иначе пусто)",
 "summary": "суть в 2–4 предложениях",
 "agreements": ["о чём договорились"],
 "money": ["суммы, цены, бюджеты с контекстом"],
 "dates": ["сроки и даты с контекстом"],
 "tasks": ["что Пето нужно сделать после звонка"],
 "clientId": "id клиента из списка, если разговор точно с ним, иначе пусто",
 "projectId": "id проекта из списка, если разговор точно о нём, иначе пусто"}
Пустые списки — []. Ничего не выдумывай: только то, что есть в разговоре.`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.CLAUDE_MODEL || CLAUDE_MODEL, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] })
  });
  if (!res.ok) { console.error('claude', res.status, await res.text()); return null; }
  const j = await res.json();
  const raw = (j.content || []).map(c => c.text || '').join('');
  try {
    const o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    const arr = (x) => Array.isArray(x) ? x.map(String).filter(Boolean).slice(0, 12) : [];
    const ok = (id, list) => list.some(x => x.id === id) ? id : '';
    return { title: String(o.title || '').slice(0, 80), who: String(o.who || '').slice(0, 80), summary: String(o.summary || '').slice(0, 1200),
      agreements: arr(o.agreements), money: arr(o.money), dates: arr(o.dates), tasks: arr(o.tasks),
      clientId: ok(o.clientId, clients), projectId: ok(o.projectId, projects) };
  } catch (e) { console.error('claude json', raw.slice(0, 300)); return null; }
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
const STATE_FIELDS = ['tasks', 'inbox', 'events', 'shoots', 'projects', 'debts', 'transactions', 'models'];

async function authHeaders(env, json = false) {
  const h = { Authorization: 'Bearer ' + await accessToken(env) };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

async function getDoc(env, path, fields) {
  const qs = (fields || []).map(f => 'mask.fieldPaths=' + encodeURIComponent(f)).join('&');
  const res = await fetch(`${FS}${path}${qs ? '?' + qs : ''}`, { headers: await authHeaders(env) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('firestore read ' + res.status + ' ' + (await res.text()).slice(0, 200));
  const doc = await res.json();
  return fromFields(doc.fields || {});
}

async function readState(env, fields = STATE_FIELDS) {
  return (await getDoc(env, DOC, fields)) || {};
}

// Записать только указанные поля документа (создаст документ, если его нет)
async function patchDoc(env, path, obj) {
  const mask = Object.keys(obj).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  const fields = {};
  for (const k in obj) fields[k] = toValue(obj[k]);
  const res = await fetch(`${FS}${path}?${mask}`, { method: 'PATCH', headers: await authHeaders(env, true), body: JSON.stringify({ fields }) });
  if (!res.ok) throw new Error('firestore write ' + res.status + ' ' + (await res.text()).slice(0, 200));
}

// Первый документ коллекции production_os с полем field == value
async function queryOne(env, field, value) {
  const res = await fetch(`${FS}${DB}:runQuery`, {
    method: 'POST', headers: await authHeaders(env, true),
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: 'production_os' }],
      where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: toValue(value) } },
      limit: 1
    } })
  });
  if (!res.ok) throw new Error('firestore query ' + res.status + ' ' + (await res.text()).slice(0, 200));
  const rows = await res.json();
  const doc = (rows || []).find(r => r.document);
  if (!doc) return null;
  return { id: doc.document.name.split('/').pop(), ...fromFields(doc.document.fields || {}) };
}

// Атомарно дописать элемент в массив main_state и сменить _writeId,
// чтобы открытое приложение сразу подтянуло изменение
async function appendTo(env, field, item) {
  item.createdAt = item.createdAt || new Date().toISOString();
  const body = { writes: [{
    update: { name: DOC, fields: { _writeId: { stringValue: uid('tg') }, _updatedAt: { integerValue: String(Date.now()) } } },
    updateMask: { fieldPaths: ['_writeId', '_updatedAt'] },
    updateTransforms: [{ fieldPath: field, appendMissingElements: { values: [toValue(item)] } }]
  }] };
  const res = await fetch(`${FS}${DB}:commit`, { method: 'POST', headers: await authHeaders(env, true), body: JSON.stringify(body) });
  if (!res.ok) throw new Error('firestore write ' + res.status + ' ' + (await res.text()).slice(0, 200));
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
