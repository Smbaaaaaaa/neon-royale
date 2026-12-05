import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'

export default function Light({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [ui, setUi] = useState({ prog: 0, light: 'green', caught: false, left: 35 })
  const s = useRef({ prog: 0, light: 'green', next: 2.2, hold: false, redT: 0, freeze: 0, done: false })
  useEffect(() => {
    let raf, t0 = 0, last = 0
    const loop = n => { if (!t0) { t0 = n; last = n } const t = (n - t0) / 1000, dt = Math.min(0.05, (n - last) / 1000); last = n, S = s.current
      if (S.done) return
      if (t >= S.next) { // Ampel wechselt: grün -> gelb (Warnung) -> rot -> grün
        if (S.light === 'green') { S.light = 'warn'; S.next = t + 0.45 } else if (S.light === 'warn') { S.light = 'red'; S.redT = t; S.next = t + 0.9 + Math.random() * 1.3; sfx.chip() } else { S.light = 'green'; S.next = t + 1.2 + Math.random() * 2.2; sfx.coin() } }
      if (S.freeze > 0) S.freeze -= dt
      else if (S.hold) {
        if (S.light === 'red' && t - S.redT > 0.18) { S.prog = Math.max(0, S.prog - 25); S.freeze = 1; sfx.lose(); setUi(u => ({ ...u, caught: true })); setTimeout(() => setUi(u => ({ ...u, caught: false })), 900) }
        else if (S.light !== 'red') S.prog = Math.min(100, S.prog + 7 * dt)
      }
      const left = Math.max(0, Math.ceil(35 - t)); setUi(u => ({ ...u, prog: S.prog, light: S.light, left }))
      if (S.prog >= 100) { S.done = true; sfx.win('big'); setTimeout(() => doneRef.current(100), 700); return }
      if (t >= 35) { S.done = true; setTimeout(() => doneRef.current(Math.round(S.prog)), 300); return }
      raf = requestAnimationFrame(loop) }
    let S
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf)
  }, [])
  const set = v => { s.current.hold = v }
  useEffect(() => { const d = e => { if (e.code === 'Space') { e.preventDefault(); set(true) } }, u = e => { if (e.code === 'Space') set(false) }; window.addEventListener('keydown', d); window.addEventListener('keyup', u); return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u) } }, [])
  return (
    <><div className="px-hud"><span>ZEIT {ui.left}</span><span>WEG {Math.round(ui.prog)}%</span></div>
      <div className={'px-lamp ' + ui.light + (ui.caught ? ' caught' : '')}><i /><i /><i /></div>
      <div className="px-track"><b style={{ left: `calc(${Math.min(ui.prog, 100)}% - var(--p) * ${ui.prog / 100 * 5})` }} /><em>ZIEL</em></div>
      <button className="pxbtn big-hold" onPointerDown={() => set(true)} onPointerUp={() => set(false)} onPointerLeave={() => set(false)} onPointerCancel={() => set(false)}>{ui.caught ? 'ERWISCHT!' : 'GEDRÜCKT HALTEN = LAUFEN'}</button></>
  )
}
