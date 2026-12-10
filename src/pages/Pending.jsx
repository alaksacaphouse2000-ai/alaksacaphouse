import { useState } from 'react'
import { useAuth } from '../auth.jsx'
import { bnDigits } from '../lib.js'

export default function Pending() {
  const { profile, refresh, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  return (
    <div className="center-page">
      <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 400 }}>
        <h1 className="serif" style={{ margin: 0, fontSize: 24 }}>মালিকের অনুমোদনের অপেক্ষায়</h1>
        <p className="muted-p">
          {profile?.full_name ? `${profile.full_name}, ` : ''}আপনার অ্যাকাউন্ট খোলা হয়েছে
          {profile?.phone ? ` (${bnDigits(profile.phone)})` : ''}। মালিক অ্যাডমিন পাতা থেকে আপনাকে কর্মচারী করলে অ্যাপটি চালু হবে।
        </p>
        <button className="btn primary" disabled={busy}
          onClick={async () => { setBusy(true); await refresh(); setBusy(false) }}>
          {busy ? 'দেখা হচ্ছে…' : 'আবার দেখুন'}
        </button>
        <button className="btn soft" onClick={signOut}>লগআউট</button>
      </div>
    </div>
  )
}
