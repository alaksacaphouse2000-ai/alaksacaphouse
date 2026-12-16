import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { supabase, toAscii } from './lib.js'
import { ErrorNote, Icon, Modal, PasswordInput } from './components/ui.jsx'

// পণ্য বা কাস্টমার এডিট/মোছার আগে মালিকের "দাম বদলানোর পিন" চাওয়া হয়।
// ব্যবহার: const askPin = usePin(); if (!(await askPin('পণ্য মুছতে'))) return
// পিন ঠিক হলে ডেটাবেস ৩ মিনিটের জন্য কাজটি করতে দেয়; পিন ছাড়া ডেটাবেস নিজেই আটকে দেয়।
const PinContext = createContext(null)

const MESSAGES = {
  wrong: 'পিন মেলেনি। আবার চেষ্টা করুন।',
  locked: 'অনেকবার ভুল পিন দেওয়া হয়েছে। ৫ মিনিট পর আবার চেষ্টা করুন।',
  nopin: 'আগে অ্যাডমিন পাতা থেকে “দাম বদলানোর পিন” ঠিক করুন।',
  denied: 'শুধু মালিক এই কাজটি করতে পারেন।',
}

export function PinProvider({ children }) {
  const [ask, setAsk] = useState(null) // { action }
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const resolver = useRef(null)

  const askPin = useCallback((action) => new Promise((resolve) => {
    resolver.current = resolve
    setPin('')
    setError('')
    setAsk({ action })
  }), [])

  function finish(ok) {
    setAsk(null)
    setPin('')
    resolver.current?.(ok)
    resolver.current = null
  }

  async function submit(e) {
    e.preventDefault()
    const digits = toAscii(pin)
    if (!/^\d{4,6}$/.test(digits)) { setError('৪ থেকে ৬ অঙ্কের পিন দিন।'); return }
    setBusy(true)
    const { data, error: err } = await supabase.rpc('unlock_with_pin', { p_pin: digits })
    setBusy(false)
    if (err) { setError(/Failed to fetch|NetworkError/i.test(err.message) ? 'ইন্টারনেট সংযোগ নেই।' : err.message); return }
    if (data !== 'ok') { setError(MESSAGES[data] || 'পিন যাচাই করা গেল না।'); setPin(''); return }
    finish(true)
  }

  return (
    <PinContext.Provider value={askPin}>
      {children}
      <Modal open={!!ask} onClose={() => !busy && finish(false)} title="পিন দিন" labelId="pin-gate-title">
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
          <span className="round-badge"><Icon name="lock" size={26} /></span>
          <p className="muted-p">{ask?.action ? `${ask.action} আপনার “দাম বদলানোর পিন” দিন।` : 'আপনার “দাম বদলানোর পিন” দিন।'}</p>
          <label className="field">পিন
            <PasswordInput pin inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          <ErrorNote>{error}</ErrorNote>
          <div className="two">
            <button type="button" className="btn soft" onClick={() => finish(false)} disabled={busy}>বাতিল</button>
            <button className="btn primary" disabled={busy}>{busy ? 'যাচাই হচ্ছে…' : 'নিশ্চিত করুন'}</button>
          </div>
        </form>
      </Modal>
    </PinContext.Provider>
  )
}

export function usePin() {
  return useContext(PinContext)
}

// পিনের সময় পার হয়ে গেলে ডেটাবেস চুপচাপ কিছুই বদলায় না; তখন পরিষ্কার করে জানানো হয়
export function mustChange(data) {
  if (!data || data.length === 0) throw new Error('কাজটি হয়নি। পিনের সময় শেষ হয়ে থাকতে পারে, আবার চেষ্টা করুন।')
}
