import { BETS } from '../games/registry.js'
import { sfx } from '../audio.js'
const CAP = 1000000000000000
const short = b => (b >= 1e6 ? b / 1e6 + ' Mio' : b >= 1e5 ? b / 1e3 + ' Tsd' : b.toLocaleString('de-DE'))
// Einsatzauswahl mit festen Stufen und All-in (alle RC setzen)
export default function BetBar({ bet, setBet, disabled, coins, label = 'Einsatz', allin = true }) {
  const all = Math.min(coins, CAP)
  return (
    <div className="bets" role="group" aria-label={label}>
      {BETS.map(b => <button key={b} className={'bet' + (b === bet ? ' on' : '')} disabled={disabled || b > coins} onClick={() => { setBet(b); sfx.chip() }}>{short(b)}</button>)}
      {allin && <button className={'bet allin' + (bet === all && all >= 2 && !BETS.includes(bet) ? ' on' : '')} disabled={disabled || coins < 2} onClick={() => { setBet(all); sfx.chip() }} title="Alle RC setzen">All-in</button>}
    </div>
  )
}
