import { useEffect, useRef, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import Cabinet from './Cabinet.jsx'
import { Sym, SlotDefs } from './SlotSymbols.jsx'
const fmt = n => Number(n).toLocaleString('de-DE')
const GAMES = [['catch', 'Münzregen', 'Fang die fallenden Münzen mit dem Korb und weich den Bomben aus. 30 Sekunden.'],
  ['memory', 'Royal Memory', 'Finde alle sechs Paare mit möglichst wenigen Zügen.'], ['timing', 'Timing-Meister', 'Stoppe den Balken in der goldenen Mitte. Fünf Runden.']]
const TIER = ['', 'Teilnahme', 'Bronze', 'Silber', 'Gold', 'Perfekt']

function drawCoin(g, x, y) {
  const gr = g.createRadialGradient(x - 4, y - 4, 1, x, y, 13); gr.addColorStop(0, '#fff6c2'); gr.addColorStop(0.6, '#e2b23c'); gr.addColorStop(1, '#a8741a')
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); g.strokeStyle = '#7a520c'; g.lineWidth = 1.6; g.stroke()
  g.strokeStyle = 'rgba(122,82,12,.55)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke()
  g.fillStyle = '#7a520c'; g.font = '700 11px serif'; g.textAlign = 'center'; g.fillText('R', x, y + 4)
}
function drawBomb(g, x, y, t) {
  const gr = g.createRadialGradient(x - 4, y - 4, 1, x, y + 1, 14); gr.addColorStop(0, '#5a5d66'); gr.addColorStop(0.45, '#23252b'); gr.addColorStop(1, '#0b0b0e')
  g.fillStyle = gr; g.beginPath(); g.arc(x, y + 2, 13, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke()
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(x - 5, y - 4, 3.6, 2.2, -0.6, 0, 7); g.fill()
  g.fillStyle = '#3a3d45'; g.fillRect(x - 4, y - 14, 8, 5); g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(x - 4, y - 14, 8, 5)
  g.strokeStyle = '#c9a24a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y - 14); g.quadraticCurveTo(x + 4, y - 20, x + 9, y - 19); g.stroke()
  const f = 2 + Math.sin(t * 30) * 1.2; g.fillStyle = '#ff8a2a'; g.beginPath(); g.arc(x + 9, y - 19, f + 1.5, 0, 7); g.fill(); g.fillStyle = '#fff1a8'; g.beginPath(); g.arc(x + 9, y - 19, f * 0.55, 0, 7); g.fill()
}
function Catch({ onDone }) {
  const cv = useRef(null), st = useRef({ x: 150, items: [], fx: [], score: 0, last: 0, sec: 30, shake: 0 }), doneRef = useRef(onDone), [score, setScore] = useState(0), [sec, setSec] = useState(30)
  doneRef.current = onDone
  useEffect(() => {
    const g = cv.current.getContext('2d'), s = st.current, W = 300, H = 380; let raf, t0 = 0
    const loop = now => {
      if (!t0) { t0 = now; s.last = now }
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - s.last) / 1000); s.last = now
      if (t >= 30) { doneRef.current(Math.min(100, Math.round(s.score * 100 / 40))); return }
      if (Math.random() < dt * (1.7 + t / 18)) s.items.push({ x: 18 + Math.random() * 264, y: -16, v: 95 + Math.random() * 60 + t * 2, bomb: Math.random() < 0.16 })
      s.items.forEach(i => { i.y += i.v * dt })
      s.items = s.items.filter(i => {
        if (i.y > H - 46 && i.y < H - 20 && Math.abs(i.x - s.x) < 36) {
          if (i.bomb) { s.score = Math.max(0, s.score - 3); s.shake = 0.35; sfx.lose(); s.fx.push({ x: i.x, y: H - 50, txt: '-3', c: '#ff6b5e', life: 0.8, boom: true }) }
          else { s.score++; sfx.coin(); s.fx.push({ x: i.x, y: H - 52, txt: '+1', c: '#ffe08a', life: 0.7 }) }
          setScore(s.score); return false
        }
        return i.y < H + 18
      })
      s.fx.forEach(f => { f.life -= dt; f.y -= 40 * dt }); s.fx = s.fx.filter(f => f.life > 0); s.shake = Math.max(0, s.shake - dt)
      const left = Math.max(0, Math.ceil(30 - t)); if (left !== s.sec) { s.sec = left; setSec(left) }
      g.save(); if (s.shake > 0) g.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7)
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#12141c'); bg.addColorStop(1, '#07070a'); g.fillStyle = bg; g.fillRect(-10, -10, W + 20, H + 20)
      s.items.forEach(i => (i.bomb ? drawBomb(g, i.x, i.y, t) : drawCoin(g, i.x, i.y)))
      // Korb
      const bx = s.x; g.fillStyle = '#9a6a2e'; g.beginPath(); g.moveTo(bx - 40, H - 48); g.lineTo(bx + 40, H - 48); g.lineTo(bx + 29, H - 14); g.lineTo(bx - 29, H - 14); g.closePath(); g.fill()
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.3; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(bx + k * 11, H - 46); g.lineTo(bx + k * 8, H - 16); g.stroke() }
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(bx - 38 + k * 3, H - 40 + k * 10); g.lineTo(bx + 38 - k * 3, H - 40 + k * 10); g.stroke() }
      g.fillStyle = '#d6a45a'; g.fillRect(bx - 42, H - 52, 84, 6); g.strokeStyle = '#6b4a1a'; g.lineWidth = 1.5; g.strokeRect(bx - 42, H - 52, 84, 6)
      s.fx.forEach(f => { g.globalAlpha = Math.min(1, f.life * 2); g.fillStyle = f.c; g.font = '700 15px system-ui'; g.textAlign = 'center'; g.fillText(f.txt, f.x, f.y); g.globalAlpha = 1 })
      g.restore()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  const move = e => { const r = cv.current.getBoundingClientRect(); st.current.x = Math.max(40, Math.min(260, (e.clientX - r.left) * 300 / r.width)) }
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

