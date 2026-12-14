import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, bnDigits, bnNum, errorText, toAscii, isNativeApp, APK_URL } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { useShop } from '../shop.js'
import { downloadBackup } from '../backup.js'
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

// অ্যাডমিন পাতার একেকটি সারি: আইকন, নাম, ছোট বিবরণ, ডানে তীর বা লেবেল
function MenuRow({ to, href, onClick, icon, title, note, badge, tone = 'mint', busy }) {
  const inner = (
    <>
      <span className={'menu-ic ' + tone}><Icon name={icon} size={22} /></span>
      <span className="grow"><span className="title">{title}</span>{note && <span className="sub">{note}</span>}</span>
      {badge}
      {busy ? <span className="sub">অপেক্ষা করুন…</span> : <Icon name="chev" size={18} color="#4E5F5C" />}
    </>
  )
  if (href) return <a href={href} className="row menu-row" target="_blank" rel="noopener">{inner}</a>
  return to
    ? <Link to={to} className="row menu-row">{inner}</Link>
    : <button type="button" className="row menu-row" onClick={onClick} disabled={busy}>{inner}</button>
}

function Section({ title, children }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2 className="h2">{title}</h2>
      <div className="list">{children}</div>
    </section>
  )
}

export default function Admin() {
  const { profile, isOwner, signOut } = useAuth()
  const shop = useShop()
  const [people, setPeople] = useState(null)
  const [hasPin, setHasPin] = useState(null)
  const [trashCount, setTrashCount] = useState(0)
  const [pinOpen, setPinOpen] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const [resetFor, setResetFor] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('id, full_name, phone, role, created_at').order('created_at')
    setPeople(data || [])
    if (isOwner) {
      const { data: p } = await supabase.rpc('has_pin')
      setHasPin(Boolean(p))
      const [a, b] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }).not('deleted_at', 'is', null),
        supabase.from('customers').select('id', { count: 'exact', head: true }).not('deleted_at', 'is', null),
      ])
      setTrashCount((a.count || 0) + (b.count || 0))
    }
  }, [isOwner])

  useEffect(() => { load() }, [load])

  function flash(t) { setToast(t); setTimeout(() => setToast(''), 2400) }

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

  async function backup() {
    setBackingUp(true)
    setError('')
    try {
      await downloadBackup(shop.name)
      flash('ব্যাকআপ ফাইল ডাউনলোড হয়েছে')
    } catch (err) {
      setError(errorText(err))
    }
    setBackingUp(false)
  }

  const pending = (people || []).filter((p) => p.role === 'pending')
  const team = (people || []).filter((p) => p.role !== 'pending')

  return (
    <Screen title={isOwner ? 'অ্যাডমিন প্যানেল' : 'আমার তথ্য'}>
      <section className="card pad me-card">
        <span className="avatar big" aria-hidden="true">{(profile.full_name || '?').trim()[0]}</span>
        <span className="grow">
          <span className="title" style={{ fontSize: 18 }}>{profile.full_name || 'নাম দেওয়া নেই'}</span>
          <span className="sub">{bnDigits(profile.phone)}</span>
        </span>
        <span className={'pill ' + ROLE[profile.role][1]}>{ROLE[profile.role][0]}</span>
      </section>

      {isOwner && pending.length > 0 && (
        <section className="card pad attention" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 className="h2">অনুমোদনের অপেক্ষায় ({bnNum(pending.length)} জন)</h2>
          {pending.map((p) => (
            <div key={p.id} className="row">
              <span className="avatar" aria-hidden="true">{(p.full_name || '?').trim()[0]}</span>
              <span className="grow"><span className="title">{p.full_name || 'নাম নেই'}</span><span className="sub">{bnDigits(p.phone)}</span></span>
              <button type="button" className="icon-btn" aria-label={`${p.full_name}-এর পাসওয়ার্ড রিসেট করুন`} onClick={() => setResetFor(p)} style={{ width: 36 }}>
                <Icon name="key" size={18} />
              </button>
              <button type="button" className="btn small" onClick={() => setConfirm({ person: p, role: 'employee' })}>কর্মচারী করুন</button>
            </div>
          ))}
        </section>
      )}

      {isOwner && (
        <>
          <Section title="দোকান">
            <MenuRow to="/admin/shop" icon="shop" title="দোকানের তথ্য" note={[shop.name, shop.phone && bnDigits(shop.phone)].filter(Boolean).join(' · ')} />
            <MenuRow to="/price-list" icon="printer" title="দামের তালিকা প্রিন্ট / PDF" note="কাস্টমারকে দেখানোর মতো, ছবিসহ" />
          </Section>

          <Section title="হিসাব ও নজরদারি">
            <MenuRow to="/admin/reports" icon="chart" title="সংক্ষিপ্ত হিসাব" note="পণ্য, দাম আর বাকির সারাংশ" />
            <MenuRow to="/dues?filter=old" icon="clock" title="পুরোনো বাকি" note="৩০ দিনের বেশি আদায় নেই" tone="rose" />
            <MenuRow to="/admin/activity" icon="list" title="কাজের খাতা" note="কে, কখন, কী করেছে" />
          </Section>

          <Section title="তথ্য সুরক্ষা">
            <MenuRow onClick={backup} busy={backingUp} icon="download" title="ব্যাকআপ ডাউনলোড (Excel)" note="সব পণ্য, কাস্টমার আর লেনদেন" />
            <MenuRow to="/admin/trash" icon="bin" title="রিসাইকেল বিন" note="মুছে ফেলা জিনিস ৩০ দিন পর্যন্ত ফেরত আনা যায়"
              badge={trashCount > 0 && <span className="pill rose">{bnNum(trashCount)}টি</span>} />
          </Section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 className="h2">লোকজন</h2>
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
                      <button type="button" className="icon-btn" aria-label={`${p.full_name}-এর পাসওয়ার্ড রিসেট করুন`} onClick={() => setResetFor(p)} style={{ width: 36 }}>
                        <Icon name="key" size={18} />
                      </button>
                    )}
                    {p.role === 'employee' && (
                      <button type="button" className="icon-btn" aria-label={`${p.full_name}-এর অ্যাক্সেস বন্ধ করুন`} onClick={() => setConfirm({ person: p, role: 'pending' })} style={{ color: 'var(--red)', width: 36 }}>
                        <Icon name="x" size={18} width={2.2} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <p className="hint">কর্মচারী পাসওয়ার্ড ভুলে গেলে তার নামের পাশের চাবি আইকন চেপে নতুন পাসওয়ার্ড দিন।</p>
            <p className="hint">নতুন কর্মচারী নিতে: তিনি নিজের মোবাইল থেকে এই ওয়েবসাইটে “নতুন অ্যাকাউন্ট খুলুন” চাপবেন। তারপর এই পাতায় তার নাম এলে “কর্মচারী করুন” চাপুন।</p>
            <ul className="card rules" style={{ listStyle: 'none', margin: 0, padding: '6px 14px' }}>
              <Rule ok>সব পণ্য, দাম ও হিসাব খাতা দেখতে পারবে</Rule>
              <Rule ok>নতুন পণ্য, কাস্টমার ও বাকি লিখতে পারবে</Rule>
              <Rule ok={false}>কোনো কিছু এডিট করতে পারবে না</Rule>
              <Rule ok={false}>কোনো কিছু মুছতে পারবে না</Rule>
            </ul>
          </section>
        </>
      )}

      {!isOwner && (
        <Section title="দোকান">
          <MenuRow to="/price-list" icon="printer" title="দামের তালিকা" note="কাস্টমারকে দেখানোর মতো, ছবিসহ" />
        </Section>
      )}

      {!isNativeApp() && (
        <Section title="মোবাইল অ্যাপ">
          <MenuRow href={APK_URL} icon="download" title="অ্যান্ড্রয়েড অ্যাপ (APK) ডাউনলোড" note="কর্মচারীদের মোবাইলেও এই লিংক দিয়ে বসানো যাবে" />
        </Section>
      )}

      <Section title="নিরাপত্তা">
        {isOwner && (
          <MenuRow onClick={() => setPinOpen(true)} icon="lock" title={hasPin ? 'দাম বদলানোর পিন বদলান' : 'দাম বদলানোর পিন ঠিক করুন'}
            note="দাম বদলানোর সময় চাওয়া হয়" tone={hasPin === false ? 'rose' : 'mint'}
            badge={hasPin === false && <span className="pill rose">পিন নেই</span>} />
        )}
        <MenuRow onClick={() => setPwOpen(true)} icon="key" title="লগইন পাসওয়ার্ড বদলান" />
        <MenuRow onClick={signOut} icon="logout" title="লগআউট" tone="rose" />
      </Section>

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
      <PasswordModal open={pwOpen} onClose={() => setPwOpen(false)}
        onDone={() => { setPwOpen(false); flash('পাসওয়ার্ড বদলানো হয়েছে') }} />
      <ResetModal person={resetFor} onClose={() => setResetFor(null)}
        onDone={() => { const n = resetFor?.full_name; setResetFor(null); flash(`${n}-এর পাসওয়ার্ড বদলানো হয়েছে`) }} />
      <Toast text={toast} />
    </Screen>
  )
}

function ResetModal({ person, onClose, onDone }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (person) { setPw(''); setPw2(''); setError('') } }, [person])

  async function submit(e) {
    e.preventDefault()
    if (pw.length < 6) { setError('পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।'); return }
    if (pw !== pw2) { setError('দুইবার একই পাসওয়ার্ড লিখুন।'); return }
    setBusy(true)
    const { error: err } = await supabase.rpc('reset_staff_password', { target: person.id, new_password: pw })
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    onDone()
  }

  return (
    <Modal open={!!person} onClose={onClose} sheet title="পাসওয়ার্ড রিসেট" labelId="reset-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <p className="hint">{person?.full_name} ({bnDigits(person?.phone)})-এর জন্য নতুন লগইন পাসওয়ার্ড দিন। পুরোনো পাসওয়ার্ড আর কাজ করবে না।</p>
        <label className="field">নতুন পাসওয়ার্ড<PasswordInput autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="field">নতুন পাসওয়ার্ড আবার লিখুন<PasswordInput autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <p className="hint">সংরক্ষণের পর নতুন পাসওয়ার্ডটা কর্মচারীকে নিজে জানিয়ে দিন। তিনি পরে নিজের “আমার তথ্য” পাতা থেকে এটা বদলে নিতে পারবেন।</p>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'পাসওয়ার্ড রিসেট করুন'}</button>
        </div>
      </form>
    </Modal>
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

function PasswordModal({ open, onClose, onDone }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setPw(''); setPw2(''); setError('') } }, [open])

  async function submit(e) {
    e.preventDefault()
    if (pw.length < 6) { setError('পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।'); return }
    if (pw !== pw2) { setError('দুইবার একই পাসওয়ার্ড লিখুন।'); return }
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (err) { setError(/different from the old/i.test(err.message) ? 'নতুন পাসওয়ার্ড পুরোনোটার চেয়ে আলাদা হতে হবে।' : errorText(err)); return }
    onDone()
  }

  return (
    <Modal open={open} onClose={onClose} sheet title="লগইন পাসওয়ার্ড বদলান" labelId="pw-title">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <label className="field">নতুন পাসওয়ার্ড<PasswordInput autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="field">নতুন পাসওয়ার্ড আবার লিখুন<PasswordInput autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <p className="hint">এরপর থেকে এই মোবাইল নম্বর আর নতুন পাসওয়ার্ড দিয়ে লগইন করবেন।</p>
        <ErrorNote>{error}</ErrorNote>
        <div className="two">
          <button type="button" className="btn soft" onClick={onClose}>বাতিল</button>
          <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'পাসওয়ার্ড বদলান'}</button>
        </div>
      </form>
    </Modal>
  )
}
