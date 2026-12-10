import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './lib.js'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)

  const loadProfile = useCallback(async (s) => {
    if (!s) { setProfile(null); return }
    const { data } = await supabase
      .from('profiles').select('id, full_name, phone, role').eq('id', s.user.id).maybeSingle()
    setProfile(data || { id: s.user.id, role: 'pending', full_name: '', phone: '' })
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      await loadProfile(data.session)
      setSession(data.session)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setTimeout(async () => { await loadProfile(s); setSession(s) }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  const value = {
    session,
    profile,
    isOwner: profile?.role === 'owner',
    isStaff: profile?.role === 'owner' || profile?.role === 'employee',
    refresh: () => loadProfile(session),
    signOut: () => supabase.auth.signOut(),
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export function useAuth() {
  return useContext(AuthCtx)
}
