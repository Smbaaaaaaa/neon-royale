import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { Sprite } from '../sprites.jsx'

export default function Target({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [ts, setTs] = useState([]), [score, setScore] = useState(0), [left, setLeft] = useState(25), sc = useRef(0), id = useRef(0), fx = useRef([]) , [bursts, setBursts] = useState([])
  useEffect(() => {
    const t0 = performance.now(); let last = 0
    const iv = setInterval(() => {
      const now = performance.now(), t = (now - t0) / 1000
      if (t >= 25) { clearInterval(iv); doneRef.current(Math.min(100, Math.round(sc.current * 100 / 55))); return }
      setLeft(Math.max(0, Math.ceil(25 - t)))
      setTs(a => { let n = a.filter(x => x.until > now)
        if (now - last > Math.max(420, 800 - t * 16) && n.length < 4) { last = now; n = [...n, { id: ++id.current, x: 10 + Math.random() * 80, y: 10 + Math.random() * 80, until: now + 1500, born: now }] }
        return n })
      setBursts(b => b.filter(x => x.until > now))
    }, 80)
    return () => clearInterval(iv)
  }, [])
  const shoot = (e, tg) => {
    const r = e.currentTarget.getBoundingClientRect(), d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) / (r.width / 2)
    const pt = d < 0.35 ? 3 : d < 0.7 ? 2 : 1; sc.current += pt; setScore(sc.current); pt === 3 ? sfx.coin() : sfx.chip()
    setTs(a => a.filter(x => x.id !== tg.id)); setBursts(b => [...b, { id: tg.id, x: tg.x, y: tg.y, pt, until: performance.now() + 450 }])
  }
  return (
    <><div className="px-hud"><span>ZEIT {left}</span><span>PUNKTE {score}</span></div>
      <div className="px-field">{ts.map(tg => <button key={tg.id} className="px-tgt" style={{ left: tg.x + '%', top: tg.y + '%' }} onPointerDown={e => shoot(e, tg)} aria-label="Ziel"><Sprite name="i_target" u={2.2} /></button>)}
        {bursts.map(b => <span key={b.id} className={'px-pop p' + b.pt} style={{ left: b.x + '%', top: b.y + '%' }}>+{b.pt}</span>)}</div></>
  )
}