function useCount(target, ms, go) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!go) return; let raf, t0 = 0
    const step = n => { if (!t0) t0 = n; const q = Math.min(1, (n - t0) / ms); setV(Math.round(target * (1 - (1 - q) ** 3))); if (q < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [target, ms, go])
  return v
}
const SPARKS = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 6.283 + Math.random() * 0.3, d = 90 + Math.random() * 90; return { '--dx': Math.cos(a) * d + 'px', '--dy': Math.sin(a) * d + 'px', '--dl': Math.random() * 0.3 + 's' } })
// Auswertung mit Animation: Punkte zählen hoch, Stufe wird gestempelt, Coins zählen hoch, dann der Trank
function Result({ res, onAgain, onBack, leftTries }) {
  const [stage, setStage] = useState(0)
  useEffect(() => {
    const t = [setTimeout(() => { setStage(1); sfx.chip() }, 1300), setTimeout(() => { setStage(2); sfx.win(res.tier >= 4 ? 'big' : 'small') }, 2300),
      setTimeout(() => { setStage(3); if (res.potion) sfx.reveal?.('epic') }, 4300), setTimeout(() => setStage(4), 4900)]
    return () => t.forEach(clearTimeout)
  }, [])
  const pts = useCount(res.points, 1100, true), coins = useCount(Number(res.coins), 1800, stage >= 2)
  useEffect(() => { if (stage !== 2) return; const iv = setInterval(() => sfx.coin(), 140); const t = setTimeout(() => clearInterval(iv), 1800); return () => { clearInterval(iv); clearTimeout(t) } }, [stage])
  return (
    <div className="mg-res">
      {stage >= 2 && SPARKS.map((sp, i) => <i key={i} className="mg-spark" style={sp} />)}
      <div className="mg-pts"><span>{pts}</span><small>Punkte</small></div>
      {stage >= 1 && <div className={'mg-tier t' + res.tier}>{TIER[res.tier]}</div>}
      {stage >= 2 && <div className="mg-coins">+{fmt(coins)} RC{res.mult > 1 && <small> Event ×{res.mult}</small>}</div>}
      {stage >= 3 && (res.potion ? <div className="mg-potion">Trank gewonnen: <b>{POTIONS[res.potion]?.name}</b></div> : <div className="mg-potion none">Diesmal kein Trank</div>)}
      {stage >= 4 && <div className="mg-actions"><button className="btn" disabled={leftTries <= 0} onClick={onAgain}>{leftTries > 0 ? `Nochmal spielen (${leftTries} übrig)` : 'Keine Versuche mehr'}</button><button className="btn ghost" onClick={onBack}>Andere Spiele</button></div>}
    </div>
  )
}

