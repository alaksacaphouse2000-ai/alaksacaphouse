import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, taka, bnDigits, bnDate, parseAmount, errorText, waLink, daysSince, cleanPhone } from '../lib.js'
import { useShop } from '../shop.js'
import { useAuth } from '../auth.jsx'
import { ConfirmDelete, ErrorNote, Icon, Loading, Modal, Screen, Toast } from '../components/ui.jsx'
import { partyLabel, METHODS, today } from '../hisab.js'
import { usePin, mustChange } from '../pin.jsx'

// kind: 'due' = দিলাম (মাল বা টাকা দিলাম → পাবো বাড়ে), 'payment' = পেলাম (টাকা বা মাল পেলাম → পাবো কমে)
const KIND = { due: 'দিলাম', payment: 'পেলাম' }

export default function CustomerDue() {
  const { id } = useParams()
  const { isOwner } = useAuth()
  const shop = useShop()
  const navigate = useNavigate()
  const askPin = usePin()
  const [customer, setCustomer] = useState(null)
  const [entries, setEntries] = useState(null)
  const [kind, setKind] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [deleteCustomer, setDeleteCustomer] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState(false)

  const load = useCallback(async () => {
    const [{ data: c }, { data: e }] = await Promise.all([
      supabase.from('customers').select('id, name, phone, note, deleted_at, party_type').eq('id', id).maybeSingle(),
      supabase.from('due_entries').select('id, kind, amount, method, note, entry_date, created_at')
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
    if (!(await askPin('মুছে ফেলতে'))) return
    setBusy(true)
    const { data: changed, error: err } = await supabase.from('customers').update({ deleted_at: new Date().toISOString() }).eq('id', id).select('id')
    setBusy(false)
    if (err) { setError(errorText(err)); setDeleteCustomer(false); return }
    if (!changed?.length) { setError('মোছা হয়নি। পিনের সময় শেষ হয়ে থাকতে পারে, আবার চেষ্টা করুন।'); setDeleteCustomer(false); return }
    navigate('/dues', { replace: true })
  }

  if (!customer || !entries) return <Screen title="হিসাব" back="/dues"><Loading /></Screen>
  const balance = entries[0]?.after ?? 0
  const who = partyLabel(customer.party_type)
  const backTo = customer.party_type === 'supplier' ? '/dues?filter=supplier' : '/dues'
  const lastIn = entries.find((x) => x.kind === 'payment')?.entry_date ?? entries[entries.length - 1]?.entry_date

  // গ্রাহককে পাঠানোর মতো হিসাবের সারাংশ (শেষ ১০টি লেনদেন)
  const statement = [
    `আসসালামু আলাইকুম ${customer.name}।`,
    `${shop.name}-এর হিসাব (${bnDate(today())}):`,
    ...entries.slice(0, 10).reverse().map((x) => `• ${bnDate(x.entry_date)}: ${x.kind === 'due' ? 'দিলাম' : 'পেলাম'} ${taka(x.amount)}${x.note ? ` (${x.note})` : ''}`),
    balance > 0 ? `মোট বাকি: ${taka(balance)}` : balance < 0 ? `আপনার পাওনা: ${taka(-balance)}` : 'হিসাব সমান, কোনো বাকি নেই।',
    'জাযাকাল্লাহু খাইরান।',
  ].join('\n')

  async function shareStatement() {
    setMenu(false)
    try {
      if (navigator.share) { await navigator.share({ text: statement }); return }
      await navigator.clipboard.writeText(statement)
      flash('হিসাব কপি হয়েছে')
    } catch (err) {
      if (err?.name !== 'AbortError') flash('শেয়ার করা গেল না')
    }
  }

  const ACTIONS = (
      <div className="action-bar">
        <button type="button" className="btn danger" onClick={() => setKind('due')}><Icon name="up" size={20} width={2.4} />দিলাম</button>
        <button type="button" className="btn green" onClick={() => setKind('payment')}><Icon name="downArrow" size={20} width={2.4} />পেলাম</button>
      </div>
  )

  return (
    <Screen title={customer.name} back={backTo} dock={ACTIONS} right={
      <div className="top-actions">
        {customer.phone && (
          <a href={`tel:${customer.phone}`} className="icon-btn mint" aria-label={`${customer.name}-কে ফোন করুন`} style={{ borderRadius: 22, width: 44, height: 44 }}>
            <Icon name="phone" size={20} />
          </a>
        )}
        <button type="button" className="icon-btn mint" aria-label="আরও অপশন" aria-haspopup="menu" aria-expanded={menu}
          style={{ borderRadius: 22, width: 44, height: 44 }} onClick={() => setMenu(!menu)}>
          <Icon name="more" size={22} width={2} />
        </button>
        {menu && (
          <>
            <div className="menu-overlay" onClick={() => setMenu(false)} aria-hidden="true" />
            <div className="menu-pop" role="menu" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(false) }}>
              {isOwner && (
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setEditing(true) }}>
                  <Icon name="edit" size={20} />তথ্য এডিট করুন
                </button>
              )}
              {customer.phone && (
                <a role="menuitem" target="_blank" rel="noopener" href={waLink(customer.phone, statement)} onClick={() => setMenu(false)}>
                  <Icon name="whatsapp" size={20} />WhatsApp-এ হিসাব পাঠান
                </a>
              )}
              <button type="button" role="menuitem" onClick={shareStatement}>
                <Icon name="share" size={20} />হিসাব শেয়ার/কপি করুন
              </button>
              {isOwner && (
                <>
                  <hr />
                  <button type="button" role="menuitem" className="danger" onClick={() => { setMenu(false); setDeleteCustomer(true) }}>
                    <Icon name="trash" size={20} />এই {who}কে মুছে ফেলুন
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    }>
      <div className="sub" style={{ fontSize: 15, marginTop: -6 }}>
        {who} · মোবাইল: {customer.phone ? bnDigits(customer.phone) : 'দেওয়া নেই'}{customer.note ? ` · ${customer.note}` : ''}
      </div>

      <section className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 16 }}>{balance > 0 ? 'মোট পাবো' : balance < 0 ? 'মোট দেবো' : 'হিসাব'}</span>
          <span className={'money ' + (balance > 0 ? 'red' : balance < 0 ? 'green' : '')} style={{ fontSize: 30 }}>
            {balance === 0 ? 'সমান' : taka(Math.abs(balance))}
          </span>
        </div>
        {balance === 0 && entries.length > 0 && <span className="pill mint" style={{ alignSelf: 'flex-start' }}>সব হিসাব মিটে গেছে</span>}
        {balance > 0 && customer.phone && (
          <a className="btn" style={{ background: '#1F7A4D' }} target="_blank" rel="noopener"
            href={waLink(customer.phone, `আসসালামু আলাইকুম ${customer.name}। ${shop.name}-এ আপনার বাকি ${taka(balance)}। সুবিধামতো সময়ে পরিশোধ করার অনুরোধ রইল। জাযাকাল্লাহু খাইরান।`)}>
            <Icon name="whatsapp" size={22} color="#fff" />WhatsApp-এ তাগাদা পাঠান
          </a>
        )}
        {balance > 0 && lastIn && daysSince(lastIn) > 30 && (
          <span className="pill rose" style={{ alignSelf: 'flex-start' }}>৩০ দিনের বেশি সময় ধরে কোনো আদায় নেই</span>
        )}
      </section>
      <ErrorNote>{error}</ErrorNote>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="h2row"><h2 className="h2">লেনদেনের খাতা</h2></div>
        {entries.length === 0 ? (
          <div className="card empty-note">এখনো কোনো লেনদেন নেই। নিচের “দিলাম” বা “পেলাম” চেপে শুরু করুন।</div>
        ) : (
          <div className="list ledger">
            <div className="ledger-row head" aria-hidden="true">
              <span>তারিখ ও বিবরণ</span><span className="txt-red">দিলাম</span><span className="txt-green">পেলাম</span>
            </div>
            {entries.map((x) => (
              <div key={x.id} className="ledger-row">
                <span className="grow">
                  <span className="title" style={{ fontSize: 15 }}>{bnDate(x.entry_date)}</span>
                  <span className="sub">{[x.note, x.method].filter(Boolean).join(' · ') || KIND[x.kind]}</span>
                  <span className="sub" style={{ fontSize: 12 }}>
                    {x.after > 0 ? `পাবো ${taka(x.after)}` : x.after < 0 ? `দেবো ${taka(-x.after)}` : 'হিসাব সমান'}
                  </span>
                </span>
                <span className="amt">{x.kind === 'due' ? <span className="cell red">{taka(x.amount)}</span> : '—'}</span>
                <span className="amt">{x.kind === 'payment' ? <span className="cell green">{taka(x.amount)}</span> : '—'}</span>
                {isOwner && (
                  <button type="button" className="icon-btn del" aria-label={`${bnDate(x.entry_date)} তারিখের লেনদেনটি মুছুন`} onClick={() => setToDelete(x)}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="hint" style={{ fontSize: 13, textAlign: 'center' }}>
          দিলাম = মাল বা টাকা দিলাম (পাবো বাড়ে) · পেলাম = টাকা বা মাল পেলাম (পাবো কমে)
        </p>
      </section>

      <EntryModal kind={kind} party={customer} balance={balance} onClose={() => setKind(null)}
        onSaved={(k) => { setKind(null); flash(k === 'due' ? 'দিলাম লেখা হয়েছে' : 'পেলাম লেখা হয়েছে'); load() }} />
      <ConfirmDelete open={!!toDelete} busy={busy} onClose={() => setToDelete(null)} onConfirm={removeEntry}
        title="এই লেনদেনটি মুছে ফেলবেন?"
        text={toDelete ? `${bnDate(toDelete.entry_date)} তারিখের ${taka(toDelete.amount)} ${KIND[toDelete.kind]}-এর হিসাব মুছে যাবে।` : ''} />
      <EditPartyModal open={editing} party={customer} onClose={() => setEditing(false)}
        onSaved={() => { setEditing(false); flash('তথ্য বদলানো হয়েছে'); load() }} />
      <ConfirmDelete open={deleteCustomer} busy={busy} onClose={() => setDeleteCustomer(false)} onConfirm={removeCustomer}
        title={`${who}কে মুছে ফেলবেন?`}
        text={`${customer.name} আর তার সব হিসাব রিসাইকেল বিনে যাবে। ৩০ দিনের মধ্যে অ্যাডমিন পাতা থেকে ফেরত আনা যাবে।`} />
      <Toast text={toast} />
    </Screen>
  )
}

function EntryModal({ kind, party, balance, onClose, onSaved }) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('নগদ')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (kind) { setAmount(''); setMethod('নগদ'); setNote(''); setDate(today()); setError('') } }, [kind])

  async function submit(e) {
    e.preventDefault()
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) { setError('টাকার পরিমাণ লিখুন।'); return }
    setBusy(true)
    const { error: err } = await supabase.from('due_entries')
      .insert({ customer_id: party.id, kind, amount: a, method, note: note.trim(), entry_date: date || today() })
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onSaved(kind)
  }

  const gave = kind === 'due'
  const a = parseAmount(amount)
  const after = balance + (Number.isFinite(a) && a > 0 ? (gave ? a : -a) : 0)
  const supplier = party.party_type === 'supplier'
  const hintGave = supplier ? 'যেমন: আগের মালের টাকা পরিশোধ' : 'যেমন: জায়নামাজ ২টি (বাকিতে)'
  const hintGot = supplier ? 'যেমন: ১০০ পিস টুপি (বাকিতে)' : 'যেমন: আগের বাকির টাকা'

  return (
    <Modal open={!!kind} onClose={onClose} sheet title={`${gave ? 'দিলাম' : 'পেলাম'} — ${party.name}`} labelId="entry-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <label className="field">টাকার পরিমাণ (৳)
          <input className={'amount-input ' + (gave ? 'red' : 'green')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="কীভাবে">
          {METHODS.map((m) => (
            <button key={m} type="button" className={'chip' + (method === m ? ' on' : '')} aria-pressed={method === m}
              onClick={() => setMethod(method === m ? '' : m)}>{m}</button>
          ))}
        </div>
        <label className="field">বিবরণ (ইচ্ছা হলে)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={gave ? hintGave : hintGot} />
        </label>
        <label className="field">তারিখ
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="after-note">
          <span>এরপর</span>
          <b className={after > 0 ? 'txt-red' : after < 0 ? 'txt-green' : ''}>
            {after > 0 ? `${taka(after)} পাবো` : after < 0 ? `${taka(-after)} দেবো` : 'হিসাব সমান'}
          </b>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className={'btn ' + (gave ? 'danger' : 'green')} disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
        </div>
      </form>
    </Modal>
  )
}

function EditPartyModal({ open, party, onClose, onSaved }) {
  const [type, setType] = useState(party.party_type)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const askPin = usePin()

  useEffect(() => {
    if (open) { setType(party.party_type || 'customer'); setName(party.name); setPhone(party.phone ? bnDigits(party.phone) : ''); setNote(party.note || ''); setError('') }
  }, [open, party])

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) { setError('নাম লিখুন।'); return }
    const digits = cleanPhone(phone)
    if (digits && digits.length < 11) { setError('১১ অঙ্কের মোবাইল নম্বর দিন।'); return }
    if (!(await askPin('তথ্য বদলাতে'))) return
    setBusy(true)
    const { data: changed, error: err } = await supabase.from('customers')
      .update({ name: name.trim(), phone: digits, note: note.trim(), party_type: type }).eq('id', party.id).select('id')
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    try { mustChange(changed) } catch (e2) { setError(e2.message); return }
    onSaved()
  }

  return (
    <Modal open={open} onClose={onClose} sheet title="তথ্য এডিট করুন" labelId="edit-party-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <div className="seg" role="group" aria-label="ধরন">
          <button type="button" className={type === 'customer' ? 'on' : ''} aria-pressed={type === 'customer'} onClick={() => setType('customer')}>কাস্টমার</button>
          <button type="button" className={type === 'supplier' ? 'on' : ''} aria-pressed={type === 'supplier'} onClick={() => setType('supplier')}>সাপ্লায়ার</button>
        </div>
        <label className="field">নাম<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">মোবাইল নম্বর<input type="tel" inputMode="numeric" placeholder="০১XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="field">ঠিকানা বা নোট<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <p className="hint" style={{ fontSize: 13 }}>আগের সব লেনদেন যেমন আছে তেমনই থাকবে।</p>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
        </div>
      </form>
    </Modal>
  )
}
