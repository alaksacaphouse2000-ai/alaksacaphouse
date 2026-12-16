import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, signedUrls, taka, bnNum, bnDigits, bnDate, daysSince, errorText, compressImage, cleanPhone, BUCKET, isStoredPhoto } from '../lib.js'
import { loadShop, useShop } from '../shop.js'
import { ConfirmDelete, ErrorNote, Icon, Loading, Screen, Thumb, Toast } from '../components/ui.jsx'
import { destroyProduct } from './Products.jsx'
import { usePin, mustChange } from '../pin.jsx'
import { isOldDue } from './Dues.jsx'

function useFlash() {
  const [toast, setToast] = useState('')
  const flash = (t) => { setToast(t); setTimeout(() => setToast(''), 2400) }
  return [toast, flash]
}

// ---------- কাজের খাতা ----------
export function Activity() {
  const [rows, setRows] = useState(null)
  const [who, setWho] = useState('')
  const [limit, setLimit] = useState(100)

  useEffect(() => {
    supabase.from('activity_log').select('id, actor_name, action, entity, summary, created_at')
      .order('created_at', { ascending: false }).limit(limit)
      .then(({ data }) => setRows(data || []))
  }, [limit])

  const people = useMemo(() => [...new Set((rows || []).map((r) => r.actor_name))], [rows])
  const shown = (rows || []).filter((r) => !who || r.actor_name === who)
  let lastDay = ''

  return (
    <Screen title="কাজের খাতা" back="/admin">
      <p className="hint">কে কখন কী যোগ করেছে, বদলেছে বা মুছেছে। সবার আগে সবচেয়ে নতুন কাজ।</p>
      {people.length > 1 && (
        <div className="chips" role="group" aria-label="লোক বাছাই">
          <button type="button" className={'chip' + (!who ? ' on' : '')} onClick={() => setWho('')}>সবাই</button>
          {people.map((p) => <button key={p} type="button" className={'chip' + (who === p ? ' on' : '')} onClick={() => setWho(p)}>{p}</button>)}
        </div>
      )}
      {!rows ? <Loading /> : shown.length === 0 ? (
        <div className="card empty-note">এখনো কোনো কাজ লেখা হয়নি। পণ্য, কাস্টমার বা বাকি যোগ করলে এখানে দেখা যাবে।</div>
      ) : (
        <div className="list">
          {shown.map((r) => {
            const day = bnDate(r.created_at)
            const head = day !== lastDay ? day : null
            lastDay = day
            return (
              <div key={r.id}>
                {head && <div className="day-head">{head}</div>}
                <div className="row">
                  <span className="avatar" aria-hidden="true">{(r.actor_name || '?').trim()[0]}</span>
                  <span className="grow">
                    <span className="title" style={{ fontSize: 15 }}>{r.action}</span>
                    <span className="sub" style={{ color: 'var(--ink-2)' }}>{bnDigits(r.summary)}</span>
                    <span className="sub">{r.actor_name} · {new Date(r.created_at).toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })}</span>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {rows && rows.length >= limit && (
        <button type="button" className="btn white" onClick={() => setLimit((l) => l + 100)}>আরও পুরোনো কাজ দেখুন</button>
      )}
    </Screen>
  )
}

// ---------- রিসাইকেল বিন ----------
export function Trash() {
  const [products, setProducts] = useState(null)
  const [customers, setCustomers] = useState(null)
  const [urls, setUrls] = useState({})
  const [confirm, setConfirm] = useState(null) // { kind, item }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, flash] = useFlash()
  const askPin = usePin()

  const load = useCallback(async () => {
    // ৩০ দিনের বেশি পুরোনোগুলো নিজে থেকে স্থায়ীভাবে মুছে যায়
    const { data: gone } = await supabase.rpc('purge_trash')
    const stored = (gone || []).map((g) => (typeof g === 'string' ? g : g.purge_trash)).filter(isStoredPhoto)
    if (stored.length) await supabase.storage.from(BUCKET).remove(stored)

    const [p, c] = await Promise.all([
      supabase.from('products').select('id, title, sell_price, deleted_at, product_photos(path, position)').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }),
      supabase.from('customers').select('id, name, phone, deleted_at').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }),
    ])
    const list = (p.data || []).map((x) => ({ ...x, cover: [...x.product_photos].sort((a, b) => a.position - b.position)[0]?.path }))
    setProducts(list)
    setCustomers(c.data || [])
    setUrls(await signedUrls(list.map((x) => x.cover)))
  }, [])

  useEffect(() => { load() }, [load])

  async function restore(kind, item) {
    const { error: err } = await supabase.rpc('restore_from_trash', { p_kind: kind, p_id: item.id })
    if (err) { setError(errorText(err)); return }
    flash(`${kind === 'product' ? item.title : item.name} ফেরত আনা হয়েছে`)
    load()
  }

  async function destroy() {
    if (!(await askPin('স্থায়ীভাবে মুছতে'))) return
    setBusy(true)
    try {
      if (confirm.kind === 'product') await destroyProduct(confirm.item)
      else {
        const { data: changed, error: err } = await supabase.from('customers').delete().eq('id', confirm.item.id).select('id')
        if (err) throw err
        mustChange(changed)
      }
      flash('স্থায়ীভাবে মুছে ফেলা হয়েছে')
      load()
    } catch (err) {
      setError(errorText(err))
    }
    setConfirm(null)
    setBusy(false)
  }

  const left = (d) => Math.max(0, 30 - (daysSince(d) || 0))
  const empty = products && customers && products.length + customers.length === 0

  return (
    <Screen title="রিসাইকেল বিন" back="/admin">
      <p className="hint">মুছে ফেলা পণ্য আর কাস্টমার এখানে ৩০ দিন থাকে। এর মধ্যে “ফেরত আনুন” চাপলে আগের মতো হয়ে যাবে। ৩০ দিন পর নিজে থেকে স্থায়ীভাবে মুছে যায়।</p>
      <ErrorNote>{error}</ErrorNote>
      {!products || !customers ? <Loading /> : empty ? (
        <div className="card empty-note">রিসাইকেল বিন খালি।</div>
      ) : (
        <>
          {products.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 className="h2">পণ্য ({bnNum(products.length)}টি)</h2>
              <div className="list">
                {products.map((p) => (
                  <div key={p.id} className="row">
                    <Thumb url={urls[p.cover]} size={52} />
                    <span className="grow"><span className="title">{p.title}</span><span className="sub">আর {bnNum(left(p.deleted_at))} দিন থাকবে</span></span>
                    <button type="button" className="btn small" onClick={() => restore('product', p)}>ফেরত আনুন</button>
                    <button type="button" className="icon-btn rose" aria-label={`${p.title} স্থায়ীভাবে মুছুন`} onClick={() => setConfirm({ kind: 'product', item: p })}><Icon name="trash" size={18} /></button>
                  </div>
                ))}
              </div>
            </section>
          )}
          {customers.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 className="h2">কাস্টমার ({bnNum(customers.length)} জন)</h2>
              <div className="list">
                {customers.map((c) => (
                  <div key={c.id} className="row">
                    <span className="avatar" aria-hidden="true">{c.name.trim()[0]}</span>
                    <span className="grow"><span className="title">{c.name}</span><span className="sub">আর {bnNum(left(c.deleted_at))} দিন থাকবে</span></span>
                    <button type="button" className="btn small" onClick={() => restore('customer', c)}>ফেরত আনুন</button>
                    <button type="button" className="icon-btn rose" aria-label={`${c.name} স্থায়ীভাবে মুছুন`} onClick={() => setConfirm({ kind: 'customer', item: c })}><Icon name="trash" size={18} /></button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <ConfirmDelete open={!!confirm} busy={busy} onClose={() => setConfirm(null)} onConfirm={destroy}
        title="স্থায়ীভাবে মুছে ফেলবেন?"
        text={confirm ? `${confirm.kind === 'product' ? `“${confirm.item.title}” আর এর সব ছবি` : `${confirm.item.name} আর তার সব বাকির হিসাব`} চিরতরে মুছে যাবে। এরপর আর ফেরত আনা যাবে না।` : ''} />
      <Toast text={toast} />
    </Screen>
  )
}

// ---------- সংক্ষিপ্ত হিসাব ----------
export function Reports() {
  const [data, setData] = useState(null)

  useEffect(() => {
    const monthStart = new Date(); monthStart.setDate(1)
    const ms = monthStart.toISOString().slice(0, 10)
    Promise.all([
      supabase.from('categories').select('id, name, position').order('position'),
      supabase.from('products').select('category_id, buy_price, sell_price').is('deleted_at', null),
      supabase.from('customer_balances').select('id, balance, last_payment, created_at'),
      supabase.from('due_entries').select('kind, amount').gte('entry_date', ms),
    ]).then(([c, p, b, m]) => setData({ cats: c.data || [], prods: p.data || [], bals: b.data || [], month: m.data || [] }))
  }, [])

  if (!data) return <Screen title="সংক্ষিপ্ত হিসাব" back="/admin"><Loading /></Screen>

  const buy = data.prods.reduce((s, p) => s + Number(p.buy_price), 0)
  const sell = data.prods.reduce((s, p) => s + Number(p.sell_price), 0)
  const owing = data.bals.filter((b) => Number(b.balance) > 0)
  const due = owing.reduce((s, b) => s + Number(b.balance), 0)
  const old = data.bals.filter(isOldDue)
  const oldSum = old.reduce((s, b) => s + Number(b.balance), 0)
  const mDue = data.month.filter((x) => x.kind === 'due').reduce((s, x) => s + Number(x.amount), 0)
  const mPay = data.month.filter((x) => x.kind === 'payment').reduce((s, x) => s + Number(x.amount), 0)
  const byCat = data.cats.map((c) => {
    const list = data.prods.filter((p) => p.category_id === c.id)
    return { ...c, n: list.length, sell: list.reduce((s, p) => s + Number(p.sell_price), 0) }
  })
  const maxN = Math.max(1, ...byCat.map((c) => c.n))
  const month = new Date().toLocaleDateString('bn-BD', { month: 'long' })

  return (
    <Screen title="সংক্ষিপ্ত হিসাব" back="/admin">
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 className="h2">পণ্য</h2>
        <div className="stat-grid">
          <div className="card stat"><span className="sub">মোট পণ্য</span><span className="v">{bnNum(data.prods.length)}টি</span></div>
          <div className="card stat"><span className="sub">গড় লাভ (প্রতি পণ্যে)</span><span className="v" style={{ color: 'var(--gold-text)' }}>{taka(data.prods.length ? (sell - buy) / data.prods.length : 0)}</span></div>
          <div className="card stat"><span className="sub">সব পণ্যের কেনা দাম যোগ</span><span className="v">{taka(buy)}</span></div>
          <div className="card stat"><span className="sub">সব পণ্যের বিক্রয় দাম যোগ</span><span className="v money tile">{taka(sell)}</span></div>
        </div>
        <p className="hint">স্টকের সংখ্যা রাখা হয় না, তাই এগুলো প্রতিটি পণ্যের একটি করে ধরে হিসাব।</p>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 className="h2">ক্যাটাগরি অনুযায়ী পণ্য</h2>
        <div className="list">
          {byCat.map((c) => (
            <Link key={c.id} to={`/products?cat=${c.id}`} className="row" style={{ gap: 10 }}>
              <span style={{ width: 110, flex: 'none', fontSize: 15 }}>{c.name}</span>
              <span className="bar"><span style={{ width: `${(c.n / maxN) * 100}%` }} /></span>
              <span style={{ width: 44, flex: 'none', textAlign: 'right', fontWeight: 600 }}>{bnNum(c.n)}টি</span>
            </Link>
          ))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 className="h2">বাকি</h2>
        <div className="stat-grid">
          <Link to="/dues?filter=due" className="card stat"><span className="sub">মোট পাওনা</span><span className="v money red">{taka(due)}</span><span className="sub">{bnNum(owing.length)} জনের কাছে</span></Link>
          <Link to="/dues?filter=old" className="card stat"><span className="sub">পুরোনো বাকি (৩০ দিন+)</span><span className="v money red">{taka(oldSum)}</span><span className="sub">{bnNum(old.length)} জনের কাছে</span></Link>
          <div className="card stat"><span className="sub">{month} মাসে নতুন বাকি</span><span className="v">{taka(mDue)}</span></div>
          <div className="card stat"><span className="sub">{month} মাসে আদায়</span><span className="v money tile">{taka(mPay)}</span></div>
        </div>
      </section>
    </Screen>
  )
}

// ---------- দোকানের তথ্য ----------
export function ShopSettings() {
  const shop = useShop()
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [logo, setLogo] = useState(null) // { file, url }
  const [useAppLogo, setUseAppLogo] = useState(false) // নিজের লোগো সরিয়ে অ্যাপের লোগোতে ফেরা
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, flash] = useFlash()
  const fileRef = useRef(null)

  useEffect(() => {
    loadShop(true).then((s) => { setName(s.name); setAddress(s.address); setPhone(s.phone); setReady(true) })
  }, [])

  async function save(e) {
    e.preventDefault()
    if (!name.trim()) { setError('দোকানের নাম লিখুন।'); return }
    setBusy(true)
    setError('')
    try {
      const update = { name: name.trim(), address: address.trim(), phone: cleanPhone(phone), updated_at: new Date().toISOString() }
      if (logo) {
        const blob = await compressImage(logo.file, 600, 0.9)
        const path = `shop/logo-${crypto.randomUUID()}.jpg`
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
        if (upErr) throw upErr
        update.logo_path = path
      } else if (useAppLogo) {
        update.logo_path = null
      }
      const { error: err } = await supabase.from('shop_settings').update(update).eq('id', 1)
      if (err) throw err
      if ((logo || useAppLogo) && shop.logo_path && isStoredPhoto(shop.logo_path)) await supabase.storage.from(BUCKET).remove([shop.logo_path])
      setLogo(null)
      setUseAppLogo(false)
      await loadShop(true)
      flash('দোকানের তথ্য সংরক্ষণ হয়েছে')
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  if (!ready) return <Screen title="দোকানের তথ্য" back="/admin"><Loading /></Screen>
  const custom = logo?.url || (!useAppLogo && shop.logo_url)
  const logoUrl = custom || '/icon.svg'

  return (
    <Screen title="দোকানের তথ্য" back="/admin">
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} noValidate>
        <p className="hint">এই তথ্য হোম পাতায়, দামের তালিকায় আর বাকির তাগাদার বার্তায় দেখাবে।</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src={logoUrl} alt="দোকানের লোগো" className="logo-preview" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
            <span className="sub">{custom ? 'নিজের দেওয়া লোগো' : 'অ্যাপের লোগো'}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn small soft" onClick={() => fileRef.current?.click()}>নতুন লোগো দিন</button>
              {custom && <button type="button" className="btn small soft" onClick={() => { setLogo(null); setUseAppLogo(true) }}>অ্যাপের লোগো ব্যবহার করুন</button>}
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (f) { setLogo({ file: f, url: URL.createObjectURL(f) }); setUseAppLogo(false) }
          }} />
        </div>
        <label className="field">দোকানের নাম<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">ঠিকানা<input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="যেমন: বাজার রোড, ইসলামপুর" /></label>
        <label className="field">দোকানের মোবাইল নম্বর<input type="tel" inputMode="numeric" value={phone ? bnDigits(phone) : ''} onChange={(e) => setPhone(e.target.value)} placeholder="০১XXXXXXXXX" /></label>
        {(logo || useAppLogo) && <p className="hint" style={{ fontSize: 13 }}>লোগো বদলাবে “সংরক্ষণ করুন” চাপার পর।</p>}
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary block" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
      </form>
      <Toast text={toast} />
    </Screen>
  )
}
