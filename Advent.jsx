import { useEffect, useMemo, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import Coin from './Coin.jsx'
const fmt = n => Number(n).toLocaleString('de-DE')
export function Snow() {
  const flakes = useMemo(() => Array.from({ length: 44 }, () => ({ l: Math.random() * 100, s: 3 + Math.random() * 5, d: 9 + Math.random() * 12, o: -Math.random() * 20, x: (Math.random() - 0.5) * 70 })), [])
  return <div className="snow" aria-hidden="true">{flakes.map((f, i) => <i key={i} style={{ left: f.l + '%', width: f.s, height: f.s, animationDuration: f.d + 's', animationDelay: f.o + 's', '--dx': f.x + 'px' }} />)}</div>
}
const Bottle = () => <svg viewBox="0 0 40 40" width="26" height="26" aria-hidden="true"><path d="M16 5H24V12L30 24C32 30 28 35 20 35C12 35 8 30 10 24L16 12Z" fill="#8a1220" stroke="#f0d27a" strokeWidth="1.6" /><rect x="15" y="3" width="10" height="4" rx="1" fill="#f0d27a" /><ellipse cx="17" cy="24" rx="3" ry="5" fill="#fff" opacity=".35" /></svg>
// Feste, aber durcheinander wirkende Reihenfolge der Türchen (pro Spieler gleichbleibend)
function shuffled(seed) {
  let h = 2166136261; for (const c of String(seed || 'royale')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) }
  const rnd = () => { h += 0x6D2B79F5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const a = Array.from({ length: 24 }, (_, i) => i + 1)
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
// Enthüllung in Stufen: Kugel baut sich auf, Blitz, Münze, Betrag zählt hoch, Trank, Knopf
function Reveal({ rev, onClose }) {
  const [stage, setStage] = useState(0), big = rev.day === 24, [amt, setAmt] = useState(0)
  const sparks = useMemo(() => Array.from({ length: big ? 90 : 60 }, () => { const a = Math.random() * 6.283, d = 18 + Math.random() * 52; return { '--x': Math.cos(a) * d + 'vmin', '--y': Math.sin(a) * d * 0.8 + 'vmin', '--sz': 4 + Math.random() * 11 + 'px', '--d': Math.random() * 0.5 + 's' } }), [])
  const rain = useMemo(() => Array.from({ length: 26 }, () => ({ left: Math.random() * 100 + '%', animationDelay: Math.random() * 2.4 + 's', animationDuration: 1.8 + Math.random() * 1.6 + 's' })), [])
  useEffect(() => {
    sfx.charge(2200)
    const hasP = !!rev.potion, t = [setTimeout(() => { setStage(1); sfx.reveal(big ? 'mythic' : 'legendary') }, 2300), setTimeout(() => setStage(2), 3300),
      setTimeout(() => { setStage(3); sfx.win(big ? 'jackpot' : 'big') }, 5600), setTimeout(() => setStage(4), hasP ? 7000 : 6200)]
    return () => t.forEach(clearTimeout)
  }, [])
  useEffect(() => {
    if (stage < 2) return; let raf, t0 = 0, last = 0; const total = Number(rev.coins)
    const step = n => { if (!t0) t0 = n; const q = Math.min(1, (n - t0) / 2200); setAmt(Math.round(total * (1 - (1 - q) ** 3))); if (n - last > 130 && q < 1) { sfx.coin(); last = n } if (q < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [stage])
  return (
    <div className={'adv-reveal' + (big ? ' big' : '')} role="dialog" aria-label="Türchen geöffnet">
      <div className="adv-vig" />
      {stage < 1 && <div className="adv-orb"><i /><i /><i /></div>}
      {stage === 0 && <div className="adv-label">Türchen {rev.day} …</div>}
      {stage >= 1 && <div className="adv-flash" key="f" />}
      {stage >= 1 && <div className="mrays" />}
      {stage >= 1 && sparks.map((sp, k) => <i key={k} className="msp" style={sp} />)}
      {stage >= 2 && <div className="adv-rain" aria-hidden="true">{rain.map((st, i) => <i key={i} style={st} />)}</div>}
      {stage >= 1 && (
        <div className="adv-card">
          <div className="mbox-rar">TÜRCHEN {rev.day}</div>
          <div className="adv-coin"><Coin size={big ? 120 : 96} spin /></div>
          {stage >= 2 && <h2 className="adv-amt">+{fmt(amt)} RC</h2>}
          {stage >= 3 && rev.potion && <div className="adv-potion"><Bottle /> <span>Dazu: <b>{POTIONS[rev.potion]?.name}</b></span></div>}
          {stage >= 4 && <button className="btn adv-ok" onClick={onClose}>Schön!</button>}
        </div>)}
    </div>
  )
}
export default function Advent({ modal = false, onClose, onChange }) {
  const { call, refresh, p } = useWallet(), order = useMemo(() => shuffled(p?.id), [p?.id])
  const [st, setSt] = useState(null), [opening, setOpening] = useState(null), [rev, setRev] = useState(null), [err, setErr] = useState('')
  const load = async () => { const r = await call('advent_state'); if (r?.error) setErr(r.error); else { setSt(r); onChange?.(r) } }
  useEffect(() => { load() }, [])
  const open = async d => {
    setErr(''); setOpening({ d, ph: 'shake' }); sfx.unlock(); sfx.charge(1800)
    const [r] = await Promise.all([call('advent_open', { p_day: d }), sleep(1800)])
    if (r?.error) { setOpening(null); return setErr(r.error) }
    setOpening({ d, ph: 'swing' }); sfx.thud?.()
    await sleep(1300)
    setOpening(null); setRev({ day: d, ...r }); refresh(); load()
  }
  const december = st?.month === 12, today = december ? st.day : 0
  const body = (
    <main className="advent"><Snow />
      <div className="garland" aria-hidden="true" />
      {modal && <button className="adv-close" onClick={onClose} aria-label="Schließen">×</button>}
      <h1 className="advent-title">Adventskalender</h1>
      <p className="muted center-t">{!st ? 'Lade …' : december ? `Heute ist der ${Math.min(today, 24)}. Dezember. Jeden Tag wartet ein neues Türchen, verpasste kannst du nachholen.` : 'Der Adventskalender öffnet am 1. Dezember. Komm dann wieder!'}</p>
      {err && <p className="muted center-t">{err}</p>}
      <div className="doors">{order.map(d => {
        const opened = st?.opened?.includes(d), ready = december && d <= today && !opened, rw = st?.rewards?.find(r => r.day === d), op = opening?.d === d ? opening.ph : null
        return (
          <button key={d} className={'door ' + (opened ? 'opened' : ready ? 'ready' : 'locked') + (op === 'swing' ? ' opening' : '') + (op === 'shake' ? ' shaking' : '') + (d === 24 ? ' big24' : '')} disabled={!ready || opening !== null} onClick={() => open(d)} aria-label={'Türchen ' + d}>
            <span className="door-panel"><b>{d}</b>{!ready && !opened && <i className="lock" aria-hidden="true">🔒</i>}</span>
            <span className="door-inside">{rw ? <>{rw.potion ? <Bottle /> : <Coin size={26} />}<small>{fmt(rw.coins)}</small></> : null}</span>
          </button>)
      })}</div>
      {rev && <Reveal rev={rev} onClose={() => setRev(null)} />}
    </main>
  )
  return modal ? <div className="adv-modal" onClick={e => e.target === e.currentTarget && !rev && onClose?.()}>{body}</div> : body
}
