import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import logoSvg from '../assets/logo.svg?raw'

const PATHS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  box: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',
  ledger: '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M4 17a3 3 0 0 1 3-3h11M8 8h6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.5 5.2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  more: '<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  downArrow: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  cloud: '<path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/><path d="M9.5 13l2 2 3.5-4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  whatsapp: '<path d="M4 20l1.3-4.2A8 8 0 1 1 8.4 18.8z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.3-1.8-.9-.8.8a4 4 0 0 1-2.2-2.2l.8-.8-.9-1.8z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 12l2-2 2 2M12 10v6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shop: '<path d="M3 9l2-5h14l2 5M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v7h14v-7M10 20v-4h4v4"/>',
  printer: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
}

export function Icon({ name, size = 22, color = 'currentColor', width = 1.8 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PATHS[name] }} />
  )
}

export function Nav() {
  const { isOwner } = useAuth()
  const items = [
    ['/', 'home', 'হোম'],
    ['/categories', 'grid', 'ক্যাটাগরি'],
    ['/products', 'box', 'পণ্য'],
    ['/dues', 'ledger', 'হিসাব খাতা'],
    ['/admin', 'users', isOwner ? 'অ্যাডমিন' : 'আমার তথ্য'],
  ]
  return (
    <nav className="nav" aria-label="প্রধান মেনু">
      {items.map(([to, icon, label]) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
          <Icon name={icon} />{label}
        </NavLink>
      ))}
    </nav>
  )
}

export function Dock({ children, nav = true }) {
  return <div className="dock">{children}{nav && <Nav />}</div>
}

export function Screen({ title, back, right, children, nav = true, footer, dock }) {
  return (
    <div className="screen">
      <header className="topbar">
        {back && <BackButton to={back} />}
        <h1>{title}</h1>
        {right}
      </header>
      <main className="content">{children}</main>
      {footer}
      {dock ? <Dock nav={nav}>{dock}</Dock> : nav && <Nav />}
    </div>
  )
}

export function Modal({ open, onClose, title, children, sheet = false, labelId = 'modal-title' }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const el = ref.current
    el?.querySelector('input, textarea, select, button, a')?.focus()
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div ref={ref} className={sheet ? 'sheet' : 'dialog'} role="dialog" aria-modal="true" aria-labelledby={labelId}>
        {sheet && <span className="grabber" aria-hidden="true" />}
        {title && <h2 id={labelId} className="modal-title">{title}</h2>}
        {children}
      </div>
    </div>
  )
}

export function ConfirmDelete({ open, onClose, onConfirm, title, text, busy }) {
  return (
    <Modal open={open} onClose={onClose} title={title} labelId="confirm-title">
      <span className="round-badge danger"><Icon name="trash" size={26} color="#A3402B" /></span>
      <p className="muted-p">{text}</p>
      <div className="two">
        <button type="button" className="btn soft" onClick={onClose} disabled={busy}>না, রাখুন</button>
        <button type="button" className="btn danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'মুছে ফেলা হচ্ছে…' : 'হ্যাঁ, মুছে ফেলুন'}
        </button>
      </div>
    </Modal>
  )
}

export function Thumb({ url, size = 60, label = 'ছবি নেই' }) {
  return url
    ? <img className="thumb" src={url} alt="" style={{ width: size, height: size }} loading="lazy" />
    : <span className="thumb empty" style={{ width: size, height: size }}>{label}</span>
}

// তথ্য খুব দ্রুত চলে এলে "লোড হচ্ছে" দেখানোর দরকার নেই: আধা সেকেন্ড পরেও না এলে তবেই দেখায়
export function Loading() {
  const [show, setShow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setShow(true), 500); return () => clearTimeout(t) }, [])
  return <p className="loading" style={{ visibility: show ? 'visible' : 'hidden' }} aria-busy="true">লোড হচ্ছে…</p>
}

export function ErrorNote({ children }) {
  if (!children) return null
  return <p className="error" role="alert">{children}</p>
}

export function Toast({ text }) {
  if (!text) return null
  return <div className="toast" role="status">{text}</div>
}

// পাসওয়ার্ড বা পিনের ঘর, পাশে চোখ আইকন: চাপলে লেখা দেখা যায়, আবার চাপলে লুকায়
export function PasswordInput({ pin = false, ...props }) {
  const [show, setShow] = useState(false)
  const what = pin ? 'পিন' : 'পাসওয়ার্ড'
  return (
    <span className="pw">
      <input {...props} type={show ? 'text' : 'password'} />
      <button type="button" className="pw-eye" aria-pressed={show}
        aria-label={show ? `${what} লুকান` : `${what} দেখুন`} onClick={() => setShow((v) => !v)}>
        <Icon name={show ? 'eyeOff' : 'eye'} size={22} />
      </button>
    </span>
  )
}

// ফিরে যান: অ্যাপের ভেতরে যেখান থেকে এসেছেন সেখানে; সরাসরি লিংকে এলে উপরের ধাপে
export function useGoBack(fallback) {
  const navigate = useNavigate()
  const location = useLocation()
  return () => (location.key !== 'default' ? navigate(-1) : navigate(fallback, { replace: true }))
}

export function BackButton({ to }) {
  const goBack = useGoBack(to)
  return (
    <a href={to} className="icon-btn back" aria-label="ফিরে যান"
      onClick={(e) => { e.preventDefault(); goBack() }}>
      <Icon name="back" size={24} />
    </a>
  )
}

// দোকানের লোগো: অ্যাপের ভেতরেই রাখা, তাই আলাদা করে নামাতে হয় না, যেকোনো ফোনে সাথে সাথে দেখায়।
// নিজের আপলোড করা লোগো থাকলে সেটা দেখায়; সেটা কোনো কারণে না এলে অ্যাপের লোগোতে ফিরে যায়।
const builtInLogo = logoSvg.replace('<svg ', '<svg width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" ')
export function ShopLogo({ url, className, alt = '' }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [url])
  if (url && !failed) return <img src={url} alt={alt} className={className} onError={() => setFailed(true)} />
  return <span className={className} role={alt ? 'img' : undefined} aria-label={alt || undefined}
    style={{ display: 'block', overflow: 'hidden', lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: builtInLogo }} />
}
