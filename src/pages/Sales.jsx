import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, taka, bnNum, bnDate, parseAmount, errorText } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { ConfirmDelete, ErrorNote, Icon, Loading, Modal, Screen, Toast } from '../components/ui.jsx'

export function todayStr() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function monthStart() {
  return todayStr().slice(0, 8) + '01'
}

// পণ্যের তালিকার কেনা আর বিক্রয় দাম থেকে গড় লাভের হার
export async function marginRatio() {
  const { data } = await supabase.from('products').select('buy_price, sell_price').is('deleted_at', null)
  const sell = (data || []).reduce((s, p) => s + Number(p.sell_price), 0)
  const buy = (data || []).reduce((s, p) => s + Number(p.buy_price), 0)
  return { ratio: sell > 0 ? (sell - buy) / sell : 0, buy, sell, count: (data || []).length }
}

// একটি লেখার লাভ: কেনা খরচ দেওয়া থাকলে ঠিক হিসাব, না থাকলে গড় হার দিয়ে আনুমানিক
export function profitOf(entries, ratio) {
  let profit = 0, estimated = false
  for (const e of entries) {
    if (e.cost != null) profit += Number(e.amount) - Number(e.cost)
    else { profit += Number(e.amount) * ratio; estimated = true }
  }
  return { profit: Math.round(profit), estimated }
}

export function SaleModal({ open, onClose, onSaved }) {
  const [amount, setAmount] = useState('')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayStr())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setAmount(''); setCost(''); setNote(''); setDate(todayStr()); setError('') } }, [open])

  async function submit(e) {
    e.preventDefault()
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) { setError('বিক্রির মোট টাকা লিখুন।'); return }
    let c = null
    if (cost.trim()) {
      c = parseAmount(cost)
      if (!Number.isFinite(c) || c < 0) { setError('কেনা খরচ ঠিকভাবে লিখুন, অথবা খালি রাখুন।'); return }
    }
    setBusy(true)
    const { error: err } = await supabase.from('sales_entries').insert({ amount: a, cost: c, note: note.trim(), entry_date: date || todayStr() })
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onSaved()
  }

  return (
    <Modal open={open} onClose={onClose} sheet title="বিক্রি লিখুন" labelId="sale-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <p className="hint">কোন পণ্য বিক্রি হলো তা লিখতে হবে না, শুধু মোট টাকা। দিনে কয়েকবারও লেখা যায়, সব যোগ হয়ে যাবে।</p>
        <label className="field">মোট বিক্রি (৳)
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">এই বিক্রির কেনা খরচ (৳) — ইচ্ছা হলে
          <input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="খালি রাখলে লাভ আনুমানিক হিসাব হবে" />
        </label>
        <div className="two">
          <label className="field">তারিখ
            <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">নোট (ইচ্ছা হলে)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: সকাল" />
          </label>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'বিক্রি লিখুন'}</button>
        </div>
      </form>
    </Modal>
  )
}