export default function Mini() {
  const { call, refresh } = useWallet()
  // phase: pick (Auswahl), ready (Automat steht bereit), count (3-2-1), play, wait (Server rechnet), result, fail
  const [status, setStatus] = useState(null), [sel, setSel] = useState(null), [phase, setPhase] = useState('pick'), [run, setRun] = useState(null), [res, setRes] = useState(null), [err, setErr] = useState(''), [cd, setCd] = useState(3), [pend, setPend] = useState(null)
  const load = async () => { const r = await call('mini_status'); if (!r?.error) setStatus(r); return r }
  useEffect(() => { load() }, [])
  const left = g => 3 - (status?.used?.[g] || 0)
  const open = g => { setSel(g); setPhase('ready'); setErr(''); setRes(null) }
  const start = async () => {
    setErr(''); const r = await call('mini_start', { p_game: sel }); if (r?.error) { setErr(r.error); load(); return }
    sfx.unlock(); setRun({ game: sel, id: r }); setCd(3); setPhase('count'); load()
    let n = 3; const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); sfx.coin(); setPhase('play') } else { setCd(n); sfx.chip() } }, 800)
  }
  const settle = async (id, pts) => {
    setPhase('wait'); const r = await call('mini_finish', { p_id: id, p_points: pts })
    if (r?.error) { setErr(r.error); setPend({ id, pts }); setPhase('fail'); return }
    setPend(null); setRes(r); setPhase('result'); refresh(); load()
  }
  const finish = pts => settle(run.id, pts)
  const back = () => { setPhase('pick'); setSel(null); setRes(null); setErr('') }
  const Game = phase === 'play' && { catch: Catch, memory: Memory, timing: Timing }[sel]
  const info = GAMES.find(g => g[0] === sel), mult = status?.by?.[sel] || 1
  const evTxt = status?.mult > 1 ? ` Gerade läuft ein Event: bis zu ${status.mult}-fache Belohnung!` : ''
  if (!sel) return (
    <main className="table-page"><h1>Mini-Spiele</h1>
      <p className="muted">Einfache Spiele mit Geschick statt Glück. Du bekommst immer Coins, und mit mindestens 25 % Chance einen Glückstrank, bei guten Ergebnissen deutlich öfter. Pro Spiel gibt es 3 Versuche am Tag.{evTxt}</p>
      {err && <p className="muted">{err}</p>}
      <div className="grid">{GAMES.map(([k, name, desc]) => <article key={k} className="tile"><h2>{name}</h2><p className="muted">{desc}</p>
        <span className="tag">{left(k)} von 3 Versuchen übrig{(status?.by?.[k] || 1) > 1 ? ` · Event ×${status.by[k]}` : ''}</span><button className="btn" disabled={!status} onClick={() => open(k)}>Zum Automaten</button></article>)}</div>
    </main>
  )
  const deck = phase === 'ready' ? <><span className="tag">{left(sel)} von 3 Versuchen übrig</span><button className="arc-btn" disabled={left(sel) <= 0 || !status} onClick={start}>{left(sel) > 0 ? 'START' : 'Heute keine Versuche mehr'}</button><button className="btn sm ghost" onClick={back}>Zurück</button></>
    : phase === 'fail' ? <><button className="arc-btn" onClick={() => settle(pend.id, pend.pts)}>Erneut abrechnen</button><button className="btn sm ghost" onClick={back}>Zurück</button></> : null
  return (
    <main className="table-page"><h1>Mini-Spiele</h1>
      <Cabinet title={info[1]} deck={deck}>
        {phase === 'ready' && <div className="mg-intro"><h2>{info[1]}</h2><p>{info[2]}</p><p className="muted">Belohnung je nach Punkten: von 10.000 bis 700.000 RC{mult > 1 ? `, mit Event ×${mult}` : ''}, dazu vielleicht ein Glückstrank.</p>{err && <p className="muted">{err}</p>}</div>}
        {phase === 'count' && <div className="mg-count" key={cd}>{cd}</div>}
        {phase === 'play' && Game && <Game onDone={finish} />}
        {phase === 'wait' && <div className="mg-intro"><h2>Auswertung …</h2></div>}
        {phase === 'fail' && <div className="mg-intro"><h2>Das hat nicht geklappt</h2><p className="muted">{err}</p><p className="muted">Deine Runde ist nicht verloren. Tipp auf „Erneut abrechnen“.</p></div>}
        {phase === 'result' && res && <Result res={res} leftTries={left(sel)} onAgain={() => { setRes(null); start() }} onBack={back} />}
      </Cabinet>
    </main>
  )
}
