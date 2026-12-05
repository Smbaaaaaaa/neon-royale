import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { spriteCanvas } from '../sprites.jsx'

const W = 100, H = 127
export default function Asteroid({ onDone }) {
  const cv = useRef(null), doneRef = useRef(onDone), [secs, setSecs] = useState(0)
  doneRef.current = onDone
  useEffect(() => {
    const g = cv.current.getContext('2d'); g.imageSmoothingEnabled = false
    const ship = spriteCanvas('ship'), rock = spriteCanvas('rock'), s = { x: 50, rocks: [], parts: [], over: false, sec: 0 }
    const stars = Array.from({ length: 30 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 20 }))
    let raf, t0 = 0, last = 0, endAt = 0
    const loop = now => {
      if (!t0) { t0 = now; last = now }
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now
      if (!s.over) {
        if (t > 2.4 && Math.random() < dt * (1.4 + t * 0.07)) s.rocks.push({ x: 6 + Math.random() * 88, y: -10, v: 34 + Math.random() * 24 + t * 1.1, r: 4 + Math.random() * 3 })
        s.rocks.forEach(r => { r.y += r.v * dt }); s.rocks = s.rocks.filter(r => r.y < H + 12)
        if (s.rocks.some(r => Math.hypot(r.x - s.x, r.y - (H - 14)) < r.r + 3)) {
          s.over = true; endAt = now; sfx.lose(); for (let i = 0; i < 22; i++) s.parts.push({ x: s.x, y: H - 14, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, c: ['#ffd93d', '#ff9f2e', '#ff3b5c'][i % 3], life: 0.7 })
        } else if (Math.floor(t) !== s.sec) { s.sec = Math.floor(t); setSecs(s.sec) }
        if (t >= 40) { s.over = true; endAt = now; sfx.win('big') }
      } else if (now - endAt > 900) { doneRef.current(Math.min(100, Math.round(Math.min(t, 40) * 100 / 40))); return }
      s.parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt }); s.parts = s.parts.filter(p => p.life > 0)
      g.fillStyle = '#070620'; g.fillRect(0, 0, W, H)
      stars.forEach(st => { st.y += st.v * dt; if (st.y > H) { st.y = 0; st.x = Math.random() * W } g.fillStyle = st.v > 20 ? '#f4f4ff' : '#4a4a8a'; g.fillRect(Math.round(st.x), Math.round(st.y), 1, 1) })
      s.rocks.forEach(r => { const d = Math.round(r.r * 2.2); g.drawImage(rock, Math.round(r.x - d / 2), Math.round(r.y - d / 2), d, d) })
      if (!s.over) g.drawImage(ship, Math.round(s.x - 4), H - 22)
      s.parts.forEach(p => { g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2) })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop); cv.current._s = s
    const key = e => { const d = e.key === 'ArrowLeft' ? -8 : e.key === 'ArrowRight' ? 8 : 0; if (d) { s.x = Math.max(6, Math.min(94, s.x + d)); e.preventDefault() } }
    window.addEventListener('keydown', key)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key) }
  }, [])
  const move = e => { const r = cv.current.getBoundingClientRect(); cv.current._s.x = Math.max(6, Math.min(94, (e.clientX - r.left) * W / r.width)) }
  return <><div className="px-hud"><span>ÜBERLEBT {secs} S</span><span>ZIEL 40 S</span></div>
    <canvas ref={cv} width={W} height={H} className="px-canvas" onPointerMove={move} onPointerDown={move} /></>
}
