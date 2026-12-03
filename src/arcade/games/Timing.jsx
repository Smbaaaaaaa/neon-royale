import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'

export default function Timing({ onDone }) {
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
  useEffect(() => { const k = e => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); stop() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })
  return (
    <><div className="px-hud"><span>RUNDE {Math.min(round + 1, 5)}/5</span><span>PUNKTE {pts.reduce((a, b) => a + b, 0)}</span></div>
      <div className="px-tbar" aria-hidden="true"><i className="z1" style={{ width: half * 2.2 * 2 + '%' }} /><i className="z2" style={{ width: half * 2 + '%' }} /><i className="z3" style={{ width: half * 0.8 + '%' }} /><b style={{ left: Math.round(pos / 2) * 2 + '%' }} /></div>
      <div className="px-dots">{[0, 1, 2, 3, 4].map(i => <span key={i} className={'p' + (pts[i] ?? 'x')}>{pts[i] ?? '·'}</span>)}</div>
      <button className="pxbtn" onClick={stop} disabled={round >= 5}>STOPP</button></>
  )
}
