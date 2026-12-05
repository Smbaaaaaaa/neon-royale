import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { Sprite } from '../sprites.jsx'

const SYM = ['cherry', 'lemon', 'bell', 'bar', 'seven', 'diamond'], N = 12, CELL = 17, WIN = { cherry: 20, lemon: 25, bell: 30, bar: 40, seven: 60, diamond: 80 }
const strip = () => { const a = [...SYM, ...SYM]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export default function SlotStop({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [strips] = useState(() => [strip(), strip(), strip()]), [pos, setPos] = useState([0, 3, 6]), [spin, setSpin] = useState(1), [pts, setPts] = useState(0), [msg, setMsg] = useState(''), [stopped, setStopped] = useState([false, false, false])
  const S = useRef({ p: [0, 3, 6], stopped: [false, false, false], spin: 1, pts: 0, busy: false })
  useEffect(() => {
    let raf, last = 0
    const loop = n => { const dt = Math.min(0.05, (n - (last || n)) / 1000); last = n, s = S.current
      for (let i = 0; i < 3; i++) if (!s.stopped[i]) s.p[i] = (s.p[i] + (6 + s.spin * 1.4 + i * 0.7) * dt) % N
      setPos([...s.p]); raf = requestAnimationFrame(loop) }
    let s; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf)
  }, [])
  const stop = () => {
    const s = S.current; if (s.busy) return; const i = s.stopped.indexOf(false); if (i < 0) return
    s.p[i] = Math.round(s.p[i]) % N; s.stopped[i] = true; setStopped([...s.stopped]); sfx.chip()
    if (s.stopped.every(Boolean)) {
      s.busy = true; const c = [0, 1, 2].map(k => strips[k][s.p[k] % N]); let g = 0, t = ''
      if (c[0] === c[1] && c[1] === c[2]) { g = WIN[c[0]]; t = 'DREIER! +' + g; sfx.win('big') } else if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) { g = 5; t = 'ZWEI GLEICHE +5'; sfx.coin() } else { t = 'NICHTS'; sfx.lose() }
      s.pts = Math.min(100, s.pts + g); setPts(s.pts); setMsg(t)
      setTimeout(() => {
        if (s.spin >= 5) { doneRef.current(s.pts); return }
        s.spin++; setSpin(s.spin); s.stopped = [false, false, false]; setStopped([false, false, false]); setMsg(''); s.busy = false
      }, 1100)
    }
  }
  useEffect(() => { const k = e => { if (e.code === 'Space') { e.preventDefault(); stop() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  return (
    <><div className="px-hud"><span>SPIEL {spin}/5</span><span>PUNKTE {pts}</span></div>
      <div className="px-reels">{[0, 1, 2].map(r => <div key={r} className={'px-reel' + (stopped[r] ? ' stop' : '')}>{[-2, -1, 0, 1, 2].map(k => { const idx = Math.round(pos[r]) + k, sym = strips[r][((idx % N) + N) % N]
        return <span key={k} className="px-sym" style={{ top: `calc(var(--p) * ${25.5 + (idx - pos[r]) * CELL - CELL / 2})` }}><Sprite name={sym} u={1.8} /></span> })}</div>)}<i className="px-line" /></div>
      <div className="px-msg">{msg || 'STOPPE DIE WALZEN, DREI GLEICHE IN DER MITTE'}</div>
      <button className="pxbtn big-hold" onPointerDown={stop}>STOPP</button></>
  )
}
