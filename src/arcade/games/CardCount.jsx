import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio.js'
import { Sprite } from '../sprites.jsx'

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SUITS = ['s_heart', 's_spade', 's_club', 's_dia'], sleep = ms => new Promise(r => setTimeout(r, ms))
const val = r => (['2', '3', '4', '5', '6'].includes(r) ? 1 : ['7', '8', '9'].includes(r) ? 0 : -1)
export default function CardCount({ onDone }) {
  const doneRef = useRef(onDone); doneRef.current = onDone
  const [card, setCard] = useState(null), [round, setRound] = useState(1), [phase, setPhase] = useState('deal'), [opts, setOpts] = useState([]), [score, setScore] = useState(0), [fb, setFb] = useState(''), alive = useRef(true), ans = useRef(0), sc = useRef(0)
  const play = async r => {
    setPhase('deal'); setFb(''); await sleep(700); let count = 0
    for (let i = 0; i < 8 + r * 2; i++) { if (!alive.current) return; const rk = RANKS[Math.floor(Math.random() * 13)]; count += val(rk); setCard({ rk, su: SUITS[Math.floor(Math.random() * 4)], k: i }); sfx.card(); await sleep(Math.max(430, 900 - r * 110)) }
    setCard(null); ans.current = count; const o = new Set([count]); while (o.size < 4) o.add(count + [-3, -2, -1, 1, 2, 3][Math.floor(Math.random() * 6)]); setOpts([...o].sort((a, b) => a - b)); setPhase('ask')
  }
  useEffect(() => { play(1); return () => { alive.current = false } }, [])
  const pick = async v => {
    if (phase !== 'ask') return; setPhase('res'); const good = v === ans.current; if (good) { sc.current += 20; setScore(sc.current); sfx.win('small') } else sfx.lose()
    setFb(good ? 'RICHTIG!' : 'FALSCH, ES WAR ' + ans.current); await sleep(1400); if (!alive.current) return
    if (round >= 5) { doneRef.current(sc.current); return } setRound(r => r + 1); play(round + 1)
  }
  return (
    <><div className="px-hud"><span>RUNDE {round}/5</span><span>PUNKTE {score}</span></div>
      <div className="px-rule">2-6 = +1 · 7-9 = 0 · 10-AS = -1</div>
      <div className="px-deck">{card && <div key={card.k} className={'px-pcard' + (card.su === 's_heart' || card.su === 's_dia' ? ' red' : '')}><b>{card.rk}</b><Sprite name={card.su} u={1.8} /></div>}
        {phase === 'ask' && <div className="px-msg">WIE STEHT DER ZÄHLSTAND?</div>}{phase === 'res' && <div className="px-msg">{fb}</div>}{phase === 'deal' && !card && <div className="px-msg">KARTEN KOMMEN ...</div>}</div>
      {phase === 'ask' && <div className="px-ans">{opts.map(o => <button key={o} className="px-opt" onPointerDown={() => pick(o)}>{o > 0 ? '+' + o : o}</button>)}</div>}</>
  )
}
