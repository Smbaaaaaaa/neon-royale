import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { Sprite } from '../sprites.jsx'

const sleep = ms => new Promise(r => setTimeout(r, ms)), ROUNDS = 6
export default function Shell({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [slots, setSlots] = useState([0, 1, 2]), [ball, setBall] = useState(1), [phase, setPhase] = useState('show'), [round, setRound] = useState(1), [won, setWon] = useState(0), [dur, setDur] = useState(0.4), [up, setUp] = useState(true), alive = useRef(true), cur = useRef({ slots: [0, 1, 2], ball: 1, won: 0 })
  const play = async r => {
    const c = cur.current; c.ball = Math.floor(Math.random() * 3); setBall(c.ball); setPhase('show'); setUp(true); await sleep(1100); if (!alive.current) return; setUp(false); await sleep(400)
    setPhase('shuffle'); const d = Math.max(170, 520 - r * 60); setDur(d / 1000)
    for (let i = 0; i < 4 + r * 2; i++) { const a = Math.floor(Math.random() * 3); let b = Math.floor(Math.random() * 3); while (b === a) b = Math.floor(Math.random() * 3); const s = [...c.slots]; [s[a], s[b]] = [s[b], s[a]]; c.slots = s; setSlots(s); sfx.card(); await sleep(d + 50); if (!alive.current) return }
    setPhase('pick')
  }
  useEffect(() => { play(1); return () => { alive.current = false } }, [])
  const pick = async i => {
    if (phase !== 'pick') return; setPhase('reveal'); setUp(true); const good = i === cur.current.ball; good ? sfx.coin() : sfx.lose()
    if (good) { cur.current.won++; setWon(cur.current.won) } await sleep(1000); if (!alive.current) return
    if (!good || round >= ROUNDS) { doneRef.current(Math.round(cur.current.won * 100 / ROUNDS)); return }
    setRound(r => r + 1); play(round + 1)
  }
  return (
    <><div className="px-hud"><span>RUNDE {round}/{ROUNDS}</span><span>RICHTIG {won}</span></div>
      <div className="px-msg">{phase === 'show' ? 'MERK DIR DIE KUGEL' : phase === 'shuffle' ? 'AUFGEPASST ...' : phase === 'pick' ? 'WO IST SIE?' : ''}</div>
      <div className="px-table">{[0, 1, 2].map(id => <div key={id} className="px-cupw" style={{ left: slots[id] * 33.3 + '%', transitionDuration: dur + 's' }}>
        {(up && ball === id) && <span className="px-ball"><Sprite name="coin" u={1.3} /></span>}
        <button className={'px-cup' + (up ? ' up' : '')} onPointerDown={() => pick(id)} aria-label={'Becher ' + (id + 1)} /></div>)}</div></>
  )
}
