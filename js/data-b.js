/* دفاتر الصاغة — sample ledgers (part 2): الجلا، النقديه، التجار، صفحة التجار */
(function (S) {
  'use strict';
  const ago = S.daysAgo;
  const KARATS = ['عيار 24', 'عيار 21', 'عيار 18', 'عيار 14'];
  const PAY = ['نقدي', 'تحويل بنكي', 'إنستاباي', 'شيك', 'بطاقة'];

  S.LEDGER_DEFS.push(
    {
      id: 'polish',
      name: 'دفتر الجلا',
      icon: 'polish',
      tag: 'مرحلة الجلا والتلميع',
      desc: 'حصر أعمال الجلا والتلميع: أوزان القطع قبل وبعد التشطيب، فاقد التلميع، وأجرة العامل.',
      accent: '#526fb2', accentSoft: '#e9eefb', accentInk: '#364e8a',
      columns: [
        { id: 'p_date', name: 'التاريخ', type: 'date' },
        { id: 'p_worker', name: 'عامل الجلا', type: 'text' },
        { id: 'p_item', name: 'الصنف', type: 'text' },
        { id: 'p_before', name: 'وزن قبل الجلا', type: 'number', unit: 'جم', total: true },
        { id: 'p_k', name: 'العيار', type: 'select', options: KARATS.slice() },
        { id: 'p_after', name: 'وزن بعد الجلا', type: 'number', unit: 'جم', total: true },
        { id: 'p_loss', name: 'الفاقد', type: 'number', unit: 'جم', total: true },
        { id: 'p_wage', name: 'الأجرة', type: 'currency', unit: 'ج.م', total: true },
        { id: 'p_notes', name: 'ملاحظات', type: 'note' }
      ],
      net: null,
      rows: [
        {
          id: 'polish_r1',
          cells: {
            p_date: ago(0), p_worker: 'أسطى كريم', p_item: 'غوايش عيار 21 - دفعة 27',
            p_before: '94.4', p_k: 'عيار 21', p_after: '93.9', p_loss: '0.5', p_wage: '700', p_notes: 'تسليم نهائي'
          }
        },
        {
          id: 'polish_r2',
          cells: {
            p_date: ago(1), p_worker: 'أسطى كريم', p_item: 'سلاسل عيار 18',
            p_before: '42.05', p_k: 'عيار 18', p_after: '41.8', p_loss: '0.25', p_wage: '420', p_notes: ''
          }
        },
        {
          id: 'polish_r3',
          cells: {
            p_date: ago(2), p_worker: 'أسطى هاني', p_item: 'خواتم عيار 21',
            p_before: '28.35', p_k: 'عيار 21', p_after: '28.2', p_loss: '0.15', p_wage: '300', p_notes: ''
          }
        },
        {
          id: 'polish_r4',
          cells: {
            p_date: ago(3), p_worker: 'أسطى هاني', p_item: 'تعاليق عيار 18',
            p_before: '18.7', p_k: 'عيار 18', p_after: '18.55', p_loss: '0.15', p_wage: '180', p_notes: 'تغليف وبيع'
          }
        }
      ]
    },
    {
      id: 'cash',
      name: 'دفتر النقديه',
      icon: 'cash',
      tag: 'الخزينة والنقدية',
      desc: 'كل المقبوضات والمدفوعات النقدية للورشة مع طريقة الدفع ورصيد الحركة.',
      accent: '#2e8a5e', accentSoft: '#e3f3ea', accentInk: '#1d5f40',
      columns: [
        { id: 'cash_date', name: 'التاريخ', type: 'date' },
        { id: 'cash_desc', name: 'البيان', type: 'text' },
        { id: 'cash_party', name: 'الجهة / الحساب', type: 'text' },
        { id: 'cash_in', name: 'المقبوضات', type: 'currency', unit: 'ج.م', total: true },
        { id: 'cash_out', name: 'المدفوعات', type: 'currency', unit: 'ج.م', total: true },
        { id: 'cash_method', name: 'طريقة الدفع', type: 'select', options: PAY.slice() },
        { id: 'cash_notes', name: 'ملاحظات', type: 'note' }
      ],
      net: { plus: 'cash_in', minus: 'cash_out', label: 'صافي الحركة النقدية', unit: 'ج.م' },
      rows: [
        {
          id: 'cash_r1',
          cells: {
            cash_date: ago(0), cash_desc: 'تحصيل دفعة من العميل أحمد منصور', cash_party: 'العميل أحمد منصور',
            cash_in: '12500', cash_out: '', cash_method: 'إنستاباي', cash_notes: 'فاتورة 1042'
          }
        },
        {
          id: 'cash_r2',
          cells: {
            cash_date: ago(0), cash_desc: 'سداد أجرة الجلا لأسطى كريم', cash_party: 'ورشة الجلا',
            cash_in: '', cash_out: '700', cash_method: 'نقدي', cash_notes: ''
          }
        },
        {
          id: 'cash_r3',
          cells: {
            cash_date: ago(1), cash_desc: 'شراء سبائك عيار 24', cash_party: 'الحاج عبد الرحمن',
            cash_in: '', cash_out: '242500', cash_method: 'تحويل بنكي', cash_notes: '50 جم × 4,850 ج.م'
          }
        },
        {
          id: 'cash_r4',
          cells: {
            cash_date: ago(2), cash_desc: 'تحصيل مبيعات معرض الأسبوع', cash_party: 'معرض الياقوت',
            cash_in: '68400', cash_out: '', cash_method: 'نقدي', cash_notes: ''
          }
        },
        {
          id: 'cash_r5',
          cells: {
            cash_date: ago(3), cash_desc: 'إيجار الورشة - شهر ديسمبر', cash_party: 'مالك الورشة',
            cash_in: '', cash_out: '18000', cash_method: 'شيك', cash_notes: 'شيك رقم 4412'
          }
        },
        {
          id: 'cash_r6',
          cells: {
            cash_date: ago(4), cash_desc: 'دفعة تحت الحساب من العميلة سلمى', cash_party: 'سلمى حسن',
            cash_in: '15000', cash_out: '', cash_method: 'نقدي', cash_notes: ''
          }
        }
      ]
    },
    {
      id: 'merchants',
      name: 'دفتر التجار',
      icon: 'merchants',
      tag: 'حسابات التجار: شغل وكسر',
      desc: 'جدولان في صفحة واحدة: «شغل» على اليمين و«كسر» على اليسار — الأوزان، العيار، سعر الجرام، القيمة (تُحسب تلقائيًا في جدول كسر)، المدفوع، والمتبقي. يُختار اسم التاجر قبل الدخول، وتُحسب «الأجرة» تلقائيًا في جدول «شغل» = أجرة الصنف من صفحة التجار × (الوزن × العيار ÷ 21).',
      accent: '#975782', accentSoft: '#f5e8f1', accentInk: '#6e3a5e',
      /* ترتيب الجدولين هنا هو ترتيب العرض في الصفحة (RTL: الأول يمينًا
         والثاني يسارًا) وكذلك ترتيب التصدير والطباعة والإجماليات. المعرفان
         الداخليان scrap وwork ثابتان للحفاظ على البيانات المحفوظة:
         - scrap («شغل») الآن على اليمين.
         - work («كسر») الآن على اليسار، وفيه عمود القيمة المحسوب تلقائيًا
           بمعادلة (العيار × وزن الذهب) ÷ 875. */
      tables: [
        {
          id: 'scrap',
          name: 'شغل',
          icon: 'scale',
          /* عمود «الأجرة» المحسوب: أجرة الصنف للتاجر المختار (من صفحة التجار)
             × (الوزن × العيار ÷ 21). يُضاف تلقائيًا للنسخ المحفوظة القديمة. */
          wagePreset: { col: 'k_wage', name: 'الأجرة', unit: 'ج.م', item: 'k_item', weight: 'k_weight', karat: 'k_k', div: 21 },
          columns: [
            { id: 'k_date', name: 'التاريخ', type: 'date' },
            { id: 'k_name', name: 'اسم التاجر', type: 'text' },
            { id: 'k_phone', name: 'الهاتف', type: 'text' },
            { id: 'k_item', name: 'الصنف', type: 'text' },
            { id: 'k_weight', name: 'وزن الكسر', type: 'number', unit: 'جم', total: true },
            { id: 'k_k', name: 'العيار', type: 'select', options: KARATS.slice() },
            { id: 'k_price', name: 'سعر الجرام', type: 'currency', unit: 'ج.م', total: false },
            { id: 'k_value', name: 'القيمة', type: 'currency', unit: 'ج.م', total: true },
            { id: 'k_paid', name: 'المدفوع', type: 'currency', unit: 'ج.م', total: true },
            { id: 'k_wage', name: 'الأجرة', type: 'currency', unit: 'ج.م', total: true, formula: { kind: 'traderWage', item: 'k_item', weight: 'k_weight', karat: 'k_k', div: 21 } },
            { id: 'k_notes', name: 'ملاحظات', type: 'note' }
          ],
          net: { plus: 'k_value', minus: 'k_paid', label: 'المتبقي على التجار', unit: 'ج.م' },
          rows: [
            {
              id: 'merchants_r2',
              cells: {
                k_date: ago(2), k_name: 'مؤسسة النور للذهب', k_phone: '01122334455', k_item: 'غوايش عيار 21',
                k_weight: '45.5', k_k: 'عيار 21', k_price: '4780', k_value: '217490', k_paid: '217490', k_notes: 'تم السداد بالكامل'
              }
            },
            {
              id: 'merchants_r6',
              cells: {
                k_date: ago(4), k_name: 'تاجر الجملة - الحسين', k_phone: '01233445566', k_item: 'سلاسل عيار 18',
                k_weight: '18.4', k_k: 'عيار 18', k_price: '4500', k_value: '82800', k_paid: '60000', k_notes: 'متبقي 22,800 ج.م'
              }
            }
          ]
        },
        {
          id: 'work',
          name: 'كسر',
          icon: 'tzjiya',
          computedPreset: { col: 'm_value', a: 'm_k', b: 'm_weight', div: 875 },
          columns: [
            { id: 'm_date', name: 'التاريخ', type: 'date' },
            { id: 'm_name', name: 'اسم التاجر', type: 'text' },
            { id: 'm_phone', name: 'الهاتف', type: 'text' },
            { id: 'm_item', name: 'الصنف', type: 'text' },
            { id: 'm_weight', name: 'وزن الذهب', type: 'number', unit: 'جم', total: true },
            { id: 'm_k', name: 'العيار', type: 'select', options: KARATS.slice() },
            { id: 'm_price', name: 'سعر الجرام', type: 'currency', unit: 'ج.م', total: false },
            { id: 'm_value', name: 'القيمة', type: 'currency', unit: 'ج.م', total: true, formula: { a: 'm_k', b: 'm_weight', div: 875 } },
            { id: 'm_paid', name: 'المدفوع', type: 'currency', unit: 'ج.م', total: true },
            { id: 'm_notes', name: 'ملاحظات', type: 'note' }
          ],
          net: { plus: 'm_value', minus: 'm_paid', label: 'المتبقي على التجار', unit: 'ج.م' },
          rows: [
            {
              id: 'merchants_r1',
              cells: {
                m_date: ago(1), m_name: 'الحاج عبد الرحمن', m_phone: '01001234567', m_item: 'سبائك عيار 24',
                m_weight: '100', m_k: 'عيار 24', m_price: '4850', m_value: '2.74', m_paid: '1.5', m_notes: 'الباقي خلال أسبوع'
              }
            },
            {
              id: 'merchants_r3',
              cells: {
                m_date: ago(3), m_name: 'تاجر الجملة - الحسين', m_phone: '01233445566', m_item: 'ذهب جديد عيار 18',
                m_weight: '30', m_k: 'عيار 18', m_price: '4520', m_value: '0.62', m_paid: '0.25', m_notes: 'دفعة أولى من الحساب'
              }
            },
            {
              id: 'merchants_r4',
              cells: {
                m_date: ago(5), m_name: 'ورشة الأمانة', m_phone: '01555667788', m_item: 'تشغيل سبك عيار 21',
                m_weight: '60', m_k: 'عيار 21', m_price: '4800', m_value: '1.44', m_paid: '1', m_notes: 'توريد 50 جم'
              }
            },
            {
              id: 'merchants_r5',
              cells: {
                m_date: ago(7), m_name: 'معرض الياقوت', m_phone: '01099887766', m_item: 'مشغولات عيار 21',
                m_weight: '22.75', m_k: 'عيار 21', m_price: '5050', m_value: '0.55', m_paid: '0.55', m_notes: 'فاتورة 118'
              }
            }
          ]
        }
      ]
    },
    {
      /* صفحة مستقلة للتجار: بيانات التاجر وأجرة الصنف (مبلغ مالي بالجنيه).
         ترتيبها هنا هو ترتيبها في القائمة الجانبية وآخر ورقة في التصدير. */
      id: 'traders',
      name: 'التجار',
      icon: 'traders',
      tag: 'بيانات التجار وأجور الأصناف',
      desc: 'صفحة مستقلة لبيانات التجار: اسم التاجر، رقم الموبايل، نوع الصنف، وأجرة الصنف (بالجنيه المصري).',
      accent: '#3f6ea5', accentSoft: '#e7eef8', accentInk: '#294b73',
      columns: [
        { id: 'tr_name', name: 'اسم التاجر', type: 'text' },
        { id: 'tr_phone', name: 'رقم الموبايل', type: 'text' },
        { id: 'tr_item', name: 'نوع الصنف', type: 'text' },
        { id: 'tr_wage', name: 'أجرة الصنف', type: 'currency', unit: 'ج.م', total: true }
      ],
      net: null,
      rows: [
        {
          id: 'traders_r1',
          cells: {
            tr_name: 'الحاج عبد الرحمن', tr_phone: '01001234567',
            tr_item: 'سبائك عيار 24', tr_wage: '150'
          }
        },
        {
          id: 'traders_r2',
          cells: {
            tr_name: 'مؤسسة النور للذهب', tr_phone: '01122334455',
            tr_item: 'غوايش عيار 21', tr_wage: '120'
          }
        },
        {
          id: 'traders_r3',
          cells: {
            tr_name: 'تاجر الجملة - الحسين', tr_phone: '01233445566',
            tr_item: 'سلاسل عيار 18', tr_wage: '100'
          }
        },
        {
          id: 'traders_r4',
          cells: {
            tr_name: 'ورشة الأمانة', tr_phone: '01555667788',
            tr_item: 'خواتم عيار 21', tr_wage: '90'
          }
        }
      ]
    }
  );

  S.createDefaultState = function () {
    const now = Date.now();
    const ledgers = {};
    S.LEDGER_DEFS.forEach((def) => {
      ledgers[def.id] = S.deepClone(def);
      S.tablesOf(ledgers[def.id]).forEach((table) => { S.recalcTable(table); });
    });
    return {
      app: S.APP_TAG,
      version: S.APP_VERSION,
      activeLedgerId: S.LEDGER_DEFS[0].id,
      activeTrader: '',
      meta: {
        createdAt: now,
        updatedAt: now,
        lastSaved: null,
        sample: true,
        noticeDismissed: false
      },
      security: { users: [] },
      ledgers
    };
  };
})(window.Sagha = window.Sagha || {});
