import { useEffect } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
// Trank für die nächste Runde auswählen (nur im Einzelspiel, nie im Mehrspieler)
export default function PotionPicker({ potion, setPotion, target }) {
  const { p } = useWallet(), have = Object.entries(p.potions || {}).filter(([, q]) => q > 0)
  useEffect(() => { if (potion && !(p.potions?.[potion] > 0)) setPotion('') }, [p.potions, potion])
  if (!have.length) return null
  return (
    <div className="potion">
      <label>Trank: <select value={potion} onChange={e => setPotion(e.target.value)}><option value="">keiner</option>
        {have.map(([k, q]) => <option key={k} value={k}>{POTIONS[k]?.name || k} ({q})</option>)}</select></label>
      {potion && <small className="muted">{POTIONS[potion]?.hint}{target != null ? ` Wirkt auf: ${target}.` : ''}</small>}
    </div>
  )
}
