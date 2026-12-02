import { useEffect, useRef, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import Cabinet from './Cabinet.jsx'
import { Sym, SlotDefs } from './SlotSymbols.jsx'
import { useWin } from './WinBanner.jsx'
const fmt = n => Number(n).toLocaleString('de-DE')
const GAMES = [['catch', 'Münzregen', 'Fang die fallenden Münzen mit dem Korb und weich den Bomben aus. 30 Sekunden.'],
  ['memory', 'Royal Memory', 'Finde alle sechs Paare mit möglichst wenigen Zügen.'], ['timing', 'Timing-Meister', 'Stoppe den Balken in der goldenen Mitte. Fünf Runden.']]
const TIER = ['', 'Teilnahme', 'Bronze', 'Silber', 'Gold', 'Perfekt']

function Catch({ onDone }) {
  const cv = useRef(null), st = useRef({ x: 150, items: [], score: 0, last: 0, sec: 30 }), doneRef = useRef(onDone), [score, setScore] = useState(0), [sec, setSec] = useState(30)
  doneRef.current = onDone
  useEffect(() => {
    const g = cv.current.getContext('2d'), s = st.current, W = 300, H = 380; let raf, t0 = 0
    const loop = now => {
      if (!t0) { t0 = now; s.last = now }
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - s.last) / 1000); s.last = now
      if (t >= 30) { doneRef.current(Math.min(100, Math.round(s.score * 100 / 40))); return }
      if (Math.random() < dt * (1.7 + t / 18)) s.items.push({ x: 18 + Math.random() * 264, y: -12, v: 95 + Math.random() * 60 + t * 2, bomb: Math.random() < 0.16 })
      s.items.forEach(i => { i.y += i.v * dt })
      s.items = s.items.filter(i => {
        if (i.y > H - 46 && i.y < H - 20 && Math.abs(i.x - s.x) < 36) { if (i.bomb) { s.score = Math.max(0, s.score - 3); sfx.lose() } else { s.score++; sfx.coin() } setScore(s.score); return false }
        return i.y < H + 14
      })
      const left = Math.max(0, Math.ceil(30 - t)); if (left !== s.sec) { s.sec = left; setSec(left) }
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#12141c'); bg.addColorStop(1, '#07070a'); g.fillStyle = bg; g.fillRect(0, 0, W, H)
      s.items.forEach(i => {
        if (i.bomb) { g.fillStyle = '#17171b'; g.strokeStyle = '#b3202e'; g.lineWidth = 2; g.beginPath(); g.arc(i.x, i.y, 11, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ff6b5e'; g.fillRect(i.x - 1.5, i.y - 17, 3, 7) }
        else { const gr = g.createRadialGradient(i.x - 3, i.y - 3, 1, i.x, i.y, 11); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(1, '#b8861f'); g.fillStyle = gr; g.beginPath(); g.arc(i.x, i.y, 11, 0, 7); g.fill()
          g.strokeStyle = '#6b4a08'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#6b4a08'; g.font = '700 11px serif'; g.textAlign = 'center'; g.fillText('R', i.x, i.y + 4) }
      })
      g.fillStyle = '#cfd2d8'; g.beginPath(); g.moveTo(s.x - 38, H - 46); g.lineTo(s.x + 38, H - 46); g.lineTo(s.x + 28, H - 14); g.lineTo(s.x - 28, H - 14); g.closePath(); g.fill()
      g.strokeStyle = '#6d727b'; g.lineWidth = 2; g.stroke()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  const move = e => { const r = cv.current.getBoundingClientRect(); st.current.x = Math.max(36, Math.min(264, (e.clientX - r.left) * 300 / r.width)) }
  return <><div className="mg-hud"><span>Zeit {sec}</span><span>Münzen {score}</span></div><canvas ref={cv} width="300" height="380" className="mg-canvas" onPointerMove={move} onPointerDown={move} /></>
}

function Memory({ onDone }) {
  const { p } = useWallet(), doneRef = useRef(onDone); doneRef.current = onDone
  const [cards] = useState(() => { const a = ['cherry', 'lemon', 'bell', 'bar', 'seven', 'diamond'].flatMap(s => [s, s]); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a })
  const [open, setOpen] = useState([]), [done, setDone] = useState([]), [moves, setMoves] = useState(0), [lock, setLock] = useState(false)
  const flip = i => {
    if (lock || open.includes(i) || done.includes(i)) return
    sfx.card(); const o = [...open, i]; setOpen(o)
    if (o.length < 2) return
    const mv = moves + 1; setMoves(mv); setLock(true)
    if (cards[o[0]] === cards[o[1]]) setTimeout(() => { const d = [...done, ...o]; setDone(d); setOpen([]); setLock(false); sfx.chip(); if (d.length === 12) doneRef.current(Math.max(0, Math.round(100 - (mv - 6) * 6))) }, 450)
    else setTimeout(() => { setOpen([]); setLock(false) }, 800)
  }
  return (
    <><SlotDefs /><div className="mg-hud"><span>Züge {moves}</span><span>Paare {done.length / 2} von 6</span></div>
      <div className="mem-grid">{cards.map((c, i) => { const up = open.includes(i) || done.includes(i)
        return <button key={i} className="mem" onClick={() => flip(i)} aria-label={up ? c : 'Karte'}><span className={'mem-in' + (up ? ' up' : '')}>
          <span className={'mem-face back cb-' + p.eq.cardback} /><span className="mem-face front"><Sym s={c} /></span></span></button> })}</div></>
  )
}

function Timing({ onDone }) {
  const [round, setRound] = useState(0), [pts, setPts] = useState([]), [pos, setPos] = useState(50), raf = useRef(0), cur = useRef(50), doneRef = useRef(onDone); doneRef.current = onDone
  const half = 14 - Math.min(round, 4) * 1.2
  useEffect(() => {
    if (round >= 5) return
    const t0 = performance.now(), sp = 1.7 + round * 0.35
    const loop = now => { const x = 50 + 50 * Math.sin(((now - t0) / 1000) * sp * 2); cur.current = x; setPos(x); raf.current = requestAnimationFrame(loop) }
    raf.current = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf.current)
  }, [round])
  const stop = () => {
    if (round >= 5) return
    const d = Math.abs(cur.current - 50), pt = d <= half * 0.4 ? 3 : d <= half ? 2 : d <= half * 2.2 ? 1 : 0
    if (pt === 3) sfx.coin(); else if (pt) sfx.chip(); else sfx.lose()
    const np = [...pts, pt]; setPts(np); setRound(r => r + 1)
    if (round === 4) setTimeout(() => doneRef.current(Math.round(np.reduce((a, b) => a + b, 0) / 15 * 100)), 700)
  }
  return (
    <><div className="mg-hud"><span>Runde {Math.min(round + 1, 5)} von 5</span><span>Punkte {pts.reduce((a, b) => a + b, 0)}</span></div>
      <div className="tbar" aria-hidden="true"><i className="z1" style={{ width: half * 2.2 * 2 + '%' }} /><i className="z2" style={{ width: half * 2 + '%' }} /><i className="z3" style={{ width: half * 0.8 + '%' }} /><b className="tmark" style={{ left: pos + '%' }} /></div>
      <div className="tdots">{[0, 1, 2, 3, 4].map(i => <span key={i} className={'tdot p' + (pts[i] ?? 'x')}>{pts[i] ?? '·'}</span>)}</div>
      <button className="arc-btn" onClick={stop} disabled={round >= 5}>STOPP</button></>
  )
}

export default function Mini() {
  const { call, refresh } = useWallet(), showWin = useWin()
  const [status, setStatus] = useState(null), [run, setRun] = useState(null), [res, setRes] = useState(null), [err, setErr] = useState('')
  const load = async () => { const r = await call('mini_status'); if (!r?.error) setStatus(r) }
  useEffect(() => { load() }, [])
  const start = async g => { setErr(''); setRes(null); const r = await call('mini_start', { p_game: g }); if (r?.error) return setErr(r.error); sfx.unlock(); setRun({ game: g, id: r }) }
  const finish = async pts => {
    const { id, game } = run; setRun(null)
    const r = await call('mini_finish', { p_id: id, p_points: pts }); if (r?.error) { setErr(r.error); load(); return }
    setRes({ ...r, game }); refresh(); load(); sfx.win(r.tier >= 4 ? 'big' : 'small'); showWin(Number(r.coins), r.tier >= 4 ? 'big' : 'small', 'MINI-SPIEL')
  }
  const left = g => 3 - (status?.used?.[g] || 0)
  const Game = run && { catch: Catch, memory: Memory, timing: Timing }[run.game]
  return (
    <main className="table-page"><h1>Mini-Spiele</h1>
      <p className="muted">Einfache Spiele mit Geschick statt Glück. Du bekommst immer Coins, und mit mindestens 25 % Chance einen Glückstrank, bei guten Ergebnissen deutlich öfter. Pro Spiel gibt es 3 Versuche am Tag.{status?.mult > 1 ? ` Gerade läuft ein Event: ${status.mult}-fache Belohnung!` : ''}</p>
      {run ? <Cabinet title={GAMES.find(g => g[0] === run.game)[1]}><Game onDone={finish} /></Cabinet> : <>
        {res && <div className="tile big minires"><h2>{TIER[res.tier]}: {res.points} Punkte</h2><p>+{fmt(res.coins)} RC{res.mult > 1 ? ` (Event ×${res.mult})` : ''}{res.potion ? `, dazu: ${POTIONS[res.potion]?.name}` : ', diesmal kein Trank'}.</p></div>}
        {err && <p className="muted">{err}</p>}
        <div className="grid">{GAMES.map(([k, name, desc]) => <article key={k} className="tile"><h2>{name}</h2><p className="muted">{desc}</p>
          <span className="tag">{left(k)} von 3 Versuchen übrig</span><button className="btn" disabled={left(k) <= 0 || !status} onClick={() => start(k)}>Spielen</button></article>)}</div></>}
    </main>
  )
}
