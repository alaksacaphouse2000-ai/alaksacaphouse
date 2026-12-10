import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, taka, bnDigits, bnDate, parseAmount, errorText, waLink, daysSince } from '../lib.js'
import { useShop } from '../shop.js'
import { useAuth } from '../auth.jsx'
import { ConfirmDelete, ErrorNote, Icon, Loading, Modal, Screen, Toast } from '../components/ui.jsx'

function today() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export default function CustomerDue() {
  const { id } = useParams()
  const { isOwner } = useAuth()
  const shop = useShop()
  const navigate = useNavigate()
  const [customer, setCustomer] = useState(null)
  const [entries, setEntries] = useState(null)
  const [kind, setKind] = useState(null) // 'due' | 'payment'
  const [toDelete, setToDelete] = useState(null)
  const [deleteCustomer, setDeleteCustomer] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    const [{ data: c }, { data: e }] = await Promise.all([
      supabase.from('customers').select('id, name, phone, note, deleted_at').eq('id', id).maybeSingle(),
      supabase.from('due_entries').select('id, kind, amount, note, entry_date, created_at')
        .eq('customer_id', id).order('entry_date').order('created_at'),
    ])
    if (!c || c.deleted_at) { navigate('/dues', { replace: true }); return }
    setCustomer(c)
    let run = 0
    const withBal = (e || []).map((x) => {
      run += x.kind === 'due' ? Number(x.amount) : -Number(x.amount)
      return { ...x, after: run }
    })
    setEntries(withBal.reverse())
  }, [id, navigate])

  useEffect(() => { load() }, [load])

  function flash(t) { setToast(t); setTimeout(() => setToast(''), 2200) }

  async function removeEntry() {
    setBusy(true)
    const { error: err } = await supabase.from('due_entries').delete().eq('id', toDelete.id)
    setBusy(false)
    setToDelete(null)
    if (err) { setError(errorText(err)); return }
    flash('লেনদেনটি মুছে ফেলা হয়েছে')
    load()
  }

  async function removeCustomer() {
    setBusy(true)
    const { error: err } = await supabase.from('customers').update({ deleted_at: new Date().toISOString() }).eq('id', id)
    setBusy(false)
    if (err) { setError(errorText(err)); setDeleteCustomer(false); return }
    navigate('/dues', { replace: true })
  }

  if (!customer || !entries) return <Screen title="কাস্টমার" back="/dues"><Loading /></Screen>
  const balance = entries[0]?.after ?? 0

  return (
    <Screen title={customer.name} back="/dues" right={customer.phone && (
      <a href={`tel:${customer.phone}`} className="icon-btn mint" aria-label={`${customer.name}-কে ফোন করুন`} style={{ borderRadius: 22, width: 44, height: 44 }}>
        <Icon name="phone" size={20} />
      </a>
    )}>
      <div className="sub" style={{ fontSize: 15, marginTop: -6 }}>
        মোবাইল: {customer.phone ? bnDigits(customer.phone) : 'দেওয়া নেই'}{customer.note ? ` · ${customer.note}` : ''}
      </div>

      <section className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 16 }}>{balance < 0 ? 'অগ্রিম জমা আছে' : 'এখন বাকি আছে'}</span>
          <span className="money" style={{ fontSize: 30, color: balance > 0 ? 'var(--red)' : 'var(--tile)' }}>{taka(Math.abs(balance))}</span>
        </div>
        {balance === 0 && entries.length > 0 && <span className="pill mint" style={{ alignSelf: 'flex-start' }}>সব টাকা আদায় হয়েছে</span>}
        {balance > 0 && customer.phone && (
          <a className="btn" style={{ background: '#1F7A4D' }} target="_blank" rel="noopener"
            href={waLink(customer.phone, `আসসালামু আলাইকুম ${customer.name}। ${shop.name}-এ আপনার বাকি ${taka(balance)}। সুবিধামতো সময়ে পরিশোধ করার অনুরোধ রইল। জাযাকাল্লাহু খাইরান।`)}>
            <Icon name="whatsapp" size={22} color="#fff" />WhatsApp-এ বাকির কথা জানান
          </a>
        )}
        {balance > 0 && entries.length > 0 && daysSince(entries.find((x) => x.kind === 'payment')?.entry_date ?? entries[entries.length - 1].entry_date) > 30 && (
          <span className="pill rose" style={{ alignSelf: 'flex-start' }}>৩০ দিনের বেশি সময় ধরে কোনো আদায় নেই</span>
        )}
        <div className="two">
          <button type="button" className="btn outline-red" onClick={() => setKind('due')}>+ বাকি লিখুন</button>
          <button type="button" className="btn" onClick={() => setKind('payment')}>আদায় হয়েছে</button>
        </div>
      </section>
      <ErrorNote>{error}</ErrorNote>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="h2row"><h2 className="h2">লেনদেনের খাতা</h2></div>
        {entries.length === 0 ? (
          <div className="card empty-note">এখনো কোনো লেনদেন নেই। “বাকি লিখুন” চেপে শুরু করুন।</div>
        ) : (
          <div className="list">
            {entries.map((x) => (
              <div key={x.id} className="row">
                <span className={'pill ' + (x.kind === 'due' ? 'rose' : 'mint')}>{x.kind === 'due' ? 'বাকি' : 'আদায়'}</span>
                <span className="grow">
                  <span className="title" style={{ fontSize: 15 }}>{x.note || (x.kind === 'due' ? 'বাকি' : 'টাকা আদায়')}</span>
                  <span className="sub">{bnDate(x.entry_date)}</span>
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <span className="money" style={{ fontSize: 16, color: x.kind === 'due' ? 'var(--red)' : 'var(--tile)' }}>
                    {x.kind === 'due' ? '+' : '−'}{taka(x.amount)}
                  </span>
                  <span className="sub" style={{ fontSize: 12 }}>বাকি {taka(x.after)}</span>
                </span>
                {isOwner && (
                  <button type="button" className="icon-btn" aria-label="লেনদেনটি মুছুন" onClick={() => setToDelete(x)} style={{ color: 'var(--red)', width: 36 }}>
                    <Icon name="trash" size={18} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {isOwner && (
        <button type="button" className="btn white" style={{ color: 'var(--red)', minHeight: 46, fontSize: 15 }} onClick={() => setDeleteCustomer(true)}>
          <Icon name="trash" size={18} color="#A3402B" />এই কাস্টমারকে মুছে ফেলুন
        </button>
      )}

      <EntryModal kind={kind} customerId={customer.id} onClose={() => setKind(null)}
        onSaved={(k) => { setKind(null); flash(k === 'due' ? 'বাকি লেখা হয়েছে' : 'আদায় লেখা হয়েছে'); load() }} />
      <ConfirmDelete open={!!toDelete} busy={busy} onClose={() => setToDelete(null)} onConfirm={removeEntry}
        title="এই লেনদেনটি মুছে ফেলবেন?"
        text={toDelete ? `${bnDate(toDelete.entry_date)} তারিখের ${taka(toDelete.amount)} ${toDelete.kind === 'due' ? 'বাকি' : 'আদায়'}ের হিসাব মুছে যাবে।` : ''} />
      <ConfirmDelete open={deleteCustomer} busy={busy} onClose={() => setDeleteCustomer(false)} onConfirm={removeCustomer}
        title="কাস্টমারকে মুছে ফেলবেন?"
        text={`${customer.name} আর তার বাকির হিসাব রিসাইকেল বিনে যাবে। ৩০ দিনের মধ্যে অ্যাডমিন পাতা থেকে ফেরত আনা যাবে।`} />
      <Toast text={toast} />
    </Screen>
  )
}

function EntryModal({ kind, customerId, onClose, onSaved }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (kind) { setAmount(''); setNote(''); setDate(today()); setError('') } }, [kind])

  async function submit(e) {
    e.preventDefault()
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) { setError('টাকার পরিমাণ লিখুন।'); return }
    setBusy(true)
    const { error: err } = await supabase.from('due_entries')
      .insert({ customer_id: customerId, kind, amount: a, note: note.trim(), entry_date: date || today() })
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onSaved(kind)
  }

  const isDue = kind === 'due'
  return (
    <Modal open={!!kind} onClose={onClose} sheet title={isDue ? 'বাকি লিখুন' : 'আদায় লিখুন'} labelId="entry-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <label className="field">টাকার পরিমাণ (৳)
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">{isDue ? 'কী নিলেন (ইচ্ছা হলে)' : 'কীভাবে দিলেন (ইচ্ছা হলে)'}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={isDue ? 'যেমন: জায়নামাজ ২টি' : 'যেমন: নগদ, বিকাশ'} />
        </label>
        <label className="field">তারিখ
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className={'btn ' + (isDue ? 'danger' : 'primary')} disabled={busy}>
            {busy ? 'সংরক্ষণ হচ্ছে…' : isDue ? 'বাকি লিখুন' : 'আদায় লিখুন'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
