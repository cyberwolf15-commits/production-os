    // ===== v2: внешние сервисы без ключей =====
    // Курсы ЦБ Армении — Frankfurter (провайдер CBA), запасной вариант — open.er-api.com
    // Погода, восход/закат — Open-Meteo; поиск места — Open-Meteo Geocoding

    const FX_CACHE_KEY = 'pos_fx_cba';
    const FX_FALLBACK = { USD: 390, EUR: 420, RUB: 4.5 };
    const fx = { rates: null, date: '', source: '', loading: false };

    (function loadFxCache() {
      try {
        const c = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || 'null');
        if (c && c.rates) Object.assign(fx, c);
      } catch (e) {}
    })();

    function fxRate(cur) {
      if (!cur || cur === 'AMD') return 1;
      const r = fx.rates && fx.rates[cur];
      return r ? Math.round(r * 100) / 100 : (FX_FALLBACK[cur] || 1);
    }

    function fxLabel() {
      if (!fx.rates) return 'курс по умолчанию (нет связи с ЦБ)';
      const d = fx.date ? fx.date.slice(8, 10) + '.' + fx.date.slice(5, 7) : '';
      return `${fx.source === 'CBA' ? 'курс ЦБ РА' : 'рыночный курс'}${d ? ' на ' + d : ''}`;
    }

    async function refreshFx(force = false) {
      if (fx.loading) return;
      const today = todayIso();
      if (!force && fx.rates && fx.fetchedOn === today) return;
      fx.loading = true;
      try {
        let rates = null, date = '', source = '';
        try {
          const res = await fetch('https://api.frankfurter.dev/v2/providers/cba/rates');
          if (!res.ok) throw new Error('cba ' + res.status);
          const arr = await res.json();
          const list = Array.isArray(arr) ? arr : (arr.rates || []);
          const byQuote = {};
          list.forEach(x => { if (x && x.quote) byQuote[x.quote] = Number(x.rate); if (x && x.date) date = x.date; });
          const base = (list[0] && list[0].base) || 'EUR';
          byQuote[base] = 1;
          if (!byQuote.AMD) throw new Error('no AMD');
          rates = {};
          ['USD', 'EUR', 'RUB', 'GBP', 'GEL'].forEach(c => { if (byQuote[c]) rates[c] = byQuote.AMD / byQuote[c]; });
          source = 'CBA';
        } catch (e) {
          const res = await fetch('https://open.er-api.com/v6/latest/AMD');
          const j = await res.json();
          if (!j || !j.rates) throw e;
          rates = {};
          ['USD', 'EUR', 'RUB', 'GBP', 'GEL'].forEach(c => { if (j.rates[c]) rates[c] = 1 / j.rates[c]; });
          date = (j.time_last_update_utc ? new Date(j.time_last_update_utc) : new Date()).toISOString().slice(0, 10);
          source = 'market';
        }
        Object.assign(fx, { rates, date, source, fetchedOn: today });
        try { localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ rates, date, source, fetchedOn: today })); } catch (e) {}
        document.querySelectorAll('[data-fx-label]').forEach(el => { el.textContent = fxLabel(); });
      } catch (e) {
        // офлайн или сервис недоступен — остаются кэш или курс по умолчанию
      } finally {
        fx.loading = false;
      }
    }

    // Выбор валюты в форме: подставить курс и подпись источника
    function applyFxToForm(curSelectId, rateInputId) {
      const cur = document.getElementById(curSelectId).value;
      const inp = document.getElementById(rateInputId);
      if (inp) inp.value = fxRate(cur);
    }

    // ---------- Погода и солнце ----------
    const DEFAULT_PLACE = { name: 'Ереван', lat: 40.1792, lon: 44.4991 };
    const wxCache = {};

    const WMO = {
      0: ['Ясно', '☀️'], 1: ['Преимущественно ясно', '🌤'], 2: ['Переменная облачность', '⛅'], 3: ['Пасмурно', '☁️'],
      45: ['Туман', '🌫'], 48: ['Изморозь, туман', '🌫'], 51: ['Лёгкая морось', '🌦'], 53: ['Морось', '🌦'], 55: ['Сильная морось', '🌧'],
      56: ['Ледяная морось', '🌧'], 57: ['Ледяная морось', '🌧'], 61: ['Небольшой дождь', '🌦'], 63: ['Дождь', '🌧'], 65: ['Сильный дождь', '🌧'],
      66: ['Ледяной дождь', '🌧'], 67: ['Ледяной дождь', '🌧'], 71: ['Небольшой снег', '🌨'], 73: ['Снег', '🌨'], 75: ['Сильный снег', '❄️'],
      77: ['Снежная крупа', '🌨'], 80: ['Ливень', '🌦'], 81: ['Ливни', '🌧'], 82: ['Сильные ливни', '⛈'], 85: ['Снегопад', '🌨'], 86: ['Сильный снегопад', '❄️'],
      95: ['Гроза', '⛈'], 96: ['Гроза с градом', '⛈'], 99: ['Гроза с градом', '⛈']
    };
    const wmoText = (c) => (WMO[c] || ['—', '🌡'])[0];
    const wmoIcon = (c) => (WMO[c] || ['—', '🌡'])[1];

    // Восход/закат по координатам (формула NOAA) — работает без интернета и для любых дат
    function sunTimes(iso, lat, lon) {
      const rad = Math.PI / 180;
      const d = parseIso(iso);
      const start = new Date(d.getFullYear(), 0, 0);
      const N = Math.floor((d - start) / 86400000);
      const tz = -new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTimezoneOffset() / 60;
      const calc = (rising, zenith) => {
        const lngHour = lon / 15;
        const t = N + ((rising ? 6 : 18) - lngHour) / 24;
        const M = 0.9856 * t - 3.289;
        let L = M + 1.916 * Math.sin(M * rad) + 0.020 * Math.sin(2 * M * rad) + 282.634;
        L = (L + 360) % 360;
        let RA = Math.atan(0.91764 * Math.tan(L * rad)) / rad;
        RA = (RA + 360) % 360;
        RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15;
        const sinDec = 0.39782 * Math.sin(L * rad), cosDec = Math.cos(Math.asin(sinDec));
        const cosH = (Math.cos(zenith * rad) - sinDec * Math.sin(lat * rad)) / (cosDec * Math.cos(lat * rad));
        if (cosH > 1 || cosH < -1) return null;
        let H = rising ? 360 - Math.acos(cosH) / rad : Math.acos(cosH) / rad;
        H /= 15;
        const T = H + RA - 0.06571 * t - 6.622;
        let UT = (T - lngHour + 48) % 24;
        return (UT + tz + 24) % 24;
      };
      const toHM = (h) => h === null ? '—' : `${pad2(Math.floor(h))}:${pad2(Math.round((h % 1) * 60) % 60)}`;
      const sr = calc(true, 90.833), ss = calc(false, 90.833);
      return {
        sunrise: toHM(sr), sunset: toHM(ss),
        goldenMorning: sr === null ? '—' : `${toHM(sr)}–${toHM(sr + 1)}`,
        goldenEvening: ss === null ? '—' : `${toHM(ss - 1)}–${toHM(ss)}`,
        blueEvening: ss === null ? '—' : `${toHM(ss)}–${toHM(ss + 0.4)}`
      };
    }

    async function fetchWeather(lat, lon, iso) {
      const key = `${lat.toFixed(3)},${lon.toFixed(3)},${iso}`;
      if (wxCache[key] && (wxCache[key].data || wxCache[key].error || wxCache[key].loading)) return wxCache[key];
      const days = diffDays(todayIso(), iso);
      if (days < 0 || days > 15) { wxCache[key] = { error: days < 0 ? 'past' : 'far' }; return wxCache[key]; }
      wxCache[key] = { loading: true };
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
          + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset`
          + `&hourly=temperature_2m,weather_code,precipitation_probability,cloud_cover`
          + `&timezone=auto&start_date=${iso}&end_date=${iso}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('weather ' + res.status);
        const j = await res.json();
        wxCache[key] = { data: j };
      } catch (e) {
        wxCache[key] = { error: 'offline' };
      }
      return wxCache[key];
    }

    async function geocodePlace(q) {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=ru&format=json`);
      const j = await res.json();
      return (j.results || []).map(r => ({ name: [r.name, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
    }

    // Подтянуть курсы при запуске
    setTimeout(() => refreshFx(), 1500);
