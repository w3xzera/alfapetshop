/* ═══════════════════════════════════════════════
   AlfaPet — veri katmanı (Supabase REST + Auth)

   Kütüphane kullanılmaz; her şey fetch ile yapılır.
   Çevrimdışıyken: liste önbellekten okunur, yazmalar kuyruğa alınır
   ve bağlantı gelince sırayla gönderilir.
   ═══════════════════════════════════════════════ */
window.Data = (function () {
  'use strict';

  var CFG = window.ALFAPET_CONFIG || {};
  var K_SESSION = 'alfapet_session_v2';   // { access_token, refresh_token, expires_at, email, userKey }
  var K_CACHE   = 'alfapet_cache_v2';     // sunucudan çekilen kayıtların yerel kopyası
  var K_QUEUE   = 'alfapet_queue_v2';     // gönderilmeyi bekleyen yazmalar

  /* ─────────── yerel depolama ─────────── */
  function read(k, fb) {
    try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; }
    catch (e) { return fb; }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { return false; }
  }

  var session = read(K_SESSION, null);
  var cache   = read(K_CACHE, []);
  var queue   = read(K_QUEUE, []);
  var listeners = [];

  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }

  /* ─────────── alan eşlemesi ─────────── */
  function fromRow(r) {
    return {
      id: r.id,
      customerName: r.customer_name,
      phone: r.phone,
      breed: r.breed,
      color: r.color,
      partner: r.partner,
      note: r.note || '',
      status: r.status,
      arrivedAt: r.arrived_at,
      matchedAt: r.matched_at,
      bornAt: r.born_at,
      createdBy: r.created_by || ''
    };
  }
  function toRow(r) {
    var out = {};
    if ('id' in r)           out.id = r.id;
    if ('customerName' in r) out.customer_name = r.customerName;
    if ('phone' in r)        out.phone = r.phone;
    if ('breed' in r)        out.breed = r.breed;
    if ('color' in r)        out.color = r.color;
    if ('partner' in r)      out.partner = r.partner;
    if ('note' in r)         out.note = r.note;
    if ('status' in r)       out.status = r.status;
    if ('arrivedAt' in r)    out.arrived_at = r.arrivedAt;
    if ('matchedAt' in r)    out.matched_at = r.matchedAt;
    if ('bornAt' in r)       out.born_at = r.bornAt;
    if ('createdBy' in r)    out.created_by = r.createdBy;
    return out;
  }

  /* ─────────── HTTP ─────────── */
  function configured() {
    return !!(CFG.url && CFG.anonKey &&
              CFG.url.indexOf('BURAYA') === -1 && CFG.anonKey.indexOf('BURAYA') === -1);
  }

  function req(pathname, opts) {
    opts = opts || {};
    var headers = {
      'apikey': CFG.anonKey,
      'Content-Type': 'application/json'
    };
    if (opts.auth !== false && session && session.access_token) {
      headers['Authorization'] = 'Bearer ' + session.access_token;
    } else {
      headers['Authorization'] = 'Bearer ' + CFG.anonKey;
    }
    if (opts.headers) for (var h in opts.headers) headers[h] = opts.headers[h];

    return fetch(CFG.url.replace(/\/+$/, '') + pathname, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        if (txt) { try { data = JSON.parse(txt); } catch (e) { data = txt; } }
        if (!res.ok) {
          var msg = (data && (data.error_description || data.msg || data.message || data.error)) ||
                    ('HTTP ' + res.status);
          var err = new Error(msg);
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  /* ─────────── oturum ─────────── */
  function saveSession(tok, email, userKey) {
    session = {
      access_token: tok.access_token,
      refresh_token: tok.refresh_token,
      expires_at: Date.now() + ((tok.expires_in || 3600) - 60) * 1000,
      email: email || (tok.user && tok.user.email) || (session && session.email),
      userKey: userKey || (session && session.userKey)
    };
    write(K_SESSION, session);
  }

  function ensureToken() {
    if (!session) return Promise.reject(new Error('Oturum yok'));
    if (Date.now() < session.expires_at) return Promise.resolve();
    return req('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', auth: false,
      body: { refresh_token: session.refresh_token }
    }).then(function (tok) { saveSession(tok); });
  }

  function signUp(email, password, userKey) {
    return req('/auth/v1/signup', { method: 'POST', auth: false, body: { email: email, password: password } })
      .then(function (r) {
        if (!r.access_token) {
          throw new Error('Hesap açıldı ama giriş yapılamadı. Supabase → Authentication → Sign In / Providers → "Confirm email" kapalı olmalı.');
        }
        saveSession(r, email, userKey);
        return req('/rest/v1/registered_users', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=ignore-duplicates' },
          body: { user_key: userKey, email: email }
        }).catch(function () { /* liste yazılamazsa giriş yine de geçerli */ });
      });
  }

  function signIn(email, password, userKey) {
    return req('/auth/v1/token?grant_type=password', {
      method: 'POST', auth: false, body: { email: email, password: password }
    }).then(function (tok) { saveSession(tok, email, userKey); });
  }

  function signOut() {
    var s = session;
    session = null;
    localStorage.removeItem(K_SESSION);
    cache = []; queue = [];
    localStorage.removeItem(K_CACHE);
    localStorage.removeItem(K_QUEUE);
    if (s) {
      fetch(CFG.url.replace(/\/+$/, '') + '/auth/v1/logout', {
        method: 'POST',
        headers: { 'apikey': CFG.anonKey, 'Authorization': 'Bearer ' + s.access_token }
      }).catch(function () {});
    }
  }

  function changePassword(newPass) {
    return ensureToken().then(function () {
      return req('/auth/v1/user', { method: 'PUT', body: { password: newPass } });
    });
  }

  /* hangi kullanıcılar şifresini belirlemiş — cihazdan bağımsız */
  function registeredKeys() {
    return req('/rest/v1/registered_users?select=user_key', { auth: false })
      .then(function (rows) { return (rows || []).map(function (r) { return r.user_key; }); });
  }

  /* ─────────── kayıtlar ─────────── */
  function all() { return cache.slice(); }

  function refresh() {
    return ensureToken()
      .then(function () { return req('/rest/v1/records?select=*&order=arrived_at.desc'); })
      .then(function (rows) {
        cache = (rows || []).map(fromRow);
        write(K_CACHE, cache);
        emit();
        return cache;
      });
  }

  function enqueue(op) {
    queue.push(op);
    write(K_QUEUE, queue);
  }

  function localApply(op) {
    if (op.type === 'create') {
      cache.push(op.rec);
    } else if (op.type === 'update') {
      cache = cache.map(function (r) { return r.id === op.id ? Object.assign({}, r, op.changes) : r; });
    } else if (op.type === 'delete') {
      cache = cache.filter(function (r) { return r.id !== op.id; });
    }
    write(K_CACHE, cache);
    emit();
  }

  function add(rec)            { var op = { type: 'create', rec: rec };                localApply(op); enqueue(op); return flush(); }
  function patch(id, changes)  { var op = { type: 'update', id: id, changes: changes }; localApply(op); enqueue(op); return flush(); }
  function remove(id)          { var op = { type: 'delete', id: id };                   localApply(op); enqueue(op); return flush(); }

  var flushing = false;
  function flush() {
    if (flushing || !queue.length || !session) return Promise.resolve();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();
    flushing = true;

    return ensureToken().then(function () {
      function step() {
        if (!queue.length) return Promise.resolve();
        var op = queue[0];
        var p;
        if (op.type === 'create') {
          p = req('/rest/v1/records', {
            method: 'POST',
            headers: { 'Prefer': 'resolution=merge-duplicates' },
            body: toRow(op.rec)
          });
        } else if (op.type === 'update') {
          p = req('/rest/v1/records?id=eq.' + encodeURIComponent(op.id), {
            method: 'PATCH', body: toRow(op.changes)
          });
        } else {
          p = req('/rest/v1/records?id=eq.' + encodeURIComponent(op.id), { method: 'DELETE' });
        }
        return p.then(function () {
          queue.shift();
          write(K_QUEUE, queue);
          return step();
        });
      }
      return step();
    }).then(function () {
      flushing = false;
      emit();
    }).catch(function (err) {
      flushing = false;
      emit();
      throw err;
    });
  }

  function pendingCount() { return queue.length; }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', function () {
      flush().then(refresh).catch(function () {});
    });
  }

  return {
    configured: configured,
    hasSession: function () { return !!session; },
    session: function () { return session; },
    registeredKeys: registeredKeys,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    changePassword: changePassword,
    all: all,
    refresh: refresh,
    add: add,
    patch: patch,
    remove: remove,
    flush: flush,
    pendingCount: pendingCount,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
