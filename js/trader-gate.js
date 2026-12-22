/* دفاتر الصاغة — trader gate for «دفتر التجار»:
   before entering the merchants ledger the user must pick a trader name from
   صفحة «التجار». The chosen trader drives the computed «الأجرة» column in the
   «شغل» table: wage(item) × (weight × karat) ÷ 21. */
(function (S) {
  'use strict';
  const esc = S.escapeHTML;

  function findRecord(name) {
    const wanted = S.traderName(name);
    if (!wanted) return null;
    return S.traderRecords().find(function (r) { return r.name === wanted; }) || null;
  }

  function countItemsPhrase(n) {
    if (!n) return 'لا توجد أصناف مسجلة';
    if (n === 1) return 'صنف واحد';
    if (n === 2) return 'صنفان';
    if (n >= 3 && n <= 10) return n + ' أصناف';
    return n + ' صنفًا';
  }

  function itemsPreview(rec) {
    if (!rec.items.length) return 'لم تُسجَّل أجور أصناف لهذا التاجر بعد';
    const parts = rec.items.slice(0, 3).map(function (item) {
      const wage = rec.wages.get(S.itemKey(item));
      return item + (Number.isFinite(wage) ? ' (' + S.formatNumber(wage) + ' ج.م)' : '');
    });
    if (rec.items.length > 3) parts.push('+' + (rec.items.length - 3));
    return parts.join(' • ');
  }

  function buildOption(rec, checked) {
    const meta = [];
    if (rec.phones.length) meta.push(rec.phones.join(' / '));
    meta.push(countItemsPhrase(rec.items.length));
    return '<label class="trader-option' + (checked ? ' is-selected' : '') + '" data-trader-option data-search="' +
      S.escapeAttr(S.itemKey([rec.name].concat(rec.phones, rec.items).join(' '))) + '">' +
      '<input type="radio" name="trader-gate-pick" value="' + S.escapeAttr(rec.name) + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="trader-option-mark" aria-hidden="true"></span>' +
      '<span class="trader-option-copy">' +
        '<strong class="trader-option-name">' + esc(rec.name) + '</strong>' +
        '<span class="trader-option-meta">' + esc(meta.join(' • ')) + '</span>' +
        '<span class="trader-option-items">' + esc(itemsPreview(rec)) + '</span>' +
      '</span>' +
    '</label>';
  }

  /* Opens the trader picker. options.mode: 'enter' (nav/load, no preselection)
     or 'change' (from inside the ledger, current trader preselected). */
  S.openTraderGate = function (options) {
    options = options || {};
    const mode = options.mode === 'change' ? 'change' : 'enter';
    const records = S.traderRecords();
    const current = S.traderName(S.state.activeTrader);
    const preselected = (mode === 'change' && records.some(function (r) { return r.name === current; })) ? current : '';
    let selected = preselected;

    const head =
      '<div class="modal-head">' +
        '<span class="modal-head-icon"><svg class="icon"><use href="#i-traders"/></svg></span>' +
        '<div>' +
          '<h2 id="trader-gate-title">' + (mode === 'change' ? 'تغيير اسم التاجر' : 'اختيار اسم التاجر') + '</h2>' +
          '<p>' + (mode === 'change'
            ? 'اختر التاجر الآخر لتُعاد قراءة أجور أصنافه من صفحة «التجار» وتُحدَّث أجرة جدول «شغل» تلقائيًا.'
            : 'قبل الدخول إلى دفتر التجار اختر اسم التاجر. ستُجلب أجرة كل صنف لهذا التاجر من صفحة «التجار»، وتُحسب أجرة جدول «شغل» تلقائيًا = أجرة الصنف × (الوزن × العيار ÷ 21).') +
          '</p>' +
        '</div>' +
      '</div>';

    let body;
    if (records.length) {
      body =
        '<div class="trader-gate-search">' +
          '<label class="search-box" for="trader-gate-search">' +
            '<svg class="icon"><use href="#i-search"/></svg>' +
            '<input type="search" id="trader-gate-search" placeholder="ابحث باسم التاجر أو الموبايل أو الصنف..." autocomplete="off" aria-label="بحث بين التجار">' +
          '</label>' +
        '</div>' +
        '<div class="trader-options" id="trader-options" role="radiogroup" aria-label="أسماء التجار">' +
          records.map(function (rec) { return buildOption(rec, rec.name === preselected); }).join('') +
        '</div>' +
        '<p class="trader-no-results" id="trader-no-results" hidden>لا يوجد تاجر مطابق لبحثك.</p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-ghost" data-modal-close>إلغاء</button>' +
          '<button type="button" class="btn btn-primary" id="trader-gate-confirm"' + (preselected ? '' : ' disabled') + '>' +
            '<svg class="icon"><use href="#i-check"/></svg><span>' + (mode === 'change' ? 'اعتماد التاجر' : 'دخول دفتر التجار') + '</span>' +
          '</button>' +
        '</div>';
    } else {
      body =
        '<div class="trader-gate-empty">' +
          '<div class="empty-icon"><svg class="icon"><use href="#i-traders"/></svg></div>' +
          '<h3>لا توجد أسماء تجار في صفحة «التجار» بعد</h3>' +
          '<p>أضف اسم التاجر ونوع الصنف وأجرة الصنف أولًا في صفحة «التجار»، ثم ارجع هنا لاختياره والدخول إلى دفتر التجار.</p>' +
        '</div>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-ghost" data-modal-close>إلغاء</button>' +
          '<button type="button" class="btn btn-primary" id="trader-gate-go-traders">' +
            '<svg class="icon"><use href="#i-traders"/></svg><span>الذهاب إلى صفحة التجار</span>' +
          '</button>' +
        '</div>';
    }

    const html =
      '<div class="modal-overlay" data-modal-overlay>' +
        '<div class="modal trader-modal" role="dialog" aria-modal="true" aria-labelledby="trader-gate-title">' +
          '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
          head + body +
        '</div>' +
      '</div>';

    S.openModal({
      html: html,
      initialFocus: records.length ? '#trader-gate-search' : '#trader-gate-go-traders',
      onClose: function () { leaveIfBlocked(); },
      onMount: function (modal, close) {
        const confirmBtn = modal.querySelector('#trader-gate-confirm');
        const goBtn = modal.querySelector('#trader-gate-go-traders');
        const list = modal.querySelector('#trader-options');
        const search = modal.querySelector('#trader-gate-search');
        const noResults = modal.querySelector('#trader-no-results');

        if (goBtn) {
          goBtn.addEventListener('click', function () { goToTradersPage(); });
          return;
        }
        if (!list || !confirmBtn) return;

        const refresh = function () {
          confirmBtn.disabled = !selected;
        };

        list.addEventListener('change', function (e) {
          const input = e.target.closest && e.target.closest('input[name="trader-gate-pick"]');
          if (!input) return;
          selected = input.value;
          list.querySelectorAll('[data-trader-option]').forEach(function (el) {
            const inp = el.querySelector('input');
            el.classList.toggle('is-selected', !!(inp && inp.checked));
          });
          refresh();
        });

        list.addEventListener('dblclick', function (e) {
          const opt = e.target.closest && e.target.closest('[data-trader-option]');
          if (!opt) return;
          const input = opt.querySelector('input');
          if (input) { input.checked = true; selected = input.value; refresh(); }
          if (selected) applyTrader(selected);
        });

        if (search) {
          search.addEventListener('input', function () {
            const q = S.itemKey(search.value);
            let shown = 0;
            list.querySelectorAll('[data-trader-option]').forEach(function (el) {
              const match = !q || (el.dataset.search || '').indexOf(q) >= 0;
              el.hidden = !match;
              if (match) shown++;
            });
            if (noResults) noResults.hidden = shown > 0;
          });
        }

        confirmBtn.addEventListener('click', function () {
          if (!selected) return;
          applyTrader(selected);
        });
      }
    });
  };

  /* When the app opens (login / reload / backup import) directly on «دفتر التجار»:
     require a valid selected trader, otherwise show the picker before entry. */
  S.maybeGateMerchantsOnLoad = function () {
    if (!S.state || S.state.activeLedgerId !== 'merchants') return;
    if (S.hasValidActiveTrader()) {
      const wages = S.wageMapFor(S.state.activeTrader);
      const merchants = S.state.ledgers.merchants;
      let changed = false;
      if (merchants && Array.isArray(merchants.tables)) {
        merchants.tables.forEach(function (t) { if (S.recalcTable(t, { wages: wages })) changed = true; });
      }
      if (changed) {
        S.saveState({ silent: true });
        S.renderSummary(false);
        S.renderTable({});
      }
      return;
    }
    S.openTraderGate({ mode: 'enter' });
  };

  /* Selected-trader bar shown above the merchants ledger pages. */
  S.renderTraderContext = function (ledger) {
    const bar = document.getElementById('trader-context');
    if (!bar) return;
    const isMerchants = !!(ledger && ledger.id === 'merchants');
    bar.hidden = !isMerchants;
    if (!isMerchants) return;
    const nameEl = document.getElementById('trader-context-name');
    const metaEl = document.getElementById('trader-context-meta');
    const rec = findRecord(S.state.activeTrader);
    if (nameEl) nameEl.textContent = rec ? rec.name : 'لم يتم اختيار تاجر';
    bar.classList.toggle('is-missing', !rec);
    if (metaEl) {
      if (!rec) {
        metaEl.textContent = 'اختر اسم التاجر لتحميل أجور الأصناف وحساب عمود «الأجرة».';
      } else {
        const parts = [];
        if (rec.phones.length) parts.push(rec.phones[0]);
        parts.push(countItemsPhrase(rec.items.length) + ' بأجرة مسجلة');
        metaEl.textContent = parts.join(' • ');
      }
    }
  };

  function leaveIfBlocked() {
    if (!S.state || S.state.activeLedgerId !== 'merchants' || S.hasValidActiveTrader()) return;
    S.state.activeTrader = '';
    S.state.activeLedgerId = 'daily';
    S.resetView();
    S.flashRowId = null;
    S.saveState({ silent: true });
    S.renderAll({ animate: true, resetScroll: true });
  }

  function goToTradersPage() {
    /* Switch first so the modal's onClose handler doesn't treat the still-open
       «دفتر التجار» as a cancelled gate. */
    S.state.activeLedgerId = 'traders';
    S.resetView();
    S.flashRowId = null;
    S.closeModal();
    S.saveState({ silent: true });
    S.renderAll({ animate: true, resetScroll: true });
  }

  function applyTrader(name) {
    const rec = findRecord(name);
    if (!rec) return;
    const entering = S.state.activeLedgerId !== 'merchants';
    S.state.activeTrader = rec.name;

    /* Recompute «الأجرة» with the chosen trader's wages before rendering. */
    const wages = S.wageMapFor(rec.name);
    const merchants = S.state.ledgers.merchants;
    if (merchants && Array.isArray(merchants.tables)) {
      merchants.tables.forEach(function (t) { S.recalcTable(t, { wages: wages }); });
    }

    S.closePopover(false);
    S.closeModal();
    if (entering) {
      S.state.activeLedgerId = 'merchants';
      S.resetView();
      S.flashRowId = null;
    }
    S.saveState();
    S.renderAll({ animate: entering, resetScroll: entering });
  }

  /* Changing the trader from inside دفتر التجار. */
  S.changeTrader = function () {
    S.openTraderGate({ mode: 'change' });
  };

  function bindChangeTrader() {
    const btn = document.getElementById('btn-change-trader');
    if (btn) btn.addEventListener('click', function () { S.changeTrader(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindChangeTrader);
  else bindChangeTrader();
})(window.Sagha = window.Sagha || {});
