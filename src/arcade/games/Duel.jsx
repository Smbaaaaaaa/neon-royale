import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'

const OPP = [430, 380, 340, 300, 265], sleep = ms => new Promise(r => setTimeout(r, ms))
export default function Duel({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [round, setRound] = useState(1), [phase, setPhase] = useState('wait'), [wins, setWins] = useState(0), [info, setInfo] = useState(''), st = useRef({ phase: 'wait', t: 0, wins: 0, round: 1, opp: 0, alive: true })
  const finish = async (win, text) => {
    const S = st.current; if (S.phase === 'done') return; S.phase = 'done'; setPhase('done'); setInfo(text); win ? (S.wins++, setWins(S.wins), sfx.win('small')) : sfx.lose()
    await sleep(1500); if (!S.alive) return
    if (S.round >= 5) { doneRef.current(S.wins * 20); return }
    S.round++; setRound(S.round); start()
  }
  const start = async () => {
    const S = st.current; S.phase = 'wait'; setPhase('wait'); setInfo(''); S.opp = OPP[S.round - 1] + Math.round((Math.random() - 0.5) * 50)
    await sleep(1500 + Math.random() * 2600); if (!S.alive || S.phase !== 'wait') return
    S.phase = 'draw'; setPhase('draw'); S.t = performance.now(); sfx.coin()
    await sleep(1300); if (S.alive && S.phase === 'draw') finish(false, 'ZU LANGSAM, DER GEGNER SCHIESST ZUERST')
  }
  useEffect(() => { start(); return () => { st.current.alive = false } }, [])
  const shoot = () => {
    const S = st.current
    if (S.phase === 'wait') finish(false, 'ZU FRÜH GEZOGEN!')
    else if (S.phase === 'draw') { const rt = Math.round(performance.now() - S.t); finish(rt < S.opp, `DU ${rt} MS · GEGNER ${S.opp} MS`) }
  }
  useEffect(() => { const k = e => { if (e.code === 'Space') { e.preventDefault(); shoot() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  return (
    <><div className="px-hud"><span>RUNDE {round}/5</span><span>SIEGE {wins}</span></div>
      <button className={'px-duel ' + phase} onPointerDown={shoot}><span>{phase === 'wait' ? 'BEREIT ...' : phase === 'draw' ? 'FEUER!' : info.includes('GEGNER ') && info.startsWith('DU') ? '' : ''}</span><small>{phase === 'done' ? info : phase === 'wait' ? 'NICHT ZU FRÜH ABDRÜCKEN' : 'JETZT!'}</small></button></>
  )
}
