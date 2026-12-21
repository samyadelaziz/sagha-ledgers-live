/* دفاتر الصاغة — local users, permissions, password hashing and the login / first-run gate */
(function (S) {
  'use strict';

  S.SESSION_KEY = 'sagha_ledgers_session_v1';

  S.PERM_KEYS = ['editRows', 'manageColumns', 'export', 'backup', 'clear', 'manageUsers'];

  S.PERM_META = [
    { key: 'editRows', label: 'تعديل القيود', desc: 'إضافة وتعديل ونسخ وحذف الصفوف داخل الدفاتر', icon: 'i-edit' },
    { key: 'manageColumns', label: 'إدارة الأعمدة', desc: 'إضافة وتعديل وترتيب وحذف الأعمدة', icon: 'i-columns' },
    { key: 'export', label: 'التصدير والطباعة', desc: 'تصدير Excel وPDF وCSV وطباعة الدفاتر', icon: 'i-download' },
    { key: 'backup', label: 'النسخ الاحتياطي والاستيراد', desc: 'تنزيل نسخة JSON شاملة واستيراد نسخة', icon: 'i-layers' },
    { key: 'clear', label: 'تفريغ الدفاتر', desc: 'تفريغ القيود واستعادة النموذج التجريبي', icon: 'i-eraser' },
    { key: 'manageUsers', label: 'إدارة المستخدمين والصلاحيات', desc: 'إضافة المستخدمين وتعديل صلاحياتهم وإيقافهم', icon: 'i-shield' }
  ];

  S.ROLE_PRESETS = {
    admin: { editRows: true, manageColumns: true, export: true, backup: true, clear: true, manageUsers: true },
    editor: { editRows: true, manageColumns: true, export: true, backup: false, clear: false, manageUsers: false },
    viewer: { editRows: false, manageColumns: false, export: true, backup: false, clear: false, manageUsers: false }
  };

  S.ROLE_LABELS = { admin: 'مدير', editor: 'محرر', viewer: 'مشاهد', custom: 'مخصص' };

  S.emptyPerms = function () {
    const perms = {};
    S.PERM_KEYS.forEach(function (key) { perms[key] = false; });
    return perms;
  };

  S.presetPerms = function (role) {
    const preset = S.ROLE_PRESETS[role] || S.ROLE_PRESETS.viewer;
    const perms = {};
    S.PERM_KEYS.forEach(function (key) { perms[key] = !!preset[key]; });
    return perms;
  };

  S.normalizePerms = function (rawPerms, role) {
    if (rawPerms && typeof rawPerms === 'object') {
      const perms = S.emptyPerms();
      S.PERM_KEYS.forEach(function (key) { perms[key] = !!rawPerms[key]; });
      return perms;
    }
    return S.presetPerms(S.ROLE_PRESETS[role] ? role : 'viewer');
  };

  S.roleForPerms = function (perms) {
    const roles = ['admin', 'editor', 'viewer'];
    for (let i = 0; i < roles.length; i += 1) {
      const preset = S.ROLE_PRESETS[roles[i]];
      if (S.PERM_KEYS.every(function (key) { return !!perms[key] === !!preset[key]; })) return roles[i];
    }
    return 'custom';
  };

  S.roleLabelForPerms = function (perms) {
    const role = S.roleForPerms(perms);
    if (role === 'custom' && !S.PERM_KEYS.some(function (key) { return !!perms[key]; })) return 'عرض فقط';
    return S.ROLE_LABELS[role];
  };

  S.cleanUsername = function (value) {
    return String(value == null ? '' : value).trim().toLowerCase();
  };

  S.validUsername = function (value) {
    return /^[a-z0-9\u0621-\u064a._-]{2,24}$/.test(S.cleanUsername(value));
  };

  /* ---------- Password hashing (PBKDF2-SHA256 via WebCrypto, pure-JS fallback) ---------- */
  function toHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out;
  }

  function randomSalt() {
    const bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return toHex(bytes);
  }

  function subtleAvailable() {
    return !!(window.crypto && window.crypto.subtle && window.crypto.subtle.importKey && window.crypto.subtle.deriveBits && typeof window.TextEncoder === 'function');
  }

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  const SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256Fallback(text) {
    const bytes = new TextEncoder().encode(String(text));
    const len = bytes.length;
    const total = Math.ceil((len + 9) / 64) * 64;
    const msg = new Uint8Array(total);
    msg.set(bytes);
    msg[len] = 0x80;
    const view = new DataView(msg.buffer);
    view.setUint32(total - 8, Math.floor(len / 0x20000000), false);
    view.setUint32(total - 4, (len << 3) >>> 0, false);

    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Uint32Array(64);
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i += 1) {
        const x = w[i - 15];
        const y = w[i - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i += 1) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(function (x) { return x.toString(16).padStart(8, '0'); }).join('');
  }

  const PBKDF2_ITERATIONS = 120000;
  const FALLBACK_ITERATIONS = 20000;

  async function computeHash(password, salt, mode) {
    if (mode === 'fallback') {
      let h = salt + ':' + password;
      for (let i = 0; i < FALLBACK_ITERATIONS; i += 1) h = sha256Fallback(h + ':' + salt);
      return h;
    }
    const enc = new TextEncoder();
    const key = await window.crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      key,
      256
    );
    return toHex(new Uint8Array(bits));
  }

  S.hashPasswordForStore = async function (password) {
    const salt = randomSalt();
    const useFallback = !subtleAvailable();
    const hash = await computeHash(String(password), salt, useFallback ? 'fallback' : 'pbkdf2');
    return { salt: salt, hash: hash, algo: useFallback ? 'sha256-iter-20000' : 'pbkdf2-sha256-120000' };
  };

  S.verifyPassword = async function (password, user) {
    if (!user || !user.salt || !user.hash) return false;
    try {
      const fallback = String(user.algo || '').indexOf('sha256-iter') === 0;
      if (!fallback && !subtleAvailable()) return false;
      const hash = await computeHash(String(password), user.salt, fallback ? 'fallback' : 'pbkdf2');
      if (hash.length !== user.hash.length) return false;
      let diff = 0;
      for (let i = 0; i < hash.length; i += 1) diff |= hash.charCodeAt(i) ^ user.hash.charCodeAt(i);
      return diff === 0;
    } catch (err) {
      console.error('تعذّر التحقق من كلمة المرور', err);
      return false;
    }
  };

  /* ---------- Users & session ---------- */
  S.getUsers = function () {
    return (S.state && S.state.security && Array.isArray(S.state.security.users)) ? S.state.security.users : [];
  };

  S.getUserById = function (id) {
    return S.getUsers().find(function (u) { return u.id === id; }) || null;
  };

  S.hasUsers = function () {
    return S.getUsers().length > 0;
  };

  S.clearSession = function () {
    try { window.sessionStorage.removeItem(S.SESSION_KEY); } catch (err) { /* ignore */ }
    try { window.localStorage.removeItem(S.SESSION_KEY); } catch (err) { /* ignore */ }
  };

  S.writeSession = function (userId, remember) {
    S.clearSession();
    const value = JSON.stringify({ userId: userId, at: Date.now() });
    try {
      (remember ? window.localStorage : window.sessionStorage).setItem(S.SESSION_KEY, value);
    } catch (err) {
      try { window.sessionStorage.setItem(S.SESSION_KEY, value); } catch (e) { /* ignore */ }
    }
  };

  function readSessionUserId() {
    const stores = [window.sessionStorage, window.localStorage];
    for (let i = 0; i < stores.length; i += 1) {
      try {
        const raw = stores[i].getItem(S.SESSION_KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.userId === 'string') return parsed.userId;
      } catch (err) { /* ignore */ }
    }
    return null;
  }

  S.currentUser = function () {
    const id = readSessionUserId();
    if (!id) return null;
    const user = S.getUserById(id);
    return user && user.active ? user : null;
  };

  S.hasPerm = function (perm) {
    if (!S.hasUsers()) return true;
    const user = S.currentUser();
    return !!(user && user.perms && user.perms[perm]);
  };
  S.can = S.hasPerm;

  S.requirePerm = function (perm, message) {
    if (S.hasPerm(perm)) return true;
    const meta = S.PERM_META.find(function (m) { return m.key === perm; });
    S.toast(message || ('ليست لديك صلاحية «' + (meta ? meta.label : perm) + '». راجع مدير النظام.'), 'error', { duration: 4200 });
    return false;
  };

  S.userInitials = function (name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '؟';
    return (parts[0][0] + (parts[1] ? parts[1][0] : '')).slice(0, 2);
  };

  S.bindPasswordToggles = function (root) {
    S.$$('[data-pw-toggle]', root || document).forEach(function (btn) {
      btn.addEventListener('click', function () {
        const input = document.getElementById(btn.dataset.pwToggle);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        const label = show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
        btn.setAttribute('aria-label', label);
        btn.title = label;
        const use = btn.querySelector('use');
        if (use) use.setAttribute('href', show ? '#i-eye-off' : '#i-eye');
        input.focus({ preventScroll: true });
      });
    });
  };

  /* ---------- Login / first-run gate ---------- */
  const esc = S.escapeHTML;
  let hooks = { onEnter: null };

  function gateEl() { return document.getElementById('auth-screen'); }

  function brandHtml() {
    return '<div class="auth-brand">' +
      '<span class="auth-brand-mark" aria-hidden="true"><svg class="icon"><use href="#i-logo"/></svg></span>' +
      '<div class="auth-brand-copy"><strong>دفاتر الصاغة</strong><span>إدارة الإنتاج والمبيعات</span></div>' +
    '</div>';
  }

  function passwordField(id, label, placeholder, autocomplete) {
    return '<div class="form-field" data-field="' + (id === 'auth-confirm' ? 'confirm' : 'password') + '">' +
      '<label class="form-label" for="' + id + '">' + label + ' <span class="req">*</span></label>' +
      '<div class="password-wrap">' +
        '<input class="form-input auth-ltr" id="' + id + '" name="' + id + '" type="password" maxlength="100" placeholder="' + placeholder + '" autocomplete="' + autocomplete + '" required>' +
        '<button type="button" class="pw-toggle" data-pw-toggle="' + id + '" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور"><svg class="icon"><use href="#i-eye"/></svg></button>' +
      '</div>' +
      '<p class="form-error" data-error></p>' +
    '</div>';
  }

  function showGate(mode, notice) {
    const gate = gateEl();
    if (!gate) return;
    const setup = mode === 'setup';
    const intro = setup
      ? 'هذا أول استخدام على هذا المتصفح. أنشئ حساب المدير للبدء، ثم يمكنك إضافة بقية المستخدمين وتحديد صلاحياتهم من داخل التطبيق.'
      : 'أدخل اسم المستخدم وكلمة المرور للوصول إلى دفاترك.';
    const noticeHtml = notice
      ? '<div class="auth-notice" role="status"><svg class="icon"><use href="#i-info"/></svg><span>' + esc(notice) + '</span></div>'
      : '';

    const fields = setup
      ? '<div class="form-field" data-field="name">' +
          '<label class="form-label" for="auth-name">الاسم الكامل <span class="req">*</span></label>' +
          '<input class="form-input" id="auth-name" name="name" type="text" maxlength="40" placeholder="مثال: سامي عبد العزيز" autocomplete="name" required>' +
          '<p class="form-error" data-error></p>' +
        '</div>' +
        '<div class="form-field" data-field="username">' +
          '<label class="form-label" for="auth-username">اسم المستخدم <span class="req">*</span></label>' +
          '<input class="form-input auth-ltr" id="auth-username" name="username" type="text" maxlength="24" placeholder="example" autocomplete="username" autocapitalize="none" spellcheck="false" required>' +
          '<p class="form-error" data-error></p>' +
        '</div>' +
        passwordField('auth-password', 'كلمة المرور', '4 أحرف على الأقل', 'new-password') +
        passwordField('auth-confirm', 'تأكيد كلمة المرور', 'أعد كتابة كلمة المرور', 'new-password') +
        '<div class="form-error-banner" id="auth-error" role="alert"></div>' +
        '<button type="submit" class="btn btn-primary auth-submit" id="auth-submit">' +
          '<svg class="icon"><use href="#i-user-plus"/></svg><span>إنشاء الحساب والدخول</span>' +
        '</button>'
      : '<div class="form-field" data-field="username">' +
          '<label class="form-label" for="auth-username">اسم المستخدم</label>' +
          '<input class="form-input auth-ltr" id="auth-username" name="username" type="text" maxlength="24" placeholder="اسم المستخدم" autocomplete="username" autocapitalize="none" spellcheck="false" required>' +
          '<p class="form-error" data-error></p>' +
        '</div>' +
        passwordField('auth-password', 'كلمة المرور', 'كلمة المرور', 'current-password') +
        '<label class="auth-remember"><input type="checkbox" id="auth-remember" checked><span>تذكّرني على هذا الجهاز</span></label>' +
        '<div class="form-error-banner" id="auth-error" role="alert"></div>' +
        '<button type="submit" class="btn btn-primary auth-submit" id="auth-submit">' +
          '<svg class="icon"><use href="#i-login"/></svg><span>تسجيل الدخول</span>' +
        '</button>';

    gate.innerHTML =
      '<div class="auth-bg" aria-hidden="true"></div>' +
      '<div class="auth-wrap">' +
        brandHtml() +
        '<div class="auth-card">' +
          '<div class="auth-card-head">' +
            '<span class="auth-eyebrow">' + (setup ? 'البدء لأول مرة' : 'تسجيل الدخول') + '</span>' +
            '<h1>' + (setup ? 'أنشئ حساب المدير' : 'أهلاً بعودتك') + '</h1>' +
            '<p>' + intro + '</p>' +
          '</div>' +
          noticeHtml +
          '<form class="auth-form" id="auth-form" novalidate>' + fields + '</form>' +
          '<div class="auth-card-foot">' +
            '<svg class="icon"><use href="#i-lock"/></svg>' +
            '<span>حسابات محلية على هذا المتصفح تنظّم الوصول داخل التطبيق، والبيانات محفوظة على جهازك.</span>' +
          '</div>' +
        '</div>' +
        '<p class="auth-foot">دفاتر الصاغة <span>•</span> الإصدار 1.0</p>' +
      '</div>';

    S.bindPasswordToggles(gate);
    const form = gate.querySelector('#auth-form');
    if (setup) bindSetupForm(form, gate); else bindLoginForm(form, gate);

    const first = gate.querySelector('input:not([type="checkbox"])');
    if (first) requestAnimationFrame(function () { first.focus({ preventScroll: true }); });
  }

  function setFieldError(form, fieldName, message) {
    const field = form.querySelector('[data-field="' + fieldName + '"]');
    if (!field) return;
    field.classList.toggle('has-error', !!message);
    const error = field.querySelector('.form-error');
    if (error) error.textContent = message || '';
  }

  function setBanner(gate, message) {
    const el = gate.querySelector('#auth-error');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('is-visible', !!message);
  }

  function clearFieldErrors(form) {
    form.querySelectorAll('.form-field.has-error').forEach(function (f) { f.classList.remove('has-error'); });
    form.querySelectorAll('.form-error').forEach(function (e) { e.textContent = ''; });
  }

  function setBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      button.dataset.label = button.querySelector('span').textContent;
      button.disabled = true;
      button.classList.add('is-busy');
      button.querySelector('span').textContent = busyText;
    } else {
      button.disabled = false;
      button.classList.remove('is-busy');
      if (button.dataset.label) button.querySelector('span').textContent = button.dataset.label;
    }
  }

  function bindSetupForm(form, gate) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const submit = gate.querySelector('#auth-submit');
      if (submit.disabled) return;
      clearFieldErrors(form);
      setBanner(gate, '');
      const nameInput = form.querySelector('#auth-name');
      const usernameInput = form.querySelector('#auth-username');
      const passwordInput = form.querySelector('#auth-password');
      const confirmInput = form.querySelector('#auth-confirm');

      const name = S.cleanInline(nameInput.value, 40);
      const username = S.cleanUsername(usernameInput.value);
      const password = passwordInput.value;
      const confirm = confirmInput.value;
      let firstBad = null;
      const fail = function (fieldName, message, input) {
        setFieldError(form, fieldName, message);
        if (!firstBad) firstBad = input || form.querySelector('[data-field="' + fieldName + '"] input');
      };

      if (name.length < 2) fail('name', 'اكتب الاسم الكامل (حرفان على الأقل).', nameInput);
      if (!username) fail('username', 'اكتب اسم المستخدم.', usernameInput);
      else if (!S.validUsername(username)) fail('username', 'اسم المستخدم: من 2 إلى 24 حرفًا (عربي أو إنجليزي أو أرقام و . _ - فقط).', usernameInput);
      else if (S.getUsers().some(function (u) { return u.username === username; })) fail('username', 'اسم المستخدم مستخدم بالفعل. اختر اسمًا آخر.', usernameInput);
      if (password.length < 4) fail('password', 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.', passwordInput);
      if (confirm !== password) fail('confirm', 'كلمتا المرور غير متطابقتين.', confirmInput);

      if (firstBad) { firstBad.focus({ preventScroll: true }); return; }

      setBusy(submit, true, 'جارٍ إنشاء الحساب...');
      try {
        const cred = await S.hashPasswordForStore(password);
        if (S.getUsers().some(function (u) { return u.username === username; })) {
          fail('username', 'اسم المستخدم مستخدم بالفعل. اختر اسمًا آخر.', usernameInput);
          setBusy(submit, false);
          usernameInput.focus({ preventScroll: true });
          return;
        }
        const now = Date.now();
        const user = {
          id: S.uid('usr'), name: name, username: username,
          perms: S.presetPerms('admin'), active: true,
          salt: cred.salt, hash: cred.hash, algo: cred.algo,
          createdAt: now, lastLoginAt: now
        };
        if (!S.state.security) S.state.security = { users: [] };
        S.state.security.users.push(user);
        S.saveState();
        S.writeSession(user.id, true);
        unlockGate();
        if (hooks.onEnter) hooks.onEnter();
        S.toast('تم إنشاء حساب المدير. أهلًا بك، ' + name + '!', 'success');
      } catch (err) {
        console.error('تعذّر إنشاء الحساب', err);
        setBanner(gate, 'تعذّر إنشاء الحساب على هذا المتصفح. حاول مرة أخرى.');
        setBusy(submit, false);
      }
    });
  }

  function bindLoginForm(form, gate) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const submit = gate.querySelector('#auth-submit');
      if (submit.disabled) return;
      clearFieldErrors(form);
      setBanner(gate, '');
      const usernameInput = form.querySelector('#auth-username');
      const passwordInput = form.querySelector('#auth-password');
      const rememberInput = form.querySelector('#auth-remember');
      const username = S.cleanUsername(usernameInput.value);
      const password = passwordInput.value;

      if (!username) { setFieldError(form, 'username', 'اكتب اسم المستخدم.'); usernameInput.focus({ preventScroll: true }); return; }
      if (!password) { setFieldError(form, 'password', 'اكتب كلمة المرور.'); passwordInput.focus({ preventScroll: true }); return; }

      setBusy(submit, true, 'جارٍ التحقق...');
      try {
        const user = S.getUsers().find(function (u) { return u.username === username; });
        const ok = user ? await S.verifyPassword(password, user) : false;
        if (!ok) {
          setBusy(submit, false);
          setBanner(gate, 'اسم المستخدم أو كلمة المرور غير صحيحة.');
          passwordInput.value = '';
          passwordInput.focus({ preventScroll: true });
          return;
        }
        if (!user.active) {
          setBusy(submit, false);
          setBanner(gate, 'هذا الحساب موقوف حاليًا. تواصل مع مدير النظام.');
          return;
        }
        user.lastLoginAt = Date.now();
        S.saveState({ silent: true });
        S.writeSession(user.id, !!(rememberInput && rememberInput.checked));
        unlockGate();
        if (hooks.onEnter) hooks.onEnter();
        S.toast('مرحبًا بعودتك، ' + user.name, 'success');
      } catch (err) {
        console.error('تعذّر تسجيل الدخول', err);
        setBanner(gate, 'تعذّر إكمال تسجيل الدخول. حاول مرة أخرى.');
        setBusy(submit, false);
      }
    });
  }

  function lockGate() {
    document.body.classList.add('auth-locked');
  }

  function unlockGate() {
    document.body.classList.remove('auth-locked');
    const gate = gateEl();
    if (gate) gate.innerHTML = '';
  }

  S.authInit = function (opts) {
    hooks.onEnter = opts && typeof opts.onEnter === 'function' ? opts.onEnter : null;
    if (!S.hasUsers()) {
      lockGate();
      showGate('setup');
      return;
    }
    if (S.currentUser()) {
      unlockGate();
      if (hooks.onEnter) hooks.onEnter();
      return;
    }
    lockGate();
    showGate('login');
  };

  /* Re-checks the session after external changes such as importing a backup. */
  S.authRecheck = function (notice) {
    S.closePopover(false);
    S.closeModal();
    if (!S.hasUsers()) {
      lockGate();
      showGate('setup', notice || '');
      return false;
    }
    if (!S.currentUser()) {
      lockGate();
      showGate('login', notice || '');
      return false;
    }
    unlockGate();
    if (hooks.onEnter) hooks.onEnter();
    return true;
  };

  S.logout = function () {
    S.clearSession();
    S.closePopover(false);
    S.closeModal();
    lockGate();
    showGate('login');
  };
})(window.Sagha = window.Sagha || {});
