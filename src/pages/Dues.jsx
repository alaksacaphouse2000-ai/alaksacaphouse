import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, taka, bnDigits, bnNum, cleanPhone, errorText, daysSince } from '../lib.js'

// ৩০ দিনের বেশি কোনো আদায় নেই (কখনো আদায় না হলে কাস্টমার যোগের দিন থেকে)
export function isOldDue(r) {
  return Number(r.balance) > 0 && daysSince(r.last_payment || r.created_at) > 30
}
import { ErrorNote, Icon, Loading, Modal, Screen } from '../components/ui.jsx'

export function CustomerModal({ open, onClose, onSaved }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setName(''); setPhone(''); setNote(''); setError('') } }, [open])

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) { setError('কাস্টমারের নাম লিখুন।'); return }
    const digits = cleanPhone(phone)
    if (digits && digits.length < 11) { setError('১১ অঙ্কের মোবাইল নম্বর দিন।'); return }
    setBusy(true)
    const { data, error: err } = await supabase.from('customers')
      .insert({ name: name.trim(), phone: digits, note: note.trim() }).select('id').single()
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onSaved(data.id)
  }

  return (
    <Modal open={open} onClose={onClose} sheet title="নতুন কাস্টমার" labelId="cust-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <label className="field">নাম<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">মোবাইল নম্বর<input type="tel" inputMode="numeric" placeholder="০১XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="field">ঠিকানা বা নোট (ইচ্ছা হলে)<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'কাস্টমার যোগ করুন'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Dues() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const adding = params.get('new') === '1'
  const filter = params.get('filter') || 'all'

  useEffect(() => {
    supabase.from('customer_balances').select('id, name, phone, balance, last_entry, last_payment, created_at')
      .order('balance', { ascending: false }).order('name')
      .then(({ data, error: err }) => { if (err) setError(errorText(err)); setRows(data || []) })
  }, [])

  const total = (rows || []).reduce((s, r) => s + Math.max(0, Number(r.balance)), 0)
  const owing = (rows || []).filter((r) => Number(r.balance) > 0).length
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    const digits = cleanPhone(q)
    return (rows || [])
      .filter((r) => filter !== 'due' || Number(r.balance) > 0)
      .filter((r) => filter !== 'old' || isOldDue(r))
      .filter((r) => !t || r.name.toLowerCase().includes(t) || (digits && r.phone.includes(digits)))
  }, [rows, q, filter])
  const oldCount = (rows || []).filter(isOldDue).length

  return (
    <Screen title="হিসাব খাতা" right={
      <button type="button" className="btn small" onClick={() => setParams({ new: '1' })}>
        <Icon name="plus" size={18} color="#fff" width={2.2} />কাস্টমার
      </button>
    }>
      <section className="due-total">
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 14, color: '#CFE0DC' }}>মোট পাওনা</span>
          <span className="big">{rows ? taka(total) : '…'}</span>
        </div>
        <span style={{ fontSize: 14, color: '#CFE0DC' }}>{bnNum(owing)} জনের কাছে</span>
      </section>
      <label className="search">
        <Icon name="search" size={20} color="#4E5F5C" width={2} />
        <input type="search" placeholder="নাম বা মোবাইল নম্বর" aria-label="কাস্টমার খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="কাস্টমার বাছাই">
        {[['all', 'সব কাস্টমার'], ['due', 'বাকি আছে'], ['old', `পুরোনো বাকি${oldCount ? ` (${bnNum(oldCount)})` : ''}`]].map(([k, label]) => (
          <button key={k} type="button" className={'chip' + (filter === k ? ' on' : '')}
            onClick={() => setParams(k === 'all' ? {} : { filter: k }, { replace: true })}>{label}</button>
        ))}
      </div>
      {filter === 'old' && <p className="hint">যাদের কাছে বাকি আছে, কিন্তু ৩০ দিনের বেশি সময় কোনো টাকা আদায় হয়নি।</p>}
      <ErrorNote>{error}</ErrorNote>
      {!rows ? <Loading /> : shown.length === 0 ? (
        <div className="card empty-note">
          {q ? 'এই নামে বা নম্বরে কোনো কাস্টমার নেই।' : filter === 'old' ? 'পুরোনো কোনো বাকি নেই।' : filter === 'due' ? 'কারো কাছে বাকি নেই।' : 'এখনো কোনো কাস্টমার যোগ করা হয়নি।'}<br />
          <button type="button" className="btn small" style={{ marginTop: 10 }} onClick={() => setParams({ new: '1' })}>কাস্টমার যোগ করুন</button>
        </div>
      ) : (
        <div className="list">
          {shown.map((r) => (
            <Link key={r.id} to={`/dues/${r.id}`} className="row">
              <span className="avatar" aria-hidden="true">{r.name.trim()[0]}</span>
              <span className="grow">
                <span className="title">{r.name}</span>
                <span className="sub">{r.phone ? bnDigits(r.phone) : 'নম্বর দেওয়া নেই'}</span>
              </span>
              {Number(r.balance) > 0
                ? <span className="money red" style={{ fontSize: 17 }}>{taka(r.balance)}</span>
                : Number(r.balance) < 0
                  ? <span className="pill mint">অগ্রিম {taka(-r.balance)}</span>
                  : r.last_entry
                    ? <span className="pill mint" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="check" size={14} width={2.4} />সব আদায়</span>
                    : <span className="pill">বাকি নেই</span>}
            </Link>
          ))}
        </div>
      )}
      <CustomerModal open={adding} onClose={() => setParams({})} onSaved={(id) => navigate(`/dues/${id}`, { replace: true })} />
    </Screen>
  )
}
