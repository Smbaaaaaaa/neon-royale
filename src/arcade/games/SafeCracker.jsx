import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'

const W = 100, TOL = [7, 5, 4], LIMIT = 14, diff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }
export default function SafeCracker({ onDone }) {
  const cv = useRef(null), doneRef = useRef(onDone), [lock, setLock] = useState(0), [pts, setPts] = useState(0), [left, setLeft] = useState(LIMIT), [msg, setMsg] = useState(''), [heat, setHeat] = useState(0)
  doneRef.current = onDone
  const s = useRef({ ang: 0, target: 200, dir: 0, lock: 0, pts: 0, t0: performance.now(), over: false, pen: 0, lastTick: 0 })
  const newTarget = () => { const S = s.current; S.target = (S.ang + 100 + Math.random() * 160) % 360; S.t0 = performance.now(); S.pen = 0 }
  const next = (gain, text) => {
    const S = s.current; S.pts += gain; setPts(S.pts); setMsg(text); setTimeout(() => setMsg(''), 900); S.lock++; setLock(S.lock)
    if (S.lock >= 3) { S.over = true; setTimeout(() => doneRef.current(Math.min(100, S.pts + (S.pts >= 99 ? 1 : 0))), 900); return }
    newTarget()
  }
  const crack = () => {
    const S = s.current; if (S.over) return
    if (diff(S.ang, S.target) <= TOL[S.lock]) { const tl = Math.max(0, LIMIT - (performance.now() - S.t0) / 1000 - S.pen); sfx.win('big'); next(Math.round(33 * (0.4 + 0.6 * tl / LIMIT)), 'AUF!') }
    else { S.pen += 3; sfx.lose(); setMsg('DANEBEN -3 S'); setTimeout(() => setMsg(''), 700) }
  }
  useEffect(() => {
    const g = cv.current.getContext('2d'); let raf, last = 0; newTarget()
    const loop = n => {
      const S = s.current, dt = Math.min(0.05, (n - (last || n)) / 1000); last = n
      if (!S.over) {
        S.ang = (S.ang + S.dir * 75 * dt + 360) % 360
        const tl = LIMIT - (performance.now() - S.t0) / 1000 - S.pen; setLeft(Math.max(0, Math.ceil(tl)))
        if (tl <= 0) { sfx.lose(); next(0, 'ZEIT ABGELAUFEN') }
        const d = diff(S.ang, S.target); setHeat(Math.max(0, 1 - d / 120))
        if (S.dir && Math.floor(S.ang / 10) !== S.lastTick) { S.lastTick = Math.floor(S.ang / 10); sfx.card() }
      }
      g.fillStyle = '#0a0a1f'; g.fillRect(0, 0, W, W)
      for (let a = 0; a < 360; a += 4) { const r = a % 30 === 0 ? 40 : 44, x = 50 + Math.sin(a * Math.PI / 180) * 46, y = 50 - Math.cos(a * Math.PI / 180) * 46; g.fillStyle = a % 30 === 0 ? '#ff9f2e' : '#3a2a7a'; g.fillRect(Math.round(x), Math.round(y), a % 30 === 0 ? 3 : 2, a % 30 === 0 ? 3 : 2) }
      for (let r = 0; r < 38; r += 2) { const x = 50 + Math.sin(S.ang * Math.PI / 180) * r, y = 50 - Math.cos(S.ang * Math.PI / 180) * r; g.fillStyle = r > 30 ? '#ff3b5c' : '#f4f4ff'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2) }
      g.fillStyle = '#ffd93d'; g.fillRect(48, 48, 4, 4)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const kd = e => { if (e.key === 'ArrowLeft') s.current.dir = -1; else if (e.key === 'ArrowRight') s.current.dir = 1; else if (e.code === 'Space') { e.preventDefault(); crack() } }, ku = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') s.current.dir = 0 }
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku) }
  }, [])
  const hold = d => ({ onPointerDown: () => { s.current.dir = d }, onPointerUp: () => { s.current.dir = 0 }, onPointerLeave: () => { s.current.dir = 0 }, onPointerCancel: () => { s.current.dir = 0 } })
  return (
    <><div className="px-hud"><span>TRESOR {Math.min(lock + 1, 3)}/3</span><span>ZEIT {left}</span><span>{pts}</span></div>
      <canvas ref={cv} width={W} height={W} className="px-canvas sq" /><div className="px-heat"><i style={{ width: heat * 100 + '%' }} /></div>
      <div className="px-msg">{msg || 'HALTE ◀ ▶ UND SUCHE DIE WÄRME'}</div>
      <div className="px-ctl"><button className="pxbtn alt" {...hold(-1)}>◀</button><button className="pxbtn" onPointerDown={crack}>KNACKEN</button><button className="pxbtn alt" {...hold(1)}>▶</button></div></>
  )
}
