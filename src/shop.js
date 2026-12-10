import { useEffect, useState } from 'react'
import { supabase, signedUrls } from './lib.js'

// দোকানের নাম, ঠিকানা, ফোন, লোগো — একবার এনে সবাই ব্যবহার করে
let cache = null
const listeners = new Set()

export async function loadShop(force = false) {
  if (cache && !force) return cache
  const { data } = await supabase.from('shop_settings').select('name, address, phone, logo_path').eq('id', 1).maybeSingle()
  const shop = data || { name: 'আল আকসা ক্যাপ হাউজ', address: '', phone: '', logo_path: null }
  shop.logo_url = shop.logo_path ? (await signedUrls([shop.logo_path]))[shop.logo_path] : null
  cache = shop
  listeners.forEach((fn) => fn(shop))
  return shop
}

export function useShop() {
  const [shop, setShop] = useState(cache)
  useEffect(() => {
    listeners.add(setShop)
    loadShop()
    return () => listeners.delete(setShop)
  }, [])
  return shop || { name: 'আল আকসা ক্যাপ হাউজ', address: '', phone: '', logo_url: null }
}
