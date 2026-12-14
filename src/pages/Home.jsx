import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, bnNum, taka } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { Icon, Loading, Nav } from '../components/ui.jsx'
import { marginRatio, monthStart, profitOf, todayStr } from './Sales.jsx'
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
          <img src={shop.logo_url || '/icon.svg'} alt="" className="shop-logo" />
          <h1>{shop.name}</h1>
        </div>
        <div className="today">
          <span className="greg">{today}</span>
        </div>
        <div className="greet">আসসালামু আলাইকুম{profile?.full_name ? `, ${profile.full_name}` : ''}</div>
      </header>

      <main className="content" style={{ paddingTop: 14 }}>
        <section className="card stats" aria-label="সারাংশ">
          <Link to="/products"><span className="sub">মোট পণ্য</span><span className="v">{count === null ? '…' : `${bnNum(count)}টি`}</span></Link>
          <Link to="/categories"><span className="sub">ক্যাটাগরি</span><span className="v">{bnNum(cats.length)}টি</span></Link>
          <Link to="/dues"><span className="sub">মোট বাকি</span><span className="v money red">{due === null ? '…' : taka(due)}</span></Link>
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

        <ShopAccounts />
      </main>
      <Nav />
    </div>
  )
}

// আজকের তারিখ; অ্যাপ খোলা থাকলে মাঝরাতে নিজে থেকে বদলায়
function useToday() {
  const make = () => new Date().toLocaleDateString('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const [t, setT] = useState(make)
  useEffect(() => {
    const id = setInterval(() => setT(make()), 60 * 1000)
    return () => clearInterval(id)
  }, [])
  return t
}

// দোকানের হিসাব: শুধু দেখার জন্য ছোট সারাংশ (কোথাও ক্লিক বা অন্য পাতায় যাওয়া নেই)
function ShopAccounts() {
  const [d, setD] = useState(null)

  useEffect(() => {
    const ms = monthStart(), td = todayStr()
    Promise.all([
      marginRatio(),
      supabase.from('sales_entries').select('entry_date, amount, cost').gte('entry_date', ms),
      supabase.from('customer_balances').select('balance'),
      supabase.from('due_entries').select('kind, amount').gte('entry_date', ms),
    ]).then(([m, s, b, de]) => {
      const sales = s.data || []
      const todays = sales.filter((x) => x.entry_date === td)
      setD({
        m,
        today: { total: todays.reduce((a, x) => a + Number(x.amount), 0), ...profitOf(todays, m.ratio) },
        month: { total: sales.reduce((a, x) => a + Number(x.amount), 0), ...profitOf(sales, m.ratio) },
        due: (b.data || []).reduce((a, x) => a + Math.max(0, Number(x.balance)), 0),
        owing: (b.data || []).filter((x) => Number(x.balance) > 0).length,
        collected: (de.data || []).filter((x) => x.kind === 'payment').reduce((a, x) => a + Number(x.amount), 0),
      })
    })
  }, [])

  const month = new Date().toLocaleDateString('bn-BD', { month: 'long' })
  const est = (o) => (o.estimated ? ' (আনুমানিক)' : '')

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-label="দোকানের হিসাব">
      <div className="h2row"><h2 className="h2">দোকানের হিসাব</h2></div>
      {!d ? <Loading /> : (
        <div className="acc-mini">
          <div className="hl"><span>আজকের বিক্রি</span><b>{taka(d.today.total)}</b></div>
          <div className="hl"><span>আজকের লাভ{est(d.today)}</span><b>{taka(d.today.profit)}</b></div>
          <div><span>{month} মাসে বিক্রি</span><b>{taka(d.month.total)}</b></div>
          <div><span>{month} মাসে লাভ{est(d.month)}</span><b>{taka(d.month.profit)}</b></div>
          <div><span>মোট বাকি পাওনা · {bnNum(d.owing)} জন</span><b className="red">{taka(d.due)}</b></div>
          <div><span>{month} মাসে বাকি আদায়</span><b className="tile">{taka(d.collected)}</b></div>
          <div><span>পণ্যের মূল্য (কেনা দামে)</span><b>{taka(d.m.buy)}</b></div>
          <div><span>সম্ভাব্য লাভ</span><b className="gold">{taka(d.m.sell - d.m.buy)}</b></div>
        </div>
      )}
    </section>
  )
}
