import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, bnNum, taka } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { Icon, Nav } from '../components/ui.jsx'
import { useShop } from '../shop.js'

export default function Home() {
  const { isOwner, profile } = useAuth()
  const shop = useShop()
  const today = useToday()
  const [cats, setCats] = useState([])
  const [count, setCount] = useState(null)
  const [due, setDue] = useState(null)
  const [catCounts, setCatCounts] = useState({})

  useEffect(() => {
    supabase.from('categories').select('id, name').order('position').then(({ data }) => setCats(data || []))
    supabase.from('products').select('id', { count: 'exact', head: true }).is('deleted_at', null).then(({ count }) => setCount(count ?? 0))
    supabase.from('products').select('category_id').is('deleted_at', null).then(({ data }) => {
      const m = {}
      for (const p of data || []) m[p.category_id] = (m[p.category_id] || 0) + 1
      setCatCounts(m)
    })
    supabase.from('customer_balances').select('balance').then(({ data }) =>
      setDue((data || []).reduce((s, r) => s + Math.max(0, Number(r.balance)), 0)))
  }, [])

  return (
    <div className="screen">
      <header className="home-head">
        <svg className="pattern" width="390" height="300" aria-hidden="true">
          <defs><pattern id="k2" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M8 8H32V32H8Z M20 3L37 20L20 37L3 20Z" fill="none" stroke="#C9952B" strokeOpacity="0.3" /></pattern></defs>
          <rect width="390" height="300" fill="url(#k2)" />
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="pill" style={{ background: isOwner ? 'var(--gold)' : '#CFE0DC', color: 'var(--ink)', fontWeight: 700 }}>
            {isOwner ? 'মালিক' : 'কর্মচারী'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--gold-light)' }}>
            <Icon name="cloud" size={16} width={2} />সব তথ্য অনলাইনে সংরক্ষিত
          </span>
        </div>
        <div className="shop-title">
          {shop.logo_url && <img src={shop.logo_url} alt="" className="shop-logo" />}
          <h1>{shop.name}</h1>
        </div>
        <div className="today">
          <span className="greg">{today.greg}</span>
          <span className="hijri">{today.hijri}</span>
        </div>
        <div className="greet">আসসালামু আলাইকুম{profile?.full_name ? `, ${profile.full_name}` : ''}</div>
      </header>

      <main className="content" style={{ paddingTop: 14 }}>
        <section className="card stats" aria-label="সারাংশ">
          <Link to="/products"><span className="sub">মোট পণ্য</span><span className="v">{count === null ? '…' : `${bnNum(count)}টি`}</span></Link>
          <Link to="/categories"><span className="sub">ক্যাটাগরি</span><span className="v">{bnNum(cats.length)}টি</span></Link>
          <Link to="/dues"><span className="sub">মোট বাকি</span><span className="v money red">{due === null ? '…' : taka(due)}</span></Link>
        </section>

        <section className="actions" aria-label="দ্রুত কাজ">
          <Link className="action dark" to="/products/new"><Icon name="camera" size={24} color="#E3C27A" />পণ্য যোগ করুন</Link>
          <Link className="action" to="/dues"><Icon name="ledger" size={24} color="#A3402B" />বাকি লিখুন</Link>
          <Link className="action" to="/dues?new=1"><Icon name="users" size={24} color="#0E4F4F" />কাস্টমার যোগ</Link>
          <Link className="action" to="/categories"><Icon name="grid" size={24} color="#0E4F4F" />{isOwner ? 'ক্যাটাগরি সাজান' : 'ক্যাটাগরি'}</Link>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2row"><h2 className="h2">ক্যাটাগরি</h2></div>
          <div className="cat-grid">
            {cats.map((c) => (
              <Link key={c.id} className="cat-tile" to={`/products?cat=${c.id}`}>
                <span>{c.name}</span><span className="sub">{bnNum(catCounts[c.id] || 0)}টি</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Nav />
    </div>
  )
}

// আজকের তারিখ: বাংলায় ইংরেজি তারিখ আর হিজরি তারিখ; মাঝরাতে নিজে থেকে বদলায়
function useToday() {
  const make = () => {
    const d = new Date()
    let hijri = ''
    try {
      hijri = new Intl.DateTimeFormat('bn-BD-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })
        .format(d).replace(/\s*(যুগ|AH|হিজরি)\s*$/u, '') + ' হিজরি'
    } catch { hijri = '' }
    return {
      greg: d.toLocaleDateString('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      hijri,
    }
  }
  const [t, setT] = useState(make)
  useEffect(() => {
    const id = setInterval(() => setT(make()), 60 * 1000)
    return () => clearInterval(id)
  }, [])
  return t
}
