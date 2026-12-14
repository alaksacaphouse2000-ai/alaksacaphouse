import { supabase, isNativeApp, shareFileInApp } from './lib.js'

const bold = (value) => ({ value, fontWeight: 'bold' })

// সব তথ্য একটি Excel ফাইলে: পণ্য, কাস্টমার ও সাপ্লায়ার, লেনদেন, আয়-ব্যয়, ক্যাটাগরি
export async function downloadBackup(shopName = 'আল আকসা ক্যাপ হাউজ') {
  const [cats, prods, custs, dues, cash] = await Promise.all([
    supabase.from('categories').select('id, name, position, subcategories(id, name, position)').order('position'),
    supabase.from('products').select('id, title, description, buy_price, sell_price, category_id, subcategory_id, created_at, deleted_at, product_photos(id)').order('id'),
    supabase.from('customer_balances').select('id, name, phone, note, balance, last_due, last_payment, party_type').order('name'),
    supabase.from('due_entries').select('id, customer_id, kind, amount, method, note, entry_date').order('entry_date'),
    supabase.from('cash_entries').select('kind, amount, category, method, note, entry_date').order('entry_date'),
  ])
  for (const r of [cats, prods, custs, dues, cash]) if (r.error) throw r.error

  const catName = {}, subName = {}
  for (const c of cats.data) {
    catName[c.id] = c.name
    for (const s of c.subcategories) subName[s.id] = s.name
  }
  const custName = Object.fromEntries(custs.data.map((c) => [c.id, c.name]))
  const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '')

  const products = [
    ['নং', 'পণ্যের নাম', 'ক্যাটাগরি', 'সাব ক্যাটাগরি', 'কেনা দাম', 'বিক্রয় দাম', 'লাভ', 'ছবির সংখ্যা', 'বিবরণ', 'যোগের তারিখ', 'অবস্থা'].map(bold),
    ...prods.data.map((p) => [
      { value: p.id, type: Number },
      { value: p.title },
      { value: catName[p.category_id] || '' },
      { value: subName[p.subcategory_id] || '' },
      { value: Number(p.buy_price), type: Number },
      { value: Number(p.sell_price), type: Number },
      { value: Number(p.sell_price) - Number(p.buy_price), type: Number },
      { value: p.product_photos.length, type: Number },
      { value: p.description || '' },
      { value: date(p.created_at) },
      { value: p.deleted_at ? 'রিসাইকেল বিনে' : 'চালু' },
    ]),
  ]
  const customers = [
    ['নাম', 'ধরন', 'মোবাইল', 'নোট', 'পাবো (+) / দেবো (−)', 'শেষ দিলাম', 'শেষ পেলাম'].map(bold),
    ...custs.data.map((c) => [
      { value: c.name }, { value: c.party_type === 'supplier' ? 'সাপ্লায়ার' : 'কাস্টমার' }, { value: c.phone || '' }, { value: c.note || '' },
      { value: Number(c.balance), type: Number }, { value: date(c.last_due) }, { value: date(c.last_payment) },
    ]),
  ]
  const entries = [
    ['তারিখ', 'নাম', 'ধরন', 'টাকা', 'মাধ্যম', 'নোট'].map(bold),
    ...dues.data.filter((d) => custName[d.customer_id]).map((d) => [
      { value: date(d.entry_date) }, { value: custName[d.customer_id] },
      { value: d.kind === 'due' ? 'দিলাম' : 'পেলাম' }, { value: Number(d.amount), type: Number }, { value: d.method || '' }, { value: d.note || '' },
    ]),
  ]
  const cashRows = [
    ['তারিখ', 'ধরন', 'খাত', 'টাকা', 'মাধ্যম', 'নোট'].map(bold),
    ...cash.data.map((x) => [
      { value: date(x.entry_date) }, { value: x.kind === 'income' ? 'আয়' : 'ব্যয়' }, { value: x.category || '' },
      { value: Number(x.amount), type: Number }, { value: x.method || '' }, { value: x.note || '' },
    ]),
  ]
  const categories = [
    ['মূল ক্যাটাগরি', 'সাব ক্যাটাগরি'].map(bold),
    ...cats.data.flatMap((c) => [...c.subcategories].sort((a, b) => a.position - b.position).map((s) => [{ value: c.name }, { value: s.name }])),
  ]

  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const stamp = new Date().toISOString().slice(0, 10)
  const fileName = `${shopName} ব্যাকআপ ${stamp}.xlsx`
  const file = writeExcelFile([
    { sheet: 'পণ্য', data: products, stickyRowsCount: 1, columns: [{ width: 6 }, { width: 30 }, { width: 16 }, { width: 18 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 8 }, { width: 40 }, { width: 12 }, { width: 14 }] },
    { sheet: 'কাস্টমার ও সাপ্লায়ার', data: customers, stickyRowsCount: 1, columns: [{ width: 24 }, { width: 12 }, { width: 16 }, { width: 24 }, { width: 16 }, { width: 12 }, { width: 12 }] },
    { sheet: 'লেনদেন', data: entries, stickyRowsCount: 1, columns: [{ width: 12 }, { width: 24 }, { width: 8 }, { width: 10 }, { width: 10 }, { width: 30 }] },
    { sheet: 'আয়-ব্যয়', data: cashRows, stickyRowsCount: 1, columns: [{ width: 12 }, { width: 8 }, { width: 18 }, { width: 10 }, { width: 10 }, { width: 30 }] },
    { sheet: 'ক্যাটাগরি', data: categories, stickyRowsCount: 1, columns: [{ width: 20 }, { width: 22 }] },
  ])
  if (isNativeApp()) await shareFileInApp(await file.toBlob(), fileName.replace(/\s+/g, '-'))
  else await file.toFile(fileName)
}
