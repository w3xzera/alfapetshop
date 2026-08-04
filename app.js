/* ═══════════════════════════════════════════════
   AlfaPet — kedi eşleştirme kayıt uygulaması
   Kayıtlar ortak veritabanında (Supabase) tutulur;
   çevrimdışıyken önbellekten okunur, yazmalar kuyruğa alınır.
   ═══════════════════════════════════════════════ */
(function () {
  'use strict';

  var GESTATION_DAYS = 65;          // eşleşme + 65 gün = tahmini doğum
  var SOON_DAYS      = 10;          // "doğumu yakın" uyarı eşiği

  var USERS = [
    { id: 'mert',  name: 'Mert',  email: 'mert@alfapet.app'  },
    { id: 'firat', name: 'Fırat', email: 'firat@alfapet.app' },
    { id: 'ata',   name: 'Ata',   email: 'ata@alfapet.app'   }
  ];

  var $  = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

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
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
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
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function friendlyError(err) {
    var m = (err && err.message) || '';
    if (/Invalid login credentials/i.test(m)) return 'Şifre hatalı.';
    if (/already registered|User already/i.test(m)) return 'Bu kullanıcı zaten kayıtlı — şifrenizi girin.';
    if (/Password should be at least/i.test(m)) return 'Şifre en az 6 karakter olmalı.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'İnternet bağlantısı yok.';
    return m || 'Bilinmeyen hata.';
  }

  /* ═══════════════════════════════════════════
     GİRİŞ
     ═══════════════════════════════════════════ */
  var selectedUser = null;
  var registered = null;          // sunucudan gelen kayıtlı kullanıcı anahtarları

  function renderUserGrid() {
    $('#user-grid').innerHTML = USERS.map(function (u) {
      var known = registered ? registered.indexOf(u.id) !== -1 : null;
      var state = known === null ? 'Bağlantı bekleniyor…'
                : known ? 'Şifreli giriş'
                : 'İlk giriş — şifre belirleyin';
      return '<button class="user-btn" data-user="' + u.id + '">' +
               '<span class="user-avatar">' + esc(u.name[0]) + '</span>' +
               '<span class="user-meta">' +
                 '<span class="user-name">' + esc(u.name) + '</span>' +
                 '<span class="user-state">' + esc(state) + '</span>' +
               '</span>' +
               '<span class="chev">›</span>' +
             '</button>';
    }).join('');
  }

  function loadRegistered() {
    return Data.registeredKeys().then(function (keys) {
      registered = keys;
      renderUserGrid();
    }).catch(function () {
      registered = registered || [];
      renderUserGrid();
    });
  }

  function showUserStep() {
    selectedUser = null;
    $('#step-pass').hidden = true;
    $('#step-user').hidden = false;
    $('#pass-input').value = '';
    $('#pass-input2').value = '';
    $('#pass-error').hidden = true;
    renderUserGrid();
    loadRegistered();
  }

  function isFirstLogin(userId) {
    return !registered || registered.indexOf(userId) === -1;
  }

  function showPassStep(userId) {
    selectedUser = USERS.filter(function (u) { return u.id === userId; })[0];
    if (!selectedUser) return;
    var isNew = isFirstLogin(userId);

    $('#step-user').hidden = true;
    $('#step-pass').hidden = false;
    $('#pass-title').textContent = selectedUser.name;
    $('#pass-hint').textContent = isNew
      ? 'İlk giriş. Belirlediğiniz şifre kalıcı olarak kaydedilir (en az 6 karakter).'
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
  function busy(on) {
    var b = $('#pass-submit');
    b.disabled = on;
    b.style.opacity = on ? '.6' : '';
    if (on) { b.dataset.label = b.textContent; b.textContent = 'Lütfen bekleyin…'; }
    else if (b.dataset.label) { b.textContent = b.dataset.label; }
  }

  $('#user-grid').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-user]');
    if (btn) showPassStep(btn.getAttribute('data-user'));
  });
  $('#back-to-users').addEventListener('click', showUserStep);

  $('#step-pass').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!selectedUser) return;

    var isNew = isFirstLogin(selectedUser.id);
    var pass  = $('#pass-input').value;
    var pass2 = $('#pass-input2').value;

    if (!pass) { passError('Şifre boş olamaz.'); return; }
    if (isNew) {
      if (pass.length < 6) { passError('Şifre en az 6 karakter olmalı.'); return; }
      if (pass !== pass2)  { passError('Şifreler eşleşmiyor.'); return; }
    }

    busy(true);
    var user = selectedUser;
    var op = isNew
      ? Data.signUp(user.email, pass, user.id)
      : Data.signIn(user.email, pass, user.id);

    op.then(function () {
      busy(false);
      enterApp(user.id);
      if (isNew) toast('Şifreniz kaydedildi');
    }).catch(function (err) {
      busy(false);
      passError(friendlyError(err));
    });
  });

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
    pull();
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
    if (!tab) return;
    switchView(tab.getAttribute('data-view'));
    pull();
  });

  /* ─────────── Sunucudan tazele ─────────── */
  var pulling = false;
  function pull() {
    if (pulling || !Data.hasSession()) return Promise.resolve();
    pulling = true;
    setSync('syncing');
    return Data.flush()
      .then(function () { return Data.refresh(); })
      .then(function () { pulling = false; setSync('ok'); })
      .catch(function (err) {
        pulling = false;
        setSync('offline');
        if (err && /Oturum yok|JWT|401/i.test(err.message || '')) return;
      });
  }

  function setSync(state) {
    var el = $('#sync');
    if (!el) return;
    var pend = Data.pendingCount();
    if (state === 'syncing') { el.textContent = 'eşitleniyor…'; el.className = 'sync'; }
    else if (state === 'offline') {
      el.textContent = pend ? 'çevrimdışı · ' + pend + ' bekliyor' : 'çevrimdışı';
      el.className = 'sync is-off';
    } else {
      el.textContent = pend ? pend + ' kayıt bekliyor' : '';
      el.className = pend ? 'sync is-off' : 'sync';
    }
  }

  /* ─────────── Yeni kayıt ─────────── */
  $('#record-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var rec = {
      id:           uuid(),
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
    this.reset();
    $('#today-label').textContent = fmtLong(todayISO());
    switchView('waiting');

    Data.add(rec)
      .then(function () { toast('Kayıt eklendi — herkes görebilir'); setSync('ok'); })
      .catch(function () { toast('Kayıt alındı — bağlantı gelince gönderilecek'); setSync('offline'); });
  });

  /* ─────────── Listeler ─────────── */
  function records() { return Data.all(); }
  function byStatus(s) { return records().filter(function (r) { return r.status === s; }); }

  function waitingList() {
    return byStatus('waiting').sort(function (a, b) {
      return a.arrivedAt < b.arrivedAt ? 1 : a.arrivedAt > b.arrivedAt ? -1 : 0;
    });
  }
  function matchedList() {
    return records().filter(function (r) { return r.status === 'matched' || r.status === 'born'; })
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
    return '<button class="rec" data-id="' + esc(rec.id) + '">' +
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
    setSync(navigator.onLine === false ? 'offline' : 'ok');
  }

  Data.onChange(function () { if (!$('#app').hidden) renderAll(); });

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
    var rec = records().filter(function (r) { return r.id === id; })[0];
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
      html += '<button class="btn btn-match btn-block" data-act="match" data-id="' + esc(rec.id) + '">Eşleşti</button>';
    } else if (rec.status === 'matched') {
      html += '<button class="btn btn-primary btn-block" data-act="born" data-id="' + esc(rec.id) + '">Doğum Yaptı</button>';
      html += '<button class="btn btn-soft btn-block" data-act="unmatch" data-id="' + esc(rec.id) + '">Eşleşmeyi geri al</button>';
    }
    html += '<button class="btn btn-danger btn-block" data-act="delete" data-id="' + esc(rec.id) + '">Kaydı sil</button>';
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

  function afterWrite(msg) {
    return function () { toast(msg); setSync('ok'); };
  }
  function writeFailed() {
    toast('Kaydedildi — bağlantı gelince gönderilecek');
    setSync('offline');
  }

  $('#sheet-body').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    var id  = btn.getAttribute('data-id');
    var rec = records().filter(function (r) { return r.id === id; })[0];
    if (!rec) return;

    if (act === 'match') {
      var matchedAt = todayISO();                    // eşleşme tarihi otomatik
      closeSheet('sheet-wrap');
      Data.patch(id, { status: 'matched', matchedAt: matchedAt })
        .then(afterWrite('Eşleşti — tahmini doğum ' + fmtShort(addDays(matchedAt, GESTATION_DAYS))))
        .catch(writeFailed);
      switchView('matched');

    } else if (act === 'born') {
      closeSheet('sheet-wrap');
      Data.patch(id, { status: 'born', bornAt: todayISO() })
        .then(afterWrite('Doğum kaydedildi')).catch(writeFailed);

    } else if (act === 'unmatch') {
      closeSheet('sheet-wrap');
      Data.patch(id, { status: 'waiting', matchedAt: null, bornAt: null })
        .then(afterWrite('Bekleyenlere geri alındı')).catch(writeFailed);
      switchView('waiting');

    } else if (act === 'delete') {
      if (!confirm(rec.customerName + ' kaydı kalıcı olarak silinsin mi? Bu kayıt herkesten silinir.')) return;
      closeSheet('sheet-wrap');
      Data.remove(id).then(afterWrite('Kayıt silindi')).catch(writeFailed);
    }
  });

  /* ─────────── Menü ─────────── */
  $('#menu-btn').addEventListener('click', function () { openSheet('menu-wrap'); });

  $('#mi-refresh').addEventListener('click', function () {
    closeSheet('menu-wrap');
    pull().then(function () { toast('Liste güncellendi'); });
  });

  $('#mi-export').addEventListener('click', function () {
    var recs = records();
    var payload = { app: 'AlfaPet', version: 2, exportedAt: new Date().toISOString(), records: recs };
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
    toast(recs.length + ' kayıt dışa aktarıldı');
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

      var have = {};
      records().forEach(function (r) { have[r.id] = true; });
      var fresh = incoming.filter(function (r) { return r && r.id && !have[r.id]; });

      if (!fresh.length) { toast('Yeni kayıt yok — hepsi zaten var'); return; }
      if (!confirm(fresh.length + ' yeni kayıt ortak listeye eklenecek. Devam edilsin mi?')) return;

      closeSheet('menu-wrap');
      var chain = Promise.resolve();
      fresh.forEach(function (r) {
        chain = chain.then(function () {
          return Data.add({
            id: /^[0-9a-f-]{36}$/i.test(r.id) ? r.id : uuid(),
            customerName: r.customerName || '', phone: r.phone || '',
            breed: r.breed || '', color: r.color || '', partner: r.partner || '',
            note: r.note || '', status: r.status || 'waiting',
            arrivedAt: r.arrivedAt || todayISO(),
            matchedAt: r.matchedAt || null, bornAt: r.bornAt || null,
            createdBy: r.createdBy || (currentUser ? currentUser.id : '')
          });
        });
      });
      chain.then(function () { toast(fresh.length + ' kayıt aktarıldı'); })
           .catch(function () { toast('Aktarım tamamlanamadı — bağlantıyı kontrol edin'); });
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
        '<input class="input" type="password" id="pw-new" placeholder="Yeni şifre (en az 6 karakter)" required>' +
        '<input class="input" type="password" id="pw-new2" placeholder="Yeni şifre tekrar" required>' +
        '<p class="form-error" id="pw-err" hidden></p>' +
        '<button class="btn btn-primary btn-block" type="submit">Kaydet</button>' +
      '</form>';
    openSheet('sheet-wrap');

    $('#pw-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = $('#pw-err');
      var n1 = $('#pw-new').value, n2 = $('#pw-new2').value;
      if (n1.length < 6) { err.textContent = 'Yeni şifre en az 6 karakter olmalı.'; err.hidden = false; return; }
      if (n1 !== n2)     { err.textContent = 'Yeni şifreler eşleşmiyor.'; err.hidden = false; return; }
      Data.changePassword(n1).then(function () {
        closeSheet('sheet-wrap');
        toast('Şifre güncellendi');
      }).catch(function (e2) {
        err.textContent = friendlyError(e2); err.hidden = false;
      });
    });
  });

  $('#mi-logout').addEventListener('click', function () {
    if (Data.pendingCount() &&
        !confirm('Gönderilmemiş ' + Data.pendingCount() + ' kayıt var. Çıkarsanız silinecek. Yine de çıkılsın mı?')) return;
    if (!confirm('Çıkış yapılsın mı? Tekrar girerken şifre sorulacak.')) return;
    Data.signOut();
    closeSheet('menu-wrap');
    $('#app').hidden = true;
    $('#login').hidden = false;
    showUserStep();
  });

  /* ─────────── Başlangıç ─────────── */
  (function boot() {
    if (!Data.configured()) {
      $('#login').hidden = false;
      $('#step-user').innerHTML =
        '<p class="login-hint">Veritabanı ayarlanmamış. <code>config.js</code> dosyasına ' +
        'Supabase <strong>Project URL</strong> ve <strong>anon key</strong> değerlerini yazın. ' +
        'Kurulum adımları için <code>README.md</code>.</p>';
      return;
    }

    if (Data.hasSession()) {
      var s = Data.session();
      var u = USERS.filter(function (x) { return x.id === s.userKey || x.email === s.email; })[0];
      enterApp(u ? u.id : USERS[0].id);      // şifre bir kez girildi — tekrar sorulmaz
    } else {
      $('#login').hidden = false;
      showUserStep();
    }
  })();

  // Uygulamaya dönünce listeyi ve kalan günleri tazele
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !$('#app').hidden) pull();
  });
  window.addEventListener('online',  function () { setSync('syncing'); pull(); });
  window.addEventListener('offline', function () { setSync('offline'); });

  /* ─────────── Çevrimdışı kullanım ─────────── */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* sessizce geç */ });
    });
  }
})();
