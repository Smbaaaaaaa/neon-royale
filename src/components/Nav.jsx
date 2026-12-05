import { NavLink } from 'react-router-dom'
import { useWallet } from '../context/Wallet.jsx'
import Coin from './Coin.jsx'
import Logo from './Logo.jsx'
import SoundControl from './SoundControl.jsx'
import { useDm } from '../chat/dm.js'
export const routes = [
  ['/', 'Lobby'], ['/spiele', 'Spiele'], ['/quests', 'Quests'], ['/mini', 'Arcade'], ['/shop', 'Item-Shop'], ['/inventar', 'Inventar'],
  ['/multiplayer', 'Multiplayer'], ['/nachrichten', 'Nachrichten'], ['/rangliste', 'Rangliste'], ['/profil', 'Profil'],
]
export default function Nav() {
  const { p, social, quests } = useWallet(), dm = useDm()
  const badge = to => { const n = to === '/profil' ? social?.incoming?.length : to === '/multiplayer' ? social?.invites?.length : to === '/nachrichten' ? dm.unread : to === '/quests' ? (quests || []).filter(q => Number(q.value) >= Number(q.target) && !q.claimed).length : 0; return n ? <span className="nbadge">{n}</span> : null }
  return (
    <header className="nav">
      <NavLink to="/" className="logo"><Logo /></NavLink>
      <nav aria-label="Hauptnavigation">
        {(p?.isAdmin ? [...routes, ['/admin', 'Admin']] : routes).map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}{badge(to)}</NavLink>)}
      </nav>
      <SoundControl />
      {p && <div className="wallet" title="Royal Coins, reine Spielwährung ohne Echtgeldwert">
        <Coin size={26} /><b>{p.coins}</b><small>RC</small></div>}
    </header>
  )
}
