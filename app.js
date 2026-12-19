/* =====================================================================
   DGS PULSE v3.0 — Core Application Controller
   Handles: State & v2 Migration, Curriculum (13 groups / 138 topics),
   XP/Ranks/Badges, Monthly & Yearly Heatmaps, Countdown + Stopwatch,
   Exams & SVG Trend Chart, Notifications, Sound Engine, Backup/CSV
===================================================================== */

(function (global) {
  'use strict';

  var STORAGE_KEY = 'dgs_pulse_v3';
  var LEGACY_KEY = 'dgs_pulse_v2';
  var VIEW_MODE_KEY = 'dgs_pulse_view_mode';

  var DEFAULT_FORMULA = {
    base: 140,
    say: 3.0,
    soz: 0.6,
    obp: 0.6,
    placedObp: 0.45
  };

  var TAB_ORDER = [
    'tab-dashboard',
    'tab-topics',
    'tab-timer',
    'tab-exams',
    'tab-targets',
    'tab-settings'
  ];

  var TAB_META = {
    'tab-dashboard': {
      title: 'Komuta Merkezi',
      sub: 'Günlük hedef, aktivite matrisi ve birincil hedef radarı'
    },
    'tab-topics': {
      title: 'Müfredat & Konular',
      sub: '13 grup, 138 DGS konusunu arama ve durum filtreleriyle yönet'
    },
    'tab-timer': {
      title: 'Odak Reaktörü',
      sub: 'Geri sayım blokları, kronometre tur kayıtları ve oturum günlüğü'
    },
    'tab-exams': {
      title: 'Deneme & Net Laboratuvarı',
      sub: '50 SAY + 50 SÖZ net hesabı, puan tahmini ve gelişim grafiği'
    },
    'tab-targets': {
      title: 'Hedefler & Puan Simülatörü',
      sub: 'DGS 2026 taban puanları, canlı simülasyon ve 2027 trend bandı'
    },
    'tab-settings': {
      title: 'Ayarlar & Sistem',
      sub: 'Profil, katsayı kalibrasyonu, bildirimler ve yedekleme araçları'
    }
  };

  var MONTHS_TR = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ];

  var MONTHS_SHORT_TR = [
    'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
    'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'
  ];

  var SUBJECT_COLORS = {
    'Matematik': '#34D399',
    'Geometri': '#2DD4BF',
    'Türkçe': '#FBBF24'
  };

  var RANKS = [
    { level: 1, title: 'Aday Mühendis', minXp: 0, desc: 'İlk adımlar atıldı. İstikrarlı tempo her şeyin başı.' },
    { level: 2, title: 'Çözüm Çırağı', minXp: 250, desc: 'Temel alışkanlık oturdu. Soru hızın yükselişe geçti.' },
    { level: 3, title: 'Soru Avcısı', minXp: 750, desc: 'Disiplinli çalışma ve düzenli tekrarlarla fark yaratıyorsun.' },
    { level: 4, title: 'Net Stratejisti', minXp: 1600, desc: 'Deneme ve süre yönetimiyle hedef puan bandına yaklaşıyorsun.' },
    { level: 5, title: 'SAY Komutanı', minXp: 3000, desc: 'Yüksek odak ve sağlam müfredat hakimiyeti seni zirveye taşıyor.' },
    { level: 6, title: 'DGS Efsanesi', minXp: 5000, desc: 'En üst rütbedesin. Sınav gününe hazır bir makine gibi ilerliyorsun.' }
  ];

  var BADGES = [
    {
      id: 'first_step',
      name: 'İlk Kıvılcım',
      desc: 'Toplam 10 soru çöz',
      icon: 'bolt',
      check: function (m) { return m.totalSolved >= 10; }
    },
    {
      id: 'century',
      name: 'Yüzler Kulübü',
      desc: 'Toplam 100 soru çöz',
      icon: 'flame',
      check: function (m) { return m.totalSolved >= 100; }
    },
    {
      id: 'streak_7',
      name: '7 Gün Seri',
      desc: '7 gün üst üste çalış',
      icon: 'calendar',
      check: function (m) { return m.maxStreakAll >= 7 || m.currentStreak >= 7; }
    },
    {
      id: 'focus_300',
      name: '5 Saat Odak',
      desc: '300 dakika odak süresi kaydet',
      icon: 'clock',
      check: function (m) { return m.totalFocusMin >= 300; }
    },
    {
      id: 'topic_15',
      name: 'Müfredat İzci',
      desc: '15 konuyu tamamla',
      icon: 'book',
      check: function (m) { return m.topicsDone >= 15; }
    },
    {
      id: 'topic_50',
      name: 'Konu Ustası',
      desc: '50 konuyu tamamla',
      icon: 'award',
      check: function (m) { return m.topicsDone >= 50; }
    },
    {
      id: 'exam_3',
      name: 'Deneme Pilotu',
      desc: '3 deneme kaydı ekle',
      icon: 'chart',
      check: function (m) { return m.examsCount >= 3; }
    },
    {
      id: 'high_net',
      name: '60+ Net Barajı',
      desc: 'Bir denemede 60+ nete ulaş',
      icon: 'target',
      check: function (m) { return m.bestNet >= 60; }
    }
  ];

  /* 13 Grup / 138 Konu — Matematik: 30, Geometri: 35, Türkçe: 73 */
  var RAW_CURRICULUM = [
    // MATEMATİK (4 grup, 30 konu)
    {
      id: 'mat-temel',
      subject: 'Matematik',
      title: 'Temel Kavramlar & Sayılar',
      topics: [
        'Temel Kavramlar ve Sayı Kümeleri',
        'Tek - Çift ve Pozitif - Negatif Sayılar',
        'Ardışık Sayılar',
        'Basamak Kavramı ve Çözümleme',
        'Bölme ve Bölünebilme Kuralları',
        'Asal Sayılar ve Faktöriyel',
        'EBOB - EKOK',
        'Rasyonel ve Ondalık Sayılar'
      ]
    },
    {
      id: 'mat-cebir',
      subject: 'Matematik',
      title: 'Cebir & Denklemler',
      topics: [
        'Basit Eşitsizlikler',
        'Mutlak Değer',
        'Üslü İfadeler',
        'Köklü İfadeler',
        'Çarpanlara Ayırma',
        'Oran - Orantı',
        'Denklem Çözme (1. Derece)',
        'Kümeler',
        'Fonksiyonlar'
      ]
    },
    {
      id: 'mat-prob',
      subject: 'Matematik',
      title: 'Problemler',
      topics: [
        'Sayı ve Kesir Problemleri',
        'Yaş Problemleri',
        'İşçi ve Havuz Problemleri',
        'Hız ve Hareket Problemleri',
        'Yüzde, Kâr ve Zarar Problemleri',
        'Karışım Problemleri',
        'Grafik ve Tablo Problemleri'
      ]
    },
    {
      id: 'mat-ileri',
      subject: 'Matematik',
      title: 'İleri Matematik & Sayısal Mantık',
      topics: [
        'İşlem ve Modüler Aritmetik',
        'Permütasyon',
        'Kombinasyon',
        'Olasılık',
        'Sayısal Mantık - Diziler ve Örüntüler',
        'Sayısal Mantık - Tablo, Şekil ve Akıl Yürütme'
      ]
    },
    // GEOMETRİ (4 grup, 35 konu)
    {
      id: 'geo-ucgen',
      subject: 'Geometri',
      title: 'Doğru & Üçgenler',
      topics: [
        'Doğruda Açılar',
        'Üçgende Açılar',
        'Dik Üçgen ve Pisagor Bağıntıları',
        'Özel Dik Üçgenler',
        'İkizkenar Üçgen',
        'Eşkenar Üçgen',
        'Üçgende Açıortay',
        'Üçgende Kenarortay',
        'Üçgende Eşlik ve Benzerlik',
        'Üçgende Alan',
        'Üçgende Açı - Kenar Bağıntıları',
        'Çokgenler ve Temel Özellikleri'
      ]
    },
    {
      id: 'geo-dortgen',
      subject: 'Geometri',
      title: 'Dörtgenler',
      topics: [
        'Dörtgenler ve Genel Özellikleri',
        'Yamuk',
        'Paralelkenar',
        'Eşkenar Dörtgen',
        'Dikdörtgen',
        'Kare',
        'Deltoid',
        'Dörtgenlerde Alan Hesapları'
      ]
    },
    {
      id: 'geo-cember',
      subject: 'Geometri',
      title: 'Çember & Daire',
      topics: [
        'Çemberde Açılar',
        'Çemberde Uzunluk ve Kiriş',
        'Çemberde Teğet Özellikleri',
        'Dairede Çevre ve Alan',
        'Daire Dilimi ve Parçası Alanı',
        'Çember ve Dörtgen Bileşik Sorular'
      ]
    },
    {
      id: 'geo-kati',
      subject: 'Geometri',
      title: 'Katı Cisimler & Analitik Geometri',
      topics: [
        'Prizmalar (Küp, Dikdörtgen Prizma)',
        'Silindir',
        'Piramit ve Koni',
        'Küre',
        'Noktanın Analitik İncelenmesi',
        'Doğrunun Analitik İncelenmesi',
        'Doğruların Birbirine Göre Durumu',
        'Çemberin Analitik İncelenmesi',
        'Şekil Katlama, Kesme ve Dönüşümler'
      ]
    },
    // TÜRKÇE (5 grup, 73 konu)
    {
      id: 'tur-sozcuk',
      subject: 'Türkçe',
      title: 'Sözcükte Anlam',
      topics: [
        'Gerçek (Temel) Anlam',
        'Yan Anlam',
        'Mecaz Anlam',
        'Terim Anlam',
        'Eş Anlamlı (Anlamdaş) Sözcükler',
        'Yakın Anlamlı Sözcükler',
        'Zıt (Karşıt) Anlamlı Sözcükler',
        'Eş Sesli (Sesteş) Sözcükler',
        'Somut ve Soyut Anlam',
        'Genel ve Özel Anlam',
        'Nicel ve Nitel Anlam',
        'Ad Aktarması (Mecaz-ı Mürsel)',
        'Deyimler ve İkilemeler',
        'Atasözleri, Özdeyişler ve Yansıma Sözcükler'
      ]
    },
    {
      id: 'tur-cumle',
      subject: 'Türkçe',
      title: 'Cümlede Anlam',
      topics: [
        'Neden - Sonuç (Sebep - Sonuç) Cümleleri',
        'Amaç - Sonuç Cümleleri',
        'Koşul - Sonuç (Şart) Cümleleri',
        'Karşılaştırma Cümleleri',
        'Benzetme ve Örneklendirme Cümleleri',
        'Tanımlama Cümleleri',
        'Öznel ve Nesnel Yargılı Cümleler',
        'Doğrudan ve Dolaylı Anlatım',
        'Varsayım ve Olasılık (İhtimal) Cümleleri',
        'Tahmin ve Sezgi Cümleleri',
        'Eleştiri ve Öz Eleştiri Cümleleri',
        'Aşamalı Durum Bildiren Cümleler',
        'Yakınma, Hayıflanma ve Sitem Cümleleri',
        'Anlamca Yakın ve Çelişen Cümleler',
        'Cümle Tamamlama ve Cümle Oluşturma',
        'Kesin Olarak Çıkarılabilecek Yargı'
      ]
    },
    {
      id: 'tur-paragraf',
      subject: 'Türkçe',
      title: 'Paragrafta Anlam & Yapı',
      topics: [
        'Paragrafın Konusu',
        'Paragrafın Başlığı',
        'Paragrafın Ana Düşüncesi (Ana Fikir)',
        'Paragrafın Yardımcı Düşünceleri',
        'Paragrafta Değinilmemiştir / Çıkarılamaz Soruları',
        'Paragrafta Asıl Anlatılmak İstenen',
        'Paragrafın Giriş Cümlesini Bulma',
        'Paragrafın Gelişme Bölümünü Tamamlama',
        'Paragrafın Sonuç Cümlesini Bulma',
        'Paragrafı İki Bölüme Ayırma',
        'Düşüncenin Akışını Bozan Cümle',
        'Paragrafta Cümle Ekleme ve Yerleştirme',
        'Karışık Cümlelerden Paragraf Oluşturma (Sıralama)',
        'Paragrafta Soru - Cevap İlişkisi',
        'Çoklu Paragraf Soruları (İkili / Üçlü)',
        'Paragrafta Anlatım Biçimleri (Öyküleme, Betimleme, Açıklama, Tartışma)',
        'Düşünceyi Geliştirme Yolları (Tanımlama, Tanık Gösterme, Sayısal Veri)',
        'Anlatıcı Türleri (1. Kişi, 3. Kişi, Hâkim / Gözlemci)',
        'Paragrafta Anlatım İlkeleri (Açıklık, Akıcılık, Duruluk, Yalınlık)',
        'Anlam Bütünlüğü ve Çıkarım Analizi'
      ]
    },
    {
      id: 'tur-dilbilgisi',
      subject: 'Türkçe',
      title: 'Dil Bilgisi & Yazım',
      topics: [
        'Anlatım Bozuklukları - Gereksiz Sözcük Kullanımı',
        'Anlatım Bozuklukları - Anlamca Çelişen ve Yanlış Anlamda Sözcük',
        'Anlatım Bozuklukları - Deyim ve Atasözü Yanlışları',
        'Anlatım Bozuklukları - Özne - Yüklem Uyuşmazlığı',
        'Anlatım Bozuklukları - Öge Eksikliği ve Tamlama Yanlışları',
        'Anlatım Bozuklukları - Ek ve Çatı Uyuşmazlığı',
        'Yazım Kuralları - Büyük Harflerin Kullanımı',
        'Yazım Kuralları - de / da, ki ve mi Yazımı',
        'Yazım Kuralları - Birleşik ve Ayrı Yazılan Sözcükler',
        'Yazım Kuralları - Sayıların ve Kısaltmaların Yazımı',
        'Noktalama İşaretleri - Nokta, Virgül, Noktalı Virgül',
        'Noktalama İşaretleri - İki Nokta, Üç Nokta, Soru ve Ünlem',
        'Noktalama İşaretleri - Tırnak, Kesme ve Kısa Çizgi'
      ]
    },
    {
      id: 'tur-mantik',
      subject: 'Türkçe',
      title: 'Sözel Mantık & Muhakeme',
      topics: [
        'Sözel Mantık - Doğrusal Sıralama Problemleri',
        'Sözel Mantık - Dairesel ve Konumsal Sıralama',
        'Sözel Mantık - Gruplama ve Eşleştirme Tabloları',
        'Sözel Mantık - Birden Fazla Özellikli Eşleştirme',
        'Sözel Mantık - Zaman, Gün ve Takvim Planlama',
        'Sözel Mantık - Kat, Bina ve Mekân Yerleştirme',
        'Sözel Mantık - Turnuva, Yarışma ve Puanlama',
        'Sözel Mantık - Yön, Rota ve Şema Soruları',
        'Sözel Mantık - Doğru - Yanlış ve Kesinlik Yargıları',
        'Sözel Mantık - Öncül Zinciri ve İleri Muhakeme'
      ]
    }
  ];

  // Flatten curriculum with stable IDs
  var CURRICULUM_GROUPS = [];
  var ALL_TOPICS = [];
  var SUBJECT_TOTALS = { Matematik: 0, Geometri: 0, Türkçe: 0 };

  (function buildCurriculum() {
    RAW_CURRICULUM.forEach(function (grp) {
      var items = grp.topics.map(function (title, idx) {
        var id = grp.id + '-' + (idx + 1);
        var entry = {
          id: id,
          groupId: grp.id,
          subject: grp.subject,
          title: title
        };
        ALL_TOPICS.push(entry);
        SUBJECT_TOTALS[grp.subject] = (SUBJECT_TOTALS[grp.subject] || 0) + 1;
        return entry;
      });
      CURRICULUM_GROUPS.push({
        id: grp.id,
        subject: grp.subject,
        title: grp.title,
        items: items
      });
    });
  })();

  /* ===================================================================
     SOUND ENGINE (Web Audio API)
  =================================================================== */
  var SoundEngine = (function () {
    var ctx = null;

    function ensureCtx() {
      if (!ctx) {
        var AudioCtor = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtor) return null;
        ctx = new AudioCtor();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }

    function beep(freq, duration, type, volume, delay) {
      var c = ensureCtx();
      if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume || 0.08, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    return {
      play: function (kind) {
        if (!state || !state.sound) return;
        try {
          switch (kind) {
            case 'add':
              beep(520, 0.07, 'triangle', 0.08, 0);
              beep(740, 0.09, 'sine', 0.06, 0.055);
              break;
            case 'toggle':
              beep(440, 0.05, 'triangle', 0.06, 0);
              break;
            case 'star':
              beep(660, 0.08, 'sine', 0.08, 0);
              beep(880, 0.12, 'triangle', 0.07, 0.07);
              break;
            case 'pin':
              beep(587, 0.08, 'triangle', 0.08, 0);
              beep(784, 0.11, 'sine', 0.07, 0.06);
              break;
            case 'open':
              beep(390, 0.06, 'sine', 0.05, 0);
              break;
            case 'complete':
              beep(523.25, 0.14, 'triangle', 0.1, 0);
              beep(659.25, 0.14, 'triangle', 0.1, 0.14);
              beep(783.99, 0.24, 'triangle', 0.11, 0.28);
              break;
            case 'rankup':
              beep(523.25, 0.12, 'triangle', 0.1, 0);
              beep(659.25, 0.12, 'triangle', 0.1, 0.11);
              beep(783.99, 0.14, 'triangle', 0.1, 0.22);
              beep(1046.5, 0.36, 'sine', 0.12, 0.34);
              break;
            case 'error':
              beep(210, 0.14, 'sawtooth', 0.06, 0);
              break;
            case 'click':
            default:
              beep(480, 0.04, 'sine', 0.045, 0);
              break;
          }
        } catch (e) {
          /* ignore audio errors */
        }
      }
    };
  })();

  /* ===================================================================
     DEFAULT STATE & MIGRATION (v2 -> v3)
  =================================================================== */
  var nowInit = new Date();
  var state = null;
  var activeTab = 'tab-dashboard';

  var viewState = {
    calYear: nowInit.getFullYear(),
    calMonth: nowInit.getMonth(),
    heatmapYear: nowInit.getFullYear(),
    selectedDate: dateKey(nowInit),
    topicSubject: 'all',
    topicStatus: 'all',
    topicSearch: '',
    openGroups: new Set([CURRICULUM_GROUPS[0].id])
  };

  var timerState = {
    mode: 'countdown', // countdown | chrono
    durationSec: 25 * 60,
    remainingSec: 25 * 60,
    presetLabel: 'POMODORO',
    running: false,
    endAt: 0,
    intervalId: null,
    // stopwatch
    chronoRunning: false,
    chronoStartAt: 0,
    chronoAccumMs: 0,
    chronoLastLapMs: 0,
    chronoIntervalId: null,
    laps: []
  };

  var toastTimer = null;
  var notifIntervalId = null;
  var celebrationAnimId = null;
  var els = {};

  function defaultState() {
    return {
      version: 3,
      dailyGoal: 100,
      examDate: '',
      obp: 65,
      prevPlaced: false,
      formula: Object.assign({}, DEFAULT_FORMULA),
      sound: true,
      timerAlarm: true,
      notifications: {
        enabled: false,
        daily: true,
        streak: true,
        timer: true,
        exam: false,
        reminderTime: '20:00',
        lastReminderDate: ''
      },
      dailyLogs: {}, // { 'YYYY-MM-DD': { q: number, min: number } }
      topicStatus: {}, // { [topicId]: 'todo' | 'studying' | 'done' }
      focusSessions: [], // [{ id, date, ts, min, topic, kind }]
      exams: [], // [{ id, name, date, sayCorrect, sayWrong, sayNet, sozCorrect, sozWrong, sozNet, totalNet }]
      favorites: [],
      primaryTargetNo: null,
      simulator: {
        source: 'manual',
        sayNet: 30,
        sozNet: 25,
        obp: 65,
        prevPlaced: false
      },
      highestRankSeen: 1
    };
  }

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseDateKey(key) {
    var parts = String(key || '').split('-');
    if (parts.length !== 3) return null;
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }

  function formatDateTR(key) {
    var d = parseDateKey(key);
    if (!d) return key || '—';
    return d.getDate() + ' ' + MONTHS_TR[d.getMonth()] + ' ' + d.getFullYear();
  }

  function toNum(val, fallback) {
    var n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function trFold(str) {
    return String(str || '').toLocaleLowerCase('tr-TR')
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

  function normalizeDailyLogs(rawLogs) {
    var out = {};
    if (!rawLogs || typeof rawLogs !== 'object') return out;
    Object.keys(rawLogs).forEach(function (k) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      var val = rawLogs[k];
      if (typeof val === 'number') {
        out[k] = { q: Math.max(0, Math.round(val)), min: 0 };
      } else if (val && typeof val === 'object') {
        var q = Math.max(0, Math.round(toNum(val.q !== undefined ? val.q : (val.questions !== undefined ? val.questions : val.solved), 0)));
        var min = Math.max(0, Math.round(toNum(val.min !== undefined ? val.min : (val.focusMin !== undefined ? val.focusMin : val.minutes), 0)));
        if (q > 0 || min > 0) out[k] = { q: q, min: min };
      }
    });
    return out;
  }

  function normalizeTopicStatus(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;

    var byTitle = {};
    ALL_TOPICS.forEach(function (t) {
      byTitle[trFold(t.title)] = t.id;
    });
    var validIds = new Set(ALL_TOPICS.map(function (t) { return t.id; }));

    var mapVal = function (v) {
      if (v === true || v === 'done' || v === 2 || v === 'completed') return 'done';
      if (v === 'studying' || v === 'progress' || v === 1 || v === 'active') return 'studying';
      return null;
    };

    Object.keys(raw).forEach(function (k) {
      var mapped = mapVal(raw[k]);
      if (!mapped) return;
      if (validIds.has(k)) {
        out[k] = mapped;
      } else {
        var byFold = byTitle[trFold(k)];
        if (byFold) out[byFold] = mapped;
      }
    });
    return out;
  }

  function normalizeExams(rawExams) {
    if (!Array.isArray(rawExams)) return [];
    return rawExams.map(function (ex, i) {
      var sc = clamp(Math.round(toNum(ex.sayCorrect, 0)), 0, 50);
      var sw = clamp(Math.round(toNum(ex.sayWrong, 0)), 0, 50);
      var zc = clamp(Math.round(toNum(ex.sozCorrect, 0)), 0, 50);
      var zw = clamp(Math.round(toNum(ex.sozWrong, 0)), 0, 50);
      var sayNet = ex.sayNet !== undefined ? toNum(ex.sayNet, sc - sw / 4) : (sc - sw / 4);
      var sozNet = ex.sozNet !== undefined ? toNum(ex.sozNet, zc - zw / 4) : (zc - zw / 4);
      return {
        id: ex.id || (Date.now() + i),
        name: String(ex.name || ('Deneme #' + (i + 1))).slice(0, 60),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(ex.date || '')) ? String(ex.date) : dateKey(new Date()),
        sayCorrect: sc,
        sayWrong: sw,
        sayNet: Number(sayNet.toFixed(2)),
        sozCorrect: zc,
        sozWrong: zw,
        sozNet: Number(sozNet.toFixed(2)),
        totalNet: Number((sayNet + sozNet).toFixed(2))
      };
    });
  }

  function normalizeState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== 'object') return base;

    base.dailyGoal = clamp(Math.round(toNum(raw.dailyGoal !== undefined ? raw.dailyGoal : raw.goal, 100)), 10, 500);
    base.examDate = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.examDate || '')) ? String(raw.examDate) : '';
    base.obp = clamp(toNum(raw.obp, 65), 40, 80);
    base.prevPlaced = !!raw.prevPlaced;

    var rf = raw.formula || {};
    base.formula = {
      base: toNum(rf.base, DEFAULT_FORMULA.base),
      say: toNum(rf.say, DEFAULT_FORMULA.say),
      soz: toNum(rf.soz, DEFAULT_FORMULA.soz),
      obp: toNum(rf.obp, DEFAULT_FORMULA.obp),
      placedObp: toNum(rf.placedObp, DEFAULT_FORMULA.placedObp)
    };

    base.sound = raw.sound !== undefined ? !!raw.sound : true;
    base.timerAlarm = raw.timerAlarm !== undefined ? !!raw.timerAlarm : true;

    var rn = raw.notifications || {};
    base.notifications = {
      enabled: !!rn.enabled,
      daily: rn.daily !== undefined ? !!rn.daily : true,
      streak: rn.streak !== undefined ? !!rn.streak : true,
      timer: rn.timer !== undefined ? !!rn.timer : true,
      exam: !!rn.exam,
      reminderTime: /^\d{2}:\d{2}$/.test(String(rn.reminderTime || '')) ? String(rn.reminderTime) : '20:00',
      lastReminderDate: String(rn.lastReminderDate || '')
    };

    base.dailyLogs = normalizeDailyLogs(raw.dailyLogs || raw.logs || raw.history);
    base.topicStatus = normalizeTopicStatus(raw.topicStatus || raw.topics);
    base.exams = normalizeExams(raw.exams);

    if (Array.isArray(raw.focusSessions)) {
      base.focusSessions = raw.focusSessions
        .filter(function (s) { return s && toNum(s.min, 0) > 0; })
        .slice(0, 120)
        .map(function (s, idx) {
          return {
            id: s.id || (Date.now() + idx),
            date: /^\d{4}-\d{2}-\d{2}$/.test(String(s.date || '')) ? String(s.date) : dateKey(new Date()),
            ts: toNum(s.ts, Date.now()),
            min: Math.max(1, Math.round(toNum(s.min, 0))),
            topic: String(s.topic || 'Genel DGS').slice(0, 40),
            kind: String(s.kind || 'Odak')
          };
        });
    } else if (toNum(raw.totalFocusMin || raw.focusMinutes, 0) > 0) {
      var legacyMin = Math.round(toNum(raw.totalFocusMin || raw.focusMinutes, 0));
      base.focusSessions = [{
        id: Date.now(),
        date: dateKey(new Date()),
        ts: Date.now(),
        min: legacyMin,
        topic: 'Aktarılan Süre (v2)',
        kind: 'Göç'
      }];
    }

    if (Array.isArray(raw.favorites)) {
      base.favorites = Array.from(new Set(raw.favorites.map(Number).filter(Number.isFinite)));
    }
    base.primaryTargetNo = Number.isFinite(Number(raw.primaryTargetNo)) && raw.primaryTargetNo !== null
      ? Number(raw.primaryTargetNo)
      : null;

    var rs = raw.simulator || {};
    base.simulator = {
      source: ['manual', 'last', 'best', 'avg'].indexOf(rs.source) !== -1 ? rs.source : 'manual',
      sayNet: clamp(toNum(rs.sayNet, 30), 0, 50),
      sozNet: clamp(toNum(rs.sozNet, 25), 0, 50),
      obp: clamp(toNum(rs.obp, base.obp), 40, 80),
      prevPlaced: rs.prevPlaced !== undefined ? !!rs.prevPlaced : base.prevPlaced
    };

    base.highestRankSeen = Math.max(1, Math.round(toNum(raw.highestRankSeen || raw.lastRankLevel, 1)));
    return base;
  }

  function loadState() {
    try {
      var rawV3 = localStorage.getItem(STORAGE_KEY);
      if (rawV3) {
        return normalizeState(JSON.parse(rawV3));
      }
      var rawV2 = localStorage.getItem(LEGACY_KEY);
      if (rawV2) {
        var migrated = normalizeState(JSON.parse(rawV2));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        setTimeout(function () {
          showToast('v2 verilerin v3.0 yapısına başarıyla aktarıldı.', 'gold');
        }, 500);
        return migrated;
      }
    } catch (e) {
      /* ignore corrupted storage */
    }
    return defaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Yerel depolama alanı dolu. JSON yedeği almanı öneririz.', 'error');
    }
  }

  /* ===================================================================
     METRICS, XP, RANKS, STREAKS & BADGES
  =================================================================== */
  function computeMetrics() {
    var totalSolved = 0;
    var activeDays = 0;
    var logs = state.dailyLogs || {};
    var logKeys = Object.keys(logs);

    logKeys.forEach(function (k) {
      var q = toNum(logs[k] && logs[k].q, 0);
      if (q > 0) {
        totalSolved += q;
        activeDays++;
      }
    });

    var todayKey = dateKey(new Date());
    var todayQ = toNum(logs[todayKey] && logs[todayKey].q, 0);

    // Current streak (ending today, or yesterday if today is still 0)
    var currentStreak = 0;
    var cursor = new Date();
    cursor.setHours(12, 0, 0, 0);
    if (todayQ <= 0) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      var ck = dateKey(cursor);
      if (toNum(logs[ck] && logs[ck].q, 0) > 0) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    // All-time longest streak
    var maxStreakAll = 0;
    var activeSorted = logKeys
      .filter(function (k) { return toNum(logs[k] && logs[k].q, 0) > 0; })
      .sort();
    var run = 0;
    var prevTime = null;
    activeSorted.forEach(function (k) {
      var d = parseDateKey(k);
      if (!d) return;
      d.setHours(12, 0, 0, 0);
      var t = d.getTime();
      if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
        run++;
      } else {
        run = 1;
      }
      if (run > maxStreakAll) maxStreakAll = run;
      prevTime = t;
    });

    // Topics count
    var topicsDone = 0;
    var subjectDone = { Matematik: 0, Geometri: 0, Türkçe: 0 };
    ALL_TOPICS.forEach(function (t) {
      if (state.topicStatus[t.id] === 'done') {
        topicsDone++;
        subjectDone[t.subject] = (subjectDone[t.subject] || 0) + 1;
      }
    });

    // Focus minutes
    var totalFocusMin = 0;
    var todayFocusMin = 0;
    var sessions = Array.isArray(state.focusSessions) ? state.focusSessions : [];
    sessions.forEach(function (s) {
      var m = Math.max(0, toNum(s.min, 0));
      totalFocusMin += m;
      if (s.date === todayKey) todayFocusMin += m;
    });

    // Exams
    var exams = Array.isArray(state.exams) ? state.exams : [];
    var bestNet = 0;
    var avgNet = 0;
    if (exams.length) {
      var sumNet = 0;
      exams.forEach(function (ex) {
        var n = toNum(ex.totalNet, 0);
        sumNet += n;
        if (n > bestNet) bestNet = n;
      });
      avgNet = sumNet / exams.length;
    }

    var xp = totalSolved * 2 + totalFocusMin * 1 + topicsDone * 25 + exams.length * 35;
    var rank = RANKS[0];
    var nextRank = null;
    for (var i = 0; i < RANKS.length; i++) {
      if (xp >= RANKS[i].minXp) {
        rank = RANKS[i];
        nextRank = RANKS[i + 1] || null;
      }
    }

    return {
      totalSolved: totalSolved,
      activeDays: activeDays,
      todayQ: todayQ,
      currentStreak: currentStreak,
      maxStreakAll: maxStreakAll,
      topicsDone: topicsDone,
      subjectDone: subjectDone,
      totalFocusMin: totalFocusMin,
      todayFocusMin: todayFocusMin,
      sessionCount: sessions.length,
      examsCount: exams.length,
      bestNet: bestNet,
      avgNet: avgNet,
      xp: xp,
      rank: rank,
      nextRank: nextRank
    };
  }

  function intensityLevel(q, goal) {
    if (!q || q <= 0) return 0;
    var g = Math.max(10, goal || 100);
    if (q >= g) return 4;
    if (q >= Math.ceil(g * 0.6)) return 3;
    if (q >= Math.ceil(g * 0.25)) return 2;
    return 1;
  }

  function computeSayScore(sayNet, sozNet, obp, prevPlaced) {
    if (global.DGSTargets && typeof global.DGSTargets.computeScore === 'function') {
      return global.DGSTargets.computeScore(sayNet, sozNet, obp, prevPlaced, state.formula);
    }
    var f = state.formula || DEFAULT_FORMULA;
    var obpMult = prevPlaced ? f.placedObp : f.obp;
    return {
      total: f.base + sayNet * f.say + sozNet * f.soz + obp * obpMult
    };
  }

  function checkRankUp(metrics) {
    if (metrics.rank.level > state.highestRankSeen) {
      state.highestRankSeen = metrics.rank.level;
      saveState();
      showRankUpModal(metrics.rank);
    }
  }

  /* ===================================================================
     TOAST, RANK-UP OVERLAY & PARTICLE CANVAS
  =================================================================== */
  function showToast(msg, type) {
    if (!els.toast) return;
    els.toast.textContent = String(msg || '');
    els.toast.className = 'toast show' + (type ? ' ' + type : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('show');
    }, 2800);
  }

  function stopCelebration() {
    if (celebrationAnimId) {
      cancelAnimationFrame(celebrationAnimId);
      celebrationAnimId = null;
    }
    if (els.celebrationCanvas) {
      var ctx = els.celebrationCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, els.celebrationCanvas.width, els.celebrationCanvas.height);
    }
  }

  function startCelebration() {
    var canvas = els.celebrationCanvas;
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = global.innerWidth;
    canvas.height = global.innerHeight;

    var colors = ['#34D399', '#10B981', '#FBBF24', '#FDE68A', '#2DD4BF'];
    var particles = [];
    for (var i = 0; i < 90; i++) {
      particles.push({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * 140,
        y: canvas.height * 0.36 + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 8,
        vy: -Math.random() * 8 - 2.5,
        size: Math.random() * 6 + 3.5,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        life: 1
      });
    }

    stopCelebration();
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var alive = false;
      particles.forEach(function (p) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.2;
        p.rot += p.vrot;
        p.life -= 0.011;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          ctx.restore();
        }
      });
      if (alive && els.rankupOverlay && els.rankupOverlay.classList.contains('active')) {
        celebrationAnimId = requestAnimationFrame(tick);
      } else {
        celebrationAnimId = null;
      }
    }
    celebrationAnimId = requestAnimationFrame(tick);
  }

  function showRankUpModal(rank) {
    if (!els.rankupOverlay) return;
    if (els.rankupLevelBadge) els.rankupLevelBadge.textContent = 'Lv.' + rank.level;
    if (els.rankupTitle) els.rankupTitle.textContent = rank.title;
    if (els.rankupDesc) els.rankupDesc.textContent = rank.desc;
    els.rankupOverlay.classList.add('active');
    SoundEngine.play('rankup');
    startCelebration();
  }

  function closeRankUpModal() {
    if (els.rankupOverlay) els.rankupOverlay.classList.remove('active');
    stopCelebration();
  }

  /* ===================================================================
     SVG ICONS FOR BADGES
  =================================================================== */
  function badgeSvg(icon, unlocked) {
    var col = unlocked ? '#FBBF24' : '#649483';
    var common = 'width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    switch (icon) {
      case 'bolt':
        return '<svg ' + common + '><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>';
      case 'flame':
        return '<svg ' + common + '><path d="M12.5 2c.7 3.1-1.3 5.3-2.5 7-.6.8-1 1.6-1 2.6a3 3 0 0 0 6 0c0-1.1-.4-2.1-1-3 .9.5 1.8 1.5 2.4 2.7A6.9 6.9 0 0 1 17 14a5 5 0 0 1-10 0c0-2.6 1.5-5 3.1-7.2C11.1 5.4 12.1 3.8 12.5 2z"></path></svg>';
      case 'calendar':
        return '<svg ' + common + '><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>';
      case 'clock':
        return '<svg ' + common + '><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15.5 14"></polyline></svg>';
      case 'book':
        return '<svg ' + common + '><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>';
      case 'award':
        return '<svg ' + common + '><circle cx="12" cy="8" r="6"></circle><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"></path></svg>';
      case 'chart':
        return '<svg ' + common + '><path d="M3 3v18h18"></path><path d="M7 14l4-4 4 4 5-6"></path></svg>';
      case 'target':
      default:
        return '<svg ' + common + '><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="5"></circle><circle cx="12" cy="12" r="1.5"></circle></svg>';
    }
  }

  /* ===================================================================
     VIEW MODE & NAVIGATION
  =================================================================== */
  function getStoredViewMode() {
    try {
      var v = localStorage.getItem(VIEW_MODE_KEY);
      return (v === 'desktop' || v === 'mobile' || v === 'auto') ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function applyViewMode(mode, persist) {
    var chosen = (mode === 'desktop' || mode === 'mobile') ? mode : 'auto';
    if (persist) {
      try {
        localStorage.setItem(VIEW_MODE_KEY, chosen);
      } catch (e) { /* ignore */ }
    }
    var resolved = chosen === 'auto' ? (global.innerWidth >= 980 ? 'desktop' : 'mobile') : chosen;
    document.documentElement.setAttribute('data-view', resolved);

    document.querySelectorAll('.view-mode-btn[data-view-mode]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view-mode') === chosen);
    });
  }

  function switchTab(tabId) {
    if (!TAB_META[tabId]) return;
    activeTab = tabId;

    document.querySelectorAll('.tab-panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.id === tabId);
    });

    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      var isAct = btn.getAttribute('data-tab') === tabId;
      btn.classList.toggle('active', isAct);
      if (btn.getAttribute('role') === 'tab') {
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      }
    });

    var meta = TAB_META[tabId];
    if (els.topbarPageTitle) els.topbarPageTitle.textContent = meta.title;
    if (els.topbarPageSub) els.topbarPageSub.textContent = meta.sub;

    closeDrawer();
    global.scrollTo({ top: 0, behavior: 'auto' });

    if (tabId === 'tab-targets' && global.DGSTargets) {
      global.DGSTargets.renderAll();
    } else if (tabId === 'tab-exams') {
      renderExamPreview();
      renderExamTrendChart();
    }
  }

  function openDrawer() {
    if (els.hamburgerDrawer) els.hamburgerDrawer.classList.add('open');
    if (els.menuBackdrop) els.menuBackdrop.classList.add('open');
    if (els.menuOpenBtn) els.menuOpenBtn.setAttribute('aria-expanded', 'true');
  }

  function closeDrawer() {
    if (els.hamburgerDrawer) els.hamburgerDrawer.classList.remove('open');
    if (els.menuBackdrop) els.menuBackdrop.classList.remove('open');
    if (els.menuOpenBtn) els.menuOpenBtn.setAttribute('aria-expanded', 'false');
  }

  /* ===================================================================
     DASHBOARD RENDERING (RANK, RING, CALENDARS, BADGES)
  =================================================================== */
  function renderHeaderAndDashboard(metrics) {
    var m = metrics || computeMetrics();

    if (els.streakCount) els.streakCount.textContent = m.currentStreak + ' gün';
    if (els.sidebarRankName) els.sidebarRankName.textContent = m.rank.title;
    if (els.sidebarXpText) els.sidebarXpText.textContent = m.xp.toLocaleString('tr-TR') + ' XP · Lv.' + m.rank.level;
    if (els.mobileRankSubtitle) els.mobileRankSubtitle.textContent = 'Lv.' + m.rank.level + ' · ' + m.rank.title;
    if (els.sidebarTopicsBadge) els.sidebarTopicsBadge.textContent = m.topicsDone + '/' + ALL_TOPICS.length;

    if (els.soundToggleBtn) {
      els.soundToggleBtn.classList.toggle('active-emerald', !!state.sound);
    }

    // Rank card
    if (els.rankLevelBadge) els.rankLevelBadge.textContent = 'Lv.' + m.rank.level;
    if (els.dashRankTitle) els.dashRankTitle.textContent = m.rank.title;
    if (els.dashRankXpLabel) els.dashRankXpLabel.textContent = m.xp.toLocaleString('tr-TR') + ' XP';

    if (m.nextRank) {
      var span = Math.max(1, m.nextRank.minXp - m.rank.minXp);
      var pct = clamp(((m.xp - m.rank.minXp) / span) * 100, 0, 100);
      if (els.xpBarFill) els.xpBarFill.style.width = pct.toFixed(1) + '%';
      if (els.dashRankNextHint) {
        els.dashRankNextHint.textContent =
          m.nextRank.title + ' için ' + (m.nextRank.minXp - m.xp).toLocaleString('tr-TR') + ' XP kaldı';
      }
    } else {
      if (els.xpBarFill) els.xpBarFill.style.width = '100%';
      if (els.dashRankNextHint) els.dashRankNextHint.textContent = 'Maksimum rütbeye ulaştın!';
    }

    // Exam countdown
    if (els.dashExamCountdown) {
      if (!state.examDate) {
        els.dashExamCountdown.textContent = 'Sınav tarihi ayarlanmadı';
      } else {
        var target = parseDateKey(state.examDate);
        var today = new Date();
        today.setHours(0, 0, 0, 0);
        if (target) {
          target.setHours(0, 0, 0, 0);
          var diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
          if (diffDays > 0) els.dashExamCountdown.textContent = 'Sınava ' + diffDays + ' gün';
          else if (diffDays === 0) els.dashExamCountdown.textContent = 'Bugün sınav günü!';
          else els.dashExamCountdown.textContent = 'Sınav tarihi ' + Math.abs(diffDays) + ' gün geçti';
        }
      }
    }

    // Daily goal ring
    var goal = Math.max(10, state.dailyGoal || 100);
    var pctDaily = Math.min(100, Math.round((m.todayQ / goal) * 100));
    var ringCirc = 276.46;
    if (els.dailyGoalPctBadge) els.dailyGoalPctBadge.textContent = '%' + pctDaily;
    if (els.dailySolvedVal) els.dailySolvedVal.textContent = String(m.todayQ);
    if (els.dailyTargetLabel) els.dailyTargetLabel.textContent = '/ ' + goal + ' SORU';
    if (els.goalRingArc) {
      els.goalRingArc.setAttribute('stroke-dashoffset', (ringCirc * (1 - pctDaily / 100)).toFixed(2));
    }

    // KPIs
    if (els.kpiTotalSolved) els.kpiTotalSolved.textContent = m.totalSolved.toLocaleString('tr-TR');
    if (els.kpiTopicsDone) els.kpiTopicsDone.textContent = m.topicsDone + '/' + ALL_TOPICS.length;
    if (els.kpiFocusMinutes) els.kpiFocusMinutes.textContent = m.totalFocusMin.toLocaleString('tr-TR') + ' dk';
    if (els.kpiBestNet) els.kpiBestNet.textContent = m.examsCount ? m.bestNet.toFixed(2) : '—';

    renderMonthlyCalendar();
    renderYearlyHeatmap();
    renderBadges(m);
  }

  function renderMonthlyCalendar() {
    var y = viewState.calYear;
    var mo = viewState.calMonth;
    if (els.calMonthLabel) {
      els.calMonthLabel.textContent = MONTHS_TR[mo] + ' ' + y;
    }

    var firstDay = new Date(y, mo, 1);
    var leadBlanks = (firstDay.getDay() + 6) % 7; // Monday = 0
    var daysInMonth = new Date(y, mo + 1, 0).getDate();
    var todayK = dateKey(new Date());
    var goal = state.dailyGoal || 100;

    var cellsHtml = [];
    for (var b = 0; b < leadBlanks; b++) {
      cellsHtml.push('<div class="cal-day-cell empty" aria-hidden="true"></div>');
    }

    var monthTotal = 0;
    var monthActive = 0;
    var monthBest = 0;

    for (var d = 1; d <= daysInMonth; d++) {
      var dk = y + '-' + pad2(mo + 1) + '-' + pad2(d);
      var rec = state.dailyLogs[dk];
      var q = toNum(rec && rec.q, 0);
      if (q > 0) {
        monthTotal += q;
        monthActive++;
        if (q > monthBest) monthBest = q;
      }

      var lvl = intensityLevel(q, goal);
      var cls = 'cal-day-cell';
      if (lvl > 0) cls += ' led-' + lvl;
      if (dk === todayK) cls += ' led-today';
      if (dk === viewState.selectedDate) cls += ' selected';

      cellsHtml.push(
        '<button type="button" class="' + cls + '" data-cal-date="' + dk + '" aria-label="' + formatDateTR(dk) + ': ' + q + ' soru">' +
          '<span class="cal-day-num tabular">' + d + '</span>' +
          (q > 0 ? '<span class="cal-day-q tabular">' + q + '</span>' : '') +
        '</button>'
      );
    }

    if (els.calMonthGrid) els.calMonthGrid.innerHTML = cellsHtml.join('');
    if (els.calMonthTotal) els.calMonthTotal.textContent = monthTotal.toLocaleString('tr-TR');
    if (els.calMonthActiveDays) els.calMonthActiveDays.textContent = String(monthActive);
    if (els.calMonthBestDay) els.calMonthBestDay.textContent = String(monthBest);

    updateSelectedDayInfo(viewState.selectedDate);
  }

  function updateSelectedDayInfo(dk) {
    if (!els.calSelectedDayInfo) return;
    var rec = state.dailyLogs[dk];
    var q = toNum(rec && rec.q, 0);
    var sessionMin = 0;
    (state.focusSessions || []).forEach(function (s) {
      if (s.date === dk) sessionMin += toNum(s.min, 0);
    });
    var minVal = Math.max(toNum(rec && rec.min, 0), sessionMin);
    var examsOnDay = (state.exams || []).filter(function (ex) { return ex.date === dk; });

    var parts = ['<strong>' + escapeHtml(formatDateTR(dk)) + '</strong>: ' + q + ' soru'];
    if (minVal > 0) parts.push(minVal + ' dk odak');
    if (examsOnDay.length) parts.push(examsOnDay.length + ' deneme');
    els.calSelectedDayInfo.innerHTML = parts.join(' · ');
  }

  function renderYearlyHeatmap() {
    var year = viewState.heatmapYear;
    if (els.heatmapYearLabel) els.heatmapYearLabel.textContent = String(year);

    var jan1 = new Date(year, 0, 1);
    var dec31 = new Date(year, 11, 31);

    var start = new Date(jan1);
    start.setDate(jan1.getDate() - ((jan1.getDay() + 6) % 7)); // Monday on or before Jan 1

    var end = new Date(dec31);
    var endOffset = 6 - ((dec31.getDay() + 6) % 7);
    end.setDate(dec31.getDate() + endOffset); // Sunday on or after Dec 31

    var todayK = dateKey(new Date());
    var goal = state.dailyGoal || 100;

    var cells = [];
    var monthLabels = [];
    var totalSolved = 0;
    var activeDays = 0;
    var run = 0;
    var maxStreak = 0;

    var cur = new Date(start);
    var weekIdx = 0;

    while (cur <= end) {
      var monthLabelHere = '';
      for (var row = 0; row < 7; row++) {
        var inYear = cur.getFullYear() === year;
        var dk = dateKey(cur);
        var q = inYear ? toNum(state.dailyLogs[dk] && state.dailyLogs[dk].q, 0) : 0;

        if (inYear && cur.getDate() === 1) {
          monthLabelHere = MONTHS_SHORT_TR[cur.getMonth()];
        }

        if (inYear) {
          if (q > 0) {
            totalSolved += q;
            activeDays++;
            run++;
            if (run > maxStreak) maxStreak = run;
          } else {
            run = 0;
          }
        }

        var lvl = inYear ? intensityLevel(q, goal) : 0;
        var cls = 'yearly-cell';
        if (!inYear) cls += ' out-year';
        else {
          if (lvl > 0) cls += ' led-' + lvl;
          if (dk === todayK) cls += ' led-today';
          if (dk === viewState.selectedDate) cls += ' selected';
        }

        if (inYear) {
          cells.push(
            '<button type="button" class="' + cls + '" data-cal-date="' + dk + '" title="' +
              escapeHtml(formatDateTR(dk) + ': ' + q + ' soru') + '" aria-label="' +
              escapeHtml(formatDateTR(dk) + ': ' + q + ' soru') + '"></button>'
          );
        } else {
          cells.push('<span class="' + cls + '" aria-hidden="true"></span>');
        }

        cur.setDate(cur.getDate() + 1);
      }
      monthLabels.push('<span class="yearly-month-tag">' + escapeHtml(monthLabelHere) + '</span>');
      weekIdx++;
    }

    if (els.yearlyMonthsRow) els.yearlyMonthsRow.innerHTML = monthLabels.join('');
    if (els.yearlyWeeksGrid) els.yearlyWeeksGrid.innerHTML = cells.join('');

    if (els.yearTotalSolved) els.yearTotalSolved.textContent = totalSolved.toLocaleString('tr-TR');
    if (els.yearActiveDays) els.yearActiveDays.textContent = String(activeDays);
    if (els.yearMaxStreak) els.yearMaxStreak.textContent = maxStreak + ' gün';
    if (els.yearDailyAvg) els.yearDailyAvg.textContent = activeDays ? String(Math.round(totalSolved / activeDays)) : '0';
  }

  function renderBadges(metrics) {
    if (!els.badgesGrid) return;
    var unlockedCount = 0;
    var html = BADGES.map(function (b) {
      var ok = b.check(metrics);
      if (ok) unlockedCount++;
      return (
        '<div class="badge-slot' + (ok ? ' unlocked' : '') + '" title="' + escapeHtml(b.desc) + '">' +
          '<div>' + badgeSvg(b.icon, ok) + '</div>' +
          '<div class="badge-name">' + escapeHtml(b.name) + '</div>' +
          '<div class="muted-note" style="font-size:9px; line-height:1.15;">' + escapeHtml(b.desc) + '</div>' +
        '</div>'
      );
    }).join('');
    els.badgesGrid.innerHTML = html;
    if (els.badgesUnlockedBadge) {
      els.badgesUnlockedBadge.textContent = unlockedCount + '/' + BADGES.length + ' Açık';
    }
  }

  function addDailyQuestions(delta) {
    var d = Math.round(toNum(delta, 0));
    if (!d) return;
    var dk = dateKey(new Date());
    var cur = state.dailyLogs[dk] || { q: 0, min: 0 };
    var nextQ = Math.max(0, toNum(cur.q, 0) + d);
    state.dailyLogs[dk] = { q: nextQ, min: toNum(cur.min, 0) };
    if (nextQ === 0 && toNum(cur.min, 0) === 0) {
      delete state.dailyLogs[dk];
    }
    viewState.selectedDate = dk;
    saveState();

    var m = computeMetrics();
    renderHeaderAndDashboard(m);
    if (d > 0) {
      SoundEngine.play('add');
      showToast('+' + d + ' soru eklendi! (Bugün: ' + m.todayQ + ')');
      if (cur.q < state.dailyGoal && nextQ >= state.dailyGoal) {
        showToast('Günlük ' + state.dailyGoal + ' soru hedefine ulaştın!', 'gold');
      }
      checkRankUp(m);
    } else {
      SoundEngine.play('click');
      showToast(d + ' soru güncellendi. (Bugün: ' + m.todayQ + ')');
    }
  }

  /* ===================================================================
     TOPICS (13 GROUPS / 138 TOPICS)
  =================================================================== */
  function renderTopics() {
    var m = computeMetrics();
    if (els.topicsSummaryBadge) {
      els.topicsSummaryBadge.textContent = m.topicsDone + ' / ' + ALL_TOPICS.length + ' Tamam';
    }
    if (els.kpiMatProgress) {
      els.kpiMatProgress.textContent = (m.subjectDone.Matematik || 0) + '/' + SUBJECT_TOTALS.Matematik;
    }
    if (els.kpiGeoProgress) {
      els.kpiGeoProgress.textContent = (m.subjectDone.Geometri || 0) + '/' + SUBJECT_TOTALS.Geometri;
    }
    if (els.kpiTurProgress) {
      els.kpiTurProgress.textContent = (m.subjectDone.Türkçe || 0) + '/' + SUBJECT_TOTALS.Türkçe;
    }

    var searchFold = trFold(viewState.topicSearch.trim());
    var isSearching = searchFold.length > 0;
    var renderedGroups = [];

    CURRICULUM_GROUPS.forEach(function (grp) {
      if (viewState.topicSubject !== 'all' && grp.subject !== viewState.topicSubject) return;

      var groupMatches = isSearching && (trFold(grp.title).indexOf(searchFold) !== -1 || trFold(grp.subject).indexOf(searchFold) !== -1);
      var groupDone = 0;
      var groupStudy = 0;

      grp.items.forEach(function (t) {
        var st = state.topicStatus[t.id] || 'todo';
        if (st === 'done') groupDone++;
        else if (st === 'studying') groupStudy++;
      });

      var filteredItems = grp.items.filter(function (t) {
        var st = state.topicStatus[t.id] || 'todo';
        if (viewState.topicStatus !== 'all' && st !== viewState.topicStatus) return false;
        if (isSearching && !groupMatches && trFold(t.title).indexOf(searchFold) === -1) return false;
        return true;
      });

      if (!filteredItems.length) return;

      var isOpen = isSearching || viewState.topicStatus !== 'all' || viewState.openGroups.has(grp.id);
      var dotColor = SUBJECT_COLORS[grp.subject] || '#34D399';
      var pct = Math.round((groupDone / grp.items.length) * 100);

      var itemsHtml = filteredItems.map(function (t) {
        var st = state.topicStatus[t.id] || 'todo';
        var itemCls = 'topic-item' + (st === 'done' ? ' done' : (st === 'studying' ? ' studying' : ''));
        var statusTxt = st === 'done' ? 'Tamamlandı' : (st === 'studying' ? 'Çalışılıyor' : 'Bekliyor');
        var iconSvg = st === 'done'
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
          : (st === 'studying'
            ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="5"></circle></svg>'
            : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8"></circle></svg>');

        return (
          '<div class="' + itemCls + '">' +
            '<div class="topic-info">' +
              '<div class="topic-title">' + escapeHtml(t.title) + '</div>' +
              '<div class="topic-meta">' +
                '<span class="cat-dot" style="background:' + dotColor + ';"></span>' +
                '<span>' + escapeHtml(grp.subject) + '</span>' +
                '<span>·</span>' +
                '<span class="' + (st === 'done' ? 'text-emerald' : (st === 'studying' ? 'text-gold' : '')) + '" style="font-weight:700;">' + statusTxt + '</span>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="topic-switch-btn" data-topic-id="' + t.id + '" title="Durumu değiştir: ' + statusTxt + '" aria-label="' + escapeHtml(t.title) + ' durumunu değiştir">' +
              iconSvg +
            '</button>' +
          '</div>'
        );
      }).join('');

      renderedGroups.push(
        '<div class="topic-group-card' + (isOpen ? ' open' : '') + '" data-group-id="' + grp.id + '">' +
          '<button type="button" class="topic-group-header" data-toggle-group="' + grp.id + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
            '<div class="topic-group-title-wrap">' +
              '<div class="topic-group-name">' +
                '<span class="cat-dot" style="background:' + dotColor + ';"></span>' +
                '<span>' + escapeHtml(grp.title) + '</span>' +
              '</div>' +
              '<div class="topic-group-sub tabular">' +
                escapeHtml(grp.subject) + ' · ' + grp.items.length + ' konu' +
                (groupStudy ? ' · ' + groupStudy + ' çalışılıyor' : '') +
              '</div>' +
            '</div>' +
            '<div class="topic-group-right">' +
              '<span class="readout-badge tabular' + (groupDone === grp.items.length ? '' : (groupStudy ? ' gold' : '')) + '">' + groupDone + '/' + grp.items.length + ' (%' + pct + ')</span>' +
              '<svg class="chevron-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
            '</div>' +
          '</button>' +
          '<div class="topic-group-body">' + itemsHtml + '</div>' +
        '</div>'
      );
    });

    if (els.topicsContainer) {
      els.topicsContainer.innerHTML = renderedGroups.length
        ? renderedGroups.join('')
        : '<div class="empty-state" style="grid-column:1 / -1;">Arama veya durum filtresine uygun konu bulunamadı.</div>';
    }
  }

  function cycleTopicStatus(topicId) {
    var cur = state.topicStatus[topicId] || 'todo';
    var next = cur === 'todo' ? 'studying' : (cur === 'studying' ? 'done' : 'todo');
    if (next === 'todo') delete state.topicStatus[topicId];
    else state.topicStatus[topicId] = next;

    saveState();
    var m = computeMetrics();
    renderTopics();
    renderHeaderAndDashboard(m);

    if (next === 'done') {
      SoundEngine.play('star');
      showToast('Konu tamamlandı! +25 XP', 'gold');
      checkRankUp(m);
    } else if (next === 'studying') {
      SoundEngine.play('toggle');
      showToast('Konu "Çalışılıyor" olarak işaretlendi.');
    } else {
      SoundEngine.play('click');
    }
  }

  /* ===================================================================
     TIMER (COUNTDOWN) & STOPWATCH (CHRONO WITH LAPS)
  =================================================================== */
  function fmtMMSS(sec) {
    var s = Math.max(0, Math.floor(sec));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    if (h > 0) return pad2(h) + ':' + pad2(m) + ':' + pad2(r);
    return pad2(m) + ':' + pad2(r);
  }

  function fmtChrono(ms) {
    var safe = Math.max(0, Math.floor(ms));
    var tenths = Math.floor((safe % 1000) / 100);
    var totalSec = Math.floor(safe / 1000);
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    if (h > 0) return pad2(h) + ':' + pad2(m) + ':' + pad2(s) + '.' + tenths;
    return pad2(m) + ':' + pad2(s) + '.' + tenths;
  }

  function getChronoElapsedMs() {
    if (timerState.chronoRunning) {
      return timerState.chronoAccumMs + (Date.now() - timerState.chronoStartAt);
    }
    return timerState.chronoAccumMs;
  }

  function renderCountdownUI() {
    var circ = 640.88;
    var pct = timerState.durationSec > 0 ? clamp(timerState.remainingSec / timerState.durationSec, 0, 1) : 0;
    if (els.timerDisplay) els.timerDisplay.textContent = fmtMMSS(timerState.remainingSec);
    if (els.timerPresetBadge) els.timerPresetBadge.textContent = Math.max(1, Math.round(timerState.durationSec / 60)) + ' dk';
    if (els.timerRingArc) els.timerRingArc.setAttribute('stroke-dashoffset', (circ * (1 - pct)).toFixed(2));
    if (els.countdownDial) els.countdownDial.classList.toggle('running', timerState.running);

    if (els.timerModeLabel) {
      if (timerState.running) els.timerModeLabel.textContent = timerState.presetLabel + ' · AKTİF';
      else if (timerState.remainingSec <= 0) els.timerModeLabel.textContent = 'TAMAMLANDI';
      else if (timerState.remainingSec < timerState.durationSec) els.timerModeLabel.textContent = 'DURAKLATILDI';
      else els.timerModeLabel.textContent = timerState.presetLabel || 'HAZIR';
    }

    if (els.timerToggleBtn) {
      els.timerToggleBtn.textContent = timerState.running
        ? 'Duraklat'
        : (timerState.remainingSec < timerState.durationSec && timerState.remainingSec > 0 ? 'Devam Et' : 'Başlat');
    }
  }

  function setCountdownPreset(minutes, label) {
    stopCountdownInterval();
    timerState.running = false;
    var m = clamp(Math.round(toNum(minutes, 25)), 1, 240);
    timerState.durationSec = m * 60;
    timerState.remainingSec = m * 60;
    timerState.presetLabel = label || (m + ' DK');
    renderCountdownUI();
    SoundEngine.play('click');
  }

  function stopCountdownInterval() {
    if (timerState.intervalId) {
      clearInterval(timerState.intervalId);
      timerState.intervalId = null;
    }
  }

  function toggleCountdown() {
    if (timerState.running) {
      timerState.remainingSec = Math.max(0, Math.round((timerState.endAt - Date.now()) / 1000));
      timerState.running = false;
      stopCountdownInterval();
      SoundEngine.play('toggle');
      renderCountdownUI();
      return;
    }

    if (timerState.remainingSec <= 0) {
      timerState.remainingSec = timerState.durationSec;
    }
    timerState.endAt = Date.now() + timerState.remainingSec * 1000;
    timerState.running = true;
    SoundEngine.play('pin');
    renderCountdownUI();

    stopCountdownInterval();
    timerState.intervalId = setInterval(tickCountdown, 250);
  }

  function tickCountdown() {
    if (!timerState.running) return;
    var rem = Math.max(0, Math.ceil((timerState.endAt - Date.now()) / 1000));
    timerState.remainingSec = rem;
    renderCountdownUI();

    if (rem <= 0) {
      timerState.running = false;
      stopCountdownInterval();
      var mins = Math.max(1, Math.round(timerState.durationSec / 60));
      recordFocusSession(mins, els.timerTopicSelect ? els.timerTopicSelect.value : 'Genel DGS', 'Geri Sayım');
      if (state.timerAlarm) SoundEngine.play('complete');
      showToast('Odak bloğu tamamlandı! +' + mins + ' dk kaydedildi.', 'gold');
      if (state.notifications && state.notifications.enabled && state.notifications.timer) {
        sendBrowserNotification('Odak Tamamlandı', mins + ' dakikalık DGS odak bloğun bitti.');
      }
      renderCountdownUI();
    }
  }

  function resetCountdown() {
    stopCountdownInterval();
    timerState.running = false;
    timerState.remainingSec = timerState.durationSec;
    SoundEngine.play('click');
    renderCountdownUI();
  }

  function completeAndSaveCountdown() {
    var elapsedSec = timerState.durationSec - timerState.remainingSec;
    if (timerState.running) {
      elapsedSec = timerState.durationSec - Math.max(0, Math.round((timerState.endAt - Date.now()) / 1000));
    }
    var mins = Math.round(elapsedSec / 60);
    if (mins < 1) {
      showToast('En az 1 dakika odaklandıktan sonra kaydedebilirsin.', 'gold');
      return;
    }
    stopCountdownInterval();
    timerState.running = false;
    timerState.remainingSec = timerState.durationSec;
    recordFocusSession(mins, els.timerTopicSelect ? els.timerTopicSelect.value : 'Genel DGS', 'Geri Sayım');
    SoundEngine.play('star');
    renderCountdownUI();
  }

  function renderChronoUI() {
    var ms = getChronoElapsedMs();
    var circ = 640.88;
    var secMod = (ms / 1000) % 60;
    if (els.chronoDisplay) els.chronoDisplay.textContent = fmtChrono(ms);
    if (els.chronoRingArc) {
      els.chronoRingArc.setAttribute('stroke-dashoffset', (circ * (1 - secMod / 60)).toFixed(2));
    }
    if (els.chronoDial) els.chronoDial.classList.toggle('chrono-running', timerState.chronoRunning);
    if (els.chronoToggleBtn) {
      els.chronoToggleBtn.textContent = timerState.chronoRunning
        ? 'Duraklat'
        : (ms > 0 ? 'Devam Et' : 'Başlat');
    }
    if (els.chronoLapBtn) els.chronoLapBtn.disabled = !timerState.chronoRunning;
    if (els.chronoModeLabel) {
      els.chronoModeLabel.textContent = timerState.chronoRunning ? 'ÇALIŞIYOR' : (ms > 0 ? 'DURAKLATILDI' : 'KRONOMETRE');
    }
  }

  function toggleChrono() {
    if (timerState.chronoRunning) {
      timerState.chronoAccumMs += Date.now() - timerState.chronoStartAt;
      timerState.chronoRunning = false;
      if (timerState.chronoIntervalId) {
        clearInterval(timerState.chronoIntervalId);
        timerState.chronoIntervalId = null;
      }
      SoundEngine.play('toggle');
      renderChronoUI();
      return;
    }
    timerState.chronoStartAt = Date.now();
    timerState.chronoRunning = true;
    SoundEngine.play('pin');
    renderChronoUI();

    if (timerState.chronoIntervalId) clearInterval(timerState.chronoIntervalId);
    timerState.chronoIntervalId = setInterval(renderChronoUI, 100);
  }

  function addChronoLap() {
    if (!timerState.chronoRunning) return;
    var total = getChronoElapsedMs();
    var split = total - timerState.chronoLastLapMs;
    timerState.chronoLastLapMs = total;
    timerState.laps.unshift({
      no: timerState.laps.length + 1,
      splitMs: split,
      totalMs: total
    });
    SoundEngine.play('click');
    renderLaps();
  }

  function resetChrono() {
    if (timerState.chronoIntervalId) {
      clearInterval(timerState.chronoIntervalId);
      timerState.chronoIntervalId = null;
    }
    timerState.chronoRunning = false;
    timerState.chronoAccumMs = 0;
    timerState.chronoLastLapMs = 0;
    timerState.laps = [];
    SoundEngine.play('click');
    renderChronoUI();
    renderLaps();
  }

  function saveChronoSession() {
    var ms = getChronoElapsedMs();
    var mins = Math.round(ms / 60000);
    if (mins < 1) {
      showToast('Kaydetmek için en az 1 dakika geçmiş olmalı.', 'gold');
      return;
    }
    recordFocusSession(mins, els.timerTopicSelect ? els.timerTopicSelect.value : 'Genel DGS', 'Kronometre');
    resetChrono();
    SoundEngine.play('star');
  }

  function recordFocusSession(min, topic, kind) {
    var mVal = Math.max(1, Math.round(toNum(min, 0)));
    var dk = dateKey(new Date());
    if (!Array.isArray(state.focusSessions)) state.focusSessions = [];
    state.focusSessions.unshift({
      id: Date.now(),
      date: dk,
      ts: Date.now(),
      min: mVal,
      topic: String(topic || 'Genel DGS'),
      kind: String(kind || 'Odak')
    });
    if (state.focusSessions.length > 120) state.focusSessions.length = 120;

    var cur = state.dailyLogs[dk] || { q: 0, min: 0 };
    state.dailyLogs[dk] = { q: toNum(cur.q, 0), min: toNum(cur.min, 0) + mVal };

    saveState();
    var metrics = computeMetrics();
    renderFocusStats(metrics);
    renderHeaderAndDashboard(metrics);
    showToast('+' + mVal + ' dk odak kaydedildi (+' + mVal + ' XP).', 'teal');
    checkRankUp(metrics);
  }

  function renderLaps() {
    if (els.chronoLapsCountBadge) {
      els.chronoLapsCountBadge.textContent = timerState.laps.length + ' Tur';
    }
    if (!els.chronoLapsList) return;
    if (!timerState.laps.length) {
      els.chronoLapsList.innerHTML =
        '<div class="empty-state">Kronometre çalıştırıp "Tur" tuşuna bastığında ara süreler burada listelenir.</div>';
      return;
    }
    els.chronoLapsList.innerHTML = timerState.laps.map(function (l) {
      return (
        '<div class="lap-row tabular">' +
          '<span class="lap-num">Tur #' + l.no + '</span>' +
          '<span class="lap-split">+' + fmtChrono(l.splitMs) + '</span>' +
          '<span class="lap-total">' + fmtChrono(l.totalMs) + '</span>' +
        '</div>'
      );
    }).join('');
  }

  function renderFocusStats(metrics) {
    var m = metrics || computeMetrics();
    if (els.focusTotalMin) els.focusTotalMin.textContent = m.totalFocusMin.toLocaleString('tr-TR') + ' dk';
    if (els.focusTodayMin) els.focusTodayMin.textContent = String(m.todayFocusMin);
    if (els.focusSessionCount) els.focusSessionCount.textContent = String(m.sessionCount);
    if (els.focusAvgMin) {
      els.focusAvgMin.textContent = m.sessionCount ? String(Math.round(m.totalFocusMin / m.sessionCount)) : '0';
    }

    if (!els.focusHistoryList) return;
    var list = (state.focusSessions || []).slice(0, 15);
    if (!list.length) {
      els.focusHistoryList.innerHTML = '<div class="empty-state">Henüz kaydedilmiş odak oturumu yok.</div>';
      return;
    }
    els.focusHistoryList.innerHTML = list.map(function (s) {
      return (
        '<div class="lap-row">' +
          '<div style="min-width:0;">' +
            '<div style="font-weight:800; color:var(--text-main); font-size:12px;">' + escapeHtml(s.topic) + '</div>' +
            '<div class="muted-note" style="font-size:10.5px;">' + escapeHtml(formatDateTR(s.date)) + ' · ' + escapeHtml(s.kind) + '</div>' +
          '</div>' +
          '<span class="readout-badge tabular">' + s.min + ' dk</span>' +
        '</div>'
      );
    }).join('');
  }

  function switchTimerMode(mode) {
    timerState.mode = mode === 'chrono' ? 'chrono' : 'countdown';
    document.querySelectorAll('#timerModeSwitch [data-timer-mode]').forEach(function (btn) {
      var act = btn.getAttribute('data-timer-mode') === timerState.mode;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', act ? 'true' : 'false');
    });
    if (els.subPanelCountdown) els.subPanelCountdown.classList.toggle('active', timerState.mode === 'countdown');
    if (els.subPanelChrono) els.subPanelChrono.classList.toggle('active', timerState.mode === 'chrono');
    SoundEngine.play('click');
  }

  /* ===================================================================
     EXAMS & NET LAB + SVG TREND CHART
  =================================================================== */
  function readExamForm() {
    var sc = clamp(Math.round(toNum(els.sayCorrect && els.sayCorrect.value, 0)), 0, 50);
    var sw = clamp(Math.round(toNum(els.sayWrong && els.sayWrong.value, 0)), 0, 50);
    var zc = clamp(Math.round(toNum(els.sozCorrect && els.sozCorrect.value, 0)), 0, 50);
    var zw = clamp(Math.round(toNum(els.sozWrong && els.sozWrong.value, 0)), 0, 50);
    return {
      sayCorrect: sc,
      sayWrong: sw,
      sozCorrect: zc,
      sozWrong: zw,
      sayNet: sc - sw / 4,
      sozNet: zc - zw / 4
    };
  }

  function renderExamPreview() {
    var form = readExamForm();
    var totalNet = form.sayNet + form.sozNet;
    var score = computeSayScore(form.sayNet, form.sozNet, state.obp, state.prevPlaced);

    if (els.sayNetLive) els.sayNetLive.textContent = form.sayNet.toFixed(2) + ' Net';
    if (els.sozNetLive) els.sozNetLive.textContent = form.sozNet.toFixed(2) + ' Net';
    if (els.prevSayNet) els.prevSayNet.textContent = form.sayNet.toFixed(2);
    if (els.prevSozNet) els.prevSozNet.textContent = form.sozNet.toFixed(2);
    if (els.prevTotalNet) els.prevTotalNet.textContent = totalNet.toFixed(2);
    if (els.prevSayScore) els.prevSayScore.textContent = score.total.toFixed(2);
  }

  function saveExam() {
    var form = readExamForm();
    if (form.sayCorrect + form.sayWrong > 50) {
      SoundEngine.play('error');
      showToast('Sayısal doğru + yanlış toplamı 50’yi geçemez.', 'error');
      return;
    }
    if (form.sozCorrect + form.sozWrong > 50) {
      SoundEngine.play('error');
      showToast('Sözel doğru + yanlış toplamı 50’yi geçemez.', 'error');
      return;
    }
    var name = (els.examNameInput && els.examNameInput.value.trim()) || ('Deneme #' + (state.exams.length + 1));
    var date = (els.examDateInput && els.examDateInput.value) || dateKey(new Date());

    var entry = {
      id: Date.now(),
      name: name.slice(0, 60),
      date: date,
      sayCorrect: form.sayCorrect,
      sayWrong: form.sayWrong,
      sayNet: Number(form.sayNet.toFixed(2)),
      sozCorrect: form.sozCorrect,
      sozWrong: form.sozWrong,
      sozNet: Number(form.sozNet.toFixed(2)),
      totalNet: Number((form.sayNet + form.sozNet).toFixed(2))
    };

    state.exams.push(entry);
    saveState();

    if (els.examNameInput) els.examNameInput.value = '';
    resetExamForm();

    var m = computeMetrics();
    renderExams();
    renderHeaderAndDashboard(m);
    if (global.DGSTargets) global.DGSTargets.syncFromApp();

    SoundEngine.play('star');
    showToast('Deneme kaydedildi: ' + entry.totalNet.toFixed(2) + ' Net (+35 XP)', 'gold');
    checkRankUp(m);
  }

  function resetExamForm() {
    if (els.sayCorrect) els.sayCorrect.value = '0';
    if (els.sayWrong) els.sayWrong.value = '0';
    if (els.sozCorrect) els.sozCorrect.value = '0';
    if (els.sozWrong) els.sozWrong.value = '0';
    if (els.examDateInput && !els.examDateInput.value) els.examDateInput.value = dateKey(new Date());
    renderExamPreview();
  }

  function deleteExam(id) {
    var numId = Number(id);
    if (!confirm('Bu deneme kaydını silmek istediğine emin misin?')) return;
    state.exams = state.exams.filter(function (ex) { return Number(ex.id) !== numId; });
    saveState();
    renderExams();
    renderHeaderAndDashboard(computeMetrics());
    if (global.DGSTargets) global.DGSTargets.syncFromApp();
    SoundEngine.play('click');
    showToast('Deneme kaydı silindi.');
  }

  function getSortedExamsAsc() {
    return (state.exams || []).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return Number(a.id) - Number(b.id);
    });
  }

  function renderExamTrendChart() {
    if (!els.examTrendChartWrap) return;
    var list = getSortedExamsAsc();
    if (list.length < 2) {
      els.examTrendChartWrap.innerHTML =
        '<div class="muted-note">Trend grafiği için en az 2 deneme kaydı ekle.</div>';
      return;
    }

    var w = 440;
    var h = 160;
    var padL = 34;
    var padR = 14;
    var padT = 14;
    var padB = 24;
    var iw = w - padL - padR;
    var ih = h - padT - padB;

    var vals = [];
    list.forEach(function (e) {
      vals.push(e.totalNet, e.sayNet);
    });
    var minY = Math.max(0, Math.floor((Math.min.apply(null, vals) - 5) / 5) * 5);
    var maxY = Math.min(100, Math.ceil((Math.max.apply(null, vals) + 5) / 5) * 5);
    if (maxY - minY < 10) maxY = minY + 10;

    var xOf = function (i) {
      return padL + (i / (list.length - 1)) * iw;
    };
    var yOf = function (v) {
      return padT + ih - ((v - minY) / (maxY - minY)) * ih;
    };

    var totalPts = list.map(function (e, i) { return xOf(i).toFixed(1) + ',' + yOf(e.totalNet).toFixed(1); }).join(' ');
    var sayPts = list.map(function (e, i) { return xOf(i).toFixed(1) + ',' + yOf(e.sayNet).toFixed(1); }).join(' ');

    var gridLines = '';
    for (var g = 0; g <= 2; g++) {
      var gv = minY + ((maxY - minY) * g) / 2;
      var gy = yOf(gv).toFixed(1);
      gridLines +=
        '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="rgba(52,211,153,0.12)" stroke-dasharray="3,3" />' +
        '<text x="' + (padL - 6) + '" y="' + (Number(gy) + 3) + '" text-anchor="end" fill="#649483" font-size="9" font-weight="700">' + Math.round(gv) + '</text>';
    }

    var dots = list.map(function (e, i) {
      var cx = xOf(i).toFixed(1);
      return (
        '<circle cx="' + cx + '" cy="' + yOf(e.totalNet).toFixed(1) + '" r="3.8" fill="#2DD4BF" stroke="#040B09" stroke-width="1.5"><title>' + escapeHtml(e.name + ': ' + e.totalNet.toFixed(2) + ' Toplam Net') + '</title></circle>' +
        '<circle cx="' + cx + '" cy="' + yOf(e.sayNet).toFixed(1) + '" r="3.2" fill="#34D399" stroke="#040B09" stroke-width="1.2"><title>' + escapeHtml(e.name + ': ' + e.sayNet.toFixed(2) + ' SAY Net') + '</title></circle>'
      );
    }).join('');

    var labelStart = escapeHtml(list[0].date.slice(5));
    var labelEnd = escapeHtml(list[list.length - 1].date.slice(5));

    els.examTrendChartWrap.innerHTML =
      '<div style="width:100%;">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%; height:auto; display:block;" role="img" aria-label="Deneme net gelişim grafiği">' +
          gridLines +
          '<polyline fill="none" stroke="#2DD4BF" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + totalPts + '" />' +
          '<polyline fill="none" stroke="#34D399" stroke-width="2" stroke-dasharray="4,3" stroke-linejoin="round" stroke-linecap="round" points="' + sayPts + '" />' +
          dots +
          '<text x="' + padL + '" y="' + (h - 6) + '" fill="#649483" font-size="9" font-weight="700">' + labelStart + '</text>' +
          '<text x="' + (w - padR) + '" y="' + (h - 6) + '" text-anchor="end" fill="#649483" font-size="9" font-weight="700">' + labelEnd + '</text>' +
        '</svg>' +
        '<div style="display:flex; gap:14px; justify-content:center; font-size:10.5px; color:var(--text-dim); margin-top:4px;">' +
          '<span><strong style="color:var(--teal);">●</strong> Toplam Net</span>' +
          '<span><strong style="color:var(--emerald-bright);">●</strong> SAY Net</span>' +
        '</div>' +
      '</div>';
  }

  function renderExams() {
    var listAsc = getSortedExamsAsc();
    var listDesc = listAsc.slice().reverse();

    if (els.examCountBadge) els.examCountBadge.textContent = listAsc.length + ' Kayıt';
    if (els.examAvgBadge) els.examAvgBadge.textContent = listAsc.length ? 'Ort: ' + (listAsc.reduce(function (a, b) { return a + b.totalNet; }, 0) / listAsc.length).toFixed(2) : 'Ort: —';

    if (listAsc.length) {
      var sumNet = listAsc.reduce(function (a, b) { return a + b.totalNet; }, 0);
      var bestNet = Math.max.apply(null, listAsc.map(function (e) { return e.totalNet; }));
      var last = listAsc[listAsc.length - 1];
      var lastScore = computeSayScore(last.sayNet, last.sozNet, state.obp, state.prevPlaced);

      if (els.examAvgNet) els.examAvgNet.textContent = (sumNet / listAsc.length).toFixed(2);
      if (els.examBestNet) els.examBestNet.textContent = bestNet.toFixed(2);
      if (els.examLastScore) els.examLastScore.textContent = lastScore.total.toFixed(2);
    } else {
      if (els.examAvgNet) els.examAvgNet.textContent = '—';
      if (els.examBestNet) els.examBestNet.textContent = '—';
      if (els.examLastScore) els.examLastScore.textContent = '—';
    }

    renderExamPreview();
    renderExamTrendChart();

    if (!els.examsList) return;
    if (!listDesc.length) {
      els.examsList.innerHTML =
        '<div class="empty-state">Henüz kaydedilmiş deneme bulunmuyor. İlk denemeni yukarıdaki formdan ekleyebilirsin.</div>';
      return;
    }

    els.examsList.innerHTML = listDesc.map(function (ex) {
      var sc = computeSayScore(ex.sayNet, ex.sozNet, state.obp, state.prevPlaced);
      return (
        '<div class="exam-row">' +
          '<div style="min-width:0; flex:1;">' +
            '<div style="font-size:13.5px; font-weight:800; color:var(--text-main);">' + escapeHtml(ex.name) + '</div>' +
            '<div class="muted-note tabular" style="font-size:11px;">' +
              escapeHtml(formatDateTR(ex.date)) + ' · SAY ' + ex.sayCorrect + 'D/' + ex.sayWrong + 'Y · SÖZ ' + ex.sozCorrect + 'D/' + ex.sozWrong + 'Y' +
            '</div>' +
          '</div>' +
          '<div class="exam-row-badges tabular">' +
            '<span class="readout-badge">' + ex.sayNet.toFixed(2) + ' SAY</span>' +
            '<span class="readout-badge gold">' + ex.sozNet.toFixed(2) + ' SÖZ</span>' +
            '<span class="readout-badge teal">' + sc.total.toFixed(2) + ' Puan</span>' +
            '<button type="button" class="btn btn-danger btn-xs" data-delete-exam="' + ex.id + '" aria-label="Denemeyi sil">Sil</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  /* ===================================================================
     SETTINGS, FORMULA CALIBRATION & NOTIFICATIONS
  =================================================================== */
  function renderFormulaPreview() {
    if (!els.formulaPreviewText) return;
    var say = toNum(els.coefSay && els.coefSay.value, state.formula.say);
    var soz = toNum(els.coefSoz && els.coefSoz.value, state.formula.soz);
    var obp = toNum(els.coefObp && els.coefObp.value, state.formula.obp);
    var base = toNum(els.coefBase && els.coefBase.value, state.formula.base);
    els.formulaPreviewText.textContent =
      'Puan = ' + base.toFixed(1) + ' + (SAY × ' + say.toFixed(2) + ') + (SÖZ × ' + soz.toFixed(2) + ') + (ÖBP × ' + obp.toFixed(2) + ')';
  }

  function renderSettings() {
    if (els.settingDailyGoal) els.settingDailyGoal.value = String(state.dailyGoal);
    if (els.settingExamDate) els.settingExamDate.value = state.examDate || '';
    if (els.settingDefaultObp) els.settingDefaultObp.value = String(state.obp);
    if (els.settingPrevPlaced) els.settingPrevPlaced.checked = !!state.prevPlaced;

    if (els.coefSay) els.coefSay.value = String(state.formula.say);
    if (els.coefSoz) els.coefSoz.value = String(state.formula.soz);
    if (els.coefObp) els.coefObp.value = String(state.formula.obp);
    if (els.coefBase) els.coefBase.value = String(state.formula.base);
    renderFormulaPreview();

    if (els.settingSound) els.settingSound.checked = !!state.sound;
    if (els.settingNotifEnabled) els.settingNotifEnabled.checked = !!state.notifications.enabled;
    if (els.settingTimerAlarm) els.settingTimerAlarm.checked = !!state.timerAlarm;
    if (els.settingReminderTime) els.settingReminderTime.value = state.notifications.reminderTime || '20:00';

    updateNotifPermissionBadge();
  }

  function updateNotifPermissionBadge() {
    if (!els.notifPermBadge) return;
    if (!('Notification' in global)) {
      els.notifPermBadge.className = 'readout-badge rose';
      els.notifPermBadge.textContent = 'Desteklenmiyor';
      return;
    }
    var perm = Notification.permission;
    if (perm === 'granted') {
      els.notifPermBadge.className = 'readout-badge';
      els.notifPermBadge.textContent = 'İzin Verildi';
    } else if (perm === 'denied') {
      els.notifPermBadge.className = 'readout-badge rose';
      els.notifPermBadge.textContent = 'Engellendi';
    } else {
      els.notifPermBadge.className = 'readout-badge gold';
      els.notifPermBadge.textContent = 'Bekliyor';
    }
  }

  function openNotifModal() {
    updateNotifPermissionBadge();
    if (els.notifDailyToggle) els.notifDailyToggle.checked = !!state.notifications.daily;
    if (els.notifStreakToggle) els.notifStreakToggle.checked = !!state.notifications.streak;
    if (els.notifTimerToggle) els.notifTimerToggle.checked = !!state.notifications.timer;
    if (els.notifExamToggle) els.notifExamToggle.checked = !!state.notifications.exam;
    if (els.notifReminderTime) els.notifReminderTime.value = state.notifications.reminderTime || '20:00';
    if (els.notifModal) els.notifModal.classList.add('active');
    closeDrawer();
    SoundEngine.play('open');
  }

  function closeNotifModal() {
    if (els.notifModal) els.notifModal.classList.remove('active');
  }

  function requestNotifPermission() {
    if (!('Notification' in global)) {
      showToast('Bu tarayıcı bildirim API desteği sunmuyor.', 'error');
      return;
    }
    Notification.requestPermission().then(function (perm) {
      updateNotifPermissionBadge();
      if (perm === 'granted') {
        state.notifications.enabled = true;
        saveState();
        renderSettings();
        showToast('Bildirim izni verildi!', 'teal');
      } else {
        showToast('Bildirim izni verilmedi.', 'gold');
      }
    }).catch(function () {
      showToast('Bildirim izni alınamadı.', 'error');
    });
  }

  function sendBrowserNotification(title, body) {
    if (!('Notification' in global) || Notification.permission !== 'granted') return false;
    try {
      new Notification(title, {
        body: body,
        icon: './assets/icon-192.png'
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function startNotificationScheduler() {
    if (notifIntervalId) clearInterval(notifIntervalId);
    notifIntervalId = setInterval(function () {
      var n = state.notifications;
      if (!n || !n.enabled || !n.daily) return;
      var now = new Date();
      var hhmm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
      var tk = dateKey(now);
      if (hhmm === n.reminderTime && n.lastReminderDate !== tk) {
        n.lastReminderDate = tk;
        saveState();
        var m = computeMetrics();
        var msg = m.todayQ < state.dailyGoal
          ? 'Bugün ' + m.todayQ + '/' + state.dailyGoal + ' soru çözdün. Hedefe devam!'
          : 'Günlük hedef tamamlandı! Seri: ' + m.currentStreak + ' gün.';
        if (n.streak && m.todayQ === 0 && m.currentStreak > 0) {
          msg = m.currentStreak + ' günlük serini korumak için bugün en az 1 soru ekle!';
        }
        sendBrowserNotification('DGS Pulse Hatırlatma', msg);
        showToast(msg, 'teal');
      }
    }, 30000);
  }

  /* ===================================================================
     EXPORT / IMPORT (JSON & CSV)
  =================================================================== */
  function downloadBlob(content, filename, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportJson() {
    var payload = {
      app: 'DGS Pulse',
      version: 3,
      exportedAt: new Date().toISOString(),
      state: state
    };
    downloadBlob(
      JSON.stringify(payload, null, 2),
      'dgs-pulse-yedek-' + dateKey(new Date()) + '.json',
      'application/json;charset=utf-8'
    );
    SoundEngine.play('star');
    showToast('JSON yedeği indirildi.', 'teal');
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var incoming = parsed && parsed.state ? parsed.state : parsed;
        if (!incoming || typeof incoming !== 'object') {
          throw new Error('Geçersiz yedek biçimi');
        }
        if (!confirm('Mevcut yerel verilerin seçilen yedek dosyasıyla değiştirilecek. Devam edilsin mi?')) {
          return;
        }
        state = normalizeState(incoming);
        saveState();
        renderAll();
        if (global.DGSTargets) global.DGSTargets.syncFromApp();
        SoundEngine.play('rankup');
        showToast('Yedek başarıyla geri yüklendi!', 'gold');
      } catch (e) {
        SoundEngine.play('error');
        showToast('Yedek dosyası okunamadı. Geçerli bir JSON dosyası seç.', 'error');
      } finally {
        if (els.importFileInput) els.importFileInput.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function csvCell(val) {
    var s = String(val == null ? '' : val).replace(/"/g, '""');
    return '"' + s + '"';
  }

  function exportExamsCsv() {
    if (!state.exams.length) {
      showToast('Dışa aktarılacak deneme kaydı bulunmuyor.', 'gold');
      return;
    }
    var lines = [[
      'Tarih', 'Deneme Adı', 'SAY Doğru', 'SAY Yanlış', 'SAY Net',
      'SÖZ Doğru', 'SÖZ Yanlış', 'SÖZ Net', 'Toplam Net', 'Tahmini SAY Puan'
    ].map(csvCell).join(',')];

    getSortedExamsAsc().forEach(function (ex) {
      var sc = computeSayScore(ex.sayNet, ex.sozNet, state.obp, state.prevPlaced);
      lines.push([
        ex.date, ex.name, ex.sayCorrect, ex.sayWrong, ex.sayNet.toFixed(2),
        ex.sozCorrect, ex.sozWrong, ex.sozNet.toFixed(2), ex.totalNet.toFixed(2), sc.total.toFixed(3)
      ].map(csvCell).join(','));
    });

    downloadBlob(
      '\uFEFF' + lines.join('\r\n'),
      'dgs-denemeler-' + dateKey(new Date()) + '.csv',
      'text/csv;charset=utf-8'
    );
    SoundEngine.play('star');
    showToast('Denemeler CSV olarak indirildi.', 'teal');
  }

  /* ===================================================================
     MASTER RENDER & PWA REGISTRATION
  =================================================================== */
  function renderAll() {
    var m = computeMetrics();
    renderHeaderAndDashboard(m);
    renderTopics();
    renderCountdownUI();
    renderChronoUI();
    renderLaps();
    renderFocusStats(m);
    renderExams();
    renderSettings();
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      if (els.pwaStatusBadge) els.pwaStatusBadge.textContent = 'SW Desteklenmiyor';
      return;
    }
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      if (els.pwaStatusBadge) els.pwaStatusBadge.textContent = 'Yerel Önizleme';
      return;
    }
    navigator.serviceWorker.register('./sw.js').then(function () {
      if (els.pwaStatusBadge) els.pwaStatusBadge.textContent = 'Çevrimdışı Hazır';
    }).catch(function () {
      if (els.pwaStatusBadge) els.pwaStatusBadge.textContent = 'SW Beklemede';
    });
  }

  /* ===================================================================
     ELEMENT CACHE & EVENT BINDINGS
  =================================================================== */
  function $(id) { return document.getElementById(id); }

  function cacheElements() {
    els.sidebarRankName = $('sidebarRankName');
    els.sidebarXpText = $('sidebarXpText');
    els.sidebarTopicsBadge = $('sidebarTopicsBadge');
    els.mobileRankSubtitle = $('mobileRankSubtitle');
    els.topbarPageTitle = $('topbarPageTitle');
    els.topbarPageSub = $('topbarPageSub');
    els.streakCount = $('streakCount');
    els.notifOpenBtn = $('notifOpenBtn');
    els.soundToggleBtn = $('soundToggleBtn');
    els.menuOpenBtn = $('menuOpenBtn');

    els.rankLevelBadge = $('rankLevelBadge');
    els.dashRankTitle = $('dashRankTitle');
    els.dashRankXpLabel = $('dashRankXpLabel');
    els.dashRankNextHint = $('dashRankNextHint');
    els.xpBarFill = $('xpBarFill');
    els.dashExamCountdown = $('dashExamCountdown');

    els.dailyGoalPctBadge = $('dailyGoalPctBadge');
    els.goalRingArc = $('goalRingArc');
    els.dailySolvedVal = $('dailySolvedVal');
    els.dailyTargetLabel = $('dailyTargetLabel');
    els.customQInput = $('customQInput');
    els.customQAddBtn = $('customQAddBtn');

    els.kpiTotalSolved = $('kpiTotalSolved');
    els.kpiTopicsDone = $('kpiTopicsDone');
    els.kpiFocusMinutes = $('kpiFocusMinutes');
    els.kpiBestNet = $('kpiBestNet');

    els.calPrevMonthBtn = $('calPrevMonthBtn');
    els.calMonthLabel = $('calMonthLabel');
    els.calNextMonthBtn = $('calNextMonthBtn');
    els.calMonthGrid = $('calMonthGrid');
    els.calMonthTotal = $('calMonthTotal');
    els.calMonthActiveDays = $('calMonthActiveDays');
    els.calMonthBestDay = $('calMonthBestDay');
    els.calSelectedDayInfo = $('calSelectedDayInfo');

    els.yearPrevBtn = $('yearPrevBtn');
    els.heatmapYearLabel = $('heatmapYearLabel');
    els.yearNextBtn = $('yearNextBtn');
    els.yearlyMonthsRow = $('yearlyMonthsRow');
    els.yearlyWeeksGrid = $('yearlyWeeksGrid');
    els.yearTotalSolved = $('yearTotalSolved');
    els.yearActiveDays = $('yearActiveDays');
    els.yearMaxStreak = $('yearMaxStreak');
    els.yearDailyAvg = $('yearDailyAvg');

    els.badgesUnlockedBadge = $('badgesUnlockedBadge');
    els.badgesGrid = $('badgesGrid');

    els.topicsSummaryBadge = $('topicsSummaryBadge');
    els.topicSubjectBank = $('topicSubjectBank');
    els.topicSearchInput = $('topicSearchInput');
    els.topicSearchClear = $('topicSearchClear');
    els.topicStatusChips = $('topicStatusChips');
    els.topicsExpandAllBtn = $('topicsExpandAllBtn');
    els.topicsCollapseAllBtn = $('topicsCollapseAllBtn');
    els.kpiMatProgress = $('kpiMatProgress');
    els.kpiGeoProgress = $('kpiGeoProgress');
    els.kpiTurProgress = $('kpiTurProgress');
    els.topicsContainer = $('topicsContainer');

    els.timerModeSwitch = $('timerModeSwitch');
    els.subPanelCountdown = $('subPanelCountdown');
    els.subPanelChrono = $('subPanelChrono');
    els.timerPresetBadge = $('timerPresetBadge');
    els.countdownDial = $('countdownDial');
    els.timerRingArc = $('timerRingArc');
    els.timerDisplay = $('timerDisplay');
    els.timerModeLabel = $('timerModeLabel');
    els.timerToggleBtn = $('timerToggleBtn');
    els.timerResetBtn = $('timerResetBtn');
    els.timerCompleteBtn = $('timerCompleteBtn');
    els.timerTopicSelect = $('timerTopicSelect');
    els.timerCustomMin = $('timerCustomMin');
    els.timerCustomSetBtn = $('timerCustomSetBtn');

    els.chronoLapsCountBadge = $('chronoLapsCountBadge');
    els.chronoDial = $('chronoDial');
    els.chronoRingArc = $('chronoRingArc');
    els.chronoDisplay = $('chronoDisplay');
    els.chronoModeLabel = $('chronoModeLabel');
    els.chronoToggleBtn = $('chronoToggleBtn');
    els.chronoLapBtn = $('chronoLapBtn');
    els.chronoResetBtn = $('chronoResetBtn');
    els.chronoSaveBtn = $('chronoSaveBtn');
    els.focusTotalMin = $('focusTotalMin');
    els.focusTodayMin = $('focusTodayMin');
    els.focusSessionCount = $('focusSessionCount');
    els.focusAvgMin = $('focusAvgMin');
    els.lapsClearBtn = $('lapsClearBtn');
    els.chronoLapsList = $('chronoLapsList');
    els.focusHistoryList = $('focusHistoryList');

    els.examCountBadge = $('examCountBadge');
    els.examNameInput = $('examNameInput');
    els.examDateInput = $('examDateInput');
    els.sayCorrect = $('sayCorrect');
    els.sayWrong = $('sayWrong');
    els.sayNetLive = $('sayNetLive');
    els.sozCorrect = $('sozCorrect');
    els.sozWrong = $('sozWrong');
    els.sozNetLive = $('sozNetLive');
    els.prevSayNet = $('prevSayNet');
    els.prevSozNet = $('prevSozNet');
    els.prevTotalNet = $('prevTotalNet');
    els.prevSayScore = $('prevSayScore');
    els.examResetFormBtn = $('examResetFormBtn');
    els.examSaveBtn = $('examSaveBtn');
    els.examAvgBadge = $('examAvgBadge');
    els.examAvgNet = $('examAvgNet');
    els.examBestNet = $('examBestNet');
    els.examLastScore = $('examLastScore');
    els.examTrendChartWrap = $('examTrendChartWrap');
    els.examExportCsvBtn = $('examExportCsvBtn');
    els.examsList = $('examsList');

    els.settingDailyGoal = $('settingDailyGoal');
    els.settingExamDate = $('settingExamDate');
    els.settingDefaultObp = $('settingDefaultObp');
    els.settingPrevPlaced = $('settingPrevPlaced');
    els.settingProfileSaveBtn = $('settingProfileSaveBtn');
    els.coefSay = $('coefSay');
    els.coefSoz = $('coefSoz');
    els.coefObp = $('coefObp');
    els.coefBase = $('coefBase');
    els.formulaPreviewText = $('formulaPreviewText');
    els.formulaSaveBtn = $('formulaSaveBtn');
    els.formulaResetBtn = $('formulaResetBtn');
    els.settingSound = $('settingSound');
    els.settingNotifEnabled = $('settingNotifEnabled');
    els.settingTimerAlarm = $('settingTimerAlarm');
    els.settingReminderTime = $('settingReminderTime');
    els.openNotifModalBtn = $('openNotifModalBtn');
    els.testSoundBtn = $('testSoundBtn');
    els.exportJsonBtn = $('exportJsonBtn');
    els.importJsonBtn = $('importJsonBtn');
    els.exportExamsCsvBtn = $('exportExamsCsvBtn');
    els.testNotifBtn = $('testNotifBtn');
    els.importFileInput = $('importFileInput');
    els.resetAllDataBtn = $('resetAllDataBtn');
    els.pwaStatusBadge = $('pwaStatusBadge');

    els.menuBackdrop = $('menuBackdrop');
    els.hamburgerDrawer = $('hamburgerDrawer');
    els.drawerNotifBtn = $('drawerNotifBtn');
    els.drawerExportBtn = $('drawerExportBtn');

    els.toast = $('toast');

    els.notifModal = $('notifModal');
    els.notifCloseBtn = $('notifCloseBtn');
    els.notifCancelBtn = $('notifCancelBtn');
    els.notifSaveBtn = $('notifSaveBtn');
    els.notifPermBadge = $('notifPermBadge');
    els.notifDailyToggle = $('notifDailyToggle');
    els.notifStreakToggle = $('notifStreakToggle');
    els.notifTimerToggle = $('notifTimerToggle');
    els.notifExamToggle = $('notifExamToggle');
    els.notifReminderTime = $('notifReminderTime');
    els.notifRequestPermBtn = $('notifRequestPermBtn');
    els.notifTestBtn = $('notifTestBtn');

    els.rankupOverlay = $('rankupOverlay');
    els.celebrationCanvas = $('celebrationCanvas');
    els.rankupLevelBadge = $('rankupLevelBadge');
    els.rankupTitle = $('rankupTitle');
    els.rankupDesc = $('rankupDesc');
    els.rankupCloseBtn = $('rankupCloseBtn');
  }

  function bindEvents() {
    // Tabs (sidebar + mobile bottom dock)
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SoundEngine.play('click');
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    // View mode switches (sidebar + settings + drawer)
    document.querySelectorAll('.view-mode-btn[data-view-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-view-mode');
        applyViewMode(mode, true);
        SoundEngine.play('toggle');
        showToast('Görünüm modu: ' + (mode === 'auto' ? 'Otomatik' : (mode === 'desktop' ? 'Masaüstü' : 'Mobil')));
      });
    });

    global.addEventListener('resize', function () {
      if (getStoredViewMode() === 'auto') {
        applyViewMode('auto', false);
      }
    });

    // Topbar actions
    if (els.soundToggleBtn) {
      els.soundToggleBtn.addEventListener('click', function () {
        state.sound = !state.sound;
        saveState();
        renderSettings();
        els.soundToggleBtn.classList.toggle('active-emerald', state.sound);
        if (state.sound) SoundEngine.play('star');
        showToast(state.sound ? 'Ses efektleri açıldı.' : 'Ses efektleri kapatıldı.');
      });
    }

    if (els.notifOpenBtn) els.notifOpenBtn.addEventListener('click', openNotifModal);
    if (els.menuOpenBtn) {
      els.menuOpenBtn.addEventListener('click', function () {
        if (els.hamburgerDrawer && els.hamburgerDrawer.classList.contains('open')) closeDrawer();
        else openDrawer();
      });
    }
    if (els.menuBackdrop) els.menuBackdrop.addEventListener('click', closeDrawer);

    document.querySelectorAll('[data-drawer-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-drawer-tab'));
      });
    });
    if (els.drawerNotifBtn) els.drawerNotifBtn.addEventListener('click', openNotifModal);
    if (els.drawerExportBtn) els.drawerExportBtn.addEventListener('click', function () { closeDrawer(); exportJson(); });

    // Daily goal quick add
    document.querySelectorAll('[data-quick-q]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        addDailyQuestions(Number(btn.getAttribute('data-quick-q')));
      });
    });
    if (els.customQAddBtn) {
      els.customQAddBtn.addEventListener('click', function () {
        var val = Math.round(toNum(els.customQInput && els.customQInput.value, 0));
        if (val <= 0) {
          showToast('Lütfen pozitif bir soru adedi gir.', 'gold');
          return;
        }
        addDailyQuestions(Math.min(500, val));
        if (els.customQInput) els.customQInput.value = '';
      });
    }
    if (els.customQInput) {
      els.customQInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && els.customQAddBtn) els.customQAddBtn.click();
      });
    }

    // Calendar navigation & day selection
    if (els.calPrevMonthBtn) {
      els.calPrevMonthBtn.addEventListener('click', function () {
        viewState.calMonth--;
        if (viewState.calMonth < 0) {
          viewState.calMonth = 11;
          viewState.calYear--;
        }
        renderMonthlyCalendar();
      });
    }
    if (els.calNextMonthBtn) {
      els.calNextMonthBtn.addEventListener('click', function () {
        viewState.calMonth++;
        if (viewState.calMonth > 11) {
          viewState.calMonth = 0;
          viewState.calYear++;
        }
        renderMonthlyCalendar();
      });
    }
    if (els.yearPrevBtn) {
      els.yearPrevBtn.addEventListener('click', function () {
        viewState.heatmapYear--;
        renderYearlyHeatmap();
      });
    }
    if (els.yearNextBtn) {
      els.yearNextBtn.addEventListener('click', function () {
        viewState.heatmapYear++;
        renderYearlyHeatmap();
      });
    }

    var handleDatePick = function (e) {
      var cell = e.target.closest('[data-cal-date]');
      if (!cell) return;
      var dk = cell.getAttribute('data-cal-date');
      viewState.selectedDate = dk;
      var parsed = parseDateKey(dk);
      if (parsed) {
        viewState.calYear = parsed.getFullYear();
        viewState.calMonth = parsed.getMonth();
      }
      SoundEngine.play('click');
      renderMonthlyCalendar();
      renderYearlyHeatmap();
    };
    if (els.calMonthGrid) els.calMonthGrid.addEventListener('click', handleDatePick);
    if (els.yearlyWeeksGrid) els.yearlyWeeksGrid.addEventListener('click', handleDatePick);

    // Topics filters & accordion
    if (els.topicSubjectBank) {
      els.topicSubjectBank.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-subject]');
        if (!btn) return;
        viewState.topicSubject = btn.getAttribute('data-subject');
        els.topicSubjectBank.querySelectorAll('[data-subject]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        SoundEngine.play('click');
        renderTopics();
      });
    }
    if (els.topicStatusChips) {
      els.topicStatusChips.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-status]');
        if (!btn) return;
        viewState.topicStatus = btn.getAttribute('data-status');
        els.topicStatusChips.querySelectorAll('[data-status]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        SoundEngine.play('click');
        renderTopics();
      });
    }
    if (els.topicSearchInput) {
      els.topicSearchInput.addEventListener('input', function () {
        viewState.topicSearch = els.topicSearchInput.value;
        if (els.topicSearchClear) {
          els.topicSearchClear.classList.toggle('visible', viewState.topicSearch.length > 0);
        }
        renderTopics();
      });
    }
    if (els.topicSearchClear) {
      els.topicSearchClear.addEventListener('click', function () {
        viewState.topicSearch = '';
        if (els.topicSearchInput) {
          els.topicSearchInput.value = '';
          els.topicSearchInput.focus();
        }
        els.topicSearchClear.classList.remove('visible');
        renderTopics();
      });
    }
    if (els.topicsExpandAllBtn) {
      els.topicsExpandAllBtn.addEventListener('click', function () {
        CURRICULUM_GROUPS.forEach(function (g) { viewState.openGroups.add(g.id); });
        renderTopics();
      });
    }
    if (els.topicsCollapseAllBtn) {
      els.topicsCollapseAllBtn.addEventListener('click', function () {
        viewState.openGroups.clear();
        renderTopics();
      });
    }
    if (els.topicsContainer) {
      els.topicsContainer.addEventListener('click', function (e) {
        var statusBtn = e.target.closest('[data-topic-id]');
        if (statusBtn) {
          cycleTopicStatus(statusBtn.getAttribute('data-topic-id'));
          return;
        }
        var headerBtn = e.target.closest('[data-toggle-group]');
        if (headerBtn) {
          var gid = headerBtn.getAttribute('data-toggle-group');
          if (viewState.openGroups.has(gid)) viewState.openGroups.delete(gid);
          else viewState.openGroups.add(gid);
          var card = headerBtn.closest('.topic-group-card');
          if (card) {
            var nowOpen = viewState.openGroups.has(gid);
            card.classList.toggle('open', nowOpen);
            headerBtn.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
          }
          SoundEngine.play('click');
        }
      });
    }

    // Timer & Stopwatch
    if (els.timerModeSwitch) {
      els.timerModeSwitch.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-timer-mode]');
        if (btn) switchTimerMode(btn.getAttribute('data-timer-mode'));
      });
    }
    document.querySelectorAll('[data-preset-min]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setCountdownPreset(btn.getAttribute('data-preset-min'), btn.getAttribute('data-preset-label'));
      });
    });
    if (els.timerCustomSetBtn) {
      els.timerCustomSetBtn.addEventListener('click', function () {
        var val = Math.round(toNum(els.timerCustomMin && els.timerCustomMin.value, 0));
        if (val < 1 || val > 240) {
          showToast('1 ile 240 dakika arası bir süre gir.', 'gold');
          return;
        }
        setCountdownPreset(val, 'ÖZEL BLOK');
        if (els.timerCustomMin) els.timerCustomMin.value = '';
      });
    }
    if (els.timerToggleBtn) els.timerToggleBtn.addEventListener('click', toggleCountdown);
    if (els.timerResetBtn) els.timerResetBtn.addEventListener('click', resetCountdown);
    if (els.timerCompleteBtn) els.timerCompleteBtn.addEventListener('click', completeAndSaveCountdown);

    if (els.chronoToggleBtn) els.chronoToggleBtn.addEventListener('click', toggleChrono);
    if (els.chronoLapBtn) els.chronoLapBtn.addEventListener('click', addChronoLap);
    if (els.chronoResetBtn) els.chronoResetBtn.addEventListener('click', resetChrono);
    if (els.chronoSaveBtn) els.chronoSaveBtn.addEventListener('click', saveChronoSession);
    if (els.lapsClearBtn) {
      els.lapsClearBtn.addEventListener('click', function () {
        timerState.laps = [];
        timerState.chronoLastLapMs = getChronoElapsedMs();
        renderLaps();
        SoundEngine.play('click');
      });
    }
    document.querySelectorAll('[data-quick-focus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        recordFocusSession(
          Number(btn.getAttribute('data-quick-focus')),
          els.timerTopicSelect ? els.timerTopicSelect.value : 'Genel DGS',
          'Hızlı Ekle'
        );
      });
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        if (timerState.running) tickCountdown();
        if (timerState.chronoRunning) renderChronoUI();
      }
    });

    // Exams
    [els.sayCorrect, els.sayWrong, els.sozCorrect, els.sozWrong].forEach(function (inp) {
      if (inp) inp.addEventListener('input', renderExamPreview);
    });
    if (els.examResetFormBtn) els.examResetFormBtn.addEventListener('click', resetExamForm);
    if (els.examSaveBtn) els.examSaveBtn.addEventListener('click', saveExam);
    if (els.examExportCsvBtn) els.examExportCsvBtn.addEventListener('click', exportExamsCsv);
    if (els.examsList) {
      els.examsList.addEventListener('click', function (e) {
        var del = e.target.closest('[data-delete-exam]');
        if (del) deleteExam(del.getAttribute('data-delete-exam'));
      });
    }

    // Settings
    if (els.settingProfileSaveBtn) {
      els.settingProfileSaveBtn.addEventListener('click', function () {
        state.dailyGoal = clamp(Math.round(toNum(els.settingDailyGoal && els.settingDailyGoal.value, 100)), 10, 500);
        state.examDate = (els.settingExamDate && els.settingExamDate.value) || '';
        state.obp = clamp(toNum(els.settingDefaultObp && els.settingDefaultObp.value, 65), 40, 80);
        state.prevPlaced = !!(els.settingPrevPlaced && els.settingPrevPlaced.checked);
        state.simulator.obp = state.obp;
        state.simulator.prevPlaced = state.prevPlaced;
        saveState();
        renderAll();
        if (global.DGSTargets) global.DGSTargets.syncFromApp();
        SoundEngine.play('star');
        showToast('Profil ayarları kaydedildi.', 'teal');
      });
    }

    [els.coefSay, els.coefSoz, els.coefObp, els.coefBase].forEach(function (inp) {
      if (inp) inp.addEventListener('input', renderFormulaPreview);
    });
    if (els.formulaSaveBtn) {
      els.formulaSaveBtn.addEventListener('click', function () {
        state.formula = {
          base: toNum(els.coefBase && els.coefBase.value, DEFAULT_FORMULA.base),
          say: clamp(toNum(els.coefSay && els.coefSay.value, DEFAULT_FORMULA.say), 0, 20),
          soz: clamp(toNum(els.coefSoz && els.coefSoz.value, DEFAULT_FORMULA.soz), 0, 20),
          obp: clamp(toNum(els.coefObp && els.coefObp.value, DEFAULT_FORMULA.obp), 0, 5),
          placedObp: DEFAULT_FORMULA.placedObp
        };
        saveState();
        renderExams();
        renderFormulaPreview();
        if (global.DGSTargets) global.DGSTargets.renderAll();
        SoundEngine.play('star');
        showToast('Puan formülü katsayıları güncellendi.', 'gold');
      });
    }
    if (els.formulaResetBtn) {
      els.formulaResetBtn.addEventListener('click', function () {
        state.formula = Object.assign({}, DEFAULT_FORMULA);
        saveState();
        renderSettings();
        renderExams();
        if (global.DGSTargets) global.DGSTargets.renderAll();
        SoundEngine.play('click');
        showToast('Varsayılan katsayılara dönüldü.');
      });
    }

    if (els.settingSound) {
      els.settingSound.addEventListener('change', function () {
        state.sound = !!els.settingSound.checked;
        saveState();
        if (els.soundToggleBtn) els.soundToggleBtn.classList.toggle('active-emerald', state.sound);
        if (state.sound) SoundEngine.play('toggle');
      });
    }
    if (els.settingTimerAlarm) {
      els.settingTimerAlarm.addEventListener('change', function () {
        state.timerAlarm = !!els.settingTimerAlarm.checked;
        saveState();
      });
    }
    if (els.settingNotifEnabled) {
      els.settingNotifEnabled.addEventListener('change', function () {
        state.notifications.enabled = !!els.settingNotifEnabled.checked;
        saveState();
        if (state.notifications.enabled && 'Notification' in global && Notification.permission === 'default') {
          requestNotifPermission();
        }
      });
    }
    if (els.settingReminderTime) {
      els.settingReminderTime.addEventListener('change', function () {
        state.notifications.reminderTime = els.settingReminderTime.value || '20:00';
        saveState();
      });
    }
    if (els.openNotifModalBtn) els.openNotifModalBtn.addEventListener('click', openNotifModal);
    if (els.testSoundBtn) {
      els.testSoundBtn.addEventListener('click', function () {
        var prev = state.sound;
        state.sound = true;
        SoundEngine.play('complete');
        state.sound = prev;
        showToast('Ses testi çalındı.');
      });
    }

    if (els.exportJsonBtn) els.exportJsonBtn.addEventListener('click', exportJson);
    if (els.exportExamsCsvBtn) els.exportExamsCsvBtn.addEventListener('click', exportExamsCsv);
    if (els.importJsonBtn) {
      els.importJsonBtn.addEventListener('click', function () {
        if (els.importFileInput) els.importFileInput.click();
      });
    }
    if (els.importFileInput) {
      els.importFileInput.addEventListener('change', function () {
        handleImportFile(els.importFileInput.files && els.importFileInput.files[0]);
      });
    }
    if (els.testNotifBtn) {
      els.testNotifBtn.addEventListener('click', function () {
        if (!sendBrowserNotification('DGS Pulse Test', 'Bildirim sistemi aktif ve çalışıyor!')) {
          showToast('Bildirim gönderilemedi. Önce tarayıcı izni ver.', 'gold');
        } else {
          showToast('Test bildirimi gönderildi!', 'teal');
        }
      });
    }
    if (els.resetAllDataBtn) {
      els.resetAllDataBtn.addEventListener('click', function () {
        if (!confirm('TÜM yerel DGS Pulse v3 verilerin silinecek. Önce JSON yedeği almanı öneririz. Devam edilsin mi?')) {
          return;
        }
        resetCountdown();
        resetChrono();
        state = defaultState();
        saveState();
        renderAll();
        if (global.DGSTargets) global.DGSTargets.syncFromApp();
        SoundEngine.play('error');
        showToast('Tüm yerel veriler sıfırlandı.', 'error');
      });
    }

    // Notification Modal
    if (els.notifCloseBtn) els.notifCloseBtn.addEventListener('click', closeNotifModal);
    if (els.notifCancelBtn) els.notifCancelBtn.addEventListener('click', closeNotifModal);
    if (els.notifModal) {
      els.notifModal.addEventListener('click', function (e) {
        if (e.target === els.notifModal) closeNotifModal();
      });
    }
    if (els.notifRequestPermBtn) els.notifRequestPermBtn.addEventListener('click', requestNotifPermission);
    if (els.notifTestBtn) {
      els.notifTestBtn.addEventListener('click', function () {
        if (!sendBrowserNotification('DGS Pulse Bildirim Testi', 'Hatırlatıcılar bu şekilde görünecek.')) {
          showToast('Önce "İzin İste" tuşuyla tarayıcı izni vermelisin.', 'gold');
        } else {
          showToast('Test bildirimi gönderildi.', 'teal');
        }
      });
    }
    if (els.notifSaveBtn) {
      els.notifSaveBtn.addEventListener('click', function () {
        state.notifications.daily = !!(els.notifDailyToggle && els.notifDailyToggle.checked);
        state.notifications.streak = !!(els.notifStreakToggle && els.notifStreakToggle.checked);
        state.notifications.timer = !!(els.notifTimerToggle && els.notifTimerToggle.checked);
        state.notifications.exam = !!(els.notifExamToggle && els.notifExamToggle.checked);
        state.notifications.reminderTime = (els.notifReminderTime && els.notifReminderTime.value) || '20:00';
        if ('Notification' in global && Notification.permission === 'granted') {
          state.notifications.enabled = true;
        }
        saveState();
        renderSettings();
        closeNotifModal();
        SoundEngine.play('star');
        showToast('Bildirim tercihleri kaydedildi.', 'teal');
      });
    }

    // Rank-up overlay
    if (els.rankupCloseBtn) els.rankupCloseBtn.addEventListener('click', closeRankUpModal);
    if (els.rankupOverlay) {
      els.rankupOverlay.addEventListener('click', function (e) {
        if (e.target === els.rankupOverlay) closeRankUpModal();
      });
    }

    // Keyboard Shortcuts
    document.addEventListener('keydown', function (e) {
      var target = e.target;
      var tag = target && target.tagName ? target.tagName.toUpperCase() : '';
      var isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable);

      if (e.key === 'Escape') {
        if (els.rankupOverlay && els.rankupOverlay.classList.contains('active')) {
          closeRankUpModal();
        } else if (els.notifModal && els.notifModal.classList.contains('active')) {
          closeNotifModal();
        } else if (global.DGSTargets && global.DGSTargets.isModalOpen()) {
          global.DGSTargets.closeDetail();
        } else if (els.hamburgerDrawer && els.hamburgerDrawer.classList.contains('open')) {
          closeDrawer();
        } else if (isEditable && target && target.blur) {
          target.blur();
        }
        return;
      }

      if (isEditable || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key >= '1' && e.key <= '6') {
        var idx = Number(e.key) - 1;
        if (TAB_ORDER[idx]) {
          e.preventDefault();
          switchTab(TAB_ORDER[idx]);
        }
        return;
      }

      if (e.key === ' ' && activeTab === 'tab-timer') {
        e.preventDefault();
        if (timerState.mode === 'chrono') toggleChrono();
        else toggleCountdown();
        return;
      }

      if (e.key === '/') {
        if (activeTab === 'tab-topics' && els.topicSearchInput) {
          e.preventDefault();
          els.topicSearchInput.focus();
          els.topicSearchInput.select();
        } else if (activeTab === 'tab-targets' && global.DGSTargets) {
          e.preventDefault();
          global.DGSTargets.focusSearch();
        }
      }
    });
  }

  /* ===================================================================
     BOOT
  =================================================================== */
  function init() {
    state = loadState();
    cacheElements();
    applyViewMode(getStoredViewMode(), false);

    if (els.examDateInput && !els.examDateInput.value) {
      els.examDateInput.value = dateKey(new Date());
    }

    bindEvents();

    if (global.DGSTargets && typeof global.DGSTargets.init === 'function') {
      global.DGSTargets.init({
        getState: function () { return state; },
        persist: saveState,
        toast: showToast,
        sound: function (kind) { SoundEngine.play(kind); },
        switchTab: switchTab,
        onObpSaved: function (obp, prevPlaced) {
          state.obp = obp;
          state.prevPlaced = prevPlaced;
          saveState();
          renderSettings();
          renderExams();
        }
      });
    }

    renderAll();
    startNotificationScheduler();
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);