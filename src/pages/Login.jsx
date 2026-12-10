import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, phoneToEmail, cleanPhone, errorText, isNativeApp, APK_URL } from '../lib.js'
import { ErrorNote, Icon, PasswordInput } from '../components/ui.jsx'

export function KhatamPattern({ id = 'khatam', opacity = 0.35 }) {
  return (
    <svg className="pattern" aria-hidden="true">
      <defs>
        <pattern id={id} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M8 8H32V32H8Z M20 3L37 20L20 37L3 20Z" fill="none" stroke="#C9952B" strokeOpacity={opacity} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

export default function Login({ mode }) {
  const signup = mode === 'signup'
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setError('')
    const digits = cleanPhone(phone)
    if (digits.length < 11) { setError('১১ অঙ্কের মোবাইল নম্বর দিন।'); return }
    if (password.length < 6) { setError('পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।'); return }
    if (signup && !name.trim()) { setError('আপনার নাম লিখুন।'); return }
    setBusy(true)
    const email = phoneToEmail(digits)
    const { error: err } = signup
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: name.trim(), phone: digits } } })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (err) setError(errorText(err))
  }

  return (
    <div className="screen" style={{ background: 'var(--ground)' }}>
      <div className="login-hero">
        <KhatamPattern />
        <div className="arch">
          <svg width="236" height="290" viewBox="0 0 236 300" aria-hidden="true">
            <path d="M14 300V140C14 76 64 36 118 8C172 36 222 76 222 140V300Z" fill="#0B3B3B" stroke="#C9952B" strokeWidth="2" />
            <path d="M30 300V146C30 92 72 58 118 34C164 58 206 92 206 146V300" fill="none" stroke="#C9952B" strokeOpacity="0.5" />
            <path d="M118 74L126 92L146 94L131 107L135 127L118 117L101 127L105 107L90 94L110 92Z" fill="#C9952B" />
          </svg>
          <div className="name">আল আকসা</div>
          <div className="name2">ক্যাপ হাউজ</div>
          <div className="tag">টুপি, আতর, তসবিহ ও ইসলামিক পণ্য</div>
        </div>
      </div>

      <form className="login-form" onSubmit={submit} noValidate>
        <h1>{signup ? 'নতুন অ্যাকাউন্ট খুলুন' : 'আপনার অ্যাকাউন্টে ঢুকুন'}</h1>
        {signup && (
          <p className="hint">প্রথম যিনি অ্যাকাউন্ট খুলবেন তিনি হবেন মালিক। পরে যারা খুলবেন, মালিক অনুমোদন দিলে তারা কর্মচারী হবেন।</p>
        )}
        {signup && (
          <label className="field">আপনার নাম
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        )}
        <label className="field">মোবাইল নম্বর
          <input type="tel" inputMode="numeric" placeholder="০১XXXXXXXXX" value={phone}
            onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </label>
        <label className="field">পাসওয়ার্ড
          <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={signup ? 'new-password' : 'current-password'} />
        </label>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary block" disabled={busy}>
          {busy ? 'অপেক্ষা করুন…' : signup ? 'অ্যাকাউন্ট খুলুন' : 'লগইন করুন'}
        </button>
        {signup
          ? <Link to="/" style={{ alignSelf: 'center', padding: 10, fontSize: 15 }}>আগেই অ্যাকাউন্ট আছে? লগইন করুন</Link>
          : <Link to="/signup" style={{ alignSelf: 'center', padding: 10, fontSize: 15 }}>নতুন অ্যাকাউন্ট খুলুন</Link>}
      </form>
      {!isNativeApp() && <a href={APK_URL} className="apk-link"><Icon name="download" size={18} />অ্যান্ড্রয়েড অ্যাপ ডাউনলোড করুন</a>}
      <p className="credit">Designed &amp; Developed by <a href="https://muftiabdussabur.com" target="_blank" rel="noopener">Mufti Abdus Sabur</a></p>
    </div>
  )
}
