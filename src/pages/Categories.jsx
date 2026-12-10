import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, errorText } from '../lib.js'
import { useAuth } from '../auth.jsx'
import { ErrorNote, Icon, Loading, Modal, Screen, Toast } from '../components/ui.jsx'

export default function Categories() {
  const { isOwner } = useAuth()
  const [cats, setCats] = useState(null)
  const [open, setOpen] = useState(null)
  const [editing, setEditing] = useState(null) // { table, id, name }
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('categories')
      .select('id, name, position, subcategories(id, name, position)')
      .order('position')
    const list = (data || []).map((c) => ({ ...c, subcategories: [...c.subcategories].sort((a, b) => a.position - b.position) }))
    setCats(list)
    setOpen((o) => o ?? list[0]?.id ?? null)
  }, [])

  useEffect(() => { load() }, [load])

  function startEdit(table, item) {
    setEditing({ table, id: item.id, old: item.name })
    setName(item.name)
    setError('')
  }

  async function save(e) {
    e.preventDefault()
    const value = name.trim()
    if (!value) { setError('নাম খালি রাখা যাবে না।'); return }
    setBusy(true)
    const { error: err } = await supabase.from(editing.table).update({ name: value }).eq('id', editing.id)
    setBusy(false)
    if (err) { setError(errorText(err)); return }
    setEditing(null)
    setToast('নাম বদলানো হয়েছে')
    setTimeout(() => setToast(''), 2000)
    load()
  }

  return (
    <Screen title={isOwner ? 'ক্যাটাগরি সাজান' : 'ক্যাটাগরি'}>
      <p className="hint">
        ১০টি প্রধান ক্যাটাগরি, প্রতিটির ভেতরে ১০টি সাব ক্যাটাগরি।
        {isOwner ? ' নামের পাশের কলম চাপলে নাম বদলাতে পারবেন।' : ' সাব ক্যাটাগরি চাপলে তার পণ্যগুলো দেখবেন।'}
      </p>
      {!cats ? <Loading /> : (
        <div className="list" style={{ padding: 0, background: 'transparent', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {cats.map((c) => open === c.id ? (
            <section key={c.id} className="card cat-open">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Link to={`/products?cat=${c.id}`} style={{ flex: 1, fontSize: 18, fontWeight: 700, color: 'var(--ink)', textDecoration: 'none' }}>{c.name}</Link>
                {isOwner && (
                  <button type="button" className="btn small soft" style={{ background: 'var(--mint)', color: 'var(--tile)' }}
                    onClick={() => startEdit('categories', c)}>
                    <Icon name="edit" size={16} />নাম বদলান
                  </button>
                )}
                <button type="button" className="icon-btn" aria-label={`${c.name} বন্ধ করুন`} aria-expanded="true"
                  onClick={() => setOpen(null)} style={{ transform: 'rotate(180deg)', color: 'var(--muted)' }}>
                  <Icon name="down" size={18} />
                </button>
              </div>
              <div className="sub">সাব ক্যাটাগরি ({c.subcategories.length.toLocaleString('bn-BD')}টি)</div>
              <div className="sub-chips">
                {c.subcategories.map((s) => (
                  <span key={s.id} style={{ display: 'inline-flex' }}>
                    <Link className="sub-chip" to={`/products?cat=${c.id}&sub=${s.id}`} style={{ textDecoration: 'none', borderRadius: isOwner ? '10px 0 0 10px' : 10, paddingRight: isOwner ? 8 : 12 }}>{s.name}</Link>
                    {isOwner && (
                      <button type="button" className="sub-chip" aria-label={`${s.name} নাম বদলান`}
                        style={{ borderRadius: '0 10px 10px 0', padding: '0 10px', borderLeft: '1px solid var(--soft)' }}
                        onClick={() => startEdit('subcategories', s)}>
                        <Icon name="edit" size={14} color="#4E5F5C" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </section>
          ) : (
            <div key={c.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px 4px 14px', minHeight: 54 }}>
              <button type="button" onClick={() => setOpen(c.id)} aria-expanded="false"
                style={{ flex: 1, border: 0, background: 'none', textAlign: 'left', fontSize: 16, fontWeight: 500, minHeight: 46, color: 'var(--ink)', padding: 0 }}>
                {c.name}
              </button>
              <span className="sub">{c.subcategories.length.toLocaleString('bn-BD')}টি সাব</span>
              {isOwner && (
                <button type="button" className="icon-btn" aria-label={`${c.name} নাম বদলান`} onClick={() => startEdit('categories', c)}>
                  <Icon name="edit" size={18} />
                </button>
              )}
              <button type="button" className="icon-btn" aria-label={`${c.name} খুলুন`} onClick={() => setOpen(c.id)} style={{ color: 'var(--muted)', width: 32 }}>
                <Icon name="down" size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} sheet title="নাম বদলান">
        <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="hint">এখনকার নাম: {editing?.old}</p>
          <label className="field">নতুন নাম
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <ErrorNote>{error}</ErrorNote>
          <div className="two">
            <button type="button" className="btn soft" onClick={() => setEditing(null)}>বাতিল</button>
            <button className="btn primary" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
          </div>
        </form>
      </Modal>
      <Toast text={toast} />
    </Screen>
  )
}
