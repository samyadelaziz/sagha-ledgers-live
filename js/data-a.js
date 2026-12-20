/* دفاتر الصاغة — sample ledgers (part 1): اليوميه، السبك، التزجيه */
(function (S) {
  'use strict';
  const ago = S.daysAgo;
  const KARATS = ['عيار 24', 'عيار 21', 'عيار 18', 'عيار 14'];

  S.LEDGER_DEFS = [
    {
      id: 'daily',
      name: 'دفتر اليوميه',
      icon: 'daily',
      tag: 'الحركة اليومية',
      desc: 'سجل يومي لكل ما يدخل ويخرج من الورشة: استلام الذهب من العملاء، التسليمات، العيار، والأجور.',
      accent: '#b4862f', accentSoft: '#f6ecd6', accentInk: '#7b5818',
      columns: [
        { id: 'd_date', name: 'التاريخ', type: 'date' },
        { id: 'd_desc', name: 'البيان', type: 'text' },
        { id: 'd_party', name: 'العميل / الجهة', type: 'text' },
        { id: 'd_in', name: 'الوارد', type: 'number', unit: 'جم', total: true },
        { id: 'd_out', name: 'الصادر', type: 'number', unit: 'جم', total: true },
        { id: 'd_k', name: 'العيار', type: 'select', options: KARATS.slice() },
        { id: 'd_wage', name: 'الأجرة', type: 'currency', unit: 'ج.م', total: true },
        { id: 'd_notes', name: 'ملاحظات', type: 'note' }
      ],
      net: { plus: 'd_in', minus: 'd_out', label: 'صافي حركة الذهب', unit: 'جم' },
      rows: [
        {
          id: 'daily_r1',
          cells: {
            d_date: ago(0), d_desc: 'استلام ذهب من العميل أحمد منصور لتنفيذ غويشة', d_party: 'أحمد منصور',
            d_in: '24.5', d_out: '', d_k: 'عيار 21', d_wage: '1450', d_notes: 'التسليم بعد 3 أيام'
          }
        },
        {
          id: 'daily_r2',
          cells: {
            d_date: ago(1), d_desc: 'تسليم غويشة عيار 21 للعميل أحمد منصور', d_party: 'أحمد منصور',
            d_in: '', d_out: '23.8', d_k: 'عيار 21', d_wage: '1450', d_notes: 'فاتورة رقم 1042'
          }
        },
        {
          id: 'daily_r3',
          cells: {
            d_date: ago(1), d_desc: 'شراء كسر ذهب من السوق', d_party: 'ورشة النور',
            d_in: '15.25', d_out: '', d_k: 'عيار 18', d_wage: '', d_notes: 'سعر الجرام 4,850 ج.م'
          }
        },
        {
          id: 'daily_r4',
          cells: {
            d_date: ago(2), d_desc: 'تسليم عقد عيار 18 للعميلة سلمى حسن', d_party: 'سلمى حسن',
            d_in: '', d_out: '8.4', d_k: 'عيار 18', d_wage: '2200', d_notes: 'فاتورة رقم 1043'
          }
        },
        {
          id: 'daily_r5',
          cells: {
            d_date: ago(3), d_desc: 'استلام دفعة عيار 24 لتشغيل السبك', d_party: 'تاجر الجملة - الحسين',
            d_in: '50', d_out: '', d_k: 'عيار 24', d_wage: '', d_notes: 'دفعة رقم 27'
          }
        }
      ]
    },
    {
      id: 'casting',
      name: 'دفتر السبك',
      icon: 'cast',
      tag: 'مرحلة السبك',
      desc: 'متابعة عمليات السبك لكل صائغ: الوزن المُسلَّم، وزن الناتج، الفاقد، وأجرة السبك.',
      accent: '#bf693b', accentSoft: '#fbe8dd', accentInk: '#884323',
      columns: [
        { id: 'c_date', name: 'التاريخ', type: 'date' },
        { id: 'c_maker', name: 'الصائغ / السباك', type: 'text' },
        { id: 'c_item', name: 'الصنف', type: 'text' },
        { id: 'c_in', name: 'وزن المُسلَّم', type: 'number', unit: 'جم', total: true },
        { id: 'c_k', name: 'العيار', type: 'select', options: KARATS.slice() },
        { id: 'c_out', name: 'وزن الناتج', type: 'number', unit: 'جم', total: true },
        { id: 'c_loss', name: 'الفاقد', type: 'number', unit: 'جم', total: true },
        { id: 'c_wage', name: 'الأجرة', type: 'currency', unit: 'ج.م', total: true },
        { id: 'c_notes', name: 'ملاحظات', type: 'note' }
      ],
      net: null,
      rows: [
        {
          id: 'casting_r1',
          cells: {
            c_date: ago(1), c_maker: 'أسطى محمود', c_item: 'سبائك تشغيل - دفعة 27',
            c_in: '50', c_k: 'عيار 24', c_out: '49.65', c_loss: '0.35', c_wage: '600', c_notes: 'تسليم لورشة التشكيل'
          }
        },
        {
          id: 'casting_r2',
          cells: {
            c_date: ago(2), c_maker: 'أسطى محمود', c_item: 'غوايش عيار 21',
            c_in: '38.2', c_k: 'عيار 21', c_out: '37.9', c_loss: '0.3', c_wage: '800', c_notes: ''
          }
        },
        {
          id: 'casting_r3',
          cells: {
            c_date: ago(3), c_maker: 'ورشة الأمانة', c_item: 'خواتم عيار 18',
            c_in: '22.5', c_k: 'عيار 18', c_out: '22.2', c_loss: '0.3', c_wage: '550', c_notes: 'تم الوزن بعد التنظيف'
          }
        },
        {
          id: 'casting_r4',
          cells: {
            c_date: ago(5), c_maker: 'أسطى سيد', c_item: 'سلاسل عيار 21',
            c_in: '31.75', c_k: 'عيار 21', c_out: '31.55', c_loss: '0.2', c_wage: '900', c_notes: ''
          }
        }
      ]
    },
    {
      id: 'tazjiya',
      name: 'دفتر التزجيه',
      icon: 'tazjiya',
      tag: 'مرحلة التزجيه',
      desc: 'تسجيل مراحل التزجيه والتجهيز: الوزن قبل وبعد، الفاقد، والأجرة المستحقة لكل قطعة.',
      accent: '#2b837b', accentSoft: '#e2f2ef', accentInk: '#195d58',
      columns: [
        { id: 't_date', name: 'التاريخ', type: 'date' },
        { id: 't_worker', name: 'المسؤول', type: 'text' },
        { id: 't_item', name: 'الصنف', type: 'text' },
        { id: 't_before', name: 'وزن قبل التزجيه', type: 'number', unit: 'جم', total: true },
        { id: 't_k', name: 'العيار', type: 'select', options: KARATS.slice() },
        { id: 't_after', name: 'وزن بعد التزجيه', type: 'number', unit: 'جم', total: true },
        { id: 't_loss', name: 'الفاقد', type: 'number', unit: 'جم', total: true },
        { id: 't_wage', name: 'الأجرة', type: 'currency', unit: 'ج.م', total: true },
        { id: 't_notes', name: 'ملاحظات', type: 'note' }
      ],
      net: null,
      rows: [
        {
          id: 'tazjiya_r1',
          cells: {
            t_date: ago(1), t_worker: 'أسطى محمود', t_item: 'دفعة غوايش عيار 21',
            t_before: '95', t_k: 'عيار 21', t_after: '94.4', t_loss: '0.6', t_wage: '900', t_notes: 'تسليم لمرحلة الجلا'
          }
        },
        {
          id: 'tazjiya_r2',
          cells: {
            t_date: ago(2), t_worker: 'أسطى سيد', t_item: 'سلاسل عيار 18',
            t_before: '42.3', t_k: 'عيار 18', t_after: '42.05', t_loss: '0.25', t_wage: '500', t_notes: ''
          }
        },
        {
          id: 'tazjiya_r3',
          cells: {
            t_date: ago(4), t_worker: 'ورشة الأمانة', t_item: 'خواتم عيار 21',
            t_before: '28.6', t_k: 'عيار 21', t_after: '28.35', t_loss: '0.25', t_wage: '380', t_notes: 'مراجعة المقاسات'
          }
        },
        {
          id: 'tazjiya_r4',
          cells: {
            t_date: ago(6), t_worker: 'أسطى محمود', t_item: 'تعاليق عيار 18',
            t_before: '18.9', t_k: 'عيار 18', t_after: '18.7', t_loss: '0.2', t_wage: '260', t_notes: ''
          }
        }
      ]
    }
  ];
})(window.Sagha = window.Sagha || {});