// বিক্রির খাতা: এই মাসের সব লেখা, দিন অনুযায়ী
export default function Sales() {
  const { isOwner } = useAuth()
  const [rows, setRows] = useState(null)
  const [ratio, setRatio] = useState(0)
  const [month, setMonth] = useState(todayStr().slice(0, 7))
  const [adding, setAdding] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    const start = `${month}-01`
    const end = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)
    const endStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-01`
    const [{ data }, m] = await Promise.all([
      supabase.from('sales_entries').select('id, entry_date, amount, cost, note, created_at')
        .gte('entry_date', start).lt('entry_date', endStr).order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
      marginRatio(),
    ])
    setRows(data || [])
    setRatio(m.ratio)
  }, [month])

  useEffect(() => { load() }, [load])

  const days = useMemo(() => {
    const map = new Map()
    for (const r of rows || []) {
      if (!map.has(r.entry_date)) map.set(r.entry_date, [])
      map.get(r.entry_date).push(r)
    }
    return [...map.entries()]
  }, [rows])

  const total = (rows || []).reduce((s, r) => s + Number(r.amount), 0)
  const { profit, estimated } = profitOf(rows || [], ratio)
  const monthName = new Date(`${month}-01T00:00:00`).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' })

  function flash(t) { setToast(t); setTimeout(() => setToast(''), 2200) }

  async function remove() {
    setBusy(true)
    const { error: err } = await supabase.from('sales_entries').delete().eq('id', toDelete.id)
    setBusy(false)
    setToDelete(null)
    if (err) { setError(errorText(err)); return }
    flash('বিক্রির লেখাটি মুছে ফেলা হয়েছে')
    load()
  }

  function shift(n) {
    const d = new Date(`${month}-01T00:00:00`)
    d.setMonth(d.getMonth() + n)
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <Screen title="বিক্রির খাতা" back="/" right={
      <button type="button" className="btn small" onClick={() => setAdding(true)}><Icon name="plus" size={18} color="#fff" width={2.2} />বিক্রি</button>
    }>
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 4 }}>
        <button type="button" className="icon-btn" aria-label="আগের মাস" onClick={() => shift(-1)}><Icon name="back" size={20} /></button>
        <span style={{ fontSize: 16, fontWeight: 600 }}>{monthName}</span>
        <button type="button" className="icon-btn" aria-label="পরের মাস" onClick={() => shift(1)} disabled={month >= todayStr().slice(0, 7)} style={{ transform: 'rotate(180deg)', opacity: month >= todayStr().slice(0, 7) ? 0.3 : 1 }}><Icon name="back" size={20} /></button>
      </div>

      <section className="sum-hero">
        <div><span className="lbl">এই মাসে মোট বিক্রি</span><span className="big">{taka(total)}</span></div>
        <div style={{ textAlign: 'right' }}><span className="lbl">{estimated ? 'আনুমানিক লাভ' : 'লাভ'}</span><span className="mid">{taka(profit)}</span></div>
      </section>
      <ErrorNote>{error}</ErrorNote>

      {!rows ? <Loading /> : days.length === 0 ? (
        <div className="card empty-note">এই মাসে এখনো কোনো বিক্রি লেখা হয়নি।</div>
      ) : days.map(([day, list]) => {
        const dayTotal = list.reduce((s, r) => s + Number(r.amount), 0)
        return (
          <section key={day} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="h2row"><h2 className="h2" style={{ fontSize: 17 }}>{bnDate(day)}</h2><span className="money tile">{taka(dayTotal)}</span></div>
            <div className="list">
              {list.map((r) => (
                <div key={r.id} className="row">
                  <span className="grow">
                    <span className="title" style={{ fontSize: 16 }}>{taka(r.amount)}</span>
                    <span className="sub">
                      {r.cost != null ? `কেনা খরচ ${taka(r.cost)} · লাভ ${taka(Number(r.amount) - Number(r.cost))}` : 'লাভ আনুমানিক'}
                      {r.note ? ` · ${r.note}` : ''}
                    </span>
                  </span>
                  <span className="sub">{new Date(r.created_at).toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })}</span>
                  {isOwner && (
                    <button type="button" className="icon-btn" aria-label="এই বিক্রির লেখা মুছুন" onClick={() => setToDelete(r)} style={{ color: 'var(--red)', width: 36 }}>
                      <Icon name="trash" size={18} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )
      })}
      {estimated && <p className="hint">কেনা খরচ না দিলে লাভ হিসাব হয় আপনার সব পণ্যের কেনা আর বিক্রয় দামের গড় হার ({bnNum(Math.round(ratio * 100))}%) ধরে।</p>}

      <SaleModal open={adding} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); flash('বিক্রি লেখা হয়েছে'); load() }} />
      <ConfirmDelete open={!!toDelete} busy={busy} onClose={() => setToDelete(null)} onConfirm={remove}
        title="এই বিক্রির লেখা মুছবেন?" text={toDelete ? `${bnDate(toDelete.entry_date)} তারিখের ${taka(toDelete.amount)} বিক্রির লেখা মুছে যাবে।` : ''} />
      <Toast text={toast} />
    </Screen>
  )
}
