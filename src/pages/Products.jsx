import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, signedUrls, taka, bnNum, errorText, BUCKET, isStoredPhoto } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { usePin, mustChange } from '../pin.jsx'
import { BackButton, ConfirmDelete, Dock, ErrorNote, Icon, Loading, Thumb, Toast } from '../components/ui.jsx'

// মুছে ফেললে পণ্য প্রথমে রিসাইকেল বিনে যায়; ৩০ দিনের মধ্যে ফেরত আনা যায়
export async function deleteProduct(product) {
  const { data, error } = await supabase.from('products').update({ deleted_at: new Date().toISOString() }).eq('id', product.id).select('id')
  if (error) throw error
  mustChange(data)
}

// রিসাইকেল বিন থেকে স্থায়ীভাবে মুছে ফেলা (ছবিসহ)
export async function destroyProduct(product) {
  const paths = (product.product_photos || []).map((p) => p.path).filter(isStoredPhoto)
  const { data, error } = await supabase.from('products').delete().eq('id', product.id).select('id')
  if (error) throw error
  mustChange(data)
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
}

// পণ্য সেকশন তিন ধাপে:
//   /products              → ১০টি মূল ক্যাটাগরি (গ্রিড)
//   /products?cat=1        → সেই ক্যাটাগরির ১০টি সাব ক্যাটাগরি (গ্রিড)
//   /products?cat=1&sub=3  → সেই সাব ক্যাটাগরির পণ্যের তালিকা
export default function Products() {
  const [params] = useSearchParams()
  const catId = params.get('cat') ? Number(params.get('cat')) : null
  const subId = params.get('sub') ? Number(params.get('sub')) : null
  const [cats, setCats] = useState(null)
  const [counts, setCounts] = useState({ cat: {}, sub: {}, total: 0 })
  const [q, setQ] = useState('')

  useEffect(() => {
    supabase.from('categories').select('id, name, position, subcategories(id, name, position)').order('position')
      .then(({ data }) => setCats((data || []).map((c) => ({
        ...c, subcategories: [...c.subcategories].sort((a, b) => a.position - b.position),
      }))))
    supabase.from('products').select('category_id, subcategory_id').is('deleted_at', null).then(({ data }) => {
      const cat = {}, sub = {}
      for (const p of data || []) {
        cat[p.category_id] = (cat[p.category_id] || 0) + 1
        sub[p.subcategory_id] = (sub[p.subcategory_id] || 0) + 1
      }
      setCounts({ cat, sub, total: (data || []).length })
    })
  }, [])

  useEffect(() => { setQ('') }, [catId, subId])

  const cat = cats?.find((c) => c.id === catId)
  const sub = cat?.subcategories.find((s) => s.id === subId)
  const level = sub ? 'products' : cat ? 'subs' : 'cats'
  const searching = q.trim().length > 0

  const title = level === 'cats' ? 'পণ্য' : level === 'subs' ? cat.name : sub.name
  const parent = level === 'products' ? `/products?cat=${cat.id}` : '/products'
  const newLink = `/products/new${cat ? `?cat=${cat.id}${sub ? `&sub=${sub.id}` : ''}` : ''}`
  const placeholder = level === 'cats' ? 'সব পণ্যের মধ্যে খুঁজুন'
    : level === 'subs' ? `${cat.name}-এর মধ্যে খুঁজুন` : `${sub.name}-এর মধ্যে খুঁজুন`

  return (
    <div className="screen">
      <header className="topbar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {level !== 'cats' && <BackButton to={parent} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            {level === 'products' && <div className="sub">{cat.name}</div>}
            <h1 style={{ margin: 0 }}>{cats ? title : 'পণ্য'}</h1>
          </div>
        </div>
        <label className="search">
          <Icon name="search" size={20} color="#4E5F5C" width={2} />
          <input type="search" placeholder={placeholder} aria-label="পণ্য খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </header>

      <main className="content" style={{ paddingBottom: 90 }}>
        {!cats ? <Loading /> : searching || level === 'products' ? (
          <ProductList catId={catId} subId={level === 'products' ? subId : null} q={q} newLink={newLink}
            showPlace={level !== 'products'} cats={cats} />
        ) : level === 'cats' ? (
          <>
            <p className="hint">মোট {bnNum(counts.total)}টি পণ্য। ক্যাটাগরি বেছে নিন।</p>
            <div className="tile-grid">
              {cats.map((c) => (
                <Link key={c.id} to={`/products?cat=${c.id}`} className="grid-tile">
                  <span className="name">{c.name}</span>
                  <span className="count">{bnNum(counts.cat[c.id] || 0)}টি পণ্য</span>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="hint">{cat.name}-এ মোট {bnNum(counts.cat[cat.id] || 0)}টি পণ্য। সাব ক্যাটাগরি বেছে নিন।</p>
            <div className="tile-grid">
              {cat.subcategories.map((s) => (
                <Link key={s.id} to={`/products?cat=${cat.id}&sub=${s.id}`} className="grid-tile sub">
                  <span className="name">{s.name}</span>
                  <span className="count">{bnNum(counts.sub[s.id] || 0)}টি পণ্য</span>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>

      <Dock><div className="fab-row"><Link to={newLink} className="fab"><Icon name="plus" size={20} color="#fff" width={2.2} />নতুন পণ্য</Link></div></Dock>
    </div>
  )
}

function ProductList({ catId, subId, q, newLink, showPlace, cats }) {
  const { isOwner } = useAuth()
  const navigate = useNavigate()
  const askPin = usePin()
  const [products, setProducts] = useState(null)
  const [urls, setUrls] = useState({})
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let query = supabase.from('products')
      .select('id, title, buy_price, sell_price, category_id, subcategory_id, product_photos(path, position)')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
    if (catId) query = query.eq('category_id', catId)
    if (subId) query = query.eq('subcategory_id', subId)
    let alive = true
    setProducts(null)
    query.then(async ({ data, error: err }) => {
      if (!alive) return
      if (err) { setError(errorText(err)); setProducts([]); return }
      const list = (data || []).map((p) => ({
        ...p, cover: [...p.product_photos].sort((a, b) => a.position - b.position)[0]?.path,
      }))
      setProducts(list)
      const map = await signedUrls(list.map((p) => p.cover))
      if (alive) setUrls(map)
    })
    return () => { alive = false }
  }, [catId, subId, reload])

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (products || []).filter((p) => !t || p.title.toLowerCase().includes(t))
  }, [products, q])

  function place(p) {
    const c = cats.find((x) => x.id === p.category_id)
    const s = c?.subcategories.find((x) => x.id === p.subcategory_id)
    return [c?.name, s?.name].filter(Boolean).join(' › ')
  }

  async function confirmDelete() {
    if (!(await askPin('পণ্যটি মুছতে'))) return
    setBusy(true)
    try {
      await deleteProduct(toDelete)
      setToDelete(null)
      setToast('রিসাইকেল বিনে রাখা হয়েছে')
      setTimeout(() => setToast(''), 2200)
      setReload((r) => r + 1)
    } catch (err) {
      setError(errorText(err))
      setToDelete(null)
    }
    setBusy(false)
  }

  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      {!products ? <Loading /> : shown.length === 0 ? (
        <div className="card empty-note">
          {q.trim() ? 'এই নামে কোনো পণ্য পাওয়া যায়নি।' : 'এখানে এখনো কোনো পণ্য নেই।'}
          {!q.trim() && <><br /><Link to={newLink}>নতুন পণ্য যোগ করুন</Link></>}
        </div>
      ) : (
        <ul className="list">
          {shown.map((p) => (
            <li key={p.id} className="row" style={{ gap: 10, padding: '10px 0' }}>
              <Link to={`/products/${p.id}`} style={{ flex: 1, minWidth: 0, display: 'flex', gap: 12, alignItems: 'center', textDecoration: 'none', color: 'var(--ink)' }}>
                <Thumb url={urls[p.cover]} />
                <span className="grow">
                  <span className="title">{p.title}</span>
                  {showPlace && <span className="sub">{place(p)}</span>}
                  <span className="sub">কেনা {taka(p.buy_price)}</span>
                  <span className="money tile" style={{ fontSize: 16 }}>বিক্রি {taka(p.sell_price)}</span>
                </span>
              </Link>
              {isOwner && (
                <>
                  <button type="button" className="icon-btn mint" aria-label={`${p.title} এডিট করুন`} onClick={() => navigate(`/products/${p.id}/edit`)}>
                    <Icon name="edit" size={18} />
                  </button>
                  <button type="button" className="icon-btn rose" aria-label={`${p.title} মুছুন`} onClick={() => setToDelete(p)}>
                    <Icon name="trash" size={18} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDelete open={!!toDelete} busy={busy} onClose={() => setToDelete(null)} onConfirm={confirmDelete}
        title="এই পণ্যটি মুছে ফেলবেন?"
        text={toDelete ? `“${toDelete.title}” রিসাইকেল বিনে যাবে। ৩০ দিনের মধ্যে অ্যাডমিন পাতা থেকে ফেরত আনা যাবে, তারপর স্থায়ীভাবে মুছে যাবে।` : ''} />
      <Toast text={toast} />
    </>
  )
}
