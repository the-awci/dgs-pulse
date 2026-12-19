/* =====================================================================
   DGS PULSE v3.0 — Targets, Live Score Simulator & Trend Analysis
   Depends on: window.DGS_DATA, window.DGS_META (dgs_2026_taban.js)
   Controlled by: app.js via window.DGSTargets.init(bridge)
===================================================================== */

(function (global) {
  'use strict';

  var DEFAULT_FORMULA = {
    base: 140,
    say: 3.0,
    soz: 0.6,
    obp: 0.6,
    placedObp: 0.45
  };

  var FALLBACK_STORE_KEY = 'dgs_pulse_targets_fallback';
  var QUOTA_YEARS = [2022, 2023, 2024, 2025, 2026];

  var bridge = null;
  var initialized = false;
  var programs = [];
  var programMap = new Map();
  var meta = {};
  var activeDetailNo = null;

  var filters = {
    search: '',
    city: 'all',
    type: 'all',
    status: 'all',
    lang: 'all',
    sort: 'taban_desc',
    quick: 'all' // all | favorites | reachable | borderline | far | devlet
  };

  var simState = {
    source: 'manual', // manual | last | best | avg
    sayNet: 30,
    sozNet: 25,
    obp: 65,
    prevPlaced: false
  };

  var fallbackState = {
    exams: [],
    favorites: [],
    primaryTargetNo: null,
    obp: 65,
    prevPlaced: false,
    formula: Object.assign({}, DEFAULT_FORMULA),
    simulator: Object.assign({}, simState)
  };

  var els = {};

  /* ===================================================================
     HELPERS
  =================================================================== */
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function toNumOrNull(val) {
    if (val === null || val === undefined || val === '' || val === '—' || val === '-') {
      return null;
    }
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : null;
    }
    var cleaned = String(val).trim().replace(/\s+/g, '').replace(',', '.');
    var n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  function fmt(num, digits) {
    if (num === null || num === undefined || !Number.isFinite(Number(num))) {
      return '—';
    }
    return Number(num).toFixed(digits);
  }

  function fmtSigned(num, digits) {
    if (num === null || num === undefined || !Number.isFinite(Number(num))) {
      return '—';
    }
    var n = Number(num);
    return (n > 0 ? '+' : '') + n.toFixed(digits);
  }

  function trLower(str) {
    return String(str || '').toLocaleLowerCase('tr-TR');
  }

  function trFold(str) {
    return trLower(str)
      .replace(/ı/g, 'i')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .replace(/â/g, 'a')
      .replace(/î/g, 'i')
      .replace(/û/g, 'u');
  }

  function getAppState() {
    if (bridge && typeof bridge.getState === 'function') {
      return bridge.getState();
    }
    return fallbackState;
  }

  function persistAppState() {
    if (bridge && typeof bridge.persist === 'function') {
      bridge.persist();
      return;
    }
    try {
      localStorage.setItem(FALLBACK_STORE_KEY, JSON.stringify(fallbackState));
    } catch (e) {
      /* ignore quota errors */
    }
  }

  function notify(msg, type) {
    if (bridge && typeof bridge.toast === 'function') {
      bridge.toast(msg, type || '');
    }
  }

  function playSound(kind) {
    if (bridge && typeof bridge.sound === 'function') {
      bridge.sound(kind || 'click');
    }
  }

  function switchTab(tabId) {
    if (bridge && typeof bridge.switchTab === 'function') {
      bridge.switchTab(tabId);
    }
  }

  function getActiveFormula() {
    var st = getAppState();
    var f = (st && st.formula) || {};
    var base = toNumOrNull(f.base);
    var say = toNumOrNull(f.say);
    var soz = toNumOrNull(f.soz);
    var obp = toNumOrNull(f.obp);
    var placedObp = toNumOrNull(f.placedObp);
    return {
      base: base !== null ? base : DEFAULT_FORMULA.base,
      say: say !== null ? say : DEFAULT_FORMULA.say,
      soz: soz !== null ? soz : DEFAULT_FORMULA.soz,
      obp: obp !== null ? obp : DEFAULT_FORMULA.obp,
      placedObp: placedObp !== null ? placedObp : DEFAULT_FORMULA.placedObp
    };
  }

  function getFavoritesSet() {
    var st = getAppState();
    var list = Array.isArray(st.favorites) ? st.favorites : [];
    var set = new Set();
    list.forEach(function (v) {
      var n = toNumOrNull(v);
      if (n !== null) set.add(n);
    });
    return set;
  }

  function getPrimaryNo() {
    var st = getAppState();
    var n = toNumOrNull(st.primaryTargetNo);
    return n !== null && programMap.has(n) ? n : null;
  }

  /* ===================================================================
     DATA NORMALIZATION (dgs_2026_taban.js)
  =================================================================== */
  function pickFirst(obj, keys, fallback) {
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
        return obj[k];
      }
    }
    return fallback;
  }

  function extractQuotas(raw) {
    var result = {};
    QUOTA_YEARS.forEach(function (y) {
      result[y] = null;
    });

    if (raw.kontenjanlar && typeof raw.kontenjanlar === 'object') {
      if (Array.isArray(raw.kontenjanlar)) {
        for (var i = 0; i < QUOTA_YEARS.length; i++) {
          result[QUOTA_YEARS[i]] = toNumOrNull(raw.kontenjanlar[i]);
        }
      } else {
        QUOTA_YEARS.forEach(function (y) {
          result[y] = toNumOrNull(raw.kontenjanlar[y] !== undefined ? raw.kontenjanlar[y] : raw.kontenjanlar[String(y)]);
        });
      }
    }

    QUOTA_YEARS.forEach(function (y) {
      if (result[y] === null) {
        var val = pickFirst(raw, [
          'kontenjan_' + y,
          'kont_' + y,
          'k_' + y,
          'quota_' + y
        ], null);
        result[y] = toNumOrNull(val);
      }
    });

    if (result[2026] === null) {
      result[2026] = toNumOrNull(pickFirst(raw, ['kontenjan', 'kont', 'quota'], null));
    }

    return result;
  }

  function extractKosullar(raw) {
    var val = pickFirst(raw, ['kosullar', 'ozel_kosullar', 'bak', 'kosul', 'conditions'], []);
    if (Array.isArray(val)) {
      return val.map(function (c) { return String(c).trim(); }).filter(Boolean);
    }
    if (typeof val === 'string' && val.trim()) {
      return val.split(/[,\s;/]+/).map(function (c) { return c.trim(); }).filter(Boolean);
    }
    return [];
  }

  function normalizeRecord(raw, idx) {
    var no = toNumOrNull(pickFirst(raw, ['no', 'id', 'sira'], idx + 1));
    if (no === null) no = idx + 1;

    var university = String(pickFirst(raw, ['universite', 'uni', 'university', 'kurum'], 'Bilinmeyen Üniversite')).trim();
    var program = String(pickFirst(raw, ['program', 'bolum', 'department', 'ad'], 'Program')).trim();
    var faculty = String(pickFirst(raw, ['fakulte', 'faculty', 'yuksekokul'], '')).trim();
    var city = String(pickFirst(raw, ['sehir', 'il', 'city'], '—')).trim();
    var type = String(pickFirst(raw, ['tur', 'uni_turu', 'kurum_turu', 'type'], 'Devlet')).trim();
    var lang = String(pickFirst(raw, ['dil', 'egitim_dili', 'lang', 'language'], 'Türkçe')).trim();
    var burs = String(pickFirst(raw, ['burs', 'ucret', 'burs_durumu', 'ogrenim_turu'], '')).trim();
    var code = String(pickFirst(raw, ['kod', 'program_kodu', 'osym_kodu', 'code'], '')).trim();
    var duration = String(pickFirst(raw, ['sure', 'ogrenim_suresi', 'duration'], '')).trim();
    var scoreType = String(pickFirst(raw, ['puan_turu', 'puanTuru'], 'SAY')).trim();

    var taban2026 = toNumOrNull(pickFirst(raw, ['taban_2026', 'puan_2026', 't2026', 'taban'], null));
    var taban2025 = toNumOrNull(pickFirst(raw, ['taban_2025', 'puan_2025', 't2025'], null));
    var taban2024 = toNumOrNull(pickFirst(raw, ['taban_2024', 'puan_2024', 't2024'], null));
    var tavan2026 = toNumOrNull(pickFirst(raw, ['tavan_2026', 'tavan'], null));
    var yerlesen2026 = toNumOrNull(pickFirst(raw, ['yerlesen_2026', 'yerlesen'], null));
    var siralama2026 = toNumOrNull(pickFirst(raw, ['siralama_2026', 'basari_sira_2026', 'sira_2026'], null));

    var quotas = extractQuotas(raw);
    var kosullar = extractKosullar(raw);

    var searchBlob = trFold([
      no, code, university, program, faculty, city, type, lang, burs
    ].join(' '));

    return {
      no: no,
      code: code,
      university: university,
      program: program,
      faculty: faculty,
      city: city,
      type: type,
      lang: lang,
      burs: burs,
      duration: duration,
      scoreType: scoreType,
      taban_2026: taban2026,
      taban_2025: taban2025,
      taban_2024: taban2024,
      tavan_2026: tavan2026,
      yerlesen_2026: yerlesen2026,
      siralama_2026: siralama2026,
      quotas: quotas,
      kontenjan_2026: quotas[2026],
      kosullar: kosullar,
      searchBlob: searchBlob,
      searchLower: trLower([no, code, university, program, faculty, city, type, lang, burs].join(' '))
    };
  }

  function loadDataset() {
    meta = (global.DGS_META && typeof global.DGS_META === 'object') ? global.DGS_META : {};
    var rawData = Array.isArray(global.DGS_DATA) ? global.DGS_DATA : [];
    programMap.clear();
    programs = rawData.map(normalizeRecord);
    programs.forEach(function (p) {
      programMap.set(p.no, p);
    });
  }

  function getKosulDescription(code) {
    var dicts = [meta.kosullar, meta.ozel_kosullar, meta.kosul_aciklamalari, meta.conditions];
    for (var i = 0; i < dicts.length; i++) {
      var d = dicts[i];
      if (d && typeof d === 'object' && d[code]) {
        return String(d[code]);
      }
    }
    return '';
  }

  /* ===================================================================
     SCORE & STATUS ENGINE
  =================================================================== */
  function computeScore(sayNet, sozNet, obp, prevPlaced, customFormula) {
    var f = customFormula || getActiveFormula();
    var sNet = clamp(toNumOrNull(sayNet) || 0, -12.5, 50);
    var zNet = clamp(toNumOrNull(sozNet) || 0, -12.5, 50);
    var oVal = clamp(toNumOrNull(obp) !== null ? toNumOrNull(obp) : 65, 40, 80);
    var obpMult = prevPlaced ? f.placedObp : f.obp;

    var sayPart = sNet * f.say;
    var sozPart = zNet * f.soz;
    var obpPart = oVal * obpMult;
    var total = f.base + sayPart + sozPart + obpPart;

    return {
      total: total,
      base: f.base,
      sayNet: sNet,
      sozNet: zNet,
      obp: oVal,
      prevPlaced: !!prevPlaced,
      sayPart: sayPart,
      sozPart: sozPart,
      obpPart: obpPart,
      obpMult: obpMult,
      formula: f
    };
  }

  function getFormulaLabel(customFormula, prevPlaced) {
    var f = customFormula || getActiveFormula();
    var obpMult = prevPlaced ? f.placedObp : f.obp;
    return (
      fmt(f.base, f.base % 1 === 0 ? 0 : 1) +
      ' + SAY×' + fmt(f.say, 2) +
      ' + SÖZ×' + fmt(f.soz, 2) +
      ' + ÖBP×' + fmt(obpMult, 2)
    );
  }

  function getExamsList() {
    var st = getAppState();
    return Array.isArray(st.exams) ? st.exams : [];
  }

  function getExamMetrics(source) {
    var exams = getExamsList();
    if (!exams.length) return null;

    if (source === 'last') {
      var sorted = exams.slice().sort(function (a, b) {
        var da = String(a.date || '');
        var db = String(b.date || '');
        if (db !== da) return db.localeCompare(da);
        return (Number(b.id || 0) - Number(a.id || 0));
      });
      var last = sorted[0];
      return {
        sayNet: clamp(toNumOrNull(last.sayNet) || 0, 0, 50),
        sozNet: clamp(toNumOrNull(last.sozNet) || 0, 0, 50),
        label: 'Son Deneme'
      };
    }

    if (source === 'best') {
      var best = exams.reduce(function (acc, cur) {
        var accNet = (toNumOrNull(acc.sayNet) || 0) + (toNumOrNull(acc.sozNet) || 0);
        var curNet = (toNumOrNull(cur.sayNet) || 0) + (toNumOrNull(cur.sozNet) || 0);
        if (curNet > accNet) return cur;
        if (curNet === accNet && (toNumOrNull(cur.sayNet) || 0) > (toNumOrNull(acc.sayNet) || 0)) return cur;
        return acc;
      });
      return {
        sayNet: clamp(toNumOrNull(best.sayNet) || 0, 0, 50),
        sozNet: clamp(toNumOrNull(best.sozNet) || 0, 0, 50),
        label: 'En İyi Deneme'
      };
    }

    if (source === 'avg') {
      var sumSay = 0;
      var sumSoz = 0;
      exams.forEach(function (ex) {
        sumSay += toNumOrNull(ex.sayNet) || 0;
        sumSoz += toNumOrNull(ex.sozNet) || 0;
      });
      return {
        sayNet: clamp(sumSay / exams.length, 0, 50),
        sozNet: clamp(sumSoz / exams.length, 0, 50),
        label: 'Deneme Ort.'
      };
    }

    return null;
  }

  function getCurrentScore() {
    var calc = computeScore(
      simState.sayNet,
      simState.sozNet,
      simState.obp,
      simState.prevPlaced
    );
    calc.source = simState.source;
    return calc;
  }

  function evaluateStatus(userScore, taban2026) {
    if (taban2026 === null || !Number.isFinite(taban2026)) {
      return { code: 'unknown', label: 'Veri Yok', gap: null };
    }
    var gap = userScore - taban2026;
    if (gap >= 0) {
      return { code: 'reachable', label: 'Ulaşılabilir', gap: gap };
    }
    if (gap >= -5) {
      return { code: 'borderline', label: 'Sınırda', gap: gap };
    }
    return { code: 'far', label: 'Zorlayıcı', gap: gap };
  }

  function computeTrendForecast(p) {
    var t24 = p.taban_2024;
    var t25 = p.taban_2025;
    var t26 = p.taban_2026;

    if (t26 === null) {
      return null;
    }

    var mid = t26;
    var spread = 4.0;
    var method = 'Tek yıl (2026) tabanı üzerinden ±4.0 puan bandı';
    var slope = 0;

    if (t24 !== null && t25 !== null) {
      var d1 = t25 - t24;
      var d2 = t26 - t25;
      slope = clamp(d2 * 0.65 + d1 * 0.35, -12, 12);
      spread = Math.max(Math.abs(d2 - d1) * 0.6, Math.abs(d2) * 0.35, 2.5);
      spread = clamp(spread, 2.5, 11.0);
      mid = t26 + slope;
      method = '2024–2026 ağırlıklı doğrusal trend (son yıl %65 ağırlıklı)';
    } else if (t25 !== null) {
      var d = clamp(t26 - t25, -10, 10);
      slope = d * 0.6;
      spread = clamp(Math.max(Math.abs(d) * 0.5, 3.2), 3.2, 10.0);
      mid = t26 + slope;
      method = '2025–2026 değişim trendi (%60 sönümlenmiş)';
    }

    var q25 = p.quotas[2025];
    var q26 = p.quotas[2026];
    var quotaNote = '';
    if (q25 !== null && q26 !== null && q25 !== q26) {
      var qDiff = q26 - q25;
      quotaNote = 'Kontenjan 2025→2026 arasında ' + q25 + ' → ' + q26 +
        ' (' + (qDiff > 0 ? '+' : '') + qDiff + ') değişti.';
    }

    return {
      low: mid - spread,
      mid: mid,
      high: mid + spread,
      slope: slope,
      spread: spread,
      method: method,
      quotaNote: quotaNote
    };
  }

  function estimateNeededSayNet(targetScore) {
    var f = getActiveFormula();
    var obpMult = simState.prevPlaced ? f.placedObp : f.obp;
    var rest = f.base + (simState.sozNet * f.soz) + (simState.obp * obpMult);
    if (f.say <= 0) return null;
    return (targetScore - rest) / f.say;
  }

  /* ===================================================================
     FILTER OPTIONS & META RENDERING
  =================================================================== */
  function populateFilterDropdowns() {
    var cities = new Set();
    var types = new Set();
    var langs = new Set();

    programs.forEach(function (p) {
      if (p.city && p.city !== '—') cities.add(p.city);
      if (p.type) types.add(p.type);
      if (p.lang) langs.add(p.lang);
    });

    var fillSelect = function (sel, defaultLabel, values) {
      if (!sel) return;
      var prev = sel.value || 'all';
      var sorted = Array.from(values).sort(function (a, b) {
        return a.localeCompare(b, 'tr-TR');
      });
      var html = '<option value="all">' + escapeHtml(defaultLabel) + '</option>';
      sorted.forEach(function (v) {
        html += '<option value="' + escapeHtml(v) + '">' + escapeHtml(v) + '</option>';
      });
      sel.innerHTML = html;
      sel.value = (prev === 'all' || values.has(prev)) ? prev : 'all';
    };

    fillSelect(els.filterCity, 'Tüm Şehirler', cities);
    fillSelect(els.filterType, 'Tüm Türler', types);
    fillSelect(els.filterLang, 'Tüm Diller', langs);
  }

  function renderDatasetMeta() {
    var count = programs.length;
    if (els.sidebarTargetsBadge) {
      els.sidebarTargetsBadge.textContent = String(count);
    }

    var parts = ['DGS 2026 veri kümesi: ' + count + ' program'];
    var metaSource = meta.source || meta.kaynak || '';
    var metaDate = meta.updated || meta.updated_at || meta.tarih || '';
    if (metaSource) parts.push('Kaynak: ' + metaSource);
    if (metaDate) parts.push('Güncelleme: ' + metaDate);

    if (els.targetsMetaNote) {
      els.targetsMetaNote.textContent = count
        ? parts.join(' · ') + '. Taban puanlarda "—" işareti ilgili yılda veri olmadığını veya yeni açıldığını gösterir.'
        : 'dgs_2026_taban.js dosyası yüklenemedi veya boş görünüyor.';
    }

    if (els.datasetMetaText) {
      els.datasetMetaText.textContent = 'DGS Pulse v3.0 · ' + parts.join(' · ');
    }
  }

  /* ===================================================================
     SIMULATOR UI SYNC
  =================================================================== */
  function loadSimStateFromApp() {
    var st = getAppState();
    var saved = st.simulator || {};
    simState.source = saved.source || 'manual';
    simState.sayNet = clamp(toNumOrNull(saved.sayNet) !== null ? toNumOrNull(saved.sayNet) : 30, 0, 50);
    simState.sozNet = clamp(toNumOrNull(saved.sozNet) !== null ? toNumOrNull(saved.sozNet) : 25, 0, 50);
    simState.obp = clamp(
      toNumOrNull(saved.obp) !== null
        ? toNumOrNull(saved.obp)
        : (toNumOrNull(st.obp) !== null ? toNumOrNull(st.obp) : 65),
      40,
      80
    );
    simState.prevPlaced = saved.prevPlaced !== undefined ? !!saved.prevPlaced : !!st.prevPlaced;

    applyExamSourceIfNeeded(false);
  }

  function applyExamSourceIfNeeded(showWarning) {
    if (simState.source === 'manual') return true;
    var metrics = getExamMetrics(simState.source);
    if (!metrics) {
      if (showWarning) {
        notify('Henüz kayıtlı deneme yok. Manuel moda geçildi.', 'gold');
      }
      simState.source = 'manual';
      return false;
    }
    simState.sayNet = Number(metrics.sayNet.toFixed(2));
    simState.sozNet = Number(metrics.sozNet.toFixed(2));
    return true;
  }

  function saveSimToApp() {
    var st = getAppState();
    st.simulator = {
      source: simState.source,
      sayNet: simState.sayNet,
      sozNet: simState.sozNet,
      obp: simState.obp,
      prevPlaced: simState.prevPlaced
    };
    persistAppState();
  }

  function renderSimulator() {
    var calc = getCurrentScore();

    var sourceLabels = {
      manual: 'Manuel',
      last: 'Son Deneme',
      best: 'En İyi Deneme',
      avg: 'Deneme Ort.'
    };

    if (els.simSourceSelect) els.simSourceSelect.value = simState.source;
    if (els.simSourceBadge) els.simSourceBadge.textContent = sourceLabels[simState.source] || 'Manuel';
    if (els.simFormulaLabel) els.simFormulaLabel.textContent = getFormulaLabel(calc.formula, calc.prevPlaced);

    if (els.simSayRange) els.simSayRange.value = String(simState.sayNet);
    if (els.simSayInput) els.simSayInput.value = String(simState.sayNet);
    if (els.simSayValLabel) els.simSayValLabel.textContent = fmt(simState.sayNet, 2);

    if (els.simSozRange) els.simSozRange.value = String(simState.sozNet);
    if (els.simSozInput) els.simSozInput.value = String(simState.sozNet);
    if (els.simSozValLabel) els.simSozValLabel.textContent = fmt(simState.sozNet, 2);

    if (els.simObpRange) els.simObpRange.value = String(simState.obp);
    if (els.simObpInput) els.simObpInput.value = String(simState.obp);
    if (els.simObpValLabel) els.simObpValLabel.textContent = fmt(simState.obp, 1);

    if (els.simPlacedPenalty) els.simPlacedPenalty.checked = simState.prevPlaced;

    if (els.simTotalScore) els.simTotalScore.textContent = fmt(calc.total, 3);
    if (els.simBreakdownText) {
      els.simBreakdownText.textContent =
        'Taban ' + fmt(calc.base, 1) +
        ' + SAY ' + fmt(calc.sayPart, 2) +
        ' + SÖZ ' + fmt(calc.sozPart, 2) +
        ' + ÖBP ' + fmt(calc.obpPart, 2);
    }

    if (els.headerScoreVal) {
      els.headerScoreVal.textContent = fmt(calc.total, 2);
    }

    return calc;
  }

  /* ===================================================================
     PRIMARY TARGET & DASHBOARD RADAR
  =================================================================== */
  function renderPrimaryAndRadar(calc) {
    var primaryNo = getPrimaryNo();
    var p = primaryNo !== null ? programMap.get(primaryNo) : null;

    if (!p) {
      // Dashboard Radar empty state
      if (els.radarStatusBadge) {
        els.radarStatusBadge.className = 'readout-badge teal';
        els.radarStatusBadge.textContent = 'Seçilmedi';
      }
      if (els.radarUniName) els.radarUniName.textContent = 'Hedef program seç';
      if (els.radarProgName) els.radarProgName.textContent = 'Hedefler sekmesinden bir programı sabitle';
      if (els.radarMetaRow) {
        els.radarMetaRow.innerHTML = '<span>2026 taban verisi simülatör ile canlı karşılaştırılır.</span>';
      }
      if (els.radarBarFill) {
        els.radarBarFill.className = 'radar-bar-fill';
        els.radarBarFill.style.width = '0%';
      }
      if (els.radarDetailBtn) els.radarDetailBtn.disabled = true;

      // Targets Tab Primary Card empty state
      if (els.primaryTargetBadge) {
        els.primaryTargetBadge.className = 'readout-badge gold';
        els.primaryTargetBadge.textContent = 'Seçili Yok';
      }
      if (els.primaryTargetCardBody) {
        els.primaryTargetCardBody.innerHTML =
          '<div class="empty-state">Aşağıdaki listeden bir programın <strong>Sabitle</strong> düğmesine basarak birincil hedefin olarak seçebilir, Komuta Merkezi radarında takip edebilirsin.</div>';
      }
      return;
    }

    var st = evaluateStatus(calc.total, p.taban_2026);
    var gapPct = 0;
    if (p.taban_2026 !== null) {
      if (calc.total >= p.taban_2026) {
        gapPct = 100;
      } else {
        gapPct = clamp(((calc.total - (p.taban_2026 - 60)) / 60) * 100, 4, 99);
      }
    }

    var badgeClass = 'readout-badge teal';
    var barClass = 'radar-bar-fill';
    if (st.code === 'reachable') {
      badgeClass = 'readout-badge';
      barClass = 'radar-bar-fill';
    } else if (st.code === 'borderline') {
      badgeClass = 'readout-badge gold';
      barClass = 'radar-bar-fill gold';
    } else if (st.code === 'far') {
      badgeClass = 'readout-badge rose';
      barClass = 'radar-bar-fill rose';
    }

    // Dashboard Radar
    if (els.radarStatusBadge) {
      els.radarStatusBadge.className = badgeClass;
      els.radarStatusBadge.textContent = st.label;
    }
    if (els.radarUniName) els.radarUniName.textContent = p.university;
    if (els.radarProgName) els.radarProgName.textContent = p.program + (p.lang && p.lang !== 'Türkçe' ? ' (' + p.lang + ')' : '');
    if (els.radarMetaRow) {
      els.radarMetaRow.innerHTML =
        '<span>2026 Taban: <strong style="color:var(--text-main);">' + fmt(p.taban_2026, 3) + '</strong></span>' +
        '<span>·</span>' +
        '<span>Tahmini: <strong class="text-teal">' + fmt(calc.total, 2) + '</strong></span>' +
        '<span>·</span>' +
        '<span>Fark: <strong class="' +
          (st.code === 'reachable' ? 'text-emerald' : (st.code === 'borderline' ? 'text-gold' : 'text-rose')) +
        '">' + fmtSigned(st.gap, 2) + '</strong></span>';
    }
    if (els.radarBarFill) {
      els.radarBarFill.className = barClass;
      els.radarBarFill.style.width = gapPct.toFixed(1) + '%';
    }
    if (els.radarDetailBtn) {
      els.radarDetailBtn.disabled = false;
    }

    // Targets Tab Pinned Card
    var neededSay = p.taban_2026 !== null ? estimateNeededSayNet(p.taban_2026) : null;
    var neededText = '—';
    if (neededSay !== null) {
      if (neededSay <= 0) neededText = '0.00';
      else if (neededSay > 50) neededText = '> 50 (SÖZ/ÖBP artır)';
      else neededText = fmt(neededSay, 2) + ' Net';
    }

    if (els.primaryTargetBadge) {
      els.primaryTargetBadge.className = badgeClass;
      els.primaryTargetBadge.textContent = st.label;
    }

    if (els.primaryTargetCardBody) {
      var favSet = getFavoritesSet();
      var isFav = favSet.has(p.no);
      els.primaryTargetCardBody.innerHTML =
        '<div style="display:flex; flex-direction:column; gap:6px;">' +
          '<div class="radar-uni">' + escapeHtml(p.university) + '</div>' +
          '<div class="radar-prog">' + escapeHtml(p.program) + '</div>' +
          '<div class="tc-tags">' +
            '<span class="type-pill">' + escapeHtml(p.city) + '</span>' +
            renderTypePill(p.type) +
            renderLangPill(p.lang) +
            (p.burs ? '<span class="type-pill">' + escapeHtml(p.burs) + '</span>' : '') +
          '</div>' +
          '<div class="pt-stats-grid tabular">' +
            '<div class="cal-stat-box">' +
              '<div class="cal-stat-val text-emerald">' + fmt(p.taban_2026, 3) + '</div>' +
              '<div class="cal-stat-lbl">2026 Taban</div>' +
            '</div>' +
            '<div class="cal-stat-box">' +
              '<div class="cal-stat-val ' +
                (st.code === 'reachable' ? 'text-emerald' : (st.code === 'borderline' ? 'text-gold' : 'text-rose')) +
              '">' + fmtSigned(st.gap, 2) + '</div>' +
              '<div class="cal-stat-lbl">Puan Farkı</div>' +
            '</div>' +
            '<div class="cal-stat-box">' +
              '<div class="cal-stat-val text-teal">' + (p.kontenjan_2026 !== null ? p.kontenjan_2026 : '—') + '</div>' +
              '<div class="cal-stat-lbl">2026 Kontenjan</div>' +
            '</div>' +
            '<div class="cal-stat-box">' +
              '<div class="cal-stat-val text-gold" style="font-size:12px;">' + escapeHtml(neededText) + '</div>' +
              '<div class="cal-stat-lbl">Gerekli SAY Net*</div>' +
            '</div>' +
          '</div>' +
          '<div class="radar-bar-track">' +
            '<div class="' + barClass + '" style="width:' + gapPct.toFixed(1) + '%;"></div>' +
          '</div>' +
          '<div class="muted-note" style="font-size:10.5px;">*Mevcut SÖZ (' + fmt(simState.sozNet, 2) + ') ve ÖBP (' + fmt(simState.obp, 1) + ') sabit varsayılarak hesaplanmıştır.</div>' +
          '<div class="pt-actions" style="margin-top:4px;">' +
            '<button type="button" class="btn btn-teal-key btn-sm" data-action="detail" data-no="' + p.no + '">Detay &amp; Trend</button>' +
            '<button type="button" class="btn btn-gold-key btn-sm" data-action="fav" data-no="' + p.no + '">' + (isFav ? '★ Favoride' : '☆ Favori') + '</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="unpin">Sabiti Kaldır</button>' +
          '</div>' +
        '</div>';
    }
  }

  /* ===================================================================
     PILLS & BADGES
  =================================================================== */
  function renderTypePill(type) {
    var folded = trFold(type);
    var cls = 'type-pill';
    if (folded.indexOf('vakif') !== -1 || folded.indexOf('kktc') !== -1) {
      cls += ' vakif';
    }
    return '<span class="' + cls + '">' + escapeHtml(type) + '</span>';
  }

  function renderLangPill(lang) {
    var folded = trFold(lang);
    var cls = 'type-pill';
    if (folded.indexOf('ingilizce') !== -1 || folded.indexOf('english') !== -1) {
      cls += ' lang-en';
    } else if (folded.indexOf('almanca') !== -1 || folded.indexOf('fransizca') !== -1) {
      cls += ' lang-de';
    }
    return '<span class="' + cls + '">' + escapeHtml(lang) + '</span>';
  }

  function renderStatusBadge(st) {
    if (st.code === 'reachable') return '<span class="status-badge reachable">● Ulaşılabilir</span>';
    if (st.code === 'borderline') return '<span class="status-badge borderline">● Sınırda</span>';
    if (st.code === 'far') return '<span class="status-badge far">● Zorlayıcı</span>';
    return '<span class="status-badge">Veri Yok</span>';
  }

  /* ===================================================================
     FILTERING, SORTING & DIRECTORY RENDER
  =================================================================== */
  function renderSummaryAndDirectory(calc) {
    var favSet = getFavoritesSet();
    var primaryNo = getPrimaryNo();

    var sumReachable = 0;
    var sumBorderline = 0;
    var sumFar = 0;

    var enriched = programs.map(function (p) {
      var st = evaluateStatus(calc.total, p.taban_2026);
      if (st.code === 'reachable') sumReachable++;
      else if (st.code === 'borderline') sumBorderline++;
      else if (st.code === 'far') sumFar++;
      return {
        p: p,
        st: st,
        isFav: favSet.has(p.no),
        isPrimary: p.no === primaryNo
      };
    });

    if (els.sumReachable) els.sumReachable.textContent = String(sumReachable);
    if (els.sumBorderline) els.sumBorderline.textContent = String(sumBorderline);
    if (els.sumFar) els.sumFar.textContent = String(sumFar);
    if (els.sumFavorites) els.sumFavorites.textContent = String(favSet.size);

    var qLower = trLower(filters.search.trim());
    var qFolded = trFold(filters.search.trim());

    var filtered = enriched.filter(function (item) {
      var p = item.p;
      if (filters.quick === 'favorites' && !item.isFav) return false;
      if (filters.quick === 'devlet' && trFold(p.type).indexOf('devlet') === -1) return false;

      if (filters.city !== 'all' && p.city !== filters.city) return false;
      if (filters.type !== 'all' && p.type !== filters.type) return false;
      if (filters.lang !== 'all' && p.lang !== filters.lang) return false;
      if (filters.status !== 'all' && item.st.code !== filters.status) return false;

      if (qFolded) {
        if (p.searchLower.indexOf(qLower) === -1 && p.searchBlob.indexOf(qFolded) === -1) {
          return false;
        }
      }
      return true;
    });

    filtered.sort(function (a, b) {
      var pa = a.p;
      var pb = b.p;
      switch (filters.sort) {
        case 'taban_asc':
          return (pa.taban_2026 !== null ? pa.taban_2026 : 9999) - (pb.taban_2026 !== null ? pb.taban_2026 : 9999);
        case 'gap_desc': {
          var ga = a.st.gap !== null ? a.st.gap : -9999;
          var gb = b.st.gap !== null ? b.st.gap : -9999;
          return gb - ga;
        }
        case 'uni_asc': {
          var cmp = pa.university.localeCompare(pb.university, 'tr-TR');
          return cmp !== 0 ? cmp : pa.program.localeCompare(pb.program, 'tr-TR');
        }
        case 'kont_desc':
          return (pb.kontenjan_2026 !== null ? pb.kontenjan_2026 : -1) - (pa.kontenjan_2026 !== null ? pa.kontenjan_2026 : -1);
        case 'taban_desc':
        default:
          return (pb.taban_2026 !== null ? pb.taban_2026 : -1) - (pa.taban_2026 !== null ? pa.taban_2026 : -1);
      }
    });

    if (els.targetsCountBadge) {
      els.targetsCountBadge.textContent =
        filtered.length === programs.length
          ? programs.length + ' Program'
          : filtered.length + ' / ' + programs.length + ' Program';
    }

    renderDesktopTable(filtered);
    renderMobileCards(filtered);
  }

  function renderDesktopTable(items) {
    if (!els.targetsTableBody) return;
    if (!programs.length) {
      els.targetsTableBody.innerHTML =
        '<tr><td colspan="10"><div class="empty-state">Veri kümesi yüklenemedi. <code>dgs_2026_taban.js</code> dosyasının mevcut olduğundan emin ol.</div></td></tr>';
      return;
    }
    if (!items.length) {
      els.targetsTableBody.innerHTML =
        '<tr><td colspan="10"><div class="empty-state">Arama veya filtre kriterlerine uygun program bulunamadı.</div></td></tr>';
      return;
    }

    var rows = items.map(function (item) {
      var p = item.p;
      var st = item.st;
      var gapCls = st.code === 'reachable' ? 'text-emerald' : (st.code === 'borderline' ? 'text-gold' : 'text-rose');
      return (
        '<tr class="' + (item.isPrimary ? 'is-primary' : '') + '" data-row-no="' + p.no + '">' +
          '<td class="tabular" style="color:var(--text-dim); font-weight:700;">' + p.no + '</td>' +
          '<td class="td-uni-cell">' +
            '<div class="td-uni-name">' + escapeHtml(p.university) + '</div>' +
            '<div class="td-prog-name">' + escapeHtml(p.program) + (p.burs ? ' · ' + escapeHtml(p.burs) : '') + '</div>' +
          '</td>' +
          '<td>' + escapeHtml(p.city) + '</td>' +
          '<td><div style="display:flex; flex-direction:column; gap:3px; align-items:flex-start;">' +
            renderTypePill(p.type) +
            renderLangPill(p.lang) +
          '</div></td>' +
          '<td class="tabular" style="font-weight:900; color:var(--text-main);">' + fmt(p.taban_2026, 3) + '</td>' +
          '<td class="tabular" style="color:var(--text-sub);">' + fmt(p.taban_2025, 3) + '</td>' +
          '<td class="tabular" style="color:var(--text-dim);">' + fmt(p.taban_2024, 3) + '</td>' +
          '<td class="tabular ' + gapCls + '" style="font-weight:900;">' + fmtSigned(st.gap, 2) + '</td>' +
          '<td>' + renderStatusBadge(st) + '</td>' +
          '<td><div class="td-actions">' +
            '<button type="button" class="fav-star-btn' + (item.isFav ? ' active' : '') + '" data-action="fav" data-no="' + p.no + '" title="Favori" aria-label="Favoriye ekle veya çıkar">' + (item.isFav ? '★' : '☆') + '</button>' +
            '<button type="button" class="pin-btn' + (item.isPrimary ? ' active' : '') + '" data-action="pin" data-no="' + p.no + '">' + (item.isPrimary ? 'Sabit' : 'Sabitle') + '</button>' +
          '</div></td>' +
        '</tr>'
      );
    });

    els.targetsTableBody.innerHTML = rows.join('');
  }

  function renderMobileCards(items) {
    if (!els.targetsCardList) return;
    if (!programs.length) {
      els.targetsCardList.innerHTML =
        '<div class="empty-state">Veri kümesi yüklenemedi. <code>dgs_2026_taban.js</code> dosyasını kontrol et.</div>';
      return;
    }
    if (!items.length) {
      els.targetsCardList.innerHTML =
        '<div class="empty-state">Filtrelere uygun program bulunamadı.</div>';
      return;
    }

    var cards = items.map(function (item) {
      var p = item.p;
      var st = item.st;
      var gapCls = st.code === 'reachable' ? 'text-emerald' : (st.code === 'borderline' ? 'text-gold' : 'text-rose');
      return (
        '<article class="target-card' + (item.isPrimary ? ' is-primary' : '') + '" data-row-no="' + p.no + '">' +
          '<div class="tc-top">' +
            '<div style="min-width:0; flex:1;">' +
              '<div class="tc-uni">' + escapeHtml(p.university) + '</div>' +
              '<div class="tc-prog">' + escapeHtml(p.program) + '</div>' +
            '</div>' +
            '<button type="button" class="fav-star-btn' + (item.isFav ? ' active' : '') + '" data-action="fav" data-no="' + p.no + '" aria-label="Favori">' + (item.isFav ? '★' : '☆') + '</button>' +
          '</div>' +
          '<div class="tc-tags">' +
            '<span class="type-pill">#' + p.no + '</span>' +
            '<span class="type-pill">' + escapeHtml(p.city) + '</span>' +
            renderTypePill(p.type) +
            renderLangPill(p.lang) +
            (p.burs ? '<span class="type-pill">' + escapeHtml(p.burs) + '</span>' : '') +
          '</div>' +
          '<div class="tc-scores tabular">' +
            '<div class="tc-score-item">' +
              '<span class="tc-score-lbl">2026 Taban</span>' +
              '<span class="tc-score-val">' + fmt(p.taban_2026, 3) + '</span>' +
            '</div>' +
            '<div class="tc-score-item">' +
              '<span class="tc-score-lbl">2025 Taban</span>' +
              '<span class="tc-score-val" style="color:var(--text-sub);">' + fmt(p.taban_2025, 3) + '</span>' +
            '</div>' +
            '<div class="tc-score-item">' +
              '<span class="tc-score-lbl">Fark</span>' +
              '<span class="tc-score-val ' + gapCls + '">' + fmtSigned(st.gap, 2) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="tc-footer">' +
            renderStatusBadge(st) +
            '<div style="display:flex; gap:6px; align-items:center;">' +
              '<button type="button" class="pin-btn' + (item.isPrimary ? ' active' : '') + '" data-action="pin" data-no="' + p.no + '">' + (item.isPrimary ? '✓ Birincil' : 'Sabitle') + '</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    });

    els.targetsCardList.innerHTML = cards.join('');
  }

  /* ===================================================================
     FAVORITES & PRIMARY PINNING
  =================================================================== */
  function toggleFavorite(no) {
    var num = toNumOrNull(no);
    if (num === null || !programMap.has(num)) return;
    var st = getAppState();
    if (!Array.isArray(st.favorites)) st.favorites = [];

    var idx = st.favorites.map(Number).indexOf(num);
    if (idx !== -1) {
      st.favorites.splice(idx, 1);
      playSound('click');
      notify('Program favorilerden çıkarıldı.');
    } else {
      st.favorites.push(num);
      playSound('star');
      notify('Program favorilere eklendi.', 'gold');
    }
    persistAppState();
    renderAll();
    if (activeDetailNo === num) renderDetailModal(num);
  }

  function togglePrimary(no) {
    var num = toNumOrNull(no);
    if (num === null || !programMap.has(num)) return;
    var st = getAppState();
    var p = programMap.get(num);

    if (Number(st.primaryTargetNo) === num) {
      st.primaryTargetNo = null;
      playSound('click');
      notify('Birincil hedef sabiti kaldırıldı.');
    } else {
      st.primaryTargetNo = num;
      playSound('pin');
      notify('Birincil hedef sabitlendi: ' + p.university, 'teal');
    }
    persistAppState();
    renderAll();
    if (activeDetailNo === num) renderDetailModal(num);
  }

  function clearPrimary() {
    var st = getAppState();
    st.primaryTargetNo = null;
    playSound('click');
    persistAppState();
    renderAll();
    notify('Birincil hedef kaldırıldı.');
  }

  /* ===================================================================
     TARGET DETAIL MODAL & 2027 FORECAST BAND
  =================================================================== */
  function renderTrendBandHtml(p, userScore, forecast) {
    if (!forecast) {
      return '<div class="muted-note">Bu program için trend bandı oluşturmak üzere yeterli taban puan verisi yok.</div>';
    }

    var pts = [forecast.low, forecast.high];
    if (p.taban_2024 !== null) pts.push(p.taban_2024);
    if (p.taban_2025 !== null) pts.push(p.taban_2025);
    if (p.taban_2026 !== null) pts.push(p.taban_2026);

    var minVal = Math.min.apply(null, pts) - 3;
    var maxVal = Math.max.apply(null, pts) + 3;
    if (maxVal - minVal < 8) {
      minVal -= 4;
      maxVal += 4;
    }
    var range = maxVal - minVal;
    var toPct = function (v) {
      return clamp(((v - minVal) / range) * 100, 1.5, 98.5).toFixed(2);
    };

    var bandLeft = Number(toPct(forecast.low));
    var bandRight = Number(toPct(forecast.high));
    var bandWidth = Math.max(4, bandRight - bandLeft);
    var userOutside = userScore < minVal ? ' (aralığın altında)' : (userScore > maxVal ? ' (aralığın üstünde)' : '');

    return (
      '<div class="trend-band-box">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
          '<span style="font-size:12px; font-weight:900; color:var(--text-main);">2024–2026 Seyri ve 2027 Tahmini Bant</span>' +
          '<span class="readout-badge gold tabular">' + fmt(forecast.low, 2) + ' – ' + fmt(forecast.high, 2) + '</span>' +
        '</div>' +
        '<div class="band-scale-labels tabular" style="margin-top:8px;">' +
          '<span>' + fmt(minVal, 1) + '</span>' +
          '<span>Orta Tahmin: ' + fmt(forecast.mid, 2) + '</span>' +
          '<span>' + fmt(maxVal, 1) + '</span>' +
        '</div>' +
        '<div class="band-track">' +
          '<div class="band-range" style="left:' + bandLeft.toFixed(2) + '%; width:' + bandWidth.toFixed(2) + '%;"></div>' +
          '<div class="band-mid" style="left:' + toPct(forecast.mid) + '%;" title="2027 Orta Tahmin: ' + fmt(forecast.mid, 2) + '"></div>' +
          (p.taban_2024 !== null ? '<div class="band-dot band-dot-24" style="left:' + toPct(p.taban_2024) + '%;" title="2024: ' + fmt(p.taban_2024, 3) + '"></div>' : '') +
          (p.taban_2025 !== null ? '<div class="band-dot band-dot-25" style="left:' + toPct(p.taban_2025) + '%;" title="2025: ' + fmt(p.taban_2025, 3) + '"></div>' : '') +
          (p.taban_2026 !== null ? '<div class="band-dot band-dot-26" style="left:' + toPct(p.taban_2026) + '%;" title="2026: ' + fmt(p.taban_2026, 3) + '"></div>' : '') +
          '<div class="band-user-pin" style="left:' + toPct(userScore) + '%;" title="Senin Simüle Puanın: ' + fmt(userScore, 3) + userOutside + '"></div>' +
        '</div>' +
        '<div class="band-legend tabular">' +
          (p.taban_2024 !== null ? '<span class="band-legend-item"><span style="width:9px;height:9px;border-radius:50%;background:#649483;display:inline-block;"></span>2024: ' + fmt(p.taban_2024, 3) + '</span>' : '') +
          (p.taban_2025 !== null ? '<span class="band-legend-item"><span style="width:9px;height:9px;border-radius:50%;background:var(--teal);display:inline-block;"></span>2025: ' + fmt(p.taban_2025, 3) + '</span>' : '') +
          '<span class="band-legend-item"><span style="width:9px;height:9px;border-radius:50%;background:var(--emerald-bright);display:inline-block;"></span>2026: ' + fmt(p.taban_2026, 3) + '</span>' +
          '<span class="band-legend-item"><span style="width:10px;height:6px;border-radius:2px;background:rgba(251,191,36,0.55);border:1px solid var(--gold);display:inline-block;"></span>2027 Bant</span>' +
          '<span class="band-legend-item"><span style="width:3px;height:11px;background:#fff;display:inline-block;"></span>Sen: ' + fmt(userScore, 2) + escapeHtml(userOutside) + '</span>' +
        '</div>' +
        '<div class="muted-note" style="margin-top:8px; font-size:11px;">' +
          'Yöntem: ' + escapeHtml(forecast.method) + '. ' +
          (forecast.quotaNote ? escapeHtml(forecast.quotaNote) + ' ' : '') +
          'Bu bant yalnızca istatistiksel eğilim tahmini olup kesin yerleştirme sınırı değildir.' +
        '</div>' +
      '</div>'
    );
  }

  function renderQuotaChartHtml(p) {
    var values = QUOTA_YEARS.map(function (y) { return p.quotas[y]; });
    var hasAny = values.some(function (v) { return v !== null; });
    if (!hasAny) {
      return '';
    }
    var maxQ = Math.max.apply(null, values.filter(function (v) { return v !== null; }).concat([1]));
    var cols = QUOTA_YEARS.map(function (y) {
      var val = p.quotas[y];
      var pct = val !== null ? Math.max(8, Math.round((val / maxQ) * 100)) : 0;
      return (
        '<div class="quota-bar-col tabular">' +
          '<span class="quota-bar-val">' + (val !== null ? val : '—') + '</span>' +
          '<div class="quota-bar-track">' +
            '<div class="quota-bar-fill' + (y === 2026 ? ' latest' : '') + '" style="height:' + pct + '%;"></div>' +
          '</div>' +
          '<span class="quota-bar-year">' + y + '</span>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="quota-chart-card">' +
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
          '<span style="font-size:12px; font-weight:900; color:var(--text-main);">Kontenjan Geçmişi (2022–2026)</span>' +
          (p.yerlesen_2026 !== null ? '<span class="readout-badge tabular">2026 Yerleşen: ' + p.yerlesen_2026 + '</span>' : '') +
        '</div>' +
        '<div class="quota-bars">' + cols + '</div>' +
      '</div>'
    );
  }

  function renderDetailModal(no) {
    var p = programMap.get(no);
    if (!p || !els.targetDetailModal || !els.tdModalBody) return;

    var calc = getCurrentScore();
    var st = evaluateStatus(calc.total, p.taban_2026);
    var forecast = computeTrendForecast(p);
    var isFav = getFavoritesSet().has(p.no);
    var isPrimary = getPrimaryNo() === p.no;
    var diff2526 = (p.taban_2026 !== null && p.taban_2025 !== null) ? p.taban_2026 - p.taban_2025 : null;
    var neededSay = p.taban_2026 !== null ? estimateNeededSayNet(p.taban_2026) : null;

    if (els.tdModalTitle) {
      els.tdModalTitle.textContent = '#' + p.no + (p.code ? ' · Kod: ' + p.code : '') + ' · Program Detayı';
    }

    var kosulHtml = '';
    if (p.kosullar.length) {
      kosulHtml =
        '<div class="quota-chart-card">' +
          '<div style="font-size:12px; font-weight:900; color:var(--text-main); margin-bottom:8px;">Özel Koşul ve Açıklamalar</div>' +
          '<div class="kosul-chips">' +
            p.kosullar.map(function (c) {
              var desc = getKosulDescription(c);
              return '<span class="kosul-chip" title="' + escapeHtml(desc || ('Bkz. Koşul ' + c)) + '">Bkz. ' + escapeHtml(c) + '</span>';
            }).join('') +
          '</div>' +
          (function () {
            var described = p.kosullar.map(function (c) {
              var desc = getKosulDescription(c);
              return desc ? '<div class="muted-note" style="margin-top:6px;"><strong>' + escapeHtml(c) + ':</strong> ' + escapeHtml(desc) + '</div>' : '';
            }).filter(Boolean).join('');
            return described || '<div class="muted-note" style="margin-top:8px;">Koşul açıklamaları için ilgili yılın ÖSYM DGS Kılavuzu Bk. maddelerini kontrol et.</div>';
          })() +
        '</div>';
    }

    var neededLabel = '—';
    if (neededSay !== null) {
      neededLabel = neededSay <= 0 ? '0.00 Net' : (neededSay > 50 ? '> 50 Net' : fmt(neededSay, 2) + ' Net');
    }

    els.tdModalBody.innerHTML =
      '<div class="td-hero">' +
        '<div class="td-uni">' + escapeHtml(p.university) + '</div>' +
        '<div class="td-prog">' + escapeHtml(p.program) + '</div>' +
        (p.faculty ? '<div class="td-faculty">' + escapeHtml(p.faculty) + '</div>' : '') +
        '<div class="tc-tags" style="margin-top:4px;">' +
          '<span class="type-pill">' + escapeHtml(p.city) + '</span>' +
          renderTypePill(p.type) +
          renderLangPill(p.lang) +
          (p.burs ? '<span class="type-pill">' + escapeHtml(p.burs) + '</span>' : '') +
          (p.duration ? '<span class="type-pill">' + escapeHtml(p.duration) + '</span>' : '') +
          renderStatusBadge(st) +
        '</div>' +
      '</div>' +
      '<div class="td-kpi-strip tabular">' +
        '<div class="cal-stat-box">' +
          '<div class="cal-stat-val text-emerald">' + fmt(p.taban_2026, 3) + '</div>' +
          '<div class="cal-stat-lbl">2026 Taban</div>' +
        '</div>' +
        '<div class="cal-stat-box">' +
          '<div class="cal-stat-val ' + (st.code === 'reachable' ? 'text-emerald' : (st.code === 'borderline' ? 'text-gold' : 'text-rose')) + '">' + fmtSigned(st.gap, 2) + '</div>' +
          '<div class="cal-stat-lbl">Senin Farkın</div>' +
        '</div>' +
        '<div class="cal-stat-box">' +
          '<div class="cal-stat-val ' + (diff2526 !== null ? (diff2526 >= 0 ? 'text-gold' : 'text-emerald') : '') + '">' + fmtSigned(diff2526, 2) + '</div>' +
          '<div class="cal-stat-lbl">2025 → 2026</div>' +
        '</div>' +
        '<div class="cal-stat-box">' +
          '<div class="cal-stat-val text-teal">' + escapeHtml(neededLabel) + '</div>' +
          '<div class="cal-stat-lbl">Gerekli SAY Net</div>' +
        '</div>' +
      '</div>' +
      (p.tavan_2026 !== null || p.siralama_2026 !== null
        ? '<div class="alert-banner tabular">' +
            (p.tavan_2026 !== null ? '2026 Tavan Puan: <strong>' + fmt(p.tavan_2026, 3) + '</strong> ' : '') +
            (p.siralama_2026 !== null ? '· 2026 Başarı Sırası: <strong>' + p.siralama_2026.toLocaleString('tr-TR') + '</strong>' : '') +
          '</div>'
        : '') +
      renderTrendBandHtml(p, calc.total, forecast) +
      renderQuotaChartHtml(p) +
      kosulHtml;

    if (els.tdFavBtn) {
      els.tdFavBtn.textContent = isFav ? '★ Favorilerden Çıkar' : '☆ Favorilere Ekle';
    }
    if (els.tdPinBtn) {
      els.tdPinBtn.textContent = isPrimary ? '✓ Birincil Hedef (Kaldır)' : 'Birincil Hedef Yap';
    }
  }

  function openDetail(no) {
    var num = toNumOrNull(no);
    if (num === null || !programMap.has(num)) return;
    activeDetailNo = num;
    renderDetailModal(num);
    if (els.targetDetailModal) {
      els.targetDetailModal.classList.add('active');
    }
    playSound('open');
  }

  function closeDetail() {
    activeDetailNo = null;
    if (els.targetDetailModal) {
      els.targetDetailModal.classList.remove('active');
    }
  }

  /* ===================================================================
     MASTER RENDER
  =================================================================== */
  function renderAll() {
    var calc = renderSimulator();
    renderPrimaryAndRadar(calc);
    renderSummaryAndDirectory(calc);
    if (activeDetailNo !== null && els.targetDetailModal && els.targetDetailModal.classList.contains('active')) {
      renderDetailModal(activeDetailNo);
    }
  }

  /* ===================================================================
     EVENT BINDINGS
  =================================================================== */
  function syncQuickChipUI() {
    if (!els.targetsQuickChips) return;
    var buttons = els.targetsQuickChips.querySelectorAll('[data-quick-target]');
    buttons.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-quick-target') === filters.quick);
    });
  }

  function cacheElements() {
    els.sidebarTargetsBadge = $('sidebarTargetsBadge');
    els.headerScoreChip = $('headerScoreChip');
    els.headerScoreVal = $('headerScoreVal');

    els.radarStatusBadge = $('radarStatusBadge');
    els.radarUniName = $('radarUniName');
    els.radarProgName = $('radarProgName');
    els.radarMetaRow = $('radarMetaRow');
    els.radarBarFill = $('radarBarFill');
    els.radarGoTargetsBtn = $('radarGoTargetsBtn');
    els.radarDetailBtn = $('radarDetailBtn');

    els.simSourceBadge = $('simSourceBadge');
    els.simSourceSelect = $('simSourceSelect');
    els.simFormulaLabel = $('simFormulaLabel');
    els.simSayValLabel = $('simSayValLabel');
    els.simSayRange = $('simSayRange');
    els.simSayInput = $('simSayInput');
    els.simSozValLabel = $('simSozValLabel');
    els.simSozRange = $('simSozRange');
    els.simSozInput = $('simSozInput');
    els.simObpValLabel = $('simObpValLabel');
    els.simObpRange = $('simObpRange');
    els.simObpInput = $('simObpInput');
    els.simPlacedPenalty = $('simPlacedPenalty');
    els.simTotalScore = $('simTotalScore');
    els.simBreakdownText = $('simBreakdownText');
    els.simSaveObpBtn = $('simSaveObpBtn');
    els.simResetBtn = $('simResetBtn');

    els.primaryTargetBadge = $('primaryTargetBadge');
    els.primaryTargetCardBody = $('primaryTargetCardBody');

    els.sumReachable = $('sumReachable');
    els.sumBorderline = $('sumBorderline');
    els.sumFar = $('sumFar');
    els.sumFavorites = $('sumFavorites');

    els.targetsCountBadge = $('targetsCountBadge');
    els.targetSearchInput = $('targetSearchInput');
    els.targetSearchClear = $('targetSearchClear');
    els.filterCity = $('filterCity');
    els.filterType = $('filterType');
    els.filterStatus = $('filterStatus');
    els.filterLang = $('filterLang');
    els.filterSort = $('filterSort');
    els.targetsQuickChips = $('targetsQuickChips');
    els.targetsTableBody = $('targetsTableBody');
    els.targetsCardList = $('targetsCardList');
    els.targetsMetaNote = $('targetsMetaNote');
    els.datasetMetaText = $('datasetMetaText');

    els.targetDetailModal = $('targetDetailModal');
    els.tdModalTitle = $('tdModalTitle');
    els.tdCloseBtn = $('tdCloseBtn');
    els.tdModalBody = $('tdModalBody');
    els.tdFavBtn = $('tdFavBtn');
    els.tdPinBtn = $('tdPinBtn');
    els.tdCloseFooterBtn = $('tdCloseFooterBtn');
  }

  function bindEvents() {
    if (els.headerScoreChip) {
      els.headerScoreChip.addEventListener('click', function () {
        playSound('click');
        switchTab('tab-targets');
      });
    }

    if (els.radarGoTargetsBtn) {
      els.radarGoTargetsBtn.addEventListener('click', function () {
        playSound('click');
        switchTab('tab-targets');
      });
    }

    if (els.radarDetailBtn) {
      els.radarDetailBtn.addEventListener('click', function () {
        var primaryNo = getPrimaryNo();
        if (primaryNo !== null) openDetail(primaryNo);
      });
    }

    // Simulator source
    if (els.simSourceSelect) {
      els.simSourceSelect.addEventListener('change', function () {
        simState.source = els.simSourceSelect.value;
        applyExamSourceIfNeeded(true);
        saveSimToApp();
        playSound('toggle');
        renderAll();
      });
    }

    var bindSimPair = function (rangeEl, numEl, key, min, max, switchToManual) {
      var update = function (rawVal, fromText) {
        var parsed = toNumOrNull(rawVal);
        if (parsed === null) {
          if (fromText) return;
          parsed = min;
        }
        simState[key] = clamp(parsed, min, max);
        if (switchToManual && simState.source !== 'manual') {
          simState.source = 'manual';
        }
        saveSimToApp();
        renderAll();
      };
      if (rangeEl) {
        rangeEl.addEventListener('input', function () {
          update(rangeEl.value, false);
        });
      }
      if (numEl) {
        numEl.addEventListener('input', function () {
          update(numEl.value, true);
        });
        numEl.addEventListener('change', function () {
          update(numEl.value, false);
        });
      }
    };

    bindSimPair(els.simSayRange, els.simSayInput, 'sayNet', 0, 50, true);
    bindSimPair(els.simSozRange, els.simSozInput, 'sozNet', 0, 50, true);
    bindSimPair(els.simObpRange, els.simObpInput, 'obp', 40, 80, false);

    if (els.simPlacedPenalty) {
      els.simPlacedPenalty.addEventListener('change', function () {
        simState.prevPlaced = !!els.simPlacedPenalty.checked;
        saveSimToApp();
        playSound('toggle');
        renderAll();
      });
    }

    if (els.simSaveObpBtn) {
      els.simSaveObpBtn.addEventListener('click', function () {
        var st = getAppState();
        st.obp = simState.obp;
        st.prevPlaced = simState.prevPlaced;
        saveSimToApp();
        if (bridge && typeof bridge.onObpSaved === 'function') {
          bridge.onObpSaved(simState.obp, simState.prevPlaced);
        }
        playSound('star');
        notify('ÖBP (' + fmt(simState.obp, 1) + ') ve yerleşme durumu kaydedildi.', 'teal');
      });
    }

    if (els.simResetBtn) {
      els.simResetBtn.addEventListener('click', function () {
        var st = getAppState();
        simState.source = 'manual';
        simState.sayNet = 30;
        simState.sozNet = 25;
        simState.obp = toNumOrNull(st.obp) !== null ? clamp(toNumOrNull(st.obp), 40, 80) : 65;
        simState.prevPlaced = !!st.prevPlaced;
        saveSimToApp();
        playSound('click');
        renderAll();
        notify('Simülatör varsayılan netlere sıfırlandı.');
      });
    }

    // Search
    if (els.targetSearchInput) {
      els.targetSearchInput.addEventListener('input', function () {
        filters.search = els.targetSearchInput.value;
        if (els.targetSearchClear) {
          els.targetSearchClear.classList.toggle('visible', filters.search.length > 0);
        }
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    if (els.targetSearchClear) {
      els.targetSearchClear.addEventListener('click', function () {
        filters.search = '';
        if (els.targetSearchInput) {
          els.targetSearchInput.value = '';
          els.targetSearchInput.focus();
        }
        els.targetSearchClear.classList.remove('visible');
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    // Dropdown filters
    if (els.filterCity) {
      els.filterCity.addEventListener('change', function () {
        filters.city = els.filterCity.value;
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    if (els.filterType) {
      els.filterType.addEventListener('change', function () {
        filters.type = els.filterType.value;
        if (filters.quick === 'devlet' && trFold(filters.type).indexOf('devlet') === -1) {
          filters.quick = 'all';
          syncQuickChipUI();
        }
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    if (els.filterLang) {
      els.filterLang.addEventListener('change', function () {
        filters.lang = els.filterLang.value;
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    if (els.filterStatus) {
      els.filterStatus.addEventListener('change', function () {
        filters.status = els.filterStatus.value;
        if (['reachable', 'borderline', 'far'].indexOf(filters.quick) !== -1 && filters.quick !== filters.status) {
          filters.quick = filters.status === 'all' ? 'all' : filters.status;
          syncQuickChipUI();
        }
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    if (els.filterSort) {
      els.filterSort.addEventListener('change', function () {
        filters.sort = els.filterSort.value;
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    // Quick chips
    if (els.targetsQuickChips) {
      els.targetsQuickChips.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-quick-target]');
        if (!btn) return;
        var mode = btn.getAttribute('data-quick-target');
        filters.quick = mode;
        playSound('click');

        if (mode === 'all') {
          filters.status = 'all';
          filters.type = 'all';
          if (els.filterStatus) els.filterStatus.value = 'all';
          if (els.filterType) els.filterType.value = 'all';
        } else if (mode === 'favorites') {
          filters.status = 'all';
          if (els.filterStatus) els.filterStatus.value = 'all';
        } else if (mode === 'reachable' || mode === 'borderline' || mode === 'far') {
          filters.status = mode;
          if (els.filterStatus) els.filterStatus.value = mode;
        } else if (mode === 'devlet') {
          filters.status = 'all';
          if (els.filterStatus) els.filterStatus.value = 'all';
          filters.type = 'all';
          if (els.filterType) els.filterType.value = 'all';
        }

        syncQuickChipUI();
        renderSummaryAndDirectory(getCurrentScore());
      });
    }

    // Delegated actions: Primary Target card
    if (els.primaryTargetCardBody) {
      els.primaryTargetCardBody.addEventListener('click', function (e) {
        var actBtn = e.target.closest('[data-action]');
        if (!actBtn) return;
        var action = actBtn.getAttribute('data-action');
        var no = actBtn.getAttribute('data-no');
        if (action === 'detail') openDetail(no);
        else if (action === 'fav') toggleFavorite(no);
        else if (action === 'unpin') clearPrimary();
      });
    }

    // Delegated actions: Table & Card List
    var handleListClick = function (e) {
      var actBtn = e.target.closest('[data-action]');
      if (actBtn) {
        e.stopPropagation();
        var action = actBtn.getAttribute('data-action');
        var no = actBtn.getAttribute('data-no');
        if (action === 'fav') toggleFavorite(no);
        else if (action === 'pin') togglePrimary(no);
        return;
      }
      var row = e.target.closest('[data-row-no]');
      if (row) {
        openDetail(row.getAttribute('data-row-no'));
      }
    };

    if (els.targetsTableBody) els.targetsTableBody.addEventListener('click', handleListClick);
    if (els.targetsCardList) els.targetsCardList.addEventListener('click', handleListClick);

    // Detail modal events
    if (els.tdCloseBtn) els.tdCloseBtn.addEventListener('click', closeDetail);
    if (els.tdCloseFooterBtn) els.tdCloseFooterBtn.addEventListener('click', closeDetail);
    if (els.targetDetailModal) {
      els.targetDetailModal.addEventListener('click', function (e) {
        if (e.target === els.targetDetailModal) closeDetail();
      });
    }
    if (els.tdFavBtn) {
      els.tdFavBtn.addEventListener('click', function () {
        if (activeDetailNo !== null) toggleFavorite(activeDetailNo);
      });
    }
    if (els.tdPinBtn) {
      els.tdPinBtn.addEventListener('click', function () {
        if (activeDetailNo !== null) togglePrimary(activeDetailNo);
      });
    }
  }

  /* ===================================================================
     PUBLIC API
  =================================================================== */
  function init(options) {
    bridge = options || null;

    if (!bridge) {
      try {
        var raw = localStorage.getItem(FALLBACK_STORE_KEY);
        if (raw) {
          fallbackState = Object.assign(fallbackState, JSON.parse(raw));
        }
      } catch (e) {
        /* ignore */
      }
    }

    cacheElements();
    loadDataset();
    populateFilterDropdowns();
    renderDatasetMeta();
    loadSimStateFromApp();

    if (!initialized) {
      bindEvents();
      initialized = true;
    }

    renderAll();
  }

  function syncFromApp() {
    loadSimStateFromApp();
    renderAll();
  }

  global.DGSTargets = {
    init: init,
    syncFromApp: syncFromApp,
    renderAll: renderAll,
    computeScore: computeScore,
    getCurrentScore: getCurrentScore,
    getFormulaLabel: getFormulaLabel,
    getProgramByNo: function (no) { return programMap.get(toNumOrNull(no)) || null; },
    getDatasetStats: function () { return { total: programs.length, meta: meta }; },
    openDetail: openDetail,
    closeDetail: closeDetail,
    isModalOpen: function () {
      return !!(els.targetDetailModal && els.targetDetailModal.classList.contains('active'));
    },
    focusSearch: function () {
      if (els.targetSearchInput) {
        els.targetSearchInput.focus();
        els.targetSearchInput.select();
      }
    },
    DEFAULT_FORMULA: Object.assign({}, DEFAULT_FORMULA)
  };
})(window);