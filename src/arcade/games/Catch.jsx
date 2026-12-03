import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { spriteCanvas } from '../sprites.jsx'

// Spielfeld in grober Auflösung (100x127), vom Browser scharfkantig vergrößert
const W = 100, H = 127
export default function Catch({ onDone }) {
  const cv = useRef(null), doneRef = useRef(onDone), [score, setScore] = useState(0), [sec, setSec] = useState(30)
  doneRef.current = onDone
  useEffect(() => {
    const g = cv.current.getContext('2d'); g.imageSmoothingEnabled = false
    const coin = spriteCanvas('coin'), bomb = spriteCanvas('bomb'), basket = spriteCanvas('basket')
    const s = { x: 50, items: [], parts: [], score: 0, shake: 0, secs: 30 }
    const stars = Array.from({ length: 22 }, () => [Math.floor(Math.random() * W), Math.floor(Math.random() * (H - 20)), Math.random() < 0.3])
    let raf, t0 = 0, last = 0
    const burst = (x, y, cols) => { for (let i = 0; i < 9; i++) s.parts.push({ x, y, vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 40 - 10, c: cols[i % cols.length], life: 0.5 }) }
    const loop = now => {
      if (!t0) { t0 = now; last = now }
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now
      if (t >= 30) { doneRef.current(Math.min(100, Math.round(s.score * 100 / 40))); return }
      if (Math.random() < dt * (1.7 + t / 18)) s.items.push({ x: 6 + Math.random() * 88, y: -8, v: 30 + Math.random() * 20 + t * 0.7, bomb: Math.random() < 0.16 })
      s.items.forEach(i => { i.y += i.v * dt })
      s.items = s.items.filter(i => {
        if (i.y > H - 22 && i.y < H - 10 && Math.abs(i.x - s.x) < 11) {
          if (i.bomb) { s.score = Math.max(0, s.score - 3); s.shake = 0.35; sfx.lose(); burst(i.x, H - 20, ['#ff3b5c', '#ffd93d', '#f4f4ff']) } else { s.score++; sfx.coin(); burst(i.x, H - 20, ['#ffd93d', '#fff4a8']) }
          setScore(s.score); return false
        }
        return i.y < H + 8
      })
      s.parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt }); s.parts = s.parts.filter(p => p.life > 0)
      s.shake = Math.max(0, s.shake - dt)
      const left = Math.max(0, Math.ceil(30 - t)); if (left !== s.secs) { s.secs = left; setSec(left) }
      g.save(); if (s.shake > 0) g.translate(Math.round((Math.random() - 0.5) * 3), Math.round((Math.random() - 0.5) * 3))
      g.fillStyle = '#0a0a1f'; g.fillRect(-4, -4, W + 8, H + 8)
      stars.forEach(([x, y, b]) => { g.fillStyle = b && Math.floor(t * 2 + x) % 2 ? '#26e8ff' : '#3a3a6a'; g.fillRect(x, y, 1, 1) })
      g.fillStyle = '#1c1240'; g.fillRect(0, H - 6, W, 6); g.fillStyle = '#ff3df2'; g.fillRect(0, H - 6, W, 1)
      s.items.forEach(i => g.drawImage(i.bomb ? bomb : coin, Math.round(i.x - 4), Math.round(i.y - 4)))
      g.drawImage(basket, Math.round(s.x - 8), H - 17)
      s.parts.forEach(p => { g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2) })
      g.restore(); raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const key = e => { const d = e.key === 'ArrowLeft' ? -8 : e.key === 'ArrowRight' ? 8 : 0; if (d) { s.x = Math.max(10, Math.min(90, s.x + d)); e.preventDefault() } }
    window.addEventListener('keydown', key)
    cv.current._s = s
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key) }
  }, [])
  const move = e => { const r = cv.current.getBoundingClientRect(); cv.current._s.x = Math.max(10, Math.min(90, (e.clientX - r.left) * W / r.width)) }
  return <><div className="px-hud"><span>ZEIT {sec}</span><span>MÜNZEN {score}</span></div>
    <canvas ref={cv} width={W} height={H} className="px-canvas" onPointerMove={move} onPointerDown={move} style={{ touchAction: 'none' }} /></>
}
