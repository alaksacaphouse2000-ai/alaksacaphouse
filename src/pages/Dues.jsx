import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, taka, bnDigits, bnNum, cleanPhone, errorText, daysSince } from '../lib.js'
import { Dock, ErrorNote, Icon, Loading, Modal, Screen } from '../components/ui.jsx'
import Cashbook from './Cashbook.jsx'
import { partyLabel } from '../hisab.js'

// ৩০ দিনের বেশি কোনো আদায় নেই (কখনো আদায় না হলে কাস্টমার যোগের দিন থেকে)
export function isOldDue(r) {
  return Number(r.balance) > 0 && daysSince(r.last_payment || r.created_at) > 30
}


// ব্যালেন্স ধনাত্মক = পাবো (লাল), ঋণাত্মক = দেবো (সবুজ)
export function Balance({ value, size = 17 }) {
  const b = Number(value)
  if (b === 0) return <span className="pill">হিসাব সমান</span>
  return (
    <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.25 }}>
      <span className={'money ' + (b > 0 ? 'red' : 'green')} style={{ fontSize: size }}>{taka(Math.abs(b))}</span>
      <span className={b > 0 ? 'txt-red' : 'txt-green'} style={{ fontSize: 12, fontWeight: 600 }}>{b > 0 ? 'পাবো' : 'দেবো'}</span>
    </span>
  )
}

export function CustomerModal({ open, onClose, onSaved, defaultType = 'customer' }) {
  const [type, setType] = useState(defaultType)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setType(defaultType); setName(''); setPhone(''); setNote(''); setError('') } }, [open, defaultType])

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) { setError(`${partyLabel(type)}ের নাম লিখুন।`); return }
    const digits = cleanPhone(phone)
    if (digits && digits.length < 11) { setError('১১ অঙ্কের মোবাইল নম্বর দিন।'); return }
    setBusy(true)
    const { data, error: err } = await supabase.from('customers')
      .insert({ name: name.trim(), phone: digits, note: note.trim(), party_type: type }).select('id').single()
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onSaved(data.id)
  }

  return (
    <Modal open={open} onClose={onClose} sheet title="নতুন কাস্টমার/সাপ্লায়ার" labelId="cust-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <div className="seg" role="group" aria-label="ধরন">
          <button type="button" className={type === 'customer' ? 'on' : ''} aria-pressed={type === 'customer'} onClick={() => setType('customer')}>কাস্টমার</button>
          <button type="button" className={type === 'supplier' ? 'on' : ''} aria-pressed={type === 'supplier'} onClick={() => setType('supplier')}>সাপ্লায়ার</button>
        </div>
        <p className="hint" style={{ fontSize: 13 }}>
          {type === 'customer' ? 'যিনি দোকান থেকে মাল কেনেন, যার কাছে টাকা পাবেন।' : 'যার কাছ থেকে দোকানের মাল কেনেন, যাকে টাকা দেবেন।'}
        </p>
        <label className="field">নাম<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">মোবাইল নম্বর<input type="tel" inputMode="numeric" placeholder="০১XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="field">ঠিকানা বা নোট (ইচ্ছা হলে)<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'যোগ করুন'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Dues() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'cash' ? 'cash' : 'party'

  return (
    <Screen title="হিসাব খাতা" nav={false}>
      <div className="seg big" role="tablist" aria-label="হিসাব খাতার অংশ">
        <button type="button" role="tab" aria-selected={tab === 'party'} className={tab === 'party' ? 'on' : ''}
          onClick={() => setParams({}, { replace: true })}>কাস্টমার ও সাপ্লায়ার</button>
        <button type="button" role="tab" aria-selected={tab === 'cash'} className={tab === 'cash' ? 'on' : ''}
          onClick={() => setParams({ tab: 'cash' }, { replace: true })}>আয়-ব্যয়</button>
      </div>
      {tab === 'cash' ? <Cashbook /> : <Parties params={params} setParams={setParams} />}
    </Screen>
  )
}

