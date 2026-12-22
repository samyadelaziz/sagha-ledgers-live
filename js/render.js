/* دفاتر الصاغة — page-level rendering: nav, header, banner, summary cards */
(function (S) {
  'use strict';
  const esc = S.escapeHTML;

  function countUnit(n) {
    if (n === 0) return 'قيد';
    if (n === 1) return 'قيد';
    if (n === 2) return 'قيدان';
    if (n >= 3 && n <= 10) return 'قيود';
    return 'قيدًا';
  }

  S.renderAll = function (options) {
    options = options || {};
    const ledger = S.currentLedger();
    if (!ledger) return;

    const main = S.els.main;
    main.style.setProperty('--accent', ledger.accent);
    main.style.setProperty('--accent-soft', ledger.accentSoft);
    main.style.setProperty('--accent-ink', ledger.accentInk);

    S.renderNav();
    S.renderHeader(ledger);
    if (typeof S.renderTraderContext === 'function') S.renderTraderContext(ledger);
    S.renderBanner();
    S.renderSummary(!!options.animate);

    S.els.searchInput.value = S.view.query;
    S.els.searchClear.hidden = !S.view.query;
    S.renderTable({ resetScroll: !!options.resetScroll });
  };

  S.renderNav = function () {
    const nav = S.els.nav;
    const activeId = S.currentLedger().id;
    const headingCount = document.querySelector('.nav-heading-count');
    if (headingCount) headingCount.textContent = String(S.LEDGER_DEFS.length);
    nav.innerHTML = S.LEDGER_DEFS.map(function (def) {
      const ledger = S.state.ledgers[def.id] || { rows: [] };
      const active = def.id === activeId;
      return '<button type="button" class="nav-item' + (active ? ' is-active' : '') + '" data-ledger="' + def.id + '"' +
        (active ? ' aria-current="page"' : '') + ' title="' + S.escapeAttr(def.desc) + '">' +
        '<span class="nav-icon"><svg class="icon"><use href="#i-' + def.icon + '"/></svg></span>' +
        '<span class="nav-name">' + esc(def.name) + '</span>' +
        '<span class="nav-badge">' + S.ledgerRowCount(ledger) + '</span>' +
        '</button>';
    }).join('');

    if (window.matchMedia && window.matchMedia('(max-width: 1080px)').matches) {
      const activeBtn = nav.querySelector('.nav-item.is-active');
      if (activeBtn) activeBtn.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  };

  S.renderHeader = function (ledger) {
    S.els.pageIcon.innerHTML = '<svg class="icon"><use href="#i-' + ledger.icon + '"/></svg>';
    S.els.pageEyebrow.textContent = ledger.tag;
    S.els.pageTitle.textContent = ledger.name;
    S.els.pageDesc.textContent = ledger.desc;
    document.title = ledger.name + ' | دفاتر الصاغة';

    /* Multi-table ledgers get one primary "add row" button per table instead
       of the single generic button. */
    const multi = S.isMultiLedger(ledger);
    if (S.els.btnAddRow) S.els.btnAddRow.hidden = multi;
    if (S.els.multiAddActions) {
      S.els.multiAddActions.hidden = !multi;
      S.els.multiAddActions.innerHTML = multi ? ledger.tables.map(function (table) {
        return '<button type="button" class="btn btn-primary btn-lg" data-action="add-row-table" data-table-id="' + S.escapeAttr(table.id) + '">' +
          '<svg class="icon"><use href="#i-plus"/></svg><span>إضافة قيد — ' + esc(table.name) + '</span></button>';
      }).join('') : '';
    }
  };

  S.renderBanner = function () {
    const show = !!(S.state.meta.sample && !S.state.meta.noticeDismissed);
    S.els.sampleBanner.hidden = !show;
  };

  S.renderSummary = function (animate) {
    const ledger = S.currentLedger();
    const grid = S.els.summaryGrid;
    const cards = [];
    const multi = S.isMultiLedger(ledger);
    const totalRows = S.ledgerRowCount(ledger);

    cards.push({
      cls: 'is-count', icon: 'i-layers', label: 'إجمالي القيود',
      value: String(totalRows), unit: countUnit(totalRows),
      bg: '#f6ecd5', ink: '#8b651d', stat: 'count'
    });

    S.tablesOf(ledger).forEach(function (table) {
      const suffix = multi ? ' • ' + table.name : '';
      const tableAttr = multi ? ' data-table-id="' + S.escapeAttr(table.id) + '"' : '';

      table.columns.forEach(function (col) {
        if (!(col.total && S.isNumericType(col.type))) return;
        const isCurrency = col.type === 'currency';
        cards.push({
          cls: '', icon: isCurrency ? 'i-coins' : 'i-scale', label: col.name + suffix,
          value: S.formatNumber(S.sumColumn(table, col.id)),
          unit: col.unit || (isCurrency ? 'ج.م' : ''),
          bg: isCurrency ? '#e4f2ea' : '#f6ecd5', ink: isCurrency ? '#2c7a58' : '#8b651d',
          stat: 'total', colId: col.id, tableAttr: tableAttr
        });
      });

      const net = S.getNet(table);
      if (net) {
        const plusCol = table.columns.find(function (c) { return c.id === table.net.plus; });
        const minusCol = table.columns.find(function (c) { return c.id === table.net.minus; });
        const isNeg = net.value < 0;
        cards.push({
          cls: 'is-net' + (isNeg ? ' is-negative' : ''), icon: 'i-trend', label: net.label + suffix,
          value: S.formatNumber(net.value), unit: net.unit, stat: 'net', tableAttr: tableAttr,
          title: plusCol.name + ' − ' + minusCol.name,
          trend: {
            dir: isNeg ? 'neg' : 'pos',
            icon: isNeg ? 'i-arrow-down' : 'i-arrow-up',
            text: isNeg ? 'سالب' : 'موجب'
          }
        });
      }
    });

    grid.classList.toggle('no-anim', !animate);
    grid.classList.toggle('is-multi', multi);
    grid.innerHTML = cards.map(function (c, index) {
      const style = '--i:' + index + ';' + (c.bg ? '--tile-bg:' + c.bg + ';--tile-ink:' + c.ink : '');
      const trend = c.trend
        ? '<span class="stat-trend ' + c.trend.dir + '"><svg class="icon"><use href="#' + c.trend.icon + '"/></svg>' + c.trend.text + '</span>'
        : '';
      return '<div class="stat-card ' + c.cls + '" style="' + style + '" data-stat="' + c.stat + '"' +
        (c.colId ? ' data-col-id="' + c.colId + '"' : '') +
        (c.tableAttr || '') +
        (c.title ? ' title="' + S.escapeAttr(c.title) + '"' : '') + '>' +
        '<span class="stat-icon"><svg class="icon"><use href="#' + c.icon + '"/></svg></span>' +
        '<div class="stat-copy">' +
          '<span class="stat-label">' + esc(c.label) + '</span>' +
          '<div class="stat-value-row">' +
            '<span class="stat-value">' + esc(c.value) + '</span>' +
            (c.unit ? '<span class="stat-unit">' + esc(c.unit) + '</span>' : '') +
            trend +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  };
})(window.Sagha = window.Sagha || {});
