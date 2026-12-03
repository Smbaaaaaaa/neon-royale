import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWallet } from '../context/Wallet.jsx'
export default function AdminLogin({ onClose }) {
  const { call, refresh } = useWallet(), nav = useNavigate(), [pw, setPw] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const go = async e => {
    e.preventDefault(); setBusy(true); const r = await call('admin_login', { p_password: pw }); setBusy(false)
    if (r?.error) return setMsg(r.error)
    if (r.ok) { await refresh(); onClose(); nav('/admin') } else setMsg(r.msg)
  }
  return (
    <div className="modal" role="dialog" aria-label="Admin-Login"><form className="tile modal-box" onSubmit={go}>
      <h2>In Admin Account einloggen</h2>
      <input type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder="Passwort" aria-label="Passwort" autoFocus />
      <div className="row"><button className="btn" disabled={busy || !pw}>Einloggen</button><button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button></div>
      {msg && <p className="muted">{msg}</p>}
    </form></div>
  )
}
