import { useCallback, useEffect, useState } from 'react'
import { supabase, bnDigits, errorText, toAscii } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { ErrorNote, Icon, Loading, Modal, PasswordInput, Screen, Toast } from '../components/ui.jsx'

const ROLE = { owner: ['মালিক', 'gold'], employee: ['কর্মচারী', ''], pending: ['অনুমোদন বাকি', 'rose'] }

function Rule({ ok, children }) {
  return (
    <li>
      <span className="dot" style={{ background: ok ? 'var(--mint)' : 'var(--red-soft)' }}>
        <Icon name={ok ? 'check' : 'x'} size={16} color={ok ? '#0E4F4F' : '#A3402B'} width={2.4} />
      </span>
      {children}
    </li>
  )
}

export default function Admin() {
  const { profile, isOwner, signOut } = useAuth()
  const [people, setPeople] = useState(null)
  const [hasPin, setHasPin] = useState(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [confirm, setConfirm] = useState(null) // { person, role }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('id, full_name, phone, role, created_at').order('created_at')
    setPeople(data || [])
    if (isOwner) {
      const { data: p } = await supabase.rpc('has_pin')
      setHasPin(Boolean(p))
    }
  }, [isOwner])

  useEffect(() => { load() }, [load])

  function flash(t) { setToast(t); setTimeout(() => setToast(''), 2200) }

  async function setRole() {
    setBusy(true)
    const { error: err } = await supabase.from('profiles').update({ role: confirm.role }).eq('id', confirm.person.id)
    setBusy(false)
    const role = confirm.role
    setConfirm(null)
    if (err) { setError(errorText(err)); return }
    flash(role === 'employee' ? 'কর্মচারী করা হয়েছে' : 'অ্যাক্সেস বন্ধ করা হয়েছে')
    load()
  }

  const pending = (people || []).filter((p) => p.role === 'pending')
  const team = (people || []).filter((p) => p.role !== 'pending')

  return (
    <Screen title={isOwner ? 'অ্যাডমিন প্যানেল' : 'আমার তথ্য'} right={
      <button type="button" className="btn small soft" onClick={signOut} style={{ background: 'none', color: 'var(--tile)' }}>
        <Icon name="logout" size={18} />লগআউট
      </button>
    }>
      {!isOwner && (
        <section className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="title">{profile.full_name || 'নাম দেওয়া নেই'}</span>
          <span className="sub">{bnDigits(profile.phone)} · কর্মচারী</span>
        </section>
      )}

      {isOwner && pending.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2row"><h2 className="h2">অনুমোদনের অপেক্ষায়</h2></div>
          <div className="list">
            {pending.map((p) => (
              <div key={p.id} className="row">
                <span className="avatar" aria-hidden="true">{(p.full_name || '?').trim()[0]}</span>
                <span className="grow"><span className="title">{p.full_name || 'নাম নেই'}</span><span className="sub">{bnDigits(p.phone)}</span></span>
                <button type="button" className="btn small" onClick={() => setConfirm({ person: p, role: 'employee' })}>কর্মচারী করুন</button>
              </div>
            ))}
          </div>
        </section>
      )}

      {isOwner && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2row"><h2 className="h2">যারা অ্যাপ চালান</h2></div>
          {!people ? <Loading /> : (
            <div className="list">
              {team.map((p) => (
                <div key={p.id} className="row">
                  <span className="avatar" aria-hidden="true" style={p.role === 'owner' ? { background: 'var(--tile)', color: 'var(--gold-light)' } : undefined}>
                    {(p.full_name || '?').trim()[0]}
                  </span>
                  <span className="grow"><span className="title">{p.full_name || 'নাম নেই'}{p.id === profile.id ? ' (আপনি)' : ''}</span><span className="sub">{bnDigits(p.phone)}</span></span>
                  <span className={'pill ' + ROLE[p.role][1]}>{ROLE[p.role][0]}</span>
                  {p.role === 'employee' && (
                    <button type="button" className="icon-btn" aria-label={`${p.full_name}-এর অ্যাক্সেস বন্ধ করুন`} onClick={() => setConfirm({ person: p, role: 'pending' })} style={{ color: 'var(--red)', width: 36 }}>
                      <Icon name="x" size={18} width={2.2} />
                    </button>
                  )}
                </div>
              ))}
              <button type="button" className="row" onClick={() => setPinOpen(true)}
                style={{ width: '100%', border: 0, background: 'none', color: 'var(--tile)', fontSize: 15, fontWeight: 600, minHeight: 48 }}>
                <Icon name="lock" size={18} />{hasPin ? 'আমার পিন বদলান' : 'দাম বদলানোর পিন ঠিক করুন'}
                {hasPin === false && <span className="pill rose" style={{ marginLeft: 'auto' }}>পিন নেই</span>}
              </button>
            </div>
          )}
          <p className="hint">নতুন কর্মচারী নিতে: তিনি নিজের মোবাইল থেকে এই ওয়েবসাইটে “নতুন অ্যাকাউন্ট খুলুন” চাপবেন। তারপর এখানে তার নামের পাশে “কর্মচারী করুন” চাপুন।</p>
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="h2row"><h2 className="h2">কর্মচারী যা করতে পারবে</h2></div>
        <ul className="card rules" style={{ listStyle: 'none', margin: 0, padding: '6px 14px' }}>
          <Rule ok>সব পণ্য, দাম ও বাকি খাতা দেখতে পারবে</Rule>
          <Rule ok>নতুন পণ্য, কাস্টমার ও বাকি লিখতে পারবে</Rule>
          <Rule ok={false}>কোনো কিছু এডিট করতে পারবে না</Rule>
          <Rule ok={false}>কোনো কিছু মুছতে পারবে না</Rule>
        </ul>
      </section>

      <section className="safe" aria-label="ডেটা সুরক্ষা">
        <Icon name="cloud" size={32} color="#E3C27A" />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>সব তথ্য অনলাইনে নিরাপদে আছে</div>
          <div style={{ fontSize: 13, color: '#CFE0DC' }}>মোবাইল হারালেও লগইন করলে সব ফিরে পাবেন</div>
        </div>
      </section>
      <ErrorNote>{error}</ErrorNote>
      <p className="credit">Designed &amp; Developed by <a href="https://muftiabdussabur.com" target="_blank" rel="noopener">Mufti Abdus Sabur</a></p>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm?.role === 'employee' ? 'কর্মচারী করবেন?' : 'অ্যাক্সেস বন্ধ করবেন?'} labelId="role-title">
        <p className="muted-p">
          {confirm?.role === 'employee'
            ? `${confirm?.person.full_name} সব কিছু দেখতে ও নতুন এন্ট্রি করতে পারবেন, কিন্তু এডিট বা মুছতে পারবেন না।`
            : `${confirm?.person.full_name} আর অ্যাপ ব্যবহার করতে পারবেন না। পরে চাইলে আবার কর্মচারী করতে পারবেন।`}
        </p>
        <div className="two">
          <button type="button" className="btn soft" onClick={() => setConfirm(null)}>বাতিল</button>
          <button type="button" className={'btn ' + (confirm?.role === 'employee' ? 'primary' : 'danger')} onClick={setRole} disabled={busy}>
            {confirm?.role === 'employee' ? 'কর্মচারী করুন' : 'অ্যাক্সেস বন্ধ করুন'}
          </button>
        </div>
      </Modal>
      <PinModal open={pinOpen} hasPin={hasPin} onClose={() => setPinOpen(false)}
        onDone={() => { setPinOpen(false); flash('পিন সংরক্ষণ হয়েছে'); load() }} />
      <Toast text={toast} />
    </Screen>
  )
}

