import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'

const W = 100, H = 127, LANES = ['#ff3b5c', '#ffd93d', '#3ddc6a', '#26e8ff'], HIT = 108, TRAVEL = 1.5
export default function Rhythm({ onDone }) {
  const cv = useRef(null), doneRef = useRef(onDone), [pts, setPts] = useState(0), [txt, setTxt] = useState('')
  doneRef.current = onDone
  useEffect(() => {
    const g = cv.current.getContext('2d'); g.imageSmoothingEnabled = false
    const notes = []; let lane = 0; for (let t = 1.8; t < 31; t += 0.5) { if (Math.random() < 0.82) { lane = (lane + 1 + Math.floor(Math.random() * 3)) % 4; notes.push({ t, lane, state: 0 }) } }
    const s = { notes, sum: 0, flash: [0, 0, 0, 0], t: 0 }; let raf, t0 = 0
    const judge = l => {
      const n = s.notes.filter(x => x.lane === l && x.state === 0 && Math.abs(x.t - s.t) < 0.3).sort((a, b) => Math.abs(a.t - s.t) - Math.abs(b.t - s.t))[0]
      s.flash[l] = 0.15; if (!n) { sfx.lose(); return }
      const d = Math.abs(n.t - s.t); n.state = d < 0.12 ? 2 : 1; s.sum += n.state === 2 ? 1 : 0.6; sfx.chip(); setTxt(n.state === 2 ? 'PERFEKT' : 'GUT'); setPts(Math.round(s.sum * 100 / notes.length)); setTimeout(() => setTxt(''), 350)
    }
    s.judge = judge
    const loop = now => {
      if (!t0) t0 = now; const t = (now - t0) / 1000; s.t = t
      if (t >= 32) { doneRef.current(Math.min(100, Math.round(s.sum * 100 / notes.length))); return }
      notes.forEach(n => { if (n.state === 0 && t - n.t > 0.3) n.state = -1 })
      g.fillStyle = '#0a0a1f'; g.fillRect(0, 0, W, H)
      LANES.forEach((c, l) => { const x = 6 + l * 22; g.fillStyle = s.flash[l] > 0 ? c : '#15123f'; g.fillRect(x, 0, 20, H); g.fillStyle = '#0a0a1f'; g.fillRect(x + 19, 0, 1, H); s.flash[l] = Math.max(0, s.flash[l] - 0.016) })
      g.fillStyle = '#ffffff'; g.fillRect(6, HIT + 3, 88, 1)
      notes.forEach(n => { if (n.state > 0) return; const y = HIT - (n.t - t) / TRAVEL * HIT; if (y < -8 || y > H) return; g.fillStyle = n.state < 0 ? '#444466' : LANES[n.lane]; g.fillRect(8 + n.lane * 22, Math.round(y) - 3, 16, 6); g.fillStyle = '#ffffff55'; g.fillRect(8 + n.lane * 22, Math.round(y) - 3, 16, 1) })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop); cv.current._s = s
    const map = { a: 0, s: 1, d: 2, f: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 }
    const key = e => { if (e.key in map) { e.preventDefault(); judge(map[e.key]) } }
    window.addEventListener('keydown', key)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key) }
  }, [])
  const tap = e => { const r = cv.current.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width; cv.current._s.judge(Math.max(0, Math.min(3, Math.floor((x - 6) / 22)))) }
  return <><div className="px-hud"><span>{txt || 'TIPPE DIE SPUR'}</span><span>PUNKTE {pts}</span></div>
    <canvas ref={cv} width={W} height={H} className="px-canvas" onPointerDown={tap} /></>
}
