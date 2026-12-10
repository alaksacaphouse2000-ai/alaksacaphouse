import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, signedUrls, taka, errorText, BUCKET } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { ConfirmDelete, ErrorNote, Icon, Loading, Nav, Thumb, Toast } from '../components/ui.jsx'

export async function deleteProduct(product) {
  const paths = (product.product_photos || []).map((p) => p.path)
  const { error } = await supabase.from('products').delete().eq('id', product.id)
  if (error) throw error
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
}

export default function Products() {
  const { isOwner } = useAuth()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const catId = params.get('cat') ? Number(params.get('cat')) : null
  const subId = params.get('sub') ? Number(params.get('sub')) : null
  const [cats, setCats] = useState([])
  const [products, setProducts] = useState(null)
  const [urls, setUrls] = useState({})
  const [q, setQ] = useState('')
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    supabase.from('categories').select('id, name, position, subcategories(id, name, position)').order('position')
      .then(({ data }) => setCats(data || []))
  }, [])

  useEffect(() => {
    let query = supabase.from('products')
      .select('id, title, buy_price, sell_price, category_id, subcategory_id, product_photos(path, position)')
      .order('created_at', { ascending: false })
    if (catId) query = query.eq('category_id', catId)
    if (subId) query = query.eq('subcategory_id', subId)
    setProducts(null)
    query.then(async ({ data, error: err }) => {
      if (err) { setError(errorText(err)); setProducts([]); return }
      const list = (data || []).map((p) => ({
        ...p, cover: [...p.product_photos].sort((a, b) => a.position - b.position)[0]?.path,
      }))
      setProducts(list)
      setUrls(await signedUrls(list.map((p) => p.cover)))
    })
  }, [catId, subId, reload])

  const cat = cats.find((c) => c.id === catId)
  const subs = cat ? [...cat.subcategories].sort((a, b) => a.position - b.position) : []
  const sub = subs.find((s) => s.id === subId)
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (products || []).filter((p) => !t || p.title.toLowerCase().includes(t))
  }, [products, q])

  function pick(next) {
    const p = new URLSearchParams()
    if (next.cat) p.set('cat', next.cat)
    if (next.sub) p.set('sub', next.sub)
    setParams(p)
  }

  async function confirmDelete() {
    setBusy(true)
    try {
      await deleteProduct(toDelete)
      setToDelete(null)
      setToast('পণ্যটি মুছে ফেলা হয়েছে')
      setTimeout(() => setToast(''), 2200)
      setReload((r) => r + 1)
    } catch (err) {
      setError(errorText(err))
      setToDelete(null)
    }
    setBusy(false)
  }

  const newLink = `/products/new${catId ? `?cat=${catId}${subId ? `&sub=${subId}` : ''}` : ''}`

  return (
    <div className="screen">
      <header className="topbar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div className="crumbs">
          <button type="button" className="chip" style={{ minHeight: 32, boxShadow: 'none', background: 'none', padding: 0, color: 'var(--tile)' }} onClick={() => pick({})}>সব পণ্য</button>
          {cat && <><Icon name="chev" size={14} color="#4E5F5C" />
            <button type="button" className="chip" style={{ minHeight: 32, boxShadow: 'none', background: 'none', padding: 0, color: sub ? 'var(--tile)' : 'var(--muted)' }} onClick={() => pick({ cat: cat.id })}>{cat.name}</button></>}
          {sub && <><Icon name="chev" size={14} color="#4E5F5C" /><span>{sub.name}</span></>}
        </div>
        <h1>{sub?.name || cat?.name || 'সব পণ্য'}</h1>
        <label className="search">
          <Icon name="search" size={20} color="#4E5F5C" width={2} />
          <input type="search" placeholder="পণ্যের নাম দিয়ে খুঁজুন" aria-label="পণ্য খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label={cat ? 'সাব ক্যাটাগরি' : 'ক্যাটাগরি'}>
          {cat ? (
            <>
              <button type="button" className={'chip' + (!subId ? ' on' : '')} onClick={() => pick({ cat: cat.id })}>সব</button>
              {subs.map((s) => (
                <button key={s.id} type="button" className={'chip' + (s.id === subId ? ' on' : '')} onClick={() => pick({ cat: cat.id, sub: s.id })}>{s.name}</button>
              ))}
            </>
          ) : (
            <>
              <button type="button" className="chip on">সব</button>
              {cats.map((c) => (
                <button key={c.id} type="button" className="chip" onClick={() => pick({ cat: c.id })}>{c.name}</button>
              ))}
            </>
          )}
        </div>
      </header>

      <main className="content" style={{ paddingBottom: 90 }}>
        <ErrorNote>{error}</ErrorNote>
        {!products ? <Loading /> : shown.length === 0 ? (
          <div className="card empty-note">
            {q ? 'এই নামে কোনো পণ্য পাওয়া যায়নি।' : 'এখানে এখনো কোনো পণ্য নেই।'}
            <br /><Link to={newLink}>নতুন পণ্য যোগ করুন</Link>
          </div>
        ) : (
          <ul className="list">
            {shown.map((p) => (
              <li key={p.id} className="row" style={{ gap: 10, padding: '10px 0' }}>
                <Link to={`/products/${p.id}`} style={{ flex: 1, minWidth: 0, display: 'flex', gap: 12, alignItems: 'center', textDecoration: 'none', color: 'var(--ink)' }}>
                  <Thumb url={urls[p.cover]} />
                  <span className="grow">
                    <span className="title">{p.title}</span>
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
      </main>

      <Link to={newLink} className="fab"><Icon name="plus" size={20} color="#fff" width={2.2} />নতুন পণ্য</Link>

      <ConfirmDelete open={!!toDelete} busy={busy} onClose={() => setToDelete(null)} onConfirm={confirmDelete}
        title="এই পণ্যটি মুছে ফেলবেন?"
        text={toDelete ? `“${toDelete.title}” আর এর সব ছবি মুছে যাবে। মুছে ফেললে আর ফেরত আনা যাবে না।` : ''} />
      <Toast text={toast} />
      <Nav />
    </div>
  )
}
