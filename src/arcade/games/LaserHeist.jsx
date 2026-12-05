import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { spriteCanvas } from '../sprites.jsx'

const W = 100, H = 127, ROWS = [30, 50, 70, 90]
export default function LaserHeist({ onDone }) {
  const cv = useRef(null), doneRef = useRef(onDone), [loot, setLoot] = useState(0), [sec, setSec] = useState(30)
  doneRef.current = onDone
  useEffect(() => {
    const g = cv.current.getContext('2d'); g.imageSmoothingEnabled = false; const gem = spriteCanvas('diamond')
    const s = { x: 50, y: 118, tx: 50, ty: 118, loot: 0, speed: 1, flash: 0, ph: ROWS.map((_, i) => i * 1.7), secs: 30 }
    let raf, t0 = 0, last = 0
    const loop = now => {
      if (!t0) { t0 = now; last = now }
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now
      if (t >= 30) { doneRef.current(Math.min(100, s.loot * 25)); return }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), m = Math.min(d, 48 * dt); if (d > 0.5) { s.x += dx / d * m; s.y += dy / d * m }
      const gaps = ROWS.map((_, i) => 50 + 34 * Math.sin(t * s.speed * (0.9 + i * 0.25) + s.ph[i]))
      ROWS.forEach((ry, i) => { if (Math.abs(s.y - ry) < 3 && Math.abs(s.x - gaps[i]) > 11) { s.x = 50; s.y = 118; s.tx = 50; s.ty = 118; s.flash = 0.4; sfx.lose() } })
      if (s.y < 16) { s.loot++; s.speed *= 1.15; setLoot(s.loot); sfx.win('small'); s.x = 50; s.y = 118; s.tx = 50; s.ty = 118 }
      s.flash = Math.max(0, s.flash - dt); const left = Math.max(0, Math.ceil(30 - t)); if (left !== s.secs) { s.secs = left; setSec(left) }
      g.fillStyle = s.flash > 0 ? '#3a0a18' : '#0a0a1f'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b1655'; g.fillRect(0, 0, W, 22); g.fillRect(0, H - 14, W, 14)
      g.drawImage(gem, 46, 8)
      ROWS.forEach((ry, i) => { g.fillStyle = '#ff3b5c'; g.fillRect(0, ry - 1, Math.round(gaps[i] - 11), 2); g.fillRect(Math.round(gaps[i] + 11), ry - 1, W, 2); g.fillStyle = '#ffffff'; g.fillRect(Math.round(gaps[i] - 12), ry - 2, 2, 4); g.fillRect(Math.round(gaps[i] + 11), ry - 2, 2, 4) })
      g.fillStyle = '#ffd93d'; g.fillRect(Math.round(s.x) - 2, Math.round(s.y) - 2, 5, 5); g.fillStyle = '#05040f'; g.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 3, 3)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop); cv.current._s = s; return () => cancelAnimationFrame(raf)
  }, [])
  const aim = e => { const r = cv.current.getBoundingClientRect(), s = cv.current._s; s.tx = Math.max(3, Math.min(97, (e.clientX - r.left) * W / r.width)); s.ty = Math.max(6, Math.min(122, (e.clientY - r.top) * H / r.height)) }
  return <><div className="px-hud"><span>ZEIT {sec}</span><span>BEUTE {loot}</span></div>
    <canvas ref={cv} width={W} height={H} className="px-canvas" onPointerMove={aim} onPointerDown={aim} /></>
}
