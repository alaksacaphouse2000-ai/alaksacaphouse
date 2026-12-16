import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase, signedUrls, taka, errorText, parseAmount, toAscii, bnDigits, bnDate } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { ConfirmDelete, ErrorNote, Icon, Loading, Modal, PasswordInput, Screen, Toast, useGoBack } from '../components/ui.jsx'
import { deleteProduct } from './Products.jsx'
import { usePin } from '../pin.jsx'

export default function ProductDetail() {
  const { id } = useParams()
  const { isOwner } = useAuth()
  const askPin = usePin()
  const [p, setP] = useState(null)
  const [urls, setUrls] = useState({})
  const [active, setActive] = useState(0)
  const [missing, setMissing] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [priceOpen, setPriceOpen] = useState(false)

  const goBack = useGoBack('/products')
  const load = useCallback(async () => {
    const { data } = await supabase.from('products')
      .select('id, title, description, buy_price, sell_price, category_id, subcategory_id, deleted_at, categories(name), subcategories(name), product_photos(id, path, position)')
      .eq('id', id).maybeSingle()
    if (!data || data.deleted_at) { setMissing(true); return }
    data.product_photos.sort((a, b) => a.position - b.position)
    setP(data)
    setUrls(await signedUrls(data.product_photos.map((x) => x.path)))
  }, [id])

  useEffect(() => { load() }, [load])

  async function doDelete() {
    if (!(await askPin('পণ্যটি মুছতে'))) return
    setBusy(true)
    try {
      await deleteProduct(p)
      goBack()
    } catch (err) {
      setError(errorText(err))
      setAskDelete(false)
      setBusy(false)
    }
  }

  if (missing) {
    return <Screen title="পণ্য পাওয়া যায়নি" back="/products"><div className="card empty-note">এই পণ্যটি আর নেই। হয়তো মুছে ফেলা হয়েছে।</div></Screen>
  }
  if (!p) return <Screen title="পণ্যের বিস্তারিত" back="/products"><Loading /></Screen>

  const photos = p.product_photos
  const main = photos[active]
  const profit = Number(p.sell_price) - Number(p.buy_price)

  return (
    <Screen title="পণ্যের বিস্তারিত" back={`/products${p.category_id ? `?cat=${p.category_id}${p.subcategory_id ? `&sub=${p.subcategory_id}` : ''}` : ''}`} nav={!isOwner}
      footer={isOwner && (
        <div className="bottom-bar two">
          <Link className="btn" to={`/products/${p.id}/edit`}><Icon name="edit" size={20} color="#fff" />এডিট (পিন লাগবে)</Link>
          <button type="button" className="btn outline-red" onClick={() => setAskDelete(true)}><Icon name="trash" size={20} color="#A3402B" />মুছে ফেলুন</button>
        </div>
      )}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {main && urls[main.path]
          ? <img className="gallery-main" src={urls[main.path]} alt={p.title} />
          : <div className="gallery-main thumb empty" style={{ display: 'flex' }}>{photos.length ? 'ছবি লোড হচ্ছে…' : 'এই পণ্যের কোনো ছবি নেই'}</div>}
        {photos.length > 1 && (
          <div className="gallery-thumbs">
            {photos.map((ph, i) => (
              <button key={ph.id} type="button" className={i === active ? 'on' : ''} aria-label={`ছবি ${bnDigits(i + 1)}`} onClick={() => setActive(i)}>
                {urls[ph.path] && <img src={urls[ph.path]} alt="" />}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="sub">{[p.categories?.name, p.subcategories?.name].filter(Boolean).join(' › ') || 'ক্যাটাগরি দেওয়া নেই'}</div>
        <h2 className="serif" style={{ margin: 0, fontSize: 24, lineHeight: 1.3 }}>{p.title}</h2>
        {p.description && <p className="muted-p" style={{ marginTop: 4, whiteSpace: 'pre-line' }}>{p.description}</p>}
      </div>

      <section className="card pad" aria-label="দাম" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="prices">
          <div><span className="sub">কেনা দাম</span><span className="v">{taka(p.buy_price)}</span></div>
          <div><span className="sub">বিক্রয় দাম</span><span className="v money tile">{taka(p.sell_price)}</span></div>
          <div><span className="sub">লাভ</span><span className="v" style={{ color: profit < 0 ? 'var(--red)' : 'var(--gold-text)' }}>{taka(profit)}</span></div>
        </div>
        {isOwner && (
          <button type="button" className="btn soft" style={{ minHeight: 46, fontSize: 15 }} onClick={() => setPriceOpen(true)}>
            <Icon name="lock" size={18} />দাম বদলান (পিন লাগবে)
          </button>
        )}
      </section>
      {isOwner && <PriceHistory productId={p.id} reloadKey={`${p.buy_price}-${p.sell_price}`} />}
      <ErrorNote>{error}</ErrorNote>

      <ConfirmDelete open={askDelete} busy={busy} onClose={() => setAskDelete(false)} onConfirm={doDelete}
        title="এই পণ্যটি মুছে ফেলবেন?"
        text={`“${p.title}” রিসাইকেল বিনে যাবে। ৩০ দিনের মধ্যে অ্যাডমিন পাতা থেকে ফেরত আনা যাবে, তারপর স্থায়ীভাবে মুছে যাবে।`} />

      <PriceModal open={priceOpen} product={p} onClose={() => setPriceOpen(false)}
        onDone={() => { setPriceOpen(false); setToast('দাম বদলানো হয়েছে'); setTimeout(() => setToast(''), 2200); load() }} />
      <Toast text={toast} />
    </Screen>
  )
}

function PriceModal({ open, product, onClose, onDone }) {
  const [buy, setBuy] = useState('')
  const [sell, setSell] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setBuy(String(Number(product.buy_price)))
      setSell(String(Number(product.sell_price)))
      setPin('')
      setError('')
    }
  }, [open, product])

  async function submit(e) {
    e.preventDefault()
    const b = parseAmount(buy)
    const s = parseAmount(sell)
    if (!Number.isFinite(b) || !Number.isFinite(s) || b < 0 || s < 0) { setError('সঠিক দাম লিখুন।'); return }
    const digits = toAscii(pin)
    if (!/^\d{4,6}$/.test(digits)) { setError('৪ থেকে ৬ অঙ্কের পিন দিন।'); return }
    setBusy(true)
    const { error: err } = await supabase.rpc('change_price', { p_product: product.id, p_buy: b, p_sell: s, p_pin: digits })
    setBusy(false)
    if (err) { setError(errorText(err)); setPin(''); return }
    onDone()
  }

  return (
    <Modal open={open} onClose={onClose} sheet title="দাম বদলান" labelId="price-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="two">
          <label className="field">কেনা দাম (৳)<input inputMode="decimal" value={buy} onChange={(e) => setBuy(e.target.value)} /></label>
          <label className="field">বিক্রয় দাম (৳)<input inputMode="decimal" value={sell} onChange={(e) => setSell(e.target.value)} /></label>
        </div>
        <label className="field">আপনার পিন
          <PasswordInput pin inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
        <p className="hint">শুধু মালিক দাম বদলাতে পারেন। পিন ঠিক করা না থাকলে অ্যাডমিন পাতা থেকে আগে পিন ঠিক করুন।</p>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'যাচাই হচ্ছে…' : 'দাম বদলান'}</button>
        </div>
      </form>
    </Modal>
  )
}

function PriceHistory({ productId, reloadKey }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    supabase.from('price_history').select('id, buy_price, sell_price, changed_at')
      .eq('product_id', productId).order('changed_at', { ascending: false }).limit(20)
      .then(({ data }) => setRows(data || []))
  }, [productId, reloadKey])
  if (!rows || rows.length < 2) return null
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="h2row"><h2 className="h2">দাম বদলের ইতিহাস</h2></div>
      <div className="list">
        {rows.map((r, i) => (
          <div key={r.id} className="row">
            <span className="grow">
              <span className="title" style={{ fontSize: 15 }}>কেনা {taka(r.buy_price)} · বিক্রি {taka(r.sell_price)}</span>
              <span className="sub">{bnDate(r.changed_at)}{i === rows.length - 1 ? ' · প্রথম দাম' : ''}</span>
            </span>
            {i === 0 && <span className="pill mint">এখনকার</span>}
          </div>
        ))}
      </div>
    </section>
  )
}
