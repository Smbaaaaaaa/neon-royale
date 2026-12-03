import { useEffect, useRef, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { sfx } from '../audio.js'
import BetBar from './BetBar.jsx'
import PotionPicker from './PotionPicker.jsx'
import Cabinet from './Cabinet.jsx'
import { useWin, tierOf } from './WinBanner.jsx'
const MULTS = [24, 6, 2.2, 1.3, 0.55, 0.3, 0.55, 1.3, 2.2, 6, 24]
const fmt = n => Number(n).toLocaleString('de-DE'), fm = m => String(m).replace('.', ',')
const DX = 12, DY = 22, TOP = 50
const px = (k, s) => 150 + (2 * s - k) * DX, py = k => TOP + k * DY
export default function Plinko() {
  const { p, adjust, refresh, call } = useWallet(), showWin = useWin(), [potion, setPotion] = useState('')
  const [bet, setBet] = useState(10), [cnt, setCnt] = useState(1), [busy, setBusy] = useState(false), [balls, setBalls] = useState([]), [hit, setHit] = useState([]), [res, setRes] = useState(null), [err, setErr] = useState('')
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const maxN = Math.max(1, Math.min(cnt, Math.floor(p.coins / bet)))
  const play = async () => {
    if (busy || p.coins < bet) return
    const n = maxN
    sfx.unlock(); setBusy(true); setErr(''); setHit([]); setRes(null); setBalls([])
    // Alle Kugeln werden gleichzeitig beim Server gespielt, der Trank gilt für die erste Kugel
    const all = await Promise.all(Array.from({ length: n }, (_, i) => call('play_plinko', { p_bet: bet, p_potion: i === 0 ? (potion || null) : null })))
    const rs = all.filter(r => r && !r.error), bad = all.find(r => r?.error)
    if (bad) setErr(bad.error)
    if (!rs.length) { setBusy(false); return }
    adjust(-bet * rs.length); sfx.chip()
    const T = rs.length > 1 ? 150 : 190, gap = rs.length > 1 ? Math.min(160, 2600 / rs.length) : 0
    const runs = rs.map((r, idx) => {
      const pts = [[150, 16], [150, py(0) - 8]]; let sx = 0
      r.path.forEach((b, i) => { sx += b; const k = i + 1; pts.push([px(k, sx), k < 10 ? py(k) - 8 : py(10) + 12]) })
      return { r, pts, delay: idx * gap, done: false }
    })
    const total = T * (runs[0].pts.length - 1), t0 = performance.now(); let totalPay = 0, landed = 0
    const step = now => {
      const out = []
      for (const run of runs) {
        const t = Math.min(now - t0 - run.delay, total); if (t < 0) continue
        if (t >= total) {
          if (!run.done) {
            run.done = true; landed++; const pay = Number(run.r.pay); totalPay += pay
            setHit(h => [...h, run.r.slot]); if (runs.length > 1) sfx.tick()
            if (runs.length === 1) { if (pay > 0) sfx.win(pay >= bet * 10 ? 'jackpot' : pay > bet ? 'big' : 'small'); else sfx.lose() }
          }
          continue
        }
        const i = Math.min(run.pts.length - 2, Math.floor(t / T)), q = (t - i * T) / T, [x0, y0] = run.pts[i], [x1, y1] = run.pts[i + 1]
        out.push([x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - Math.sin(Math.PI * q) * 7])
      }
      setBalls(out)
      if (landed < runs.length) raf.current = requestAnimationFrame(step)
      else {
        const stake = bet * runs.length; setRes({ n: runs.length, pay: totalPay, mult: runs[0].r.mult }); refresh()
        if (runs.length > 1) { if (totalPay > stake) sfx.win(totalPay >= stake * 5 ? 'jackpot' : 'big'); else if (totalPay > 0) sfx.win('small'); else sfx.lose() }
        if (totalPay > stake) showWin(totalPay - stake, tierOf(totalPay - stake, stake)); setBusy(false)
      }
    }
    raf.current = requestAnimationFrame(step)
  }
  return (
    <main className="table-page"><h1>Royal Plinko</h1>
      <Cabinet title="Royal Plinko" deck={<>
        <BetBar bet={bet} setBet={setBet} disabled={busy} coins={p.coins} />
        <PotionPicker potion={potion} setPotion={setPotion} />
        <div className="bets" role="group" aria-label="Anzahl Kugeln"><span className="muted">Kugeln</span>{[1, 3, 5, 10, 25].map(c => <button key={c} className={'bet' + (c === cnt ? ' on' : '')} disabled={busy} onClick={() => { setCnt(c); sfx.chip() }}>{c}</button>)}</div>
        <button className="arc-btn" disabled={busy || p.coins < bet} onClick={play}>{maxN > 1 ? `${maxN} Kugeln werfen, ${fmt(bet * maxN)} RC` : `Kugel werfen, ${fmt(bet)} RC`}</button></>}>
        <svg viewBox="0 0 300 312" className="plinko" aria-label="Plinko-Feld">
          <defs><radialGradient id="plball" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff3b0" /><stop offset="1" stopColor="#c9a24a" /></radialGradient></defs>
          {Array.from({ length: 10 }, (_, k) => Array.from({ length: k + 1 }, (_, j) => <circle key={k + '-' + j} cx={150 + (2 * j - k) * DX} cy={py(k)} r="2.6" fill="#d9dce1" />))}
          {MULTS.map((m, s) => <g key={s}><rect x={px(10, s) - 11} y={py(10) + 2} width="22" height="30" rx="4" className={'bucket' + (hit.includes(s) ? ' hit' : '') + (m >= 5 ? ' hi' : m >= 1 ? ' mid' : '')} />
            <text x={px(10, s)} y={py(10) + 22} textAnchor="middle" className="bt">×{fm(m)}</text></g>)}
          {balls.map((b, i) => <circle key={i} cx={b[0]} cy={b[1]} r={balls.length > 6 ? 4.5 : 5.5} fill="url(#plball)" />)}
        </svg>
        <p className="cab-msg" role="status">{err || (res ? (res.n > 1 ? `${res.n} Kugeln · ${fmt(res.pay)} RC zurück` : Number(res.pay) > 0 ? `×${fm(res.mult / 100)} · +${fmt(res.pay)} RC` : 'Kein Gewinn') : 'Wirf die Kugel und hoffe auf die Ränder.')}</p>
      </Cabinet>
    </main>
  )
}
