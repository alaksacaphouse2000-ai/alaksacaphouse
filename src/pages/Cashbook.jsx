import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, taka, bnDate, parseAmount, errorText } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { ConfirmDelete, ErrorNote, Icon, Loading, Modal, Toast } from '../components/ui.jsx'
import { METHODS, INCOME_CATS, EXPENSE_CATS, SALE_CAT, today } from '../hisab.js'

function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`]
}
function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const monthName = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' })

// আয়-ব্যয় (ক্যাশ বই): নিজের আয়-ব্যয়ের এন্ট্রি + বিক্রির খাতার বিক্রি (আয় হিসেবে)
export default function Cashbook() {
  const { isOwner } = useAuth()
  const thisMonth = today().slice(0, 7)
  const [ym, setYm] = useState(thisMonth)
  const [rows, setRows] = useState(null)
  const [show, setShow] = useState('all')
  const [kind, setKind] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    setRows(null)
    const [from, to] = monthRange(ym)
    const [c, s] = await Promise.all([
      supabase.from('cash_entries').select('id, kind, amount, category, method, note, entry_date, created_at')
        .gte('entry_date', from).lte('entry_date', to),
      supabase.from('sales_entries').select('id, amount, note, entry_date, created_at')
        .gte('entry_date', from).lte('entry_date', to),
    ])
    if (c.error || s.error) setError(errorText(c.error || s.error))
    const list = [
      ...(c.data || []).map((x) => ({ ...x, src: 'cash' })),
      ...(s.data || []).map((x) => ({ ...x, src: 'sale', kind: 'income', category: SALE_CAT, method: '' })),
    ].sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.created_at.localeCompare(a.created_at))
    setRows(list)
  }, [ym])

  useEffect(() => { load() }, [load])

  function flash(t) { setToast(t); setTimeout(() => setToast(''), 2200) }

  async function remove() {
    setBusy(true)
    const table = toDelete.src === 'sale' ? 'sales_entries' : 'cash_entries'
    const { error: err } = await supabase.from(table).delete().eq('id', toDelete.id)
    setBusy(false)
    setToDelete(null)
    if (err) { setError(errorText(err)); return }
    flash('এন্ট্রিটি মুছে ফেলা হয়েছে')
    load()
  }

  const all = rows || []
  const income = all.filter((x) => x.kind === 'income').reduce((s, x) => s + Number(x.amount), 0)
  const expense = all.filter((x) => x.kind === 'expense').reduce((s, x) => s + Number(x.amount), 0)
  const net = income - expense

  const groups = useMemo(() => {
    const m = new Map()
    for (const x of all.filter((r) => show === 'all' || r.kind === show)) {
      if (!m.has(x.entry_date)) m.set(x.entry_date, [])
      m.get(x.entry_date).push(x)
    }
    return [...m.entries()]
  }, [rows, show])

  const byCat = useMemo(() => {
    const m = {}
    for (const x of all.filter((r) => r.kind === 'expense')) m[x.category || 'অন্যান্য খরচ'] = (m[x.category || 'অন্যান্য খরচ'] || 0) + Number(x.amount)
    return Object.entries(m).sort((a, b) => b[1] - a[1])
  }, [rows])

  return (
    <>
      <section className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="মাসের হিসাব">
        <div className="month-nav">
          <button type="button" className="icon-btn mint" aria-label="আগের মাস" onClick={() => setYm(shiftMonth(ym, -1))}><Icon name="back" size={20} /></button>
          <b>{monthName(ym)}</b>
          <button type="button" className="icon-btn mint" aria-label="পরের মাস" disabled={ym >= thisMonth} onClick={() => setYm(shiftMonth(ym, 1))}
            style={{ opacity: ym >= thisMonth ? 0.35 : 1 }}><Icon name="chev" size={20} /></button>
        </div>
        <div className="cash-sum">
          <div><span>মোট আয়</span><b className="txt-green">{rows ? taka(income) : '…'}</b></div>
          <div><span>মোট ব্যয়</span><b className="txt-red">{rows ? taka(expense) : '…'}</b></div>
          <div><span>{net < 0 ? 'ঘাটতি' : 'হাতে থাকল'}</span><b style={{ color: 'var(--tile)' }}>{rows ? taka(Math.abs(net)) : '…'}</b></div>
        </div>
      </section>

      {byCat.length > 0 && (
        <section className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 className="h2" style={{ fontSize: 17 }}>কোন খাতে কত খরচ</h2>
          {byCat.map(([cat, amt]) => (
            <div key={cat} className="cat-bar">
              <span>{cat}</span><b>{taka(amt)}</b>
              <i style={{ width: `${Math.max(4, Math.round((amt / expense) * 100))}%` }} aria-hidden="true" />
            </div>
          ))}
        </section>
      )}

      <div className="chips" role="group" aria-label="দেখান">
        {[['all', 'সব'], ['income', 'শুধু আয়'], ['expense', 'শুধু ব্যয়']].map(([k, l]) => (
          <button key={k} type="button" className={'chip' + (show === k ? ' on' : '')} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
        ))}
      </div>
      <ErrorNote>{error}</ErrorNote>

      {!rows ? <Loading /> : groups.length === 0 ? (
        <div className="card empty-note">এই মাসে কোনো {show === 'income' ? 'আয়' : show === 'expense' ? 'ব্যয়' : 'আয়-ব্যয়'} লেখা হয়নি।<br />নিচের বোতাম চেপে লিখুন।</div>
      ) : groups.map(([d, list]) => (
        <section key={d} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="day-label">{d === today() ? 'আজ, ' : ''}{bnDate(d)}</div>
          <div className="list">
            {list.map((x) => (
              <div key={x.src + x.id} className="row">
                <span className={'kind-ico ' + (x.kind === 'income' ? 'in' : 'out')} aria-hidden="true">
                  <Icon name={x.kind === 'income' ? 'up' : 'downArrow'} size={18} width={2.2} />
                </span>
                <span className="grow">
                  <span className="title" style={{ fontSize: 16 }}>{x.category || (x.kind === 'income' ? 'আয়' : 'ব্যয়')}</span>
                  <span className="sub">
                    {x.src === 'sale' ? <Link to="/sales">বিক্রির খাতা থেকে</Link> : [x.method, x.note].filter(Boolean).join(' · ') || (x.kind === 'income' ? 'আয়' : 'ব্যয়')}
                    {x.src === 'sale' && x.note ? ` · ${x.note}` : ''}
                  </span>
                </span>
                <span className={'money ' + (x.kind === 'income' ? 'green' : 'red')} style={{ fontSize: 16 }}>
                  {x.kind === 'income' ? '+' : '−'} {taka(x.amount)}
                </span>
                {isOwner && (
                  <button type="button" className="icon-btn del" aria-label={`${x.category || ''} ${taka(x.amount)} মুছুন`} onClick={() => setToDelete(x)}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      <div style={{ height: 70 }} aria-hidden="true" />

      <div className="action-bar">
        <button type="button" className="btn green" onClick={() => setKind('income')}><Icon name="plus" size={20} width={2.4} />আয় লিখুন</button>
        <button type="button" className="btn danger" onClick={() => setKind('expense')}><Icon name="minus" size={20} width={2.4} />ব্যয় লিখুন</button>
      </div>

      <CashModal kind={kind} onClose={() => setKind(null)}
        onSaved={(k, d) => { setKind(null); flash(k === 'income' ? 'আয় লেখা হয়েছে' : 'ব্যয় লেখা হয়েছে'); if (d.slice(0, 7) !== ym) setYm(d.slice(0, 7)); else load() }} />
      <ConfirmDelete open={!!toDelete} busy={busy} onClose={() => setToDelete(null)} onConfirm={remove}
        title="এই এন্ট্রিটি মুছে ফেলবেন?"
        text={toDelete ? `${bnDate(toDelete.entry_date)} তারিখের ${toDelete.category || ''} ${taka(toDelete.amount)} মুছে যাবে।${toDelete.src === 'sale' ? ' এটি বিক্রির খাতা থেকেও মুছে যাবে।' : ''}` : ''} />
      <Toast text={toast} />
    </>
  )
}

function CashModal({ kind, onClose, onSaved }) {
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [method, setMethod] = useState('নগদ')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inc = kind === 'income'
  const cats = inc ? INCOME_CATS : EXPENSE_CATS

  useEffect(() => {
    if (kind) { setAmount(''); setCategory(kind === 'income' ? SALE_CAT : ''); setMethod('নগদ'); setNote(''); setDate(today()); setError('') }
  }, [kind])

  async function submit(e) {
    e.preventDefault()
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) { setError('টাকার পরিমাণ লিখুন।'); return }
    if (!category) { setError(`কোন খাতের ${inc ? 'আয়' : 'খরচ'}, সেটা বেছে নিন।`); return }
    const d = date || today()
    setBusy(true)
    // দোকানের বিক্রি বিক্রির খাতায় যায়, যাতে হোম পাতার বিক্রি-লাভের হিসাবেও দেখা যায়
    const { error: err } = inc && category === SALE_CAT
      ? await supabase.from('sales_entries').insert({ amount: a, note: [method, note.trim()].filter(Boolean).join(' · '), entry_date: d })
      : await supabase.from('cash_entries').insert({ kind, amount: a, category, method, note: note.trim(), entry_date: d })
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onSaved(kind, d)
  }

  return (
    <Modal open={!!kind} onClose={onClose} sheet title={inc ? 'আয় লিখুন' : 'ব্যয় লিখুন'} labelId="cash-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <label className="field">টাকার পরিমাণ (৳)
          <input className={'amount-input ' + (inc ? 'green' : 'red')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div className="field" role="group" aria-label="খাত">
          <span>কোন খাতে</span>
          <div className="chips wrap">
            {cats.map((c) => (
              <button key={c} type="button" className={'chip' + (category === c ? ' on' : '')} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>
        </div>
        <div className="field" role="group" aria-label="কীভাবে">
          <span>কীভাবে</span>
          <div className="chips">
            {METHODS.map((m) => (
              <button key={m} type="button" className={'chip' + (method === m ? ' on' : '')} aria-pressed={method === m}
                onClick={() => setMethod(method === m ? '' : m)}>{m}</button>
            ))}
          </div>
        </div>
        <label className="field">বিবরণ (ইচ্ছা হলে)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={inc ? 'যেমন: সন্ধ্যার বিক্রি' : 'যেমন: ডিসেম্বরের ভাড়া'} />
        </label>
        <label className="field">তারিখ
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
        {inc && category === SALE_CAT && <p className="hint" style={{ fontSize: 13 }}>এটি বিক্রির খাতাতেও দেখা যাবে।</p>}
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className={'btn ' + (inc ? 'green' : 'danger')} disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
        </div>
      </form>
    </Modal>
  )
}
