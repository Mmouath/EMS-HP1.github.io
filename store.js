// Simple localStorage-backed store for EMS codes
(function () {
  const STORAGE_KEY = 'hp1_ems_codes_v1';
  const SETTINGS_KEY = 'hp1_ems_settings_v1';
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

  window.EMSStore = {
    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return getDefaults();
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(normalizeRecord);
      } catch (e) {}
      return getDefaults();
    },
    save(list) {
      const clean = Array.isArray(list) ? list.map(normalizeRecord) : [];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return clean;
    },
    reset() {
      localStorage.removeItem(STORAGE_KEY);
      return getDefaults();
    },
    loadSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (!raw) return getDefaultSettings();
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return normalizeSettings(parsed);
      } catch (e) {}
      return getDefaultSettings();
    },
    saveSettings(settings) {
      const clean = normalizeSettings(settings);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
      return clean;
    },
    resetSettings() {
      localStorage.removeItem(SETTINGS_KEY);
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
})();
