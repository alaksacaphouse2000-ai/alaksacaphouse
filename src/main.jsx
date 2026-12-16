import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './styles.css'
import { configured } from './lib.js'
import { AuthProvider, useAuth } from './auth.jsx'
import { PinProvider } from './pin.jsx'
import { Loading } from './components/ui.jsx'
import Login from './pages/Login.jsx'
import Pending from './pages/Pending.jsx'
import Home from './pages/Home.jsx'
import Categories from './pages/Categories.jsx'
import Products from './pages/Products.jsx'
import ProductDetail from './pages/ProductDetail.jsx'
import ProductForm from './pages/ProductForm.jsx'
import Dues from './pages/Dues.jsx'
import CustomerDue from './pages/CustomerDue.jsx'
import Admin from './pages/Admin.jsx'
import { Activity, Reports, ShopSettings, Trash } from './pages/AdminPages.jsx'
import PriceList from './pages/PriceList.jsx'
import Sales from './pages/Sales.jsx'

// স্প্ল্যাশ স্ক্রিন: অ্যানিমেশন শেষ হওয়া পর্যন্ত (অন্তত ২.৮ সেকেন্ড) থাকে, তারপর মিলিয়ে যায়
let splashGone = false
function hideSplash() {
  if (splashGone) return
  splashGone = true
  const el = document.getElementById('splash')
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const wait = reduce ? 0 : Math.max(0, 2800 - (Date.now() - (window.__splashStart || 0)))
  setTimeout(() => {
    el.classList.add('leave')
    setTimeout(() => el.remove(), 500)
  }, wait)
}

function SplashDone() {
  useEffect(() => { hideSplash() }, [])
  return null
}

function Gate() {
  const { session, profile, isStaff, isOwner } = useAuth()
  const ready = session !== undefined && (!session || profile)
  if (!ready) return null
  return <><SplashDone /><Routes2 session={session} isStaff={isStaff} isOwner={isOwner} /></>
}

function Routes2({ session, isStaff, isOwner }) {
  if (!session) {
    return (
      <Routes>
        <Route path="/signup" element={<Login mode="signup" />} />
        <Route path="*" element={<Login mode="login" />} />
      </Routes>
    )
  }
  if (!isStaff) return <Pending />
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/categories" element={<Categories />} />
      <Route path="/products" element={<Products />} />
      <Route path="/products/new" element={<ProductForm />} />
      <Route path="/products/:id" element={<ProductDetail />} />
      <Route path="/products/:id/edit" element={isOwner ? <ProductForm /> : <Navigate to="/products" replace />} />
      <Route path="/dues" element={<Dues />} />
      <Route path="/dues/:id" element={<CustomerDue />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/price-list" element={<PriceList />} />
      <Route path="/sales" element={<Sales />} />
      <Route path="/admin/shop" element={isOwner ? <ShopSettings /> : <Navigate to="/admin" replace />} />
      <Route path="/admin/reports" element={isOwner ? <Reports /> : <Navigate to="/admin" replace />} />
      <Route path="/admin/activity" element={isOwner ? <Activity /> : <Navigate to="/admin" replace />} />
      <Route path="/admin/trash" element={isOwner ? <Trash /> : <Navigate to="/admin" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function NotConfigured() {
  useEffect(() => { hideSplash() }, [])
  return (
    <div className="center-page">
      <div className="card pad">
        <h1 className="serif">সংযোগ ঠিক করা বাকি</h1>
        <p className="muted-p">
          Vercel-এর Environment Variables-এ VITE_SUPABASE_URL আর VITE_SUPABASE_PUBLISHABLE_KEY দিন, তারপর আবার Deploy করুন।
        </p>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {configured ? (
      <BrowserRouter>
        <AuthProvider>
          <PinProvider>
            <Gate />
          </PinProvider>
        </AuthProvider>
      </BrowserRouter>
    ) : <NotConfigured />}
  </StrictMode>
)
