import { useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { Sprite } from '../sprites.jsx'

export default function Memory({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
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
    <><div className="px-hud"><span>ZÜGE {moves}</span><span>PAARE {done.length / 2}/6</span></div>
      <div className="px-mem">{cards.map((c, i) => { const up = open.includes(i) || done.includes(i)
        return <button key={i} className={'px-card' + (up ? ' up' : '') + (done.includes(i) ? ' ok' : '')} onClick={() => flip(i)} aria-label={up ? c : 'Karte'}>{up ? <Sprite name={c} scale={6} /> : <span className="px-back" />}</button> })}</div></>
  )
}
