/* دفاتر الصاغة — account card, permissions UI and the users & permissions manager */
(function (S) {
  'use strict';
  const esc = S.escapeHTML;

  function formatLastLogin(ts) {
    if (!ts) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch (err) {
      return new Date(ts).toLocaleString();
    }
  }

  function setHidden(selector, hidden) {
    const el = S.$(selector);
    if (el) el.hidden = !!hidden;
  }

  /* ---------- Sidebar account card + permission toggles ---------- */
  S.initAccountUI = function () {
    const card = S.$('#user-card');
    if (card && !card.dataset.bound) {
      card.dataset.bound = '1';
      card.addEventListener('click', function () { openUserMenu(card); });
    }
    S.applyPermissions();
  };

  function openUserMenu(anchor) {
    const user = S.currentUser();
    if (!user) return;
    S.togglePopover(anchor, function () {
      const items = [{ header: user.name + ' • ' + S.roleLabelForPerms(user.perms) }];
      if (S.hasPerm('manageUsers')) {
        items.push({ icon: 'users', label: 'المستخدمون والصلاحيات', onClick: function () { S.openUsersModal(); } });
      }
      items.push({ icon: 'key', label: 'تغيير كلمة المرور', onClick: function () { S.openChangePasswordModal(); } });
      items.push({ separator: true });
      items.push({ icon: 'logout', label: 'تسجيل الخروج', danger: true, onClick: function () { S.logout(); } });
      return items;
    });
  }

  S.applyPermissions = function () {
    const user = S.currentUser();
    if (!user) return;
    const canEdit = S.hasPerm('editRows');
    const canCols = S.hasPerm('manageColumns');
    const canExport = S.hasPerm('export');
    const canBackup = S.hasPerm('backup');
    const canClear = S.hasPerm('clear');
    const canAnyToolbar = canCols || canExport || canBackup || canClear;

    const avatar = S.$('#user-avatar');
    if (avatar) avatar.textContent = S.userInitials(user.name);
    const nameEl = S.$('#user-name');
    if (nameEl) nameEl.textContent = user.name;
    const roleEl = S.$('#user-role');
    if (roleEl) {
      const permCount = S.PERM_KEYS.filter(function (k) { return user.perms[k]; }).length;
      const countLabel = permCount === 0 ? 'بدون صلاحيات' : permCount === 1 ? 'صلاحية واحدة' : permCount === 2 ? 'صلاحيتان' : permCount + ' صلاحيات';
      roleEl.textContent = S.roleLabelForPerms(user.perms) + ' • ' + countLabel;
    }
    const card = S.$('#user-card');
    if (card) card.title = user.name + ' — ' + S.roleLabelForPerms(user.perms);

    setHidden('#page-actions', !canEdit);
    setHidden('#btn-add-col', !canCols);
    setHidden('#btn-export', !canExport);
    setHidden('#btn-print', !canExport);
    setHidden('#toolbar-sep', !(canCols && canExport));
    setHidden('#btn-ledger-menu', !(canExport || canBackup || canClear));
    setHidden('#toolbar-actions', !canAnyToolbar);
    setHidden('#btn-add-row-bottom', !canEdit);
    setHidden('#foot-hint', !canEdit);
    setHidden('#btn-clear-all-sample', !canClear);
    setHidden('#backup-actions', !canBackup);
    setHidden('#footer-backup-wrap', !canBackup);
    setHidden('#footer-sep', !canBackup);
  };

  S.refreshPermissions = function () {
    S.closePopover(false);
    S.applyPermissions();
    if (S.currentLedger()) S.renderAll({ animate: false });
  };

  /* ---------- Change own password ---------- */
  S.openChangePasswordModal = function () {
    const user = S.currentUser();
    if (!user) return;
    const html =
      '<div class="modal-overlay" data-modal-overlay>' +
        '<div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="cp-title">' +
          '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
          '<div class="modal-head">' +
            '<span class="modal-head-icon"><svg class="icon"><use href="#i-key"/></svg></span>' +
            '<div><h2 id="cp-title">تغيير كلمة المرور</h2><p>أدخل كلمة المرور الحالية ثم اختر كلمة مرور جديدة لحسابك «' + esc(user.name) + '».</p></div>' +
          '</div>' +
          '<form id="cp-form" novalidate>' +
            '<div class="form-field" data-field="current">' +
              '<label class="form-label" for="cp-current">كلمة المرور الحالية <span class="req">*</span></label>' +
              '<div class="password-wrap">' +
                '<input class="form-input auth-ltr" id="cp-current" type="password" maxlength="100" autocomplete="current-password" required>' +
                '<button type="button" class="pw-toggle" data-pw-toggle="cp-current" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور"><svg class="icon"><use href="#i-eye"/></svg></button>' +
              '</div>' +
              '<p class="form-error" data-error></p>' +
            '</div>' +
            '<div class="form-field" data-field="next">' +
              '<label class="form-label" for="cp-next">كلمة المرور الجديدة <span class="req">*</span></label>' +
              '<div class="password-wrap">' +
                '<input class="form-input auth-ltr" id="cp-next" type="password" maxlength="100" placeholder="4 أحرف على الأقل" autocomplete="new-password" required>' +
                '<button type="button" class="pw-toggle" data-pw-toggle="cp-next" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور"><svg class="icon"><use href="#i-eye"/></svg></button>' +
              '</div>' +
              '<p class="form-error" data-error></p>' +
            '</div>' +
            '<div class="form-field" data-field="confirm">' +
              '<label class="form-label" for="cp-confirm">تأكيد كلمة المرور الجديدة <span class="req">*</span></label>' +
              '<div class="password-wrap">' +
                '<input class="form-input auth-ltr" id="cp-confirm" type="password" maxlength="100" autocomplete="new-password" required>' +
                '<button type="button" class="pw-toggle" data-pw-toggle="cp-confirm" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور"><svg class="icon"><use href="#i-eye"/></svg></button>' +
              '</div>' +
              '<p class="form-error" data-error></p>' +
            '</div>' +
            '<div class="form-error-banner" id="cp-error" role="alert"></div>' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-modal-cancel>إلغاء</button>' +
              '<button type="submit" class="btn btn-primary" id="cp-submit"><svg class="icon"><use href="#i-check"/></svg><span>حفظ كلمة المرور</span></button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    S.openModal({
      html: html,
      initialFocus: '#cp-current',
      onMount: function (modal) {
        S.bindPasswordToggles(modal);
        const form = modal.querySelector('#cp-form');
        const banner = modal.querySelector('#cp-error');
        const submit = modal.querySelector('#cp-submit');
        const fieldInputs = {
          current: modal.querySelector('#cp-current'),
          next: modal.querySelector('#cp-next'),
          confirm: modal.querySelector('#cp-confirm')
        };
        const setErr = function (field, message) {
          const wrap = form.querySelector('[data-field="' + field + '"]');
          wrap.classList.toggle('has-error', !!message);
          wrap.querySelector('.form-error').textContent = message || '';
        };

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          if (submit.disabled) return;
          form.querySelectorAll('.form-field').forEach(function (f) { f.classList.remove('has-error'); });
          banner.classList.remove('is-visible');
          const current = fieldInputs.current.value;
          const next = fieldInputs.next.value;
          const confirm = fieldInputs.confirm.value;
          let bad = null;
          if (!current) { setErr('current', 'اكتب كلمة المرور الحالية.'); bad = fieldInputs.current; }
          if (next.length < 4) { setErr('next', 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.'); bad = bad || fieldInputs.next; }
          if (confirm !== next) { setErr('confirm', 'كلمتا المرور غير متطابقتين.'); bad = bad || fieldInputs.confirm; }
          if (bad) { bad.focus({ preventScroll: true }); return; }

          submit.disabled = true;
          const span = submit.querySelector('span');
          const prev = span.textContent;
          span.textContent = 'جارٍ الحفظ...';
          try {
            const ok = await S.verifyPassword(current, user);
            if (!ok) {
              setErr('current', 'كلمة المرور الحالية غير صحيحة.');
              fieldInputs.current.value = '';
              fieldInputs.current.focus({ preventScroll: true });
              return;
            }
            const cred = await S.hashPasswordForStore(next);
            user.salt = cred.salt;
            user.hash = cred.hash;
            user.algo = cred.algo;
            S.saveState();
            S.closeModal();
            S.toast('تم تغيير كلمة المرور بنجاح', 'success');
          } catch (err) {
            console.error('تعذّر تغيير كلمة المرور', err);
            banner.textContent = 'تعذّر تغيير كلمة المرور. حاول مرة أخرى.';
            banner.classList.add('is-visible');
          } finally {
            if (document.body.contains(submit)) {
              submit.disabled = false;
              span.textContent = prev;
            }
          }
        });
      }
    });
  };

  /* ---------- Users & permissions manager ---------- */
  S.openUsersModal = function () {
    if (!S.requirePerm('manageUsers')) return;
    const view = { name: 'list', editId: null, deleteId: null };

    S.openModal({
      html: '<div class="modal-overlay" data-modal-overlay>' +
        '<div class="modal modal-lg users-modal" role="dialog" aria-modal="true" aria-labelledby="users-modal-title">' +
          '<div id="users-modal-content"></div>' +
        '</div>' +
      '</div>',
      initialFocus: '#users-add',
      onMount: function (modal, close) {
        const content = modal.querySelector('#users-modal-content');

        function modalHead(icon, title, desc, danger) {
          return '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
            '<div class="modal-head">' +
              '<span class="modal-head-icon' + (danger ? ' is-danger' : '') + '"><svg class="icon"><use href="#' + icon + '"/></svg></span>' +
              '<div><h2 id="users-modal-title">' + esc(title) + '</h2><p>' + desc + '</p></div>' +
            '</div>';
        }

        function headerBlock(title) {
          return '<div class="users-head">' +
            '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
            '<div class="modal-head">' +
              '<span class="modal-head-icon"><svg class="icon"><use href="#i-users"/></svg></span>' +
              '<div><h2 id="users-modal-title">' + title + '</h2>' +
              '<p>أضف المستخدمين وحدد ما يستطيع كل منهم فعله. الحسابات محلية على هذا المتصفح.</p></div>' +
            '</div>' +
          '</div>';
        }

        function bindClose() {
          content.querySelectorAll('[data-modal-close]').forEach(function (btn) {
            btn.addEventListener('click', close);
          });
        }

        function listHtml() {
          const users = S.getUsers();
          const me = S.currentUser();
          const activeCount = users.filter(function (u) { return u.active; }).length;
          const rows = users.map(function (u) {
            const isSelf = !!(me && me.id === u.id);
            const role = S.roleForPerms(u.perms);
            const label = S.roleLabelForPerms(u.perms);
            const permCount = S.PERM_KEYS.filter(function (k) { return u.perms[k]; }).length;
            const last = u.lastLoginAt ? ' • آخر دخول ' + esc(formatLastLogin(u.lastLoginAt)) : '';
            return '<div class="user-row' + (isSelf ? ' is-self' : '') + '" data-user-id="' + u.id + '">' +
              '<span class="user-avatar" aria-hidden="true">' + esc(S.userInitials(u.name)) + '</span>' +
              '<div class="user-row-main">' +
                '<div class="user-row-name">' +
                  '<span class="user-row-title">' + esc(u.name) + '</span>' +
                  (isSelf ? '<span class="badge badge-you">أنت</span>' : '') +
                  '<span class="badge badge-role-' + role + '">' + esc(label) + '</span>' +
                  (u.active ? '' : '<span class="badge badge-off">موقوف</span>') +
                '</div>' +
                '<div class="user-row-meta">@' + esc(u.username) + ' • ' + permCount + ' من ' + S.PERM_KEYS.length + ' صلاحيات' + last + '</div>' +
              '</div>' +
              '<div class="user-row-actions">' +
                '<button type="button" class="icon-action-btn" data-user-edit="' + u.id + '" title="تعديل المستخدم" aria-label="تعديل ' + S.escapeAttr(u.name) + '"><svg class="icon"><use href="#i-edit"/></svg></button>' +
                '<button type="button" class="icon-action-btn danger" data-user-delete="' + u.id + '" title="حذف المستخدم" aria-label="حذف ' + S.escapeAttr(u.name) + '"' + (isSelf ? ' disabled' : '') + '><svg class="icon"><use href="#i-trash"/></svg></button>' +
              '</div>' +
            '</div>';
          }).join('');

          return headerBlock('المستخدمون والصلاحيات') +
            '<div class="users-toolbar">' +
              '<span class="users-count">' + users.length + ' ' + (users.length === 1 ? 'مستخدم' : 'مستخدمون') + ' • ' + activeCount + ' نشط</span>' +
              '<button type="button" class="btn btn-primary" id="users-add"><svg class="icon"><use href="#i-user-plus"/></svg><span>إضافة مستخدم</span></button>' +
            '</div>' +
            '<div class="users-list">' + rows + '</div>' +
            '<div class="users-note"><svg class="icon"><use href="#i-lock"/></svg><span>الحسابات محلية على هذا المتصفح وتنظّم الوصول داخل التطبيق فقط؛ بيانات الدفاتر غير مشفّرة. لا يمكن حذف حسابك الحالي أو إلغاء آخر مدير نشط.</span></div>' +
            '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-modal-close>إغلاق</button></div>';
        }

        function formHtml(user) {
          const editing = !!user;
          const perms = user ? S.normalizePerms(user.perms) : S.presetPerms('editor');
          const permItems = S.PERM_META.map(function (meta) {
            return '<label class="perm-item">' +
              '<input type="checkbox" data-perm="' + meta.key + '"' + (perms[meta.key] ? ' checked' : '') + '>' +
              '<span class="perm-copy"><strong>' + esc(meta.label) + '</strong><span>' + esc(meta.desc) + '</span></span>' +
            '</label>';
          }).join('');
          const active = user ? user.active !== false : true;
          const title = editing ? 'تعديل المستخدم' : 'إضافة مستخدم جديد';
          const desc = editing
            ? 'عدّل بيانات «' + esc(user.name) + '» وصلاحياته. اترك حقول كلمة المرور فارغة للإبقاء على كلمة المرور الحالية.'
            : 'أنشئ حسابًا جديدًا وحدد صلاحياته، ثم سلّمه اسم المستخدم وكلمة المرور.';

          return '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
            '<div class="modal-head">' +
              '<span class="modal-head-icon"><svg class="icon"><use href="#' + (editing ? 'i-edit' : 'i-user-plus') + '"/></svg></span>' +
              '<div><h2 id="users-modal-title">' + title + '</h2><p>' + desc + '</p></div>' +
            '</div>' +
            '<form id="user-form" novalidate>' +
              '<div class="form-grid">' +
                '<div class="form-field" data-field="name">' +
                  '<label class="form-label" for="uf-name">الاسم الكامل <span class="req">*</span></label>' +
                  '<input class="form-input" id="uf-name" type="text" maxlength="40" placeholder="مثال: أحمد المصري" value="' + S.escapeAttr(user ? user.name : '') + '" autocomplete="off">' +
                  '<p class="form-error" data-error></p>' +
                '</div>' +
                '<div class="form-field" data-field="username">' +
                  '<label class="form-label" for="uf-username">اسم المستخدم <span class="req">*</span></label>' +
                  '<input class="form-input auth-ltr" id="uf-username" type="text" maxlength="24" placeholder="ahmed" value="' + S.escapeAttr(user ? user.username : '') + '" autocomplete="off" autocapitalize="none" spellcheck="false">' +
                  '<p class="form-error" data-error></p>' +
                '</div>' +
              '</div>' +
              '<div class="form-grid">' +
                '<div class="form-field" data-field="password">' +
                  '<label class="form-label" for="uf-password">' + (editing ? 'كلمة مرور جديدة <span class="optional">اختياري</span>' : 'كلمة المرور <span class="req">*</span>') + '</label>' +
                  '<div class="password-wrap">' +
                    '<input class="form-input auth-ltr" id="uf-password" type="password" maxlength="100" placeholder="4 أحرف على الأقل" autocomplete="new-password">' +
                    '<button type="button" class="pw-toggle" data-pw-toggle="uf-password" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور"><svg class="icon"><use href="#i-eye"/></svg></button>' +
                  '</div>' +
                  '<p class="form-error" data-error></p>' +
                '</div>' +
                '<div class="form-field" data-field="confirm">' +
                  '<label class="form-label" for="uf-confirm">' + (editing ? 'تأكيد كلمة المرور الجديدة' : 'تأكيد كلمة المرور') + '</label>' +
                  '<div class="password-wrap">' +
                    '<input class="form-input auth-ltr" id="uf-confirm" type="password" maxlength="100" autocomplete="new-password">' +
                    '<button type="button" class="pw-toggle" data-pw-toggle="uf-confirm" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور"><svg class="icon"><use href="#i-eye"/></svg></button>' +
                  '</div>' +
                  '<p class="form-error" data-error></p>' +
                '</div>' +
              '</div>' +
              '<fieldset class="perm-fieldset" data-field="perms">' +
                '<legend class="form-label">الصلاحيات</legend>' +
                '<div class="role-presets" role="group" aria-label="صلاحيات جاهزة">' +
                  '<button type="button" class="preset-btn" data-preset="admin">مدير — كل الصلاحيات</button>' +
                  '<button type="button" class="preset-btn" data-preset="editor">محرر</button>' +
                  '<button type="button" class="preset-btn" data-preset="viewer">مشاهد</button>' +
                '</div>' +
                '<div class="perm-grid">' + permItems + '</div>' +
              '</fieldset>' +
              '<label class="switch-row" for="uf-active">' +
                '<span class="switch-copy"><strong>الحساب نشط</strong><span>عند الإيقاف لا يستطيع المستخدم تسجيل الدخول، وتبقى بياناته كما هي.</span></span>' +
                '<span class="switch"><input type="checkbox" id="uf-active"' + (active ? ' checked' : '') + '><span class="switch-track"></span></span>' +
              '</label>' +
              '<div class="form-error-banner" id="uf-error" role="alert"></div>' +
              '<div class="modal-actions">' +
                '<button type="button" class="btn btn-ghost" data-user-cancel>رجوع</button>' +
                '<button type="submit" class="btn btn-primary" id="user-submit"><svg class="icon"><use href="#' + (editing ? 'i-check' : 'i-user-plus') + '"/></svg><span>' + (editing ? 'حفظ التعديلات' : 'إضافة المستخدم') + '</span></button>' +
              '</div>' +
            '</form>';
        }

        function deleteHtml(user) {
          return modalHead('i-trash', 'حذف المستخدم', 'سيتم حذف حساب «' + esc(user.name) + '» (@' + esc(user.username) + ') نهائيًا من هذا المتصفح.', true) +
            '<p class="confirm-text">لن يستطيع هذا المستخدم تسجيل الدخول بعد الحذف. <strong>لن تتأثر بيانات الدفاتر.</strong></p>' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-user-delete-cancel>إلغاء</button>' +
              '<button type="button" class="btn btn-danger" data-user-delete-confirm><svg class="icon"><use href="#i-trash"/></svg><span>حذف المستخدم</span></button>' +
            '</div>';
        }

        function bindForm(editUser) {
          const form = content.querySelector('#user-form');
          const banner = content.querySelector('#uf-error');
          const submit = content.querySelector('#user-submit');
          const nameInput = content.querySelector('#uf-name');
          const usernameInput = content.querySelector('#uf-username');
          const passwordInput = content.querySelector('#uf-password');
          const confirmInput = content.querySelector('#uf-confirm');
          const activeInput = content.querySelector('#uf-active');
          const checkboxes = Array.from(content.querySelectorAll('[data-perm]'));
          const presetBtns = Array.from(content.querySelectorAll('[data-preset]'));
          S.bindPasswordToggles(content);

          const currentPerms = function () {
            const perms = {};
            checkboxes.forEach(function (box) { perms[box.dataset.perm] = box.checked; });
            return perms;
          };
          const syncPresets = function () {
            const role = S.roleForPerms(currentPerms());
            presetBtns.forEach(function (btn) { btn.classList.toggle('is-active', btn.dataset.preset === role); });
          };
          const setErr = function (fieldName, message) {
            const field = content.querySelector('[data-field="' + fieldName + '"]');
            if (!field) return;
            field.classList.toggle('has-error', !!message);
            const error = field.querySelector('.form-error');
            if (error) error.textContent = message || '';
          };
          const clearField = function (fieldName) { setErr(fieldName, ''); };

          presetBtns.forEach(function (btn) {
            btn.addEventListener('click', function () {
              const preset = S.presetPerms(btn.dataset.preset);
              checkboxes.forEach(function (box) { box.checked = !!preset[box.dataset.perm]; });
              syncPresets();
            });
          });
          checkboxes.forEach(function (box) { box.addEventListener('change', syncPresets); });
          syncPresets();

          nameInput.addEventListener('input', function () { clearField('name'); });
          usernameInput.addEventListener('input', function () { clearField('username'); });
          passwordInput.addEventListener('input', function () { clearField('password'); });
          confirmInput.addEventListener('input', function () { clearField('confirm'); });

          form.addEventListener('submit', async function (e) {
            e.preventDefault();
            if (submit.disabled) return;
            banner.classList.remove('is-visible');
            ['name', 'username', 'password', 'confirm'].forEach(clearField);

            const users = S.getUsers();
            const me = S.currentUser();
            const name = S.cleanInline(nameInput.value, 40);
            const username = S.cleanUsername(usernameInput.value);
            const password = passwordInput.value;
            const confirm = confirmInput.value;
            const perms = currentPerms();
            const active = activeInput.checked;
            let firstBad = null;
            const fail = function (fieldName, message, input) {
              setErr(fieldName, message);
              if (!firstBad) firstBad = input || content.querySelector('[data-field="' + fieldName + '"] input');
            };

            if (name.length < 2) fail('name', 'اكتب الاسم الكامل (حرفان على الأقل).', nameInput);
            if (!username) fail('username', 'اكتب اسم المستخدم.', usernameInput);
            else if (!S.validUsername(username)) fail('username', 'اسم المستخدم: من 2 إلى 24 حرفًا (عربي أو إنجليزي أو أرقام و . _ - فقط).', usernameInput);
            else if (users.some(function (u) { return u.username === username && (!editUser || u.id !== editUser.id); })) fail('username', 'اسم المستخدم مستخدم بالفعل.', usernameInput);

            if (!editUser && password.length < 4) fail('password', 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.', passwordInput);
            else if (editUser && password && password.length < 4) fail('password', 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.', passwordInput);
            if (confirm !== password) {
              if (!editUser || password || confirm) fail('confirm', 'كلمتا المرور غير متطابقتين.', confirmInput);
            }

            if (editUser && me && editUser.id === me.id && !active) {
              banner.textContent = 'لا يمكنك إيقاف حسابك الحالي الذي تستخدمه الآن.';
              banner.classList.add('is-visible');
              if (!firstBad) firstBad = activeInput;
            }
            const willBeManager = !!(perms.manageUsers && active);
            if (!willBeManager) {
              const otherManagers = users.filter(function (u) {
                return u.active && u.perms.manageUsers && (!editUser || u.id !== editUser.id);
              });
              if (!otherManagers.length) {
                if (!banner.classList.contains('is-visible')) {
                  banner.textContent = 'يجب أن يبقى مستخدم نشط واحد على الأقل لديه صلاحية «إدارة المستخدمين والصلاحيات».';
                }
                banner.classList.add('is-visible');
                if (!firstBad) firstBad = content.querySelector('[data-perm="manageUsers"]');
              }
            }
            if (firstBad) {
              firstBad.focus({ preventScroll: true });
              return;
            }

            submit.disabled = true;
            const span = submit.querySelector('span');
            const prev = span.textContent;
            span.textContent = 'جارٍ الحفظ...';
            try {
              const cred = password ? await S.hashPasswordForStore(password) : null;
              if (editUser) {
                if (users.some(function (u) { return u.username === username && u.id !== editUser.id; })) {
                  fail('username', 'اسم المستخدم مستخدم بالفعل.', usernameInput);
                  submit.disabled = false;
                  span.textContent = prev;
                  usernameInput.focus({ preventScroll: true });
                  return;
                }
                editUser.name = name;
                editUser.username = username;
                editUser.perms = perms;
                editUser.active = active;
                if (cred) { editUser.salt = cred.salt; editUser.hash = cred.hash; editUser.algo = cred.algo; }
                S.saveState();
                S.toast('تم حفظ بيانات المستخدم «' + name + '»', 'success');
                if (me && editUser.id === me.id) {
                  S.applyPermissions();
                  if (!S.hasPerm('manageUsers')) {
                    close();
                    S.refreshPermissions();
                    return;
                  }
                  view.name = 'list'; view.editId = null;
                  render();
                  S.refreshPermissions();
                  return;
                }
                view.name = 'list'; view.editId = null;
                render();
                return;
              }

              const now = Date.now();
              const user = {
                id: S.uid('usr'), name: name, username: username, perms: perms, active: active,
                salt: cred.salt, hash: cred.hash, algo: cred.algo,
                createdAt: now, lastLoginAt: null
              };
              users.push(user);
              S.saveState();
              S.toast('تمت إضافة المستخدم «' + name + '»', 'success');
              view.name = 'list'; view.editId = null;
              render();
            } catch (err) {
              console.error('تعذّر حفظ المستخدم', err);
              banner.textContent = 'تعذّر حفظ بيانات المستخدم. حاول مرة أخرى.';
              banner.classList.add('is-visible');
              if (document.body.contains(submit)) { submit.disabled = false; span.textContent = prev; }
            }
          });
        }

        function render() {
          if (view.name === 'form') {
            const editUser = view.editId ? S.getUserById(view.editId) : null;
            if (view.editId && !editUser) { view.name = 'list'; view.editId = null; }
          }
          if (view.name === 'delete') {
            const target = S.getUserById(view.deleteId);
            if (!target) { view.name = 'list'; view.deleteId = null; }
          }

          if (view.name === 'list') {
            content.innerHTML = listHtml();
            bindClose();
            const addBtn = content.querySelector('#users-add');
            if (addBtn) addBtn.addEventListener('click', function () { view.name = 'form'; view.editId = null; render(); });
            content.querySelectorAll('[data-user-edit]').forEach(function (btn) {
              btn.addEventListener('click', function () { view.name = 'form'; view.editId = btn.dataset.userEdit; render(); });
            });
            content.querySelectorAll('[data-user-delete]').forEach(function (btn) {
              btn.addEventListener('click', function () {
                if (btn.disabled) return;
                const id = btn.dataset.userDelete;
                const target = S.getUserById(id);
                const me = S.currentUser();
                if (!target) return;
                if (me && target.id === me.id) { S.toast('لا يمكنك حذف حسابك الحالي.', 'error'); return; }
                const otherManagers = S.getUsers().filter(function (u) { return u.active && u.perms.manageUsers && u.id !== target.id; });
                if (target.active && target.perms.manageUsers && !otherManagers.length) {
                  S.toast('لا يمكن حذف آخر مستخدم نشط لديه صلاحية إدارة المستخدمين.', 'error', { duration: 5000 });
                  return;
                }
                view.name = 'delete'; view.deleteId = id; render();
              });
            });
            return;
          }

          if (view.name === 'delete') {
            const target = S.getUserById(view.deleteId);
            content.innerHTML = deleteHtml(target);
            bindClose();
            content.querySelector('[data-user-delete-cancel]').addEventListener('click', function () { view.name = 'list'; view.deleteId = null; render(); });
            content.querySelector('[data-user-delete-confirm]').addEventListener('click', function () {
              const users = S.getUsers();
              const idx = users.findIndex(function (u) { return u.id === target.id; });
              if (idx < 0) { view.name = 'list'; render(); return; }
              const otherManagers = users.filter(function (u) { return u.active && u.perms.manageUsers && u.id !== target.id; });
              if (target.active && target.perms.manageUsers && !otherManagers.length) {
                S.toast('لا يمكن حذف آخر مستخدم نشط لديه صلاحية إدارة المستخدمين.', 'error', { duration: 5000 });
                view.name = 'list'; view.deleteId = null; render();
                return;
              }
              users.splice(idx, 1);
              S.saveState();
              S.toast('تم حذف المستخدم «' + target.name + '»', 'info');
              view.name = 'list'; view.deleteId = null; render();
            });
            return;
          }

          const editUser = view.editId ? S.getUserById(view.editId) : null;
          content.innerHTML = formHtml(editUser);
          bindClose();
          bindForm(editUser);
          content.querySelector('[data-user-cancel]').addEventListener('click', function () {
            view.name = 'list'; view.editId = null; render();
          });
          const first = content.querySelector('#uf-name');
          if (first) requestAnimationFrame(function () { first.focus({ preventScroll: true }); });
        }

        render();
      }
    });
  };
})(window.Sagha = window.Sagha || {});
