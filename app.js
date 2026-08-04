/* ═══════════════════════════════════════════════
   AlfaPet — kedi eşleştirme kayıt uygulaması
   Veriler cihazda (localStorage) saklanır.
   ═══════════════════════════════════════════════ */
(function () {
  'use strict';

  var GESTATION_DAYS = 65;          // eşleşme + 65 gün = tahmini doğum
  var SOON_DAYS      = 10;          // "doğumu yakın" uyarı eşiği

  var K_USERS   = 'alfapet_users_v1';
  var K_SESSION = 'alfapet_session_v1';
  var K_RECS    = 'alfapet_records_v1';

  var USERS = [
    { id: 'mert',  name: 'Mert'  },
    { id: 'firat', name: 'Fırat' },
    { id: 'ata',   name: 'Ata'   }
  ];

  var $  = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  /* ─────────── Depolama ─────────── */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      toast('Kayıt edilemedi — depolama dolu olabilir');
      return false;
    }
  }

  var records = read(K_RECS, []);
  function saveRecords() { return write(K_RECS, records); }

  /* ─────────── Tarih yardımcıları ─────────── */
  function isoOf(d) {
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  }
  function todayISO() { return isoOf(new Date()); }
  function parseISO(iso) {
    var p = String(iso || '').split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function addDays(iso, n) {
    var d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }
  function daysUntil(iso) {
    return Math.round((parseISO(iso) - parseISO(todayISO())) / 86400000);
  }
  function fmtLong(iso) {
    if (!iso) return '—';
    return parseISO(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function fmtShort(iso) {
    if (!iso) return '—';
    return parseISO(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  }
  function dueDate(rec) {
    return rec.matchedAt ? addDays(rec.matchedAt, GESTATION_DAYS) : null;
  }

  /* ─────────── Küçük yardımcılar ─────────── */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/);
    var a = parts[0] ? parts[0][0] : '?';
    var b = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (a + b).toLocaleUpperCase('tr-TR');
  }
  function uid() {
    return 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function telHref(phone) { return 'tel:' + String(phone).replace(/[^\d+]/g, ''); }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2400);
  }

  /* ─────────── Şifre özeti ─────────── */
  function hash(text) {
    var salted = 'alfapet::' + text;
    if (window.crypto && window.crypto.subtle && window.isSecureContext) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return b.toString(16).padStart(2, '0');
        }).join('');
      });
    }
    // Güvenli bağlam yoksa (ör. düz http) basit yedek özet
    var h = 5381;
    for (var i = 0; i < salted.length; i++) { h = ((h << 5) + h + salted.charCodeAt(i)) | 0; }
    return Promise.resolve('fb' + (h >>> 0).toString(16));
  }

  /* ═══════════════════════════════════════════
     GİRİŞ
     ═══════════════════════════════════════════ */
  var selectedUser = null;

  function userStore() { return read(K_USERS, {}); }

  function renderUserGrid() {
    var store = userStore();
    $('#user-grid').innerHTML = USERS.map(function (u) {
      var set = !!store[u.id];
      return '<button class="user-btn" data-user="' + u.id + '">' +
               '<span class="user-avatar">' + esc(u.name[0]) + '</span>' +
               '<span class="user-meta">' +
                 '<span class="user-name">' + esc(u.name) + '</span>' +
                 '<span class="user-state">' + (set ? 'Şifreli giriş' : 'İlk giriş — şifre belirleyin') + '</span>' +
               '</span>' +
               '<span class="chev">›</span>' +
             '</button>';
    }).join('');
  }

  function showUserStep() {
    selectedUser = null;
    $('#step-pass').hidden = true;
    $('#step-user').hidden = false;
    $('#pass-input').value = '';
    $('#pass-input2').value = '';
    $('#pass-error').hidden = true;
    renderUserGrid();
  }

  function showPassStep(userId) {
    selectedUser = USERS.filter(function (u) { return u.id === userId; })[0];
    if (!selectedUser) return;
    var isNew = !userStore()[userId];

    $('#step-user').hidden = true;
    $('#step-pass').hidden = false;
    $('#pass-title').textContent = selectedUser.name;
    $('#pass-hint').textContent = isNew
      ? 'İlk giriş. Belirlediğiniz şifre kalıcı olarak kaydedilir.'
      : 'Şifrenizi girin.';
    $('#pass-input').placeholder = isNew ? 'Yeni şifre' : 'Şifre';
    $('#pass-input2').hidden = !isNew;
    $('#pass-input2').required = isNew;
    $('#pass-submit').textContent = isNew ? 'Şifreyi belirle ve gir' : 'Giriş yap';
    $('#pass-error').hidden = true;
    $('#pass-input').value = '';
    $('#pass-input2').value = '';
    setTimeout(function () { $('#pass-input').focus(); }, 120);
  }

  function passError(msg) {
    var el = $('#pass-error');
    el.textContent = msg;
    el.hidden = false;
  }

  $('#user-grid').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-user]');
    if (btn) showPassStep(btn.getAttribute('data-user'));
  });
  $('#back-to-users').addEventListener('click', showUserStep);

  $('#step-pass').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!selectedUser) return;

    var store = userStore();
    var isNew = !store[selectedUser.id];
    var pass  = $('#pass-input').value;
    var pass2 = $('#pass-input2').value;

    if (!pass) { passError('Şifre boş olamaz.'); return; }

    if (isNew) {
      if (pass.length < 3) { passError('Şifre en az 3 karakter olmalı.'); return; }
      if (pass !== pass2)  { passError('Şifreler eşleşmiyor.'); return; }
      hash(pass).then(function (h) {
        store[selectedUser.id] = h;
        write(K_USERS, store);
        signIn(selectedUser.id);
        toast('Şifreniz kaydedildi');
      });
    } else {
      hash(pass).then(function (h) {
        if (h !== store[selectedUser.id]) { passError('Şifre hatalı.'); return; }
        signIn(selectedUser.id);
      });
    }
  });

  function signIn(userId) {
    write(K_SESSION, userId);
    enterApp(userId);
  }

  /* ═══════════════════════════════════════════
     UYGULAMA
     ═══════════════════════════════════════════ */
  var currentUser = null;

  var VIEW_TITLES = {
    'new':     'Yeni Kayıt',
    'waiting': 'Eşleşmeye Gelenler',
    'matched': 'Eşleşen Kediler',
    'birth':   'Doğumu Yakın'
  };

  function enterApp(userId) {
    currentUser = USERS.filter(function (u) { return u.id === userId; })[0] || USERS[0];
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#greeting').textContent = 'Merhaba, ' + currentUser.name;
    $('#menu-user').textContent = currentUser.name + ' olarak giriş yapıldı';
    $('#today-label').textContent = fmtLong(todayISO());
    switchView('new');
  }

  function switchView(view) {
    $('#view-title').textContent = VIEW_TITLES[view];
    ['new', 'waiting', 'matched', 'birth'].forEach(function (v) {
      $('#view-' + v).hidden = (v !== view);
    });
    $$('#tabbar .tab').forEach(function (t) {
      t.classList.toggle('is-active', t.getAttribute('data-view') === view);
    });
    window.scrollTo(0, 0);
    renderAll();
  }

  $('#tabbar').addEventListener('click', function (e) {
    var tab = e.target.closest('.tab');
    if (tab) switchView(tab.getAttribute('data-view'));
  });

  /* ─────────── Yeni kayıt ─────────── */
  $('#record-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var rec = {
      id:           uid(),
      customerName: $('#f-name').value.trim(),
      phone:        $('#f-phone').value.trim(),
      breed:        $('#f-breed').value.trim(),
      color:        $('#f-color').value.trim(),
      partner:      $('#f-partner').value.trim(),
      note:         $('#f-note').value.trim(),
      status:       'waiting',
      arrivedAt:    todayISO(),      // o günkü tarih otomatik
      matchedAt:    null,
      bornAt:       null,
      createdBy:    currentUser ? currentUser.id : ''
    };
    records.push(rec);
    if (!saveRecords()) { records.pop(); return; }
    this.reset();
    $('#today-label').textContent = fmtLong(todayISO());
    toast('Kayıt eklendi — Bekleyenler bölümünde');
    switchView('waiting');
  });

  /* ─────────── Listeler ─────────── */
  function byStatus(s) { return records.filter(function (r) { return r.status === s; }); }

  function waitingList() {
    return byStatus('waiting').sort(function (a, b) {
      return a.arrivedAt < b.arrivedAt ? 1 : a.arrivedAt > b.arrivedAt ? -1 : 0;
    });
  }
  function matchedList() {
    return records.filter(function (r) { return r.status === 'matched' || r.status === 'born'; })
      .sort(function (a, b) {
        if (a.status !== b.status) return a.status === 'matched' ? -1 : 1;
        return (a.matchedAt || '') < (b.matchedAt || '') ? 1 : -1;
      });
  }
  function birthList() {
    return byStatus('matched').filter(function (r) { return !!r.matchedAt; })
      .sort(function (a, b) {
        var da = dueDate(a), db = dueDate(b);
        return da < db ? -1 : da > db ? 1 : 0;
      });
  }
  function soonCount() {
    return birthList().filter(function (r) { return daysUntil(dueDate(r)) <= SOON_DAYS; }).length;
  }

  function emptyState(title, text) {
    return '<div class="empty">' +
             '<div class="empty-mark">' +
               '<svg viewBox="0 0 64 64" width="30" height="30">' +
                 '<circle cx="20" cy="18" r="7"/><circle cx="34" cy="13" r="7.5"/>' +
                 '<circle cx="48" cy="19" r="6.5"/><circle cx="54" cy="33" r="5.5"/>' +
                 '<path d="M34 26c9 0 16 7.5 16 15.5C50 50 43 54 34 54s-16-4-16-12.5C18 33.5 25 26 34 26z"/>' +
               '</svg>' +
             '</div>' +
             '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' +
           '</div>';
  }

  function avatarStyle(status) {
    if (status === 'matched') return 'background:var(--match-soft);color:var(--match)';
    if (status === 'born')    return 'background:var(--surface-2);color:var(--muted)';
    return 'background:var(--wait-soft);color:var(--wait)';
  }

  function rowHTML(rec, right) {
    return '<button class="rec" data-id="' + rec.id + '">' +
             '<span class="rec-avatar" style="' + avatarStyle(rec.status) + '">' + esc(initials(rec.customerName)) + '</span>' +
             '<span class="rec-main">' +
               '<span class="rec-name">' + esc(rec.customerName) + '</span>' +
               '<span class="rec-sub">' + esc(rec.breed) + ' · ' + esc(rec.color) + '</span>' +
             '</span>' +
             '<span class="rec-right">' + right + '</span>' +
           '</button>';
  }

  function renderWaiting() {
    var list = waitingList();
    $('#list-waiting').innerHTML = list.length
      ? list.map(function (r) {
          return rowHTML(r,
            '<span class="pill pill-wait">Bekliyor</span>' +
            '<span class="rec-date">' + fmtShort(r.arrivedAt) + '</span>');
        }).join('')
      : emptyState('Bekleyen kedi yok', 'Yeni sekmesinden kayıt eklediğinizde burada listelenir.');
  }

  function renderMatched() {
    var list = matchedList();
    $('#list-matched').innerHTML = list.length
      ? list.map(function (r) {
          var pill = r.status === 'born'
            ? '<span class="pill pill-born">Doğum yaptı</span>'
            : '<span class="pill pill-match">Eşleşti</span>';
          return rowHTML(r, pill + '<span class="rec-date">' + fmtShort(r.matchedAt) + '</span>');
        }).join('')
      : emptyState('Eşleşen kedi yok', 'Bekleyen bir kaydı açıp “Eşleşti” dediğinizde buraya taşınır.');
  }

  function renderBirth() {
    var list = birthList();
    if (!list.length) {
      $('#list-birth').innerHTML = emptyState('Bekleyen doğum yok', 'Eşleşen kayıtların tahmini doğum tarihleri burada sıralanır.');
      return;
    }
    $('#list-birth').innerHTML = list.map(function (r) {
      var due = dueDate(r);
      var d = daysUntil(due);
      var label, cls;
      if (d < 0)                { label = Math.abs(d) + ' gün geçti'; cls = 'pill-soon'; }
      else if (d === 0)         { label = 'Bugün!';                   cls = 'pill-soon'; }
      else if (d <= SOON_DAYS)  { label = d + ' gün kaldı';           cls = 'pill-soon'; }
      else                      { label = d + ' gün kaldı';           cls = 'pill-match'; }
      return rowHTML(r,
        '<span class="pill ' + cls + '">' + esc(label) + '</span>' +
        '<span class="rec-date">' + fmtShort(due) + '</span>');
    }).join('');
  }

  function renderBadges() {
    var counts = { waiting: waitingList().length, matched: byStatus('matched').length, birth: soonCount() };
    $$('#tabbar .badge').forEach(function (b) {
      var n = counts[b.getAttribute('data-badge')] || 0;
      b.textContent = n > 99 ? '99+' : n;
      b.classList.toggle('on', n > 0);
    });
  }

  function renderAll() {
    renderWaiting();
    renderMatched();
    renderBirth();
    renderBadges();
  }

  /* ─────────── Alt paneller ─────────── */
  function openSheet(id) { $('#' + id).hidden = false; document.body.style.overflow = 'hidden'; }
  function closeSheet(id) { $('#' + id).hidden = true; document.body.style.overflow = ''; }

  $$('.sheet-wrap').forEach(function (w) {
    w.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close')) closeSheet(w.id);
    });
  });

  function kvRow(k, v) {
    return '<div class="kv-row"><span class="kv-k">' + esc(k) + '</span><span class="kv-v">' + v + '</span></div>';
  }

  function openDetail(id) {
    var rec = records.filter(function (r) { return r.id === id; })[0];
    if (!rec) return;

    var creator = USERS.filter(function (u) { return u.id === rec.createdBy; })[0];
    var due = dueDate(rec);
    var html = '';

    html += '<div class="detail-head">' +
              '<span class="rec-avatar" style="' + avatarStyle(rec.status) + '">' + esc(initials(rec.customerName)) + '</span>' +
              '<span>' +
                '<h2 class="sheet-title">' + esc(rec.customerName) + '</h2>' +
                '<p class="sheet-sub">' + esc(rec.breed) + ' · ' + esc(rec.color) + '</p>' +
              '</span>' +
            '</div>';

    if (rec.status === 'matched' && due) {
      var d = daysUntil(due);
      var big = d < 0 ? Math.abs(d) + ' gün geçti' : d === 0 ? 'Bugün!' : d + ' gün';
      html += '<div class="countdown">' +
                '<div class="big">' + esc(big) + '</div>' +
                '<div class="small">Tahmini doğum: ' + esc(fmtLong(due)) + '</div>' +
              '</div>';
    }

    html += '<div class="kv">';
    html += kvRow('Telefon', '<a href="' + esc(telHref(rec.phone)) + '">' + esc(rec.phone) + '</a>');
    html += kvRow('Kedi cinsi', esc(rec.breed));
    html += kvRow('Rengi', esc(rec.color));
    html += kvRow('Eşleştiği kedi', esc(rec.partner));
    html += kvRow('Geliş tarihi', esc(fmtLong(rec.arrivedAt)));
    if (rec.matchedAt) html += kvRow('Eşleşme tarihi', esc(fmtLong(rec.matchedAt)));
    if (due)           html += kvRow('Tahmini doğum', esc(fmtLong(due)));
    if (rec.bornAt)    html += kvRow('Doğum tarihi', esc(fmtLong(rec.bornAt)));
    if (rec.note)      html += kvRow('Not', esc(rec.note));
    if (creator)       html += kvRow('Kaydı ekleyen', esc(creator.name));
    html += '</div>';

    html += '<div class="sheet-actions">';
    if (rec.status === 'waiting') {
      html += '<button class="btn btn-match btn-block" data-act="match" data-id="' + rec.id + '">Eşleşti</button>';
    } else if (rec.status === 'matched') {
      html += '<button class="btn btn-primary btn-block" data-act="born" data-id="' + rec.id + '">Doğum Yaptı</button>';
      html += '<button class="btn btn-soft btn-block" data-act="unmatch" data-id="' + rec.id + '">Eşleşmeyi geri al</button>';
    }
    html += '<button class="btn btn-danger btn-block" data-act="delete" data-id="' + rec.id + '">Kaydı sil</button>';
    html += '</div>';

    $('#sheet-body').innerHTML = html;
    openSheet('sheet-wrap');
  }

  ['#list-waiting', '#list-matched', '#list-birth'].forEach(function (sel) {
    $(sel).addEventListener('click', function (e) {
      var row = e.target.closest('.rec');
      if (row) openDetail(row.getAttribute('data-id'));
    });
  });

  $('#sheet-body').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    var id  = btn.getAttribute('data-id');
    var rec = records.filter(function (r) { return r.id === id; })[0];
    if (!rec) return;

    if (act === 'match') {
      rec.status = 'matched';
      rec.matchedAt = todayISO();              // eşleşme tarihi otomatik
      saveRecords();
      closeSheet('sheet-wrap');
      toast('Eşleşti — tahmini doğum ' + fmtShort(dueDate(rec)));
      switchView('matched');

    } else if (act === 'born') {
      rec.status = 'born';
      rec.bornAt = todayISO();
      saveRecords();
      closeSheet('sheet-wrap');
      toast('Doğum kaydedildi');
      renderAll();

    } else if (act === 'unmatch') {
      rec.status = 'waiting';
      rec.matchedAt = null;
      rec.bornAt = null;
      saveRecords();
      closeSheet('sheet-wrap');
      toast('Bekleyenlere geri alındı');
      switchView('waiting');

    } else if (act === 'delete') {
      if (!confirm(rec.customerName + ' kaydı kalıcı olarak silinsin mi?')) return;
      records = records.filter(function (r) { return r.id !== id; });
      saveRecords();
      closeSheet('sheet-wrap');
      toast('Kayıt silindi');
      renderAll();
    }
  });

  /* ─────────── Menü ─────────── */
  $('#menu-btn').addEventListener('click', function () { openSheet('menu-wrap'); });

  $('#mi-export').addEventListener('click', function () {
    var payload = { app: 'AlfaPet', version: 1, exportedAt: new Date().toISOString(), records: records };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'alfapet-yedek-' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    closeSheet('menu-wrap');
    toast(records.length + ' kayıt dışa aktarıldı');
  });

  $('#mi-import').addEventListener('click', function () { $('#import-file').click(); });

  $('#import-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(reader.result); }
      catch (err) { toast('Dosya okunamadı'); return; }

      var incoming = Array.isArray(data) ? data : (data && data.records);
      if (!Array.isArray(incoming)) { toast('Geçersiz yedek dosyası'); return; }
      if (!confirm(incoming.length + ' kayıt içe aktarılacak. Aynı kayıtlar güncellenir. Devam edilsin mi?')) return;

      var byId = {};
      records.forEach(function (r) { byId[r.id] = r; });
      incoming.forEach(function (r) { if (r && r.id) byId[r.id] = r; });
      records = Object.keys(byId).map(function (k) { return byId[k]; });
      saveRecords();
      closeSheet('menu-wrap');
      renderAll();
      toast('İçe aktarıldı — toplam ' + records.length + ' kayıt');
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  $('#mi-passwd').addEventListener('click', function () {
    closeSheet('menu-wrap');
    $('#sheet-body').innerHTML =
      '<h2 class="sheet-title">Şifre değiştir</h2>' +
      '<p class="sheet-sub">' + esc(currentUser.name) + ' hesabı için</p>' +
      '<form id="pw-form" class="sheet-actions" autocomplete="off">' +
        '<input class="input" type="password" id="pw-old" placeholder="Mevcut şifre" required>' +
        '<input class="input" type="password" id="pw-new" placeholder="Yeni şifre" required>' +
        '<input class="input" type="password" id="pw-new2" placeholder="Yeni şifre tekrar" required>' +
        '<p class="form-error" id="pw-err" hidden></p>' +
        '<button class="btn btn-primary btn-block" type="submit">Kaydet</button>' +
      '</form>';
    openSheet('sheet-wrap');

    $('#pw-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = $('#pw-err');
      var oldV = $('#pw-old').value, n1 = $('#pw-new').value, n2 = $('#pw-new2').value;
      if (n1.length < 3) { err.textContent = 'Yeni şifre en az 3 karakter olmalı.'; err.hidden = false; return; }
      if (n1 !== n2)     { err.textContent = 'Yeni şifreler eşleşmiyor.'; err.hidden = false; return; }
      hash(oldV).then(function (h) {
        var store = userStore();
        if (h !== store[currentUser.id]) { err.textContent = 'Mevcut şifre hatalı.'; err.hidden = false; return; }
        return hash(n1).then(function (nh) {
          store[currentUser.id] = nh;
          write(K_USERS, store);
          closeSheet('sheet-wrap');
          toast('Şifre güncellendi');
        });
      });
    });
  });

  $('#mi-logout').addEventListener('click', function () {
    if (!confirm('Çıkış yapılsın mı? Tekrar girerken şifre sorulacak.')) return;
    localStorage.removeItem(K_SESSION);
    closeSheet('menu-wrap');
    $('#app').hidden = true;
    $('#login').hidden = false;
    showUserStep();
  });

  /* ─────────── Başlangıç ─────────── */
  (function boot() {
    var session = read(K_SESSION, null);
    var known = session && USERS.some(function (u) { return u.id === session; });
    if (known && userStore()[session]) {
      enterApp(session);                 // şifre bir kez girildi — tekrar sorulmaz
    } else {
      localStorage.removeItem(K_SESSION);
      $('#login').hidden = false;
      showUserStep();
    }
  })();

  // Gün değişince "kalan gün" sayıları tazelensin
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !$('#app').hidden) renderAll();
  });

  /* ─────────── Çevrimdışı kullanım ─────────── */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* sessizce geç */ });
    });
  }
})();
