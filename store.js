// Simple localStorage-backed store for EMS codes
(function () {
  // نسخة جديدة من التخزين: تُخزّن بصمة محتوى data.js مع البيانات،
  // وأي تغيير في data.js يجعل المتصفح يعتمد الملف الافتراضي تلقائياً.
  const STORAGE_KEY = 'hp1_ems_codes_v3';
  const SETTINGS_KEY = 'hp1_ems_settings_v2';
  const LEGACY_KEYS = ['hp1_ems_codes_v2', 'hp1_ems_settings_v1'];
  const ADMIN_KEY = 'hp1_ems_admin_v1';

  function getDefaults() {
    return (typeof EMS_CODES !== 'undefined' && Array.isArray(EMS_CODES))
      ? EMS_CODES.map(x => ({ name: x.name || '', discordId: x.discordId || '', code: x.code || '', rank: x.rank || '' }))
      : [];
  }

  function getDefaultSettings() {
    const d = (typeof EMS_SETTINGS !== 'undefined' && EMS_SETTINGS) ? EMS_SETTINGS : {};
    return {
      outfitCode: (d.outfitCode != null && String(d.outfitCode).trim() !== '') ? String(d.outfitCode) : 'EMS-001'
    };
  }

  // بصمة تتغير تلقائياً عند أي تعديل في data.js (أسماء/أكواد/رتب/كود اللبس)
  function dataSignature() {
    const parts = [getDefaultSettings().outfitCode];
    const defaults = getDefaults();
    for (let i = 0; i < defaults.length; i++) {
      const r = defaults[i];
      parts.push(r.name, r.discordId, r.code, r.rank);
    }
    const str = parts.join('\u0001');
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return String(h >>> 0);
  }

  function dropLegacy() {
    for (let i = 0; i < LEGACY_KEYS.length; i++) {
      try { localStorage.removeItem(LEGACY_KEYS[i]); } catch (e) {}
    }
  }

  function normalizeRecord(r) {
    return {
      name: (r && r.name != null) ? String(r.name) : '',
      discordId: (r && r.discordId != null) ? String(r.discordId) : '',
      code: (r && r.code != null) ? String(r.code) : '',
      rank: (r && r.rank != null) ? String(r.rank) : ''
    };
  }

  function normalizeSettings(s) {
    const d = getDefaultSettings();
    return {
      outfitCode: (s && s.outfitCode != null && String(s.outfitCode).trim() !== '') ? String(s.outfitCode).trim() : d.outfitCode
    };
  }

  function backfillRank(record, defaults) {
    const r = normalizeRecord(record);
    // الخانات الفارغة لا ترث رتبة مسعف آخر عند تغيّر رقم الكود بعد إعادة الترتيب
    if (!r.name && !r.discordId) return r;
    if (String(r.rank || '').trim() !== '') return r;
    const byCode = defaults.find(d => d.code && r.code && d.code.trim().toLowerCase() === r.code.trim().toLowerCase());
    if (byCode && byCode.rank) { r.rank = byCode.rank; return r; }
    const byName = defaults.find(d => d.name && r.name && d.name.trim() === r.name.trim());
    if (byName && byName.rank) { r.rank = byName.rank; return r; }
    return r;
  }

  /* ---------- مطابقة أسماء متسامحة مع الأخطاء ---------- */
  const AR_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g;

  function normalizeName(value) {
    return (value == null ? '' : String(value))
      .toLowerCase()
      .replace(AR_MARKS, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^\u0621-\u064Aa-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  // حذف المسافات: «عبد الله» = «عبدالله»
  function squeeze(text) {
    return text.replace(/\s+/g, '');
  }

  // حذف «ال» التعريف من بداية الكلمات الطويلة: «الشمري» = «شمري»
  function dropArticle(text) {
    return text.split(' ').map(function (word) {
      return (word.length > 4 && word.slice(0, 2) === 'ال') ? word.slice(2) : word;
    }).join(' ');
  }

  function editDistance(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = [], cur = [];
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const swap = prev; prev = cur; cur = swap;
    }
    return prev[n];
  }

  function scoreName(query, item) {
    const q = normalizeName(query);
    if (!q) return -1;

    const qc = squeeze(q);
    const qa = squeeze(dropArticle(q));
    const name = normalizeName(item && item.name);
    if (!name) return -1;
    const nc = squeeze(name);
    const na = squeeze(dropArticle(name));

    if (qc === nc || qa === na) return 100;
    if (nc.indexOf(qc) === 0 || na.indexOf(qa) === 0) return 90;

    // كل كلمات البحث موجودة بأي ترتيب
    const tokens = dropArticle(q).split(' ').filter(Boolean);
    if (tokens.length > 1 && tokens.every(function (t) { return na.indexOf(t) !== -1; })) return 85;

    if (nc.indexOf(qc) !== -1 || na.indexOf(qa) !== -1) return 80;

    // أخطاء إملائية بسيطة (حرف أو حرفان حسب طول الاسم)
    const d = Math.min(editDistance(qc, nc), editDistance(qa, na), editDistance(qc, na));
    const limit = qc.length >= 14 ? 3 : qc.length >= 9 ? 2 : qc.length >= 5 ? 1 : 0;
    if (d <= limit) return 75 - d * 5;

    return -1;
  }

  function findByDiscord(query, items) {
    const q = normalizeName(query);
    if (q.length < 2) return null;
    for (let i = 0; i < items.length; i++) {
      if (normalizeName(items[i] && items[i].discordId).indexOf(q) !== -1) return items[i];
    }
    return null;
  }

  window.EMSMatch = {
    normalize: normalizeName,
    score: scoreName,
    // كل المرشحين مرتبين بالأفضلية (لحالات تشابه الأسماء)
    search: function (query, list, limit) {
      const items = Array.isArray(list) ? list : [];
      const scored = [];
      for (let i = 0; i < items.length; i++) {
        const s = scoreName(query, items[i]);
        if (s >= 60) scored.push({ item: items[i], score: s });
      }
      if (!scored.length) {
        const byDiscord = findByDiscord(query, items);
        if (byDiscord) scored.push({ item: byDiscord, score: 60 });
      }
      scored.sort(function (a, b) { return b.score - a.score; });
      return limit ? scored.slice(0, limit) : scored;
    },
    find: function (query, list) {
      const results = window.EMSMatch.search(query, list, 1);
      return results.length ? results[0].item : null;
    }
  };

  window.EMSStore = {
    load() {
      const defaults = getDefaults();
      const sig = dataSignature();
      dropLegacy();
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved && saved.sig === sig && Array.isArray(saved.list)) {
            return saved.list.map(r => backfillRank(r, defaults));
          }
        }
      } catch (e) {}
      // البصمة مختلفة: بيانات localStorage قديمة → اعتماد data.js الجديد
      return defaults;
    },
    save(list) {
      const clean = Array.isArray(list) ? list.map(normalizeRecord) : [];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ sig: dataSignature(), list: clean }));
      } catch (e) {}
      return clean;
    },
    reset() {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      dropLegacy();
      return getDefaults();
    },
    loadSettings() {
      const sig = dataSignature();
      dropLegacy();
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved && saved.sig === sig && saved.settings) return normalizeSettings(saved.settings);
        }
      } catch (e) {}
      return getDefaultSettings();
    },
    saveSettings(settings) {
      const clean = normalizeSettings(settings);
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sig: dataSignature(), settings: clean }));
      } catch (e) {}
      return clean;
    },
    resetSettings() {
      try { localStorage.removeItem(SETTINGS_KEY); } catch (e) {}
      dropLegacy();
      return getDefaultSettings();
    },
    isAdminAuthed() {
      try { return sessionStorage.getItem(ADMIN_KEY) === '1'; } catch (e) { return false; }
    },
    setAdminAuthed(v) {
      try {
        if (v) sessionStorage.setItem(ADMIN_KEY, '1');
        else sessionStorage.removeItem(ADMIN_KEY);
      } catch (e) {}
    }
  };

  // وميض خفيف للأحرف أثناء الكتابة في أي حقل إدخال بالموقع
  document.addEventListener('input', function (event) {
    const el = event.target;
    if (!el || el.tagName !== 'INPUT') return;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (type !== 'text' && type !== 'search' && type !== 'password' && type !== 'tel' && type !== 'email') return;
    el.classList.remove('type-fade');
    void el.offsetWidth; // إعادة تشغيل الأنيميشن مع كل حرف
    el.classList.add('type-fade');
  });
})();
