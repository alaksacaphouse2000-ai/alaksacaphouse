import { useEffect, useMemo, useState } from 'react'
import { supabase, signedUrls, taka, bnDigits, bnDate, bnNum, isNativeApp } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { useShop } from '../shop.js'
import { BackButton, Icon, Loading } from '../components/ui.jsx'

// কাস্টমারকে দেখানোর মতো ছবিসহ দামের তালিকা; প্রিন্ট বা PDF করা যায়
export default function PriceList() {
  const { isOwner } = useAuth()
  const shop = useShop()
  const [cats, setCats] = useState([])
  const [products, setProducts] = useState(null)
  const [urls, setUrls] = useState({})
  const [catId, setCatId] = useState('')
  const [showBuy, setShowBuy] = useState(false)
  const [showPhotos, setShowPhotos] = useState(true)

  useEffect(() => {
    supabase.from('categories').select('id, name, position, subcategories(id, name, position)').order('position')
      .then(({ data }) => setCats(data || []))
    supabase.from('products').select('id, title, buy_price, sell_price, category_id, subcategory_id, product_photos(path, position)')
      .is('deleted_at', null).order('title')
      .then(async ({ data }) => {
        const list = (data || []).map((p) => ({ ...p, cover: [...p.product_photos].sort((a, b) => a.position - b.position)[0]?.path }))
        setProducts(list)
        setUrls(await signedUrls(list.map((p) => p.cover)))
      })
  }, [])

  // মূল ক্যাটাগরি ধরে ভাগ; ভেতরে সাব ক্যাটাগরির ক্রমে সাজানো, যাতে এক সারিতে অনেকগুলো পণ্য বসে
  const groups = useMemo(() => {
    if (!products) return []
    const out = []
    const known = new Set()
    for (const c of cats) {
      known.add(c.id)
      if (catId && String(c.id) !== String(catId)) continue
      const subs = [...c.subcategories].sort((a, b) => a.position - b.position)
      const subName = Object.fromEntries(subs.map((x) => [x.id, x.name]))
      const order = Object.fromEntries(subs.map((x, i) => [x.id, i]))
      const items = products.filter((p) => p.category_id === c.id)
        .map((p) => ({ ...p, sub: subName[p.subcategory_id] || '' }))
        .sort((a, b) => (order[a.subcategory_id] ?? 999) - (order[b.subcategory_id] ?? 999) || a.title.localeCompare(b.title, 'bn'))
      if (items.length) out.push({ key: c.id, title: c.name, items })
    }
    if (!catId) {
      const rest = products.filter((p) => !known.has(p.category_id)).map((p) => ({ ...p, sub: '' }))
      if (rest.length) out.push({ key: 'other', title: 'অন্যান্য', items: rest })
    }
    return out
  }, [cats, products, catId])

  return (
    <div className="screen price-list">
      <header className="topbar no-print" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <BackButton to="/admin" />
          <h1>দামের তালিকা</h1>
          {isNativeApp()
            ? <button type="button" className="btn small" onClick={() => window.Capacitor.Plugins.Share.share({ title: 'দামের তালিকা', url: window.location.href })}><Icon name="printer" size={18} color="#fff" />Chrome-এ খুলুন</button>
            : <button type="button" className="btn small" onClick={() => window.print()}><Icon name="printer" size={18} color="#fff" />প্রিন্ট / PDF</button>}
        </div>
        <div className="two">
          <label className="field">ক্যাটাগরি
            <select value={catId} onChange={(e) => setCatId(e.target.value)}>
              <option value="">সব ক্যাটাগরি</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <div className="field">দেখাবে
            <label className="check"><input type="checkbox" checked={showPhotos} onChange={(e) => setShowPhotos(e.target.checked)} />ছবি</label>
            {isOwner && <label className="check"><input type="checkbox" checked={showBuy} onChange={(e) => setShowBuy(e.target.checked)} />কেনা দাম</label>}
          </div>
        </div>
        <p className="hint">{isNativeApp()
          ? 'অ্যাপ থেকে সরাসরি প্রিন্ট হয় না। “Chrome-এ খুলুন” চেপে Chrome বেছে নিন, সেখানে লগইন করে প্রিন্ট বা PDF করুন।'
          : '“প্রিন্ট / PDF” চাপার পর প্রিন্টারের জায়গায় “Save as PDF” বেছে নিলে PDF ফাইল হবে।'}</p>
      </header>

      <main className="content print-sheet">
        <div className="pl-head">
          <img src={shop.logo_url || '/icon.svg'} alt="" className="pl-logo" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="pl-name">{shop.name}</div>
            <div className="sub">{[shop.address, shop.phone && bnDigits(shop.phone)].filter(Boolean).join(' · ')}</div>
          </div>
          <div className="pl-when">
            <b>দামের তালিকা</b>
            <span className="sub">{bnDate(new Date())}</span>
          </div>
        </div>
        {!products ? <Loading /> : groups.length === 0 ? (
          <div className="card empty-note">এই ক্যাটাগরিতে কোনো পণ্য নেই।</div>
        ) : showPhotos ? groups.map((g) => (
          <section key={g.key} className="pl-group">
            <h2 className="pl-cat">{g.title} <span>· {bnNum(g.items.length)}টি পণ্য</span></h2>
            <div className="pl-grid">
              {g.items.map((p) => (
                <div key={p.id} className="pl-item">
                  {urls[p.cover] ? <img src={urls[p.cover]} alt="" /> : <span className="pl-noimg">ছবি নেই</span>}
                  {p.sub && <span className="pl-sub">{p.sub}</span>}
                  <span className="pl-title">{p.title}</span>
                  <span className="pl-price">{taka(p.sell_price)}</span>
                  {showBuy && <span className="sub">কেনা {taka(p.buy_price)}</span>}
                </div>
              ))}
            </div>
          </section>
        )) : (
          <div className="pl-tables">
            {groups.map((g) => (
              <table key={g.key} className="pl-table">
                <thead>
                  <tr><th colSpan={showBuy ? 3 : 2}>{g.title} <span>· {bnNum(g.items.length)}টি পণ্য</span></th></tr>
                </thead>
                <tbody>
                  {g.items.map((p) => (
                    <tr key={p.id}>
                      <td>{p.title}{p.sub && <span className="pl-sub"> · {p.sub}</span>}</td>
                      {showBuy && <td className="num muted">কেনা {taka(p.buy_price)}</td>}
                      <td className="num">{taka(p.sell_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        )}
        {products && groups.length > 0 && (
          <div className="pl-foot">
            <span>দাম পরিবর্তন হতে পারে · টুপি, আতর, তসবিহ ও ইসলামিক পণ্য</span>
            <span>মোট {bnNum(groups.reduce((n, g) => n + g.items.length, 0))}টি পণ্য</span>
          </div>
        )}
      </main>
    </div>
  )
}
