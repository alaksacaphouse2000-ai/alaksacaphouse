import { createClient } from '@supabase/supabase-js'

// এই দুটো তথ্য গোপন নয়: Supabase-এর publishable key ব্রাউজারে দেওয়ার জন্যই বানানো।
// তথ্যের সুরক্ষা ডেটাবেসের নিরাপত্তা নিয়ম (supabase/schema.sql) দিয়ে হয়।
const url = import.meta.env.VITE_SUPABASE_URL || 'https://bleenfgjrawepdnnhmso.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_HSrTNcYhOipUFCM58ACXoQ_vt9TXcm9'

export const configured = Boolean(url && key)
// পাতা বদলালে আবার লোডিং যেন না দেখায়: একবার আনা তথ্য অল্প সময় মনে রাখা হয়।
// আবার সেই পাতায় গেলে সাথে সাথে দেখায়, আর পেছনে চুপচাপ নতুন তথ্য এনে রাখে।
// কিছু যোগ/এডিট/মোছা হলে মনে রাখা সব তথ্য ফেলে দেওয়া হয়, যাতে পুরোনো কিছু না দেখায়।
const CACHE_MS = 2 * 60 * 1000
const memo = new Map() // key → { at, status, statusText, headers, body }
let generation = 0 // তথ্য বদলালে বাড়ে; তার আগে শুরু হওয়া পুরোনো উত্তর আর মনে রাখা হয় না

async function remember(key, input, init) {
  const gen = generation
  const res = await fetch(input, init)
  if (res.ok && gen === generation) {
    const body = await res.clone().text()
    if (gen === generation) memo.set(key, { at: Date.now(), status: res.status, statusText: res.statusText, headers: [...res.headers], body })
  }
  return res
}

function replay(hit) {
  return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: hit.headers })
}

export function clearCache() { memo.clear(); generation++ }

async function cachedFetch(input, init = {}) {
  const href = typeof input === 'string' ? input : input.url
  const method = (init.method || (typeof input === 'string' ? 'GET' : input.method) || 'GET').toUpperCase()
  const isRead = (method === 'GET' || method === 'HEAD') && href.includes('/rest/v1/')
  if (!isRead) {
    // ছবির লিংক বানানো ছাড়া অন্য যেকোনো পাঠানো মানে তথ্য বদলাতে পারে
    if (!href.includes('/storage/v1/object/sign')) clearCache()
    return fetch(input, init)
  }
  const auth = new Headers(init.headers || {}).get('Authorization') || ''
  const key = method + ' ' + href + ' ' + auth.slice(-24)
  const hit = memo.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) {
    remember(key, input, init).catch(() => {})
    return replay(hit)
  }
  return remember(key, input, init)
}

export const supabase = configured ? createClient(url, key, { global: { fetch: cachedFetch } }) : null

export const BUCKET = 'product-photos'

// বাংলা অঙ্ক ইংরেজিতে: ০১৭১১ → 01711
export function toAscii(s) {
  return String(s ?? '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
}

export function bnNum(n) {
  return Number(n || 0).toLocaleString('bn-BD', { maximumFractionDigits: 2 })
}

export function taka(n) {
  return '৳' + bnNum(n)
}

export function bnDigits(s) {
  return String(s ?? '').replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d])
}

export function bnDate(d) {
  if (!d) return ''
  return new Date(d).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function parseAmount(s) {
  const n = Number(toAscii(s).replace(/[,\s৳]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

// মোবাইল নম্বর দিয়ে লগইন: ভেতরে একটি ইমেইল ঠিকানা হিসেবে রাখা হয়
export function phoneToEmail(phone) {
  const digits = toAscii(phone).replace(/\D/g, '')
  return `${digits}@alaksacaphouse.app`
}

export function cleanPhone(phone) {
  return toAscii(phone).replace(/\D/g, '')
}

export function errorText(error) {
  const m = error?.message || String(error || '')
  if (/Invalid login credentials/i.test(m)) return 'মোবাইল নম্বর বা পাসওয়ার্ড মেলেনি।'
  if (/already registered/i.test(m)) return 'এই নম্বর দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। লগইন করুন।'
  if (/Password should be at least/i.test(m)) return 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।'
  if (/Email not confirmed/i.test(m)) return 'অ্যাকাউন্টটি এখনো চালু হয়নি। Supabase-এ "Confirm email" বন্ধ আছে কিনা দেখুন।'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'ইন্টারনেট সংযোগ নেই। সংযোগ দেখে আবার চেষ্টা করুন।'
  if (/row-level security|permission denied/i.test(m)) return 'এই কাজটি করার অনুমতি আপনার নেই।'
  return m
}

// ছবি ছোট করে পাঠানো, যাতে জায়গা ও ডেটা কম লাগে
export async function compressImage(file, max = 1600, quality = 0.85) {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality))
    return blob || file
  } catch {
    return file
  }
}

// ওয়েবসাইটের ভেতরের নমুনা ছবি ("/samples/…") সরাসরি দেখানো হয়; বাকিগুলো Supabase থেকে
export function isStoredPhoto(path) {
  return Boolean(path) && !path.startsWith('/') && !/^https?:/.test(path)
}

export async function signedUrls(paths) {
  const all = [...new Set(paths.filter(Boolean))]
  const map = {}
  for (const p of all) if (!isStoredPhoto(p)) map[p] = p
  // একই ছবির লিংক ৫০ মিনিট একই রাখা হয়, তাই ফোন ছবিটা আবার নামায় না, সাথে সাথে দেখায়
  const now = Date.now()
  const list = []
  for (const p of all.filter(isStoredPhoto)) {
    const hit = photoLinks.get(p)
    if (hit && hit.until > now) map[p] = hit.url
    else list.push(p)
  }
  if (!list.length) return map
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(list, 60 * 60)
  for (const item of data || []) {
    if (!item.signedUrl) continue
    map[item.path] = item.signedUrl
    photoLinks.set(item.path, { url: item.signedUrl, until: now + 50 * 60 * 1000 })
  }
  return map
}
const photoLinks = new Map()

// WhatsApp-এ তৈরি বার্তা খোলার লিংক (বাংলাদেশি নম্বর)
export function waLink(phone, text) {
  let d = cleanPhone(phone)
  if (d.startsWith('0')) d = '88' + d
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`
}

export function daysSince(date) {
  if (!date) return null
  return Math.floor((Date.now() - new Date(date).getTime()) / 86400000)
}

// অ্যান্ড্রয়েড অ্যাপের ভেতরে চলছে কিনা
export function isNativeApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.())
}

export const APK_URL = 'https://github.com/alaksacaphouse2000-ai/alaksacaphouse/releases/download/apk/alaksacaphouse.apk'

// অ্যাপে ফাইল সংরক্ষণ করে শেয়ার মেনু খোলে (Drive, WhatsApp ইত্যাদিতে পাঠানো যায়)
export async function shareFileInApp(blob, fileName) {
  const { Filesystem, Share } = window.Capacitor.Plugins
  const data = await new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = reject
    r.readAsDataURL(blob)
  })
  const { uri } = await Filesystem.writeFile({ path: fileName, data, directory: 'CACHE' })
  await Share.share({ title: fileName, files: [uri] })
}
