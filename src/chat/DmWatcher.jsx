import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../supabase.js'
import { useWallet } from '../context/Wallet.jsx'
import { emitIncoming, setUnread, showToast, useDm } from './dm.js'
import { sfx } from '../audio.js'
import './chat.css'

// Läuft immer im Hintergrund: hört auf neue private Nachrichten, zählt Ungelesene und zeigt einen kleinen Hinweis
export default function DmWatcher() {
  const { p, call } = useWallet(), loc = useLocation(), nav = useNavigate(), { toast } = useDm(), here = useRef(loc.pathname), tm = useRef(0)
  here.current = loc.pathname
  const uid = p?.id
  useEffect(() => {
    if (!uid) return
    let dead = false
    const count = async () => { const n = await call('dm_unread'); if (!dead && typeof n === 'number') setUnread(n) }
    count()
    const ch = supabase.channel('dm-' + uid).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'private_messages', filter: `recipient_id=eq.${uid}` }, async payload => {
      const m = payload.new; emitIncoming(m); count()
      if (here.current === '/nachrichten/' + m.sender_id) return // Gespräch ist offen, kein Hinweis nötig
      const inbox = await call('dm_inbox'), c = Array.isArray(inbox) && inbox.find(x => x.id === m.sender_id)
      sfx.card(); showToast({ id: m.sender_id, name: c?.name || 'Spieler', text: String(m.body).slice(0, 60), k: Date.now() })
    }).subscribe()
    const poll = setInterval(count, 30000) // Sicherheitsnetz, falls Echtzeit mal ausfällt
    return () => { dead = true; clearInterval(poll); supabase.removeChannel(ch) }
  }, [uid, call])
  useEffect(() => { if (!toast) return; clearTimeout(tm.current); tm.current = setTimeout(() => showToast(null), 5000); return () => clearTimeout(tm.current) }, [toast])
  if (!toast) return null
  return <button className="px chat-toast" onClick={() => { showToast(null); nav('/nachrichten/' + toast.id) }} aria-live="polite">
    <b>NEUE NACHRICHT</b><span>{toast.name.toUpperCase()}: {toast.text}</span></button>
}
