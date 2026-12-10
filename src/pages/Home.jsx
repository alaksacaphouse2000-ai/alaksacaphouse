import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, bnNum, taka } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { Icon, Loading, Nav, Toast } from '../components/ui.jsx'
import { SaleModal, marginRatio, monthStart, profitOf, todayStr } from './Sales.jsx'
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

// দোকানের হিসাব: আজকের ও এই মাসের বিক্রি-লাভ, পণ্যের মূল্য, বাকি
function ShopAccounts() {
  const [d, setD] = useState(null)
  const [adding, setAdding] = useState(false)
  const [reload, setReload] = useState(0)
  const [toast, setToast] = useState('')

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
        today: { total: todays.reduce((a, x) => a + Number(x.amount), 0), n: todays.length, ...profitOf(todays, m.ratio) },
        month: { total: sales.reduce((a, x) => a + Number(x.amount), 0), ...profitOf(sales, m.ratio) },
        due: (b.data || []).reduce((a, x) => a + Math.max(0, Number(x.balance)), 0),
        owing: (b.data || []).filter((x) => Number(x.balance) > 0).length,
        dueGiven: (de.data || []).filter((x) => x.kind === 'due').reduce((a, x) => a + Number(x.amount), 0),
        collected: (de.data || []).filter((x) => x.kind === 'payment').reduce((a, x) => a + Number(x.amount), 0),
      })
    })
  }, [reload])

  const month = new Date().toLocaleDateString('bn-BD', { month: 'long' })

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="h2row"><h2 className="h2">দোকানের হিসাব</h2><Link to="/sales" style={{ fontSize: 14, padding: '6px 0' }}>বিক্রির খাতা</Link></div>
      {!d ? <Loading /> : (
        <>
          <div className="acc-hero">
            <div className="acc-hero-top">
              <div>
                <span className="lbl">আজকের বিক্রি</span>
                <span className="big">{taka(d.today.total)}</span>
                <span className="lbl">{d.today.estimated ? 'আনুমানিক লাভ' : 'লাভ'} <b>{taka(d.today.profit)}</b>{d.today.n ? ` · ${bnNum(d.today.n)} বার লেখা` : ''}</span>
              </div>
              <button type="button" className="btn gold small" onClick={() => setAdding(true)}><Icon name="plus" size={18} width={2.2} />বিক্রি লিখুন</button>
            </div>
            <div className="acc-hero-bottom">
              <div><span className="lbl">{month} মাসে বিক্রি</span><span className="mid">{taka(d.month.total)}</span></div>
              <div><span className="lbl">{month} মাসে {d.month.estimated ? 'আনুমানিক লাভ' : 'লাভ'}</span><span className="mid">{taka(d.month.profit)}</span></div>
            </div>
          </div>

          <div className="acc-grid">
            <Link to="/dues?filter=due" className="acc-card">
              <span className="acc-ic rose"><Icon name="ledger" size={20} /></span>
              <span className="lbl">মোট বাকি পাওনা</span>
              <span className="val red">{taka(d.due)}</span>
              <span className="note">{bnNum(d.owing)} জনের কাছে</span>
            </Link>
            <Link to="/dues" className="acc-card">
              <span className="acc-ic"><Icon name="check" size={20} width={2.2} /></span>
              <span className="lbl">{month} মাসে আদায়</span>
              <span className="val tile">{taka(d.collected)}</span>
              <span className="note">নতুন বাকি দেওয়া {taka(d.dueGiven)}</span>
            </Link>
            <Link to="/products" className="acc-card">
              <span className="acc-ic"><Icon name="box" size={20} /></span>
              <span className="lbl">মোট পণ্যের মূল্য</span>
              <span className="val">{taka(d.m.buy)}</span>
              <span className="note">কেনা দামে · বিক্রয় দামে {taka(d.m.sell)}</span>
            </Link>
            <div className="acc-card">
              <span className="acc-ic gold"><Icon name="chart" size={20} /></span>
              <span className="lbl">সম্ভাব্য লাভ</span>
              <span className="val gold">{taka(d.m.sell - d.m.buy)}</span>
              <span className="note">সব পণ্য একটি করে বিক্রি হলে</span>
            </div>
          </div>
        </>
      )}
      <SaleModal open={adding} onClose={() => setAdding(false)}
        onSaved={() => { setAdding(false); setToast('বিক্রি লেখা হয়েছে'); setTimeout(() => setToast(''), 2200); setReload((r) => r + 1) }} />
      <Toast text={toast} />
    </section>
  )
}
