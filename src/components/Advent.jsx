import { useEffect, useMemo, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import Coin from './Coin.jsx'
import { useWin } from './WinBanner.jsx'
const fmt = n => Number(n).toLocaleString('de-DE')
export function Snow() {
  const flakes = useMemo(() => Array.from({ length: 44 }, () => ({ l: Math.random() * 100, s: 3 + Math.random() * 5, d: 9 + Math.random() * 12, o: -Math.random() * 20, x: (Math.random() - 0.5) * 70 })), [])
  return <div className="snow" aria-hidden="true">{flakes.map((f, i) => <i key={i} style={{ left: f.l + '%', width: f.s, height: f.s, animationDuration: f.d + 's', animationDelay: f.o + 's', '--dx': f.x + 'px' }} />)}</div>
}
const Bottle = () => <svg viewBox="0 0 40 40" width="26" height="26" aria-hidden="true"><path d="M16 5H24V12L30 24C32 30 28 35 20 35C12 35 8 30 10 24L16 12Z" fill="#8a1220" stroke="#f0d27a" strokeWidth="1.6" /><rect x="15" y="3" width="10" height="4" rx="1" fill="#f0d27a" /><ellipse cx="17" cy="24" rx="3" ry="5" fill="#fff" opacity=".35" /></svg>
export default function Advent() {
  const { call, refresh } = useWallet(), showWin = useWin()
  const [st, setSt] = useState(null), [opening, setOpening] = useState(null), [rev, setRev] = useState(null), [err, setErr] = useState('')
  const load = async () => { const r = await call('advent_state'); if (r?.error) setErr(r.error); else setSt(r) }
  useEffect(() => { load() }, [])
  const sparks = useMemo(() => Array.from({ length: 50 }, () => { const a = Math.random() * 6.283, d = 20 + Math.random() * 50; return { '--x': Math.cos(a) * d + 'vmin', '--y': Math.sin(a) * d * 0.8 + 'vmin', '--sz': 5 + Math.random() * 11 + 'px', '--d': Math.random() * 0.4 + 's' } }), [rev])
  const open = async d => {
    setErr(''); setOpening(d)
    const r = await call('advent_open', { p_day: d }); if (r?.error) { setOpening(null); return setErr(r.error) }
    setTimeout(() => { setOpening(null); setRev({ day: d, ...r }); refresh(); load(); sfx.win(d === 24 ? 'jackpot' : r.potion ? 'big' : 'small'); showWin(Number(r.coins), d === 24 ? 'jackpot' : 'big', 'TÜRCHEN ' + d) }, 900)
  }
  const december = st?.month === 12, today = december ? st.day : 0
  return (
    <main className="advent"><Snow />
      <div className="garland" aria-hidden="true" />
      <h1 className="advent-title">Adventskalender</h1>
      <p className="muted center-t">{!st ? 'Lade …' : december ? `Heute ist der ${Math.min(today, 24)}. Dezember. Jeden Tag wartet ein neues Türchen, verpasste kannst du nachholen.` : 'Der Adventskalender öffnet am 1. Dezember. Komm dann wieder!'}</p>
      {err && <p className="muted center-t">{err}</p>}
      <div className="doors">{Array.from({ length: 24 }, (_, i) => i + 1).map(d => {
        const opened = st?.opened?.includes(d), ready = december && d <= today && !opened, rw = st?.rewards?.find(r => r.day === d)
        return (
          <button key={d} className={'door ' + (opened ? 'opened' : ready ? 'ready' : 'locked') + (opening === d ? ' opening' : '') + (d === 24 ? ' big24' : '')} disabled={!ready || opening !== null} onClick={() => open(d)} aria-label={'Türchen ' + d}>
            <span className="door-panel"><b>{d}</b>{!ready && !opened && <i className="lock" aria-hidden="true">🔒</i>}</span>
            <span className="door-inside">{rw ? <>{rw.potion ? <Bottle /> : <Coin size={26} />}<small>{fmt(rw.coins)}</small></> : null}</span>
          </button>)
      })}</div>
      {rev && <div className="mbox-overlay" style={{ '--rc': '#c9a24a' }} role="dialog" aria-label="Türchen geöffnet"><div className="mrays" />{sparks.map((s, k) => <i key={k} className="msp" style={s} />)}
        <div className="mbox-result r-legendary"><div className="mbox-rar">TÜRCHEN {rev.day}</div><Coin size={90} spin /><h2>+{fmt(rev.coins)} RC</h2>
          {rev.potion && <p>Dazu: <b>{POTIONS[rev.potion]?.name}</b></p>}<button className="btn" onClick={() => setRev(null)}>Schön!</button></div></div>}
    </main>
  )
}
