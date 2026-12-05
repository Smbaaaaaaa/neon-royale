import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'

const FW = 88, BH = 6, COLS = ['#d93a86', '#ff9f2e', '#ffd93d', '#3ddc6a', '#26e8ff', '#8a5cff']
export default function Stack({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [stack, setStack] = useState([{ x: 22, w: 44 }]), [cur, setCur] = useState({ x: 0, w: 44 }), [over, setOver] = useState(false), [perfect, setPerfect] = useState(0)
  const st = useRef({ x: 0, w: 44, dir: 1, level: 0, perfects: 0, top: { x: 22, w: 44 }, over: false })
  useEffect(() => {
    let raf, last = 0
    const loop = n => { const s = st.current; if (s.over) return; const dt = Math.min(0.05, (n - (last || n)) / 1000); last = n
      s.x += s.dir * (34 + s.level * 3.2) * dt; if (s.x < 0) { s.x = 0; s.dir = 1 } if (s.x > FW - s.w) { s.x = FW - s.w; s.dir = -1 }
      setCur({ x: s.x, w: s.w }); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf)
  }, [])
  const drop = () => {
    const s = st.current; if (s.over) return
    const a = Math.max(s.x, s.top.x), b = Math.min(s.x + s.w, s.top.x + s.top.w); let nx = s.x, nw = s.w
    if (b - a <= 0.5) { s.over = true; setOver(true); sfx.lose(); setTimeout(() => doneRef.current(Math.min(100, Math.round(s.level * 5.6 + s.perfects * 1.2))), 1100); return }
    if (Math.abs(s.x - s.top.x) < 1.3) { nx = s.top.x; nw = s.top.w; s.perfects++; setPerfect(s.perfects); sfx.coin() } else { nx = a; nw = b - a; sfx.chip() }
    s.level++; s.top = { x: nx, w: nw }; s.x = Math.random() < 0.5 ? 0 : FW - nw; s.w = nw; setStack(k => [...k, { x: nx, w: nw }])
    if (s.level >= 18) { s.over = true; setOver(true); sfx.win('big'); setTimeout(() => doneRef.current(Math.min(100, Math.round(s.level * 5.6 + s.perfects * 1.2))), 900) }
  }
  useEffect(() => { const k = e => { if (e.code === 'Space') { e.preventDefault(); drop() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  const lvl = stack.length - 1, off = Math.max(0, lvl - 12) * BH
  return (
    <><div className="px-hud"><span>STOCKWERK {lvl}</span><span>PERFEKT {perfect}</span></div>
      <div className="px-stackf" onPointerDown={drop} role="button" aria-label="Block fallen lassen">
        {stack.map((b, i) => <i key={i} className="px-blk" style={{ left: `calc(var(--p) * ${b.x})`, width: `calc(var(--p) * ${b.w})`, bottom: `calc(var(--p) * ${i * BH - off})`, background: COLS[i % COLS.length] }} />)}
        {!over && <i className="px-blk cur" style={{ left: `calc(var(--p) * ${cur.x})`, width: `calc(var(--p) * ${cur.w})`, bottom: `calc(var(--p) * ${stack.length * BH - off})`, background: COLS[stack.length % COLS.length] }} />}
        {over && <b className="px-over">GESCHAFFT?</b>}</div>
      <small className="px-tip">TIPPEN = BLOCK FALLEN LASSEN</small></>
  )
}
