/* دفاتر الصاغة — Excel (.xlsx) export built from scratch (no dependencies, works offline) */
(function (S) {
  'use strict';

  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const encoder = new TextEncoder();

  /* ---------- XML helpers ---------- */
  function xmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function colLetter(index) {
    let n = index + 1;
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function safeSheetName(name, used) {
    let base = String(name || 'ورقة')
      .replace(/[\[\]\*\?\/\\:]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^'+|'+$/g, '')
      .trim()
      .slice(0, 31);
    if (!base) base = 'ورقة';
    let candidate = base;
    let i = 2;
    while (used.has(candidate.toLowerCase())) {
      const suffix = ' (' + i + ')';
      candidate = base.slice(0, 31 - suffix.length) + suffix;
      i += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  }

  /* ---------- ZIP (store, no compression) ---------- */
  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZip(files) {
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
    const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    files.forEach(function (file) {
      const nameBytes = encoder.encode(file.name);
      const data = file.data instanceof Uint8Array ? file.data : encoder.encode(file.data);
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      localParts.push(local, data);
      centralParts.push(central);
      offset += local.length + data.length;
    });

    let centralSize = 0;
    centralParts.forEach(function (part) { centralSize += part.length; });

    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + 22);
    let pos = 0;
    localParts.forEach(function (part) { out.set(part, pos); pos += part.length; });
    centralParts.forEach(function (part) { out.set(part, pos); pos += part.length; });
    out.set(end, pos);
    return out;
  }

  /* ---------- Sheet model from a ledger ---------- */
  function charLength(value) {
    return Array.from(String(value == null ? '' : value)).length;
  }

  function sheetFromTable(title, table, usedNames) {
    const name = safeSheetName(title, usedNames || new Set());
    const cols = table.columns.map(function (col) {
      return {
        label: col.name + (col.unit ? ' (' + col.unit + ')' : ''),
        type: col.type,
        numeric: S.isNumericType(col.type),
        total: !!(col.total && S.isNumericType(col.type)),
        sum: 0,
        width: 0
      };
    });

    const rows = table.rows.map(function (row) {
      return table.columns.map(function (col, cIdx) {
        const raw = row.cells[col.id] == null ? '' : String(row.cells[col.id]);
        if (!raw.trim()) return null;
        if (S.isNumericType(col.type)) {
          const n = S.parseNumber(raw);
          if (Number.isFinite(n)) {
            cols[cIdx].sum += n;
            return { v: n, numeric: true };
          }
          return { v: raw, numeric: false };
        }
        return { v: col.type === 'note' || col.type === 'text' ? raw : raw.trim(), numeric: false };
      });
    });

    /* Column widths (approximate character counts) */
    cols.forEach(function (col, cIdx) {
      let longest = charLength(col.label) * 0.85;
      rows.forEach(function (row) {
        const cell = row[cIdx];
        if (!cell) return;
        const text = cell.numeric ? S.formatNumber(cell.v) : String(cell.v);
        const lines = text.split(/\r?\n/);
        lines.forEach(function (line) {
          const len = charLength(line) * (cell.numeric ? 0.85 : 1.05);
          if (len > longest) longest = len;
        });
      });
      const cap = col.type === 'note' ? 44 : 34;
      col.width = Math.max(10, Math.min(cap, Math.ceil(longest) + 2.6));
    });

    return { name: name, cols: cols, rows: rows };
  }

  function sheetFromLedger(ledger, usedNames) {
    return sheetFromTable(ledger.name, ledger, usedNames);
  }

  /* Multi-table ledgers (دفتر التجار) export as one sheet per table:
     "دفتر التجار - شغل" and "دفتر التجار - كسر" (in on-screen order). */
  function sheetsFromLedger(ledger, usedNames) {
    if (S.isMultiLedger(ledger)) {
      return ledger.tables.map(function (table) {
        return sheetFromTable(ledger.name + ' - ' + table.name, table, usedNames);
      });
    }
    return [sheetFromLedger(ledger, usedNames)];
  }

  function buildSheetXml(sheet, selected) {
    const cols = sheet.cols;
    const rows = sheet.rows;
    const nCols = cols.length;
    const nRows = rows.length;
    const lastCol = colLetter(Math.max(0, nCols - 1));
    const totalCols = cols.filter(function (c) { return c.total; });
    const hasTotals = totalCols.length > 0 && nRows > 0;
    const lastRow = 1 + nRows + (hasTotals ? 1 : 0);
    const dim = 'A1:' + lastCol + Math.max(1, lastRow);

    let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<dimension ref="' + dim + '"/>' +
      '<sheetViews><sheetView' + (selected ? ' tabSelected="1"' : '') + ' rightToLeft="1" workbookViewId="0">' +
        '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
        '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' +
      '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="19"/>' +
      '<cols>' +
        cols.map(function (c, i) {
          return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + c.width.toFixed(2) + '" customWidth="1"/>';
        }).join('') +
      '</cols>' +
      '<sheetData>';

    /* Header row */
    xml += '<row r="1" ht="30" customHeight="1">';
    cols.forEach(function (c, i) {
      xml += '<c r="' + colLetter(i) + '1" s="1" t="inlineStr"><is><t>' + xmlEscape(c.label.replace(/\r?\n/g, ' ')) + '</t></is></c>';
    });
    xml += '</row>';

    /* Data rows */
    rows.forEach(function (row, rIdx) {
      const r = rIdx + 2;
      xml += '<row r="' + r + '">';
      for (let cIdx = 0; cIdx < nCols; cIdx += 1) {
        const ref = colLetter(cIdx) + r;
        const cell = row[cIdx];
        if (!cell || cell.v === '' || cell.v == null) {
          xml += '<c r="' + ref + '" s="2"/>';
        } else if (cell.numeric) {
          xml += '<c r="' + ref + '" s="3"><v>' + String(cell.v) + '</v></c>';
        } else {
          xml += '<c r="' + ref + '" s="2" t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(cell.v) + '</t></is></c>';
        }
      }
      xml += '</row>';
    });

    /* Totals row with real SUM formulas */
    if (hasTotals) {
      const r = nRows + 2;
      const labelIdx = cols.findIndex(function (c) { return !c.total; });
      xml += '<row r="' + r + '" ht="22" customHeight="1">';
      cols.forEach(function (c, cIdx) {
        const ref = colLetter(cIdx) + r;
        if (c.total) {
          const sum = Math.abs(c.sum) < 1e-9 ? 0 : Number(c.sum.toFixed(9));
          const endCol = colLetter(cIdx);
          xml += '<c r="' + ref + '" s="5"><f>SUM(' + endCol + '2:' + endCol + (nRows + 1) + ')</f><v>' + String(sum) + '</v></c>';
        } else if (cIdx === labelIdx) {
          xml += '<c r="' + ref + '" s="4" t="inlineStr"><is><t>الإجمالي</t></is></c>';
        } else {
          xml += '<c r="' + ref + '" s="4"/>';
        }
      });
      xml += '</row>';
    }

    xml += '</sheetData>';
    if (nRows > 0) {
      xml += '<autoFilter ref="A1:' + lastCol + (nRows + 1) + '"/>';
    }
    xml += '</worksheet>';
    return xml;
  }

  /* ---------- Package parts ---------- */
  function buildStylesXml() {
    const border = '<border><left style="thin"><color rgb="FFD8D1C2"/></left><right style="thin"><color rgb="FFD8D1C2"/></right>' +
      '<top style="thin"><color rgb="FFD8D1C2"/></top><bottom style="thin"><color rgb="FFD8D1C2"/></bottom><diagonal/></border>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.###"/></numFmts>' +
        '<fonts count="3">' +
          '<font><sz val="11"/><color rgb="FF1F2933"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="11"/><color rgb="FF3D2E0E"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="11"/><color rgb="FF101B25"/><name val="Calibri"/><family val="2"/></font>' +
        '</fonts>' +
        '<fills count="4">' +
          '<fill><patternFill patternType="none"/></fill>' +
          '<fill><patternFill patternType="gray125"/></fill>' +
          '<fill><patternFill patternType="solid"><fgColor rgb="FFF3ECDC"/><bgColor indexed="64"/></patternFill></fill>' +
          '<fill><patternFill patternType="solid"><fgColor rgb="FFFAF7F0"/><bgColor indexed="64"/></patternFill></fill>' +
        '</fills>' +
        '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' + border + '</borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="6">' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
          '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
            '<alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">' +
            '<alignment horizontal="right" vertical="top" wrapText="1" readingOrder="2"/></xf>' +
          '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">' +
            '<alignment horizontal="left" vertical="top" readingOrder="2"/></xf>' +
          '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
            '<alignment horizontal="right" vertical="center" readingOrder="2"/></xf>' +
          '<xf numFmtId="164" fontId="2" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
            '<alignment horizontal="left" vertical="center" readingOrder="2"/></xf>' +
        '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  }

  function buildWorkbook(sheets) {
    const sheetEntries = sheets.map(function (s, i) {
      return '<sheet name="' + xmlEscape(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
    }).join('');
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<bookViews><workbookView activeTab="0" rightToLeft="1"/></bookViews>' +
        '<sheets>' + sheetEntries + '</sheets>' +
        '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
      '</workbook>';

    let rels = '';
    sheets.forEach(function (s, i) {
      rels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
    });
    rels += '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>';

    return { workbook: workbook, workbookRels: workbookRels };
  }

  function buildXlsx(sheets) {
    const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
        sheets.map(function (s, i) {
          return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }).join('') +
      '</Types>';

    const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
        'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>دفاتر الصاغة</dc:title><dc:creator>دفاتر الصاغة</dc:creator>' +
        '<cp:lastModifiedBy>دفاتر الصاغة</cp:lastModifiedBy>' +
        '<dcterms:created xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:created>' +
        '<dcterms:modified xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:modified>' +
      '</cp:coreProperties>';

    const app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
        'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
        '<Application>دفاتر الصاغة</Application>' +
      '</Properties>';

    const wb = buildWorkbook(sheets);
    const files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'docProps/core.xml', data: core },
      { name: 'docProps/app.xml', data: app },
      { name: 'xl/workbook.xml', data: wb.workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: wb.workbookRels },
      { name: 'xl/styles.xml', data: buildStylesXml() }
    ];
    sheets.forEach(function (sheet, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: buildSheetXml(sheet, i === 0) });
    });

    return buildZip(files);
  }

  /* ---------- Public export functions ---------- */
  S.exportLedgerExcel = function () {
    if (!S.requirePerm('export')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    const bytes = buildXlsx(sheetsFromLedger(ledger));
    const filename = S.sanitizeFilename(ledger.name) + '-' + S.daysAgo(0) + '.xlsx';
    S.downloadFile(filename, new Blob([bytes], { type: XLSX_MIME }), XLSX_MIME);
    S.toast('تم تجهيز ملف Excel لـ ' + ledger.name + ' (' + S.ledgerRowCount(ledger) + ' قيد)', 'success');
  };

  S.exportExcelAll = function () {
    if (!S.requirePerm('export')) return;
    const sheets = [];
    const usedNames = new Set();
    let totalRows = 0;
    S.LEDGER_DEFS.forEach(function (def) {
      const ledger = S.state.ledgers[def.id];
      if (!ledger) return;
      totalRows += S.ledgerRowCount(ledger);
      sheetsFromLedger(ledger, usedNames).forEach(function (sheet) { sheets.push(sheet); });
    });
    if (!sheets.length) return;
    const bytes = buildXlsx(sheets);
    const filename = 'دفاتر الصاغة-نسخة كاملة-' + S.daysAgo(0) + '.xlsx';
    S.downloadFile(filename, new Blob([bytes], { type: XLSX_MIME }), XLSX_MIME);
    S.toast('تم تجهيز ملف Excel بكل الدفاتر (' + totalRows + ' قيد في ' + sheets.length + ' أوراق)', 'success');
  };

  /* Exposed for testing / reuse */
  S.buildXlsxFromSheets = buildXlsx;
  S.ledgerToExcelSheet = sheetFromLedger;
})(window.Sagha = window.Sagha || {});