function Parties({ params, setParams }) {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const adding = params.get('new') === '1'
  const filter = params.get('filter') || 'all'

  useEffect(() => {
    supabase.from('customer_balances').select('id, name, phone, balance, last_entry, last_payment, created_at, party_type')
      .order('name')
      .then(({ data, error: err }) => { if (err) setError(errorText(err)); setRows(data || []) })
  }, [])

  const all = rows || []
  const receive = all.reduce((s, r) => s + Math.max(0, Number(r.balance)), 0)
  const pay = all.reduce((s, r) => s + Math.max(0, -Number(r.balance)), 0)
  const nCust = all.filter((r) => r.party_type !== 'supplier').length
  const nSupp = all.length - nCust
  const oldCount = all.filter(isOldDue).length

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    const digits = cleanPhone(q)
    return all
      .filter((r) => filter !== 'customer' || r.party_type !== 'supplier')
      .filter((r) => filter !== 'supplier' || r.party_type === 'supplier')
      .filter((r) => filter !== 'old' || isOldDue(r))
      .filter((r) => !t || r.name.toLowerCase().includes(t) || (digits && r.phone.includes(digits)))
      .sort((a, b) => Math.abs(Number(b.balance)) - Math.abs(Number(a.balance)) || a.name.localeCompare(b.name, 'bn'))
  }, [rows, q, filter])

  const set = (p) => setParams(p, { replace: true })

  return (
    <>
      <section className="card totals" aria-label="মোট হিসাব">
        <div><span className="money red">{rows ? taka(receive) : '…'}</span><span>মোট পাবো</span></div>
        <div><span className="money green">{rows ? taka(pay) : '…'}</span><span>মোট দেবো</span></div>
      </section>
      <label className="search">
        <Icon name="search" size={20} color="#4E5F5C" width={2} />
        <input type="search" placeholder="নাম বা মোবাইল নম্বর" aria-label="খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="বাছাই">
        {[['all', `সবাই ${bnNum(all.length)}`], ['customer', `কাস্টমার ${bnNum(nCust)}`], ['supplier', `সাপ্লায়ার ${bnNum(nSupp)}`],
          ['old', `পুরোনো বাকি${oldCount ? ` ${bnNum(oldCount)}` : ''}`]].map(([k, label]) => (
          <button key={k} type="button" className={'chip' + (filter === k ? ' on' : '')} aria-pressed={filter === k}
            onClick={() => set(k === 'all' ? {} : { filter: k })}>{label}</button>
        ))}
      </div>
      {filter === 'old' && <p className="hint">যাদের কাছে টাকা পাবেন, কিন্তু ৩০ দিনের বেশি সময় কোনো টাকা আদায় হয়নি।</p>}
      <ErrorNote>{error}</ErrorNote>
      {!rows ? <Loading /> : shown.length === 0 ? (
        <div className="card empty-note">
          {q ? 'এই নামে বা নম্বরে কেউ নেই।' : filter === 'old' ? 'পুরোনো কোনো বাকি নেই।' : filter === 'supplier' ? 'এখনো কোনো সাপ্লায়ার যোগ করা হয়নি।' : 'এখনো কাউকে যোগ করা হয়নি।'}
        </div>
      ) : (
        <div className="list">
          {shown.map((r) => (
            <Link key={r.id} to={`/dues/${r.id}`} className="row">
              <span className={'avatar' + (r.party_type === 'supplier' ? ' supp' : '')} aria-hidden="true">{r.name.trim()[0]}</span>
              <span className="grow">
                <span className="title">{r.name}</span>
                <span className="sub">{partyLabel(r.party_type)}{r.phone ? ` · ${bnDigits(r.phone)}` : ''}</span>
              </span>
              <Balance value={r.balance} />
            </Link>
          ))}
        </div>
      )}
      <Dock>
        <div className="fab-row">
          <button type="button" className="fab gold" onClick={() => set({ ...(filter !== 'all' ? { filter } : {}), new: '1' })}>
            <Icon name="plus" size={20} width={2.4} />নতুন কাস্টমার/সাপ্লায়ার
          </button>
        </div>
      </Dock>
      <CustomerModal open={adding} defaultType={filter === 'supplier' ? 'supplier' : 'customer'}
        onClose={() => set(filter !== 'all' ? { filter } : {})} onSaved={(id) => navigate(`/dues/${id}`, { replace: true })} />
    </>
  )
}
