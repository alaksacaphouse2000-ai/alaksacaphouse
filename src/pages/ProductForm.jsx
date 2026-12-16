import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, signedUrls, compressImage, errorText, parseAmount, BUCKET, bnDigits, isStoredPhoto } from '../lib.js'
import { ErrorNote, Icon, Loading, Modal, Screen } from '../components/ui.jsx'
import { usePin, mustChange } from '../pin.jsx'

const MAX_PHOTOS = 10

export default function ProductForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const askPin = usePin()

  const [cats, setCats] = useState([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [catId, setCatId] = useState(params.get('cat') || '')
  const [subId, setSubId] = useState(params.get('sub') || '')
  const [buy, setBuy] = useState('')
  const [sell, setSell] = useState('')
  const [existing, setExisting] = useState([]) // [{id, path, url}]
  const [removed, setRemoved] = useState([])
  const [added, setAdded] = useState([]) // [{key, file, url}]
  const [loading, setLoading] = useState(editing)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)

  useEffect(() => {
    supabase.from('categories').select('id, name, position, subcategories(id, name, position)').order('position')
      .then(({ data }) => setCats(data || []))
  }, [])

  useEffect(() => {
    if (!editing) return
    supabase.from('products')
      .select('id, title, description, buy_price, sell_price, category_id, subcategory_id, deleted_at, product_photos(id, path, position)')
      .eq('id', id).maybeSingle()
      .then(async ({ data }) => {
        if (!data || data.deleted_at) { navigate('/products', { replace: true }); return }
        setTitle(data.title)
        setDescription(data.description || '')
        setCatId(data.category_id ? String(data.category_id) : '')
        setSubId(data.subcategory_id ? String(data.subcategory_id) : '')
        setBuy(String(Number(data.buy_price)))
        setSell(String(Number(data.sell_price)))
        const photos = [...data.product_photos].sort((a, b) => a.position - b.position)
        const map = await signedUrls(photos.map((p) => p.path))
        setExisting(photos.map((p) => ({ ...p, url: map[p.path] })))
        setLoading(false)
      })
  }, [editing, id, navigate])

  useEffect(() => () => added.forEach((a) => URL.revokeObjectURL(a.url)), []) // eslint-disable-line

  const cat = cats.find((c) => String(c.id) === String(catId))
  const subs = cat ? [...cat.subcategories].sort((a, b) => a.position - b.position) : []
  const keptExisting = existing.filter((p) => !removed.includes(p.id))
  const total = keptExisting.length + added.length

  function onFiles(e) {
    const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'))
    e.target.value = ''
    setSourceOpen(false)
    const room = MAX_PHOTOS - total
    if (files.length > room) setError(`সর্বোচ্চ ${bnDigits(MAX_PHOTOS)}টি ছবি দেওয়া যাবে।`)
    setAdded((a) => [...a, ...files.slice(0, Math.max(0, room)).map((file) => ({
      key: crypto.randomUUID(), file, url: URL.createObjectURL(file),
    }))])
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!title.trim()) { setError('পণ্যের শিরোনাম লিখুন।'); return }
    if (!catId || !subId) { setError('ক্যাটাগরি আর সাব ক্যাটাগরি বেছে নিন।'); return }
    const b = parseAmount(buy || '0')
    const s = parseAmount(sell || '0')
    if (!editing && (!Number.isFinite(b) || !Number.isFinite(s) || b < 0 || s < 0)) { setError('সঠিক দাম লিখুন।'); return }
    if (editing && !(await askPin('পণ্যের তথ্য বদলাতে'))) return

    setBusy(true)
    try {
      let productId = id
      const fields = {
        title: title.trim(), description: description.trim(),
        category_id: Number(catId), subcategory_id: Number(subId),
      }
      setStatus('তথ্য সংরক্ষণ হচ্ছে…')
      if (editing) {
        const { data: changed, error: err } = await supabase.from('products').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', id).select('id')
        if (err) throw err
        mustChange(changed)
      } else {
        const { data, error: err } = await supabase.from('products')
          .insert({ ...fields, buy_price: b, sell_price: s }).select('id').single()
        if (err) throw err
        productId = data.id
      }

      if (removed.length) {
        const gone = existing.filter((p) => removed.includes(p.id))
        const { error: err } = await supabase.from('product_photos').delete().in('id', removed)
        if (err) throw err
        const stored = gone.map((p) => p.path).filter(isStoredPhoto)
        if (stored.length) await supabase.storage.from(BUCKET).remove(stored)
      }

      let position = keptExisting.reduce((m, p) => Math.max(m, p.position), -1) + 1
      for (let i = 0; i < added.length; i++) {
        setStatus(`ছবি পাঠানো হচ্ছে (${bnDigits(i + 1)}/${bnDigits(added.length)})…`)
        const blob = await compressImage(added[i].file)
        const path = `${productId}/${crypto.randomUUID()}.jpg`
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
        if (upErr) throw upErr
        const { error: rowErr } = await supabase.from('product_photos').insert({ product_id: productId, path, position: position++ })
        if (rowErr) throw rowErr
      }
      navigate(`/products/${productId}`, { replace: true })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
      setStatus('')
    }
  }

  if (loading) return <Screen title="পণ্য এডিট" back="/products" nav={false}><Loading /></Screen>

  return (
    <Screen title={editing ? 'পণ্য এডিট' : 'নতুন পণ্য যোগ'} back={editing ? `/products/${id}` : '/products'} nav={false}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} noValidate>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="field" style={{ gap: 0 }}>পণ্যের ছবি (একাধিক দিতে পারবেন)</span>
          <div className="photo-row">
            {keptExisting.map((p) => (
              <div key={p.id} className="photo-cell">
                {p.url ? <img src={p.url} alt="" /> : <span className="thumb empty" style={{ width: 78, height: 78 }}>ছবি</span>}
                <button type="button" className="remove" aria-label="ছবিটি বাদ দিন" onClick={() => setRemoved((r) => [...r, p.id])}>
                  <Icon name="x" size={14} color="#fff" width={2.6} />
                </button>
              </div>
            ))}
            {added.map((a) => (
              <div key={a.key} className="photo-cell">
                <img src={a.url} alt="" />
                <button type="button" className="remove" aria-label="ছবিটি বাদ দিন"
                  onClick={() => { URL.revokeObjectURL(a.url); setAdded((list) => list.filter((x) => x.key !== a.key)) }}>
                  <Icon name="x" size={14} color="#fff" width={2.6} />
                </button>
              </div>
            ))}
            {total < MAX_PHOTOS && (
              <button type="button" className="add-photo" onClick={() => setSourceOpen(true)}>
                <Icon name="camera" size={22} />ছবি যোগ
              </button>
            )}
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
          <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
        </div>

        <label className="field">শিরোনাম
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="যেমন: তুর্কি টুপি (কালো)" />
        </label>
        <label className="field">বিবরণ
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="কাপড়, সাইজ, রং ইত্যাদি" />
        </label>
        <div className="two">
          <label className="field">ক্যাটাগরি
            <select value={catId} onChange={(e) => { setCatId(e.target.value); setSubId('') }}>
              <option value="">বেছে নিন</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">সাব ক্যাটাগরি
            <select value={subId} onChange={(e) => setSubId(e.target.value)} disabled={!cat}>
              <option value="">বেছে নিন</option>
              {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        <div className="two">
          <label className="field">কেনা দাম (৳)
            <input inputMode="decimal" value={buy} onChange={(e) => setBuy(e.target.value)} readOnly={editing} />
          </label>
          <label className="field">বিক্রয় দাম (৳)
            <input inputMode="decimal" value={sell} onChange={(e) => setSell(e.target.value)} readOnly={editing} />
          </label>
        </div>
        {editing && <p className="hint">সংরক্ষণ করার সময় আপনার পিন চাওয়া হবে। দাম বদলাতে পণ্যের পাতায় “দাম বদলান” চাপুন।</p>}
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary block" disabled={busy}>{busy ? status || 'অপেক্ষা করুন…' : 'পণ্য সংরক্ষণ করুন'}</button>
      </form>

      <Modal open={sourceOpen} onClose={() => setSourceOpen(false)} sheet title="ছবি কোথা থেকে নেবেন?" labelId="src-title">
        <button type="button" className="source" onClick={() => cameraRef.current?.click()}>
          <span className="ic"><Icon name="camera" size={26} color="#E3C27A" /></span>
          <span className="grow" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 17, fontWeight: 600 }}>ক্যামেরা দিয়ে তুলুন</span>
            <span className="sub">এখনই মোবাইলের ক্যামেরায় পণ্যের ছবি তুলুন</span>
          </span>
          <Icon name="chev" size={20} color="#4E5F5C" />
        </button>
        <button type="button" className="source" onClick={() => galleryRef.current?.click()}>
          <span className="ic"><Icon name="gallery" size={26} color="#E3C27A" /></span>
          <span className="grow" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 17, fontWeight: 600 }}>গ্যালারি থেকে নিন</span>
            <span className="sub">একসাথে কয়েকটি ছবি বেছে নিতে পারবেন</span>
          </span>
          <Icon name="chev" size={20} color="#4E5F5C" />
        </button>
        <button type="button" className="btn white" onClick={() => setSourceOpen(false)} style={{ color: 'var(--tile)' }}>বাতিল</button>
      </Modal>
    </Screen>
  )
}