function PinModal({ open, hasPin, onClose, onDone }) {
  const [oldPin, setOldPin] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setOldPin(''); setPin(''); setPin2(''); setError('') } }, [open])

  async function submit(e) {
    e.preventDefault()
    const a = toAscii(pin), b = toAscii(pin2)
    if (!/^\d{4,6}$/.test(a)) { setError('পিন ৪ থেকে ৬ অঙ্কের হতে হবে।'); return }
    if (a !== b) { setError('দুইবার একই পিন লিখুন।'); return }
    setBusy(true)
    const { error: err } = await supabase.rpc('set_my_pin', { new_pin: a, old_pin: hasPin ? toAscii(oldPin) : null })
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onDone()
  }

  return (
    <Modal open={open} onClose={onClose} sheet title={hasPin ? 'পিন বদলান' : 'নতুন পিন ঠিক করুন'} labelId="pin-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <p className="hint">দাম বদলানোর সময় এই পিন চাওয়া হবে। পিন কাউকে বলবেন না।</p>
        {hasPin && (
          <label className="field">পুরোনো পিন<PasswordInput pin inputMode="numeric" maxLength={6} value={oldPin} onChange={(e) => setOldPin(e.target.value)} /></label>
        )}
        <label className="field">নতুন পিন (৪–৬ অঙ্ক)<PasswordInput pin inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} /></label>
        <label className="field">নতুন পিন আবার লিখুন<PasswordInput pin inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value)} /></label>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'পিন সংরক্ষণ করুন'}</button>
        </div>
      </form>
    </Modal>
  )
}
