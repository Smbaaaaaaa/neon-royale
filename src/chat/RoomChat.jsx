import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { useWallet } from '../context/Wallet.jsx'
import Avatar from '../components/Avatar.jsx'
import { sfx } from '../audio.js'
import './chat.css'

const hhmm = d => new Date(d).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
// Chat für einen Multiplayer-Raum: ein- und ausklappbar, zeigt Spieler und wer gerade online ist
export default function RoomChat({ code, z = 60 }) {
  const { p, call } = useWallet(), uid = p.id
  const [open, setOpen] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1100px)').matches)
  const [members, setMembers] = useState([]), [msgs, setMsgs] = useState([]), [online, setOnline] = useState([]), [text, setText] = useState(''), [err, setErr] = useState(''), [unread, setUnread] = useState(0), [busy, setBusy] = useState(false)
  const openRef = useRef(open), end = useRef(null), stick = useRef(true)
  openRef.current = open
  const byId = id => members.find(m => m.id === id)
  const load = useCallback(async () => {
    const r = await call('room_chat_list', { p_code: code }); if (r?.error) return
    setMembers(r.members || []); setMsgs(a => { const ids = new Set((r.messages || []).map(m => m.id)); return [...(r.messages || []), ...a.filter(m => !ids.has(m.id) && m.fresh)].slice(-120) })
  }, [call, code])
  useEffect(() => {
    load()
    const ch = supabase.channel('rchat-' + code, { config: { presence: { key: uid } } })
      .on('presence', { event: 'sync' }, () => setOnline(Object.keys(ch.presenceState())))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_messages', filter: `code=eq.${code}` }, payload => {
        const m = payload.new; setMsgs(a => (a.some(x => x.id === m.id) ? a : [...a, { ...m, fresh: true }].slice(-120)))
        if (m.user_id !== uid) { sfx.card(); if (!openRef.current) setUnread(n => n + 1) }
      })
      .subscribe(s => { if (s === 'SUBSCRIBED') ch.track({ id: uid }) })
    const t = setInterval(load, 8000) // Sicherheitsnetz und aktuelle Spielerliste
    return () => { clearInterval(t); supabase.removeChannel(ch) }
  }, [code, uid, load])
  useEffect(() => { if (open) { setUnread(0); if (stick.current) end.current?.scrollIntoView({ block: 'end' }) } }, [msgs, open])
  const send = async e => {
    e?.preventDefault(); const b = text.trim(); if (!b || busy) return
    setBusy(true); setErr(''); const r = await call('room_chat_send', { p_code: code, p_body: b }); setBusy(false)
    if (r?.error) { setErr(r.error); return }
    stick.current = true; setText(''); sfx.chip(); setMsgs(a => (a.some(x => x.id === r.id) ? a : [...a, { ...r, fresh: true }]))
  }
  if (!open) return <button className="px rc-fab" style={{ zIndex: z }} onClick={() => setOpen(true)} aria-label="Raum-Chat öffnen"><b>CHAT</b>{unread > 0 && <i className="ubadge">{unread}</i>}</button>
  const on = new Set(online)
  return (
    <aside className="px rc-panel" style={{ zIndex: z }} aria-label="Raum-Chat">
      <header className="rc-head"><b>RAUM-CHAT</b><span>{members.filter(m => on.has(m.id)).length || 1}/{members.length || 1} ONLINE</span><button className="pxbtn sm alt" onClick={() => setOpen(false)} aria-label="Chat einklappen">▼</button></header>
      <div className="rc-members">{members.map(m => <span key={m.id} className={'rc-mem' + (on.has(m.id) ? ' on' : '')} title={on.has(m.id) ? 'online' : 'offline'}><i />{m.name.toUpperCase().slice(0, 10)}</span>)}</div>
      <div className="rc-log" onScroll={e => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 60 }}>
        {!msgs.length && <p className="chat-empty">NOCH KEINE NACHRICHTEN.</p>}
        {msgs.map(m => { const mine = m.user_id === uid, who = byId(m.user_id)
          return <div key={m.id} className={'rc-msg ' + (mine ? 'mine' : 'theirs')}>{!mine && <Avatar size={26} frame={who?.eq?.frame || 'silverline'} avatar={who?.eq?.avatar || 'ace-of-spades'} />}
            <div className="bub"><small className="who">{mine ? 'DU' : (who?.name || 'SPIELER').toUpperCase()} · {hhmm(m.created_at)}</small><p>{m.body}</p></div></div> })}
        <div ref={end} />
      </div>
      {err && <div className="chat-err" role="alert">{err}</div>}
      <form className="chat-input" onSubmit={send}><input value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="SCHREIBEN …" aria-label="Nachricht an den Raum" autoComplete="off" /><button className="pxbtn" disabled={!text.trim() || busy}>OK</button></form>
    </aside>
  )
}
