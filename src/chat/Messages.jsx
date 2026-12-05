import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useWallet } from '../context/Wallet.jsx'
import Avatar from '../components/Avatar.jsx'
import { onIncoming, setUnread } from './dm.js'
import { sfx } from '../audio.js'
import './chat.css'

const hhmm = d => new Date(d).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const day = d => new Date(d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const when = d => { const t = new Date(d), n = new Date(); return t.toDateString() === n.toDateString() ? hhmm(d) : day(d).slice(0, 5) }
const Face = ({ eq, size = 40 }) => <Avatar size={size} frame={eq?.frame || 'silverline'} avatar={eq?.avatar || 'ace-of-spades'} />

function Thread({ id, onSent }) {
  const { call, refresh } = useWallet(), nav = useNavigate()
  const [who, setWho] = useState(null), [msgs, setMsgs] = useState([]), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [more, setMore] = useState(false), end = useRef(null), stick = useRef(true), box = useRef(null)
  const markRead = useCallback(async () => { await call('dm_mark_read', { p_with: id }); const n = await call('dm_unread'); if (typeof n === 'number') setUnread(n); onSent?.() }, [call, id])
  const load = useCallback(async () => {
    const r = await call('dm_thread', { p_with: id }); if (r?.error) { setErr(r.error); return }
    setWho(r.with); setMsgs(r.messages || []); setMore((r.messages || []).length >= 50); markRead()
  }, [call, id, markRead])
  useEffect(() => { setWho(null); setMsgs([]); setErr(''); stick.current = true; load() }, [id])
  useEffect(() => onIncoming(m => { if (m.sender_id !== id) return; setMsgs(a => (a.some(x => x.id === m.id) ? a : [...a, { id: m.id, mine: false, body: m.body, created_at: m.created_at, read_at: null }])); sfx.card(); markRead() }), [id, markRead])
  useEffect(() => { const t = setInterval(async () => { const r = await call('dm_thread', { p_with: id }); if (!r?.error) setMsgs(a => { const m = r.messages || []; return a.length > 50 ? a.map(x => m.find(y => y.id === x.id) || x) : m }) }, 6000); return () => clearInterval(t) }, [id, call])
  useEffect(() => { if (stick.current) end.current?.scrollIntoView({ block: 'end' }) }, [msgs])
  const older = async () => { const r = await call('dm_thread', { p_with: id, p_before: msgs[0]?.created_at }); if (!r?.error) { stick.current = false; setMsgs(a => [...(r.messages || []), ...a]); setMore((r.messages || []).length >= 50) } }
  const send = async e => {
    e?.preventDefault(); const b = text.trim(); if (!b || busy) return
    setBusy(true); setErr(''); const r = await call('dm_send', { p_to: id, p_body: b }); setBusy(false)
    if (r?.error) { setErr(r.error); return }
    stick.current = true; setMsgs(a => [...a, r]); setText(''); sfx.chip(); onSent?.(); refresh?.()
  }
  const lastMine = [...msgs].reverse().find(m => m.mine)
  let prevDay = ''
  return (
    <section className="threadpane">
      <header className="chat-head"><button className="pxbtn sm alt back" onClick={() => nav('/nachrichten')} aria-label="Zurück zur Übersicht">◀</button>
        {who ? <><Face eq={who.eq} size={44} /><Link to={'/profil/' + id} className="chat-name">{who.name.toUpperCase()}</Link></> : <span className="chat-name">{err ? 'FEHLER' : 'LADE …'}</span>}</header>
      <div className="chat-log" ref={box} onScroll={e => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 80 }}>
        {more && <button className="pxbtn sm alt older" onClick={older}>ÄLTERE LADEN</button>}
        {!msgs.length && who && <p className="chat-empty">NOCH KEINE NACHRICHTEN. SCHREIB DIE ERSTE!</p>}
        {msgs.map(m => { const d = day(m.created_at), sep = d !== prevDay; prevDay = d
          return <div key={m.id} className="chat-row">{sep && <div className="chat-day">{d}</div>}
            <div className={'bub ' + (m.mine ? 'mine' : 'theirs')}><p>{m.body}</p><small>{hhmm(m.created_at)}{m.mine && m.id === lastMine?.id && m.read_at ? ' · ✓ GELESEN' : ''}</small></div></div> })}
        <div ref={end} />
      </div>
      {err && <div className="chat-err" role="alert">{err}</div>}
      <form className="chat-input" onSubmit={send}>
        <input value={text} maxLength={500} onChange={e => setText(e.target.value)} placeholder="NACHRICHT SCHREIBEN …" aria-label="Nachricht" autoComplete="off" />
        <button className="pxbtn" disabled={!text.trim() || busy}>SENDEN</button></form>
    </section>
  )
}

export default function Messages() {
  const { id } = useParams(), nav = useNavigate(), { call } = useWallet()
  const [inbox, setInbox] = useState(null), [q, setQ] = useState(''), [found, setFound] = useState([])
  const load = useCallback(async () => { const r = await call('dm_inbox'); setInbox(Array.isArray(r) ? r : []) }, [call])
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t) }, [load])
  useEffect(() => onIncoming(() => load()), [load])
  useEffect(() => { if (q.trim().length < 2) { setFound([]); return } const t = setTimeout(async () => { const r = await call('dm_search', { p_q: q }); setFound(Array.isArray(r) ? r : []) }, 250); return () => clearTimeout(t) }, [q, call])
  const open = pid => { setQ(''); setFound([]); nav('/nachrichten/' + pid) }
  return (
    <main className={'px chatpage'}>
      <h1 className="chat-title">NACHRICHTEN</h1>
      <div className={'chat-wrap' + (id ? ' thread' : '')}>
        <aside className="inbox">
          <div className="chat-search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="SPIELER SUCHEN …" maxLength={16} aria-label="Spieler suchen" /></div>
          {q.trim().length >= 2 && <div className="chat-list">{found.length ? found.map(f => <button key={f.id} className="conv" onClick={() => open(f.id)}><Face eq={f.eq} /><b>{f.name.toUpperCase()}</b><small>NEUE UNTERHALTUNG</small></button>) : <p className="chat-empty">KEIN SPIELER GEFUNDEN</p>}</div>}
          {q.trim().length < 2 && <div className="chat-list">
            {inbox === null && <p className="chat-empty">LADE …</p>}
            {inbox?.length === 0 && <p className="chat-empty">NOCH KEINE NACHRICHTEN. SUCHE OBEN EINEN SPIELER ODER ÖFFNE SEIN PROFIL.</p>}
            {inbox?.map(c => <button key={c.id} className={'conv' + (c.id === id ? ' on' : '')} onClick={() => open(c.id)}>
              <Face eq={c.eq} /><span className="cmid"><b>{c.name.toUpperCase()}</b><small>{c.mine ? 'DU: ' : ''}{c.last}</small></span><span className="cend"><small>{when(c.at)}</small>{c.unread > 0 && <i className="ubadge">{c.unread}</i>}</span></button>)}
          </div>}
        </aside>
        {id ? <Thread key={id} id={id} onSent={load} /> : <section className="threadpane empty"><p className="chat-empty">WÄHLE LINKS EINE UNTERHALTUNG ODER SUCHE EINEN SPIELER.</p></section>}
      </div>
    </main>
  )
}
