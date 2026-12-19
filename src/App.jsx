import { Routes, Route, Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { applyTheme } from './theme.js'
import { useWallet } from './context/Wallet.jsx'
import { games } from './games/registry.js'
import Nav from './components/Nav.jsx'
import Messages from './chat/Messages.jsx'
import DmWatcher from './chat/DmWatcher.jsx'
import Coin from './components/Coin.jsx'
import Avatar from './components/Avatar.jsx'
import Logo from './components/Logo.jsx'
import NameFx from './components/NameFx.jsx'
import Slots from './components/Slots.jsx'
import Roulette from './components/Roulette.jsx'
import { Shop, Inventory } from './components/Pages.jsx'
import Profile from './components/ProfilePage.jsx'
import Entrance from './components/Entrance.jsx'
import Blackjack from './components/Blackjack.jsx'
import VideoPoker from './components/VideoPoker.jsx'
import Multiplayer from './components/Multiplayer.jsx'
import Leaderboard from './components/Leaderboard.jsx'
import Scratch from './components/Scratch.jsx'
import Plinko from './components/Plinko.jsx'
import Wheel from './components/Wheel.jsx'
import CoinFlip from './components/CoinFlip.jsx'
import DiceGame from './components/DiceGame.jsx'
import Quests from './components/Quests.jsx'
import Arcade from './arcade/Arcade.jsx'
import Advent from './components/Advent.jsx'
import AdminPanel from './components/AdminPanel.jsx'
import EventBanners from './components/EventBanners.jsx'
import { supabase } from './supabase.js'
import DbSimulator from './simulator/DbSimulator.jsx'

function Welcome() {
  const { createGuest, error } = useWallet(); const [n, setN] = useState(''), [busy, setBusy] = useState(false)
  return (
    <main className="welcome">
      <Coin size={120} spin /><h1 className="welcome-logo"><Logo /></h1>
      <p>Wähle einen Spielernamen und starte mit 50 Royal Coins. Im Item-Shop wartet ein Starter-Bonus von 10.000 RC. Royal Coins sind reine Spielwährung ohne Echtgeldwert.</p>
      <form onSubmit={e => { e.preventDefault(); if (n.trim().length >= 2) { setBusy(true); createGuest(n).finally(() => setBusy(false)) } }}>
        <input value={n} onChange={e => setN(e.target.value)} maxLength={16} placeholder="Spielername" aria-label="Spielername" />
        <button className="btn" disabled={busy || n.trim().length < 2}>{busy ? 'Verbinde …' : 'Als Gast starten'}</button>{error && <p className="muted" style={{ flexBasis: '100%' }}>{error}</p>}
      </form>
    </main>
  )
}
const GameGrid = () => <section className="grid">{games.map(g => (
  <Link key={g.id} to={g.path} className={'tile link' + (g.featured ? ' big' : '')}><h2>{g.name}</h2><p>{g.blurb}</p><span className="tag">Jetzt spielen</span></Link>))}</section>

function Lobby() {
  const { p, claimDaily, dailyReady, DAILY, claimRescue, rescueReady, RESCUE, call } = useWallet(), [advOpen, setAdvOpen] = useState(false), [adv, setAdv] = useState(null)
  useEffect(() => { call('advent_state').then(r => { if (!r?.error) setAdv(r) }) }, [call])
  const waiting = adv && adv.month === 12 ? Array.from({ length: Math.min(adv.day, 24) }, (_, i) => i + 1).filter(d => !adv.opened.includes(d)).length : 0
  return (
    <main>
      <section className="hero">
        <div><div className="row"><Avatar size={64} /><h1>Willkommen, <NameFx name={p.name} fx={p.eq.namefx} /></h1></div>
          <p>Wähle bei jedem Spiel deinen Einsatz von 2 RC bis All-in. Dein Gewinn wächst mit. Den Starter-Bonus findest du im Item-Shop.</p>
          <div className="row">
            <Link to="/spiele/slots" className="btn" style={{ textDecoration: 'none' }}>Slot Machine spielen</Link>
            <button className="btn ghost" onClick={claimDaily} disabled={!dailyReady}>{dailyReady ? `Tagesbonus: ${DAILY} RC holen` : 'Tagesbonus abgeholt'}</button>
            {rescueReady && <button className="btn ghost" onClick={claimRescue}>Nachschub: {RESCUE} RC</button>}
          </div></div>
        <Coin size={180} spin />
      </section>
      <EventBanners />
      <button className="advent-card" onClick={() => setAdvOpen(true)}><span className="adv-ico" aria-hidden="true">🎄</span><span className="adv-txt"><b>Adventskalender</b><small>{!adv ? 'Lade …' : adv.month !== 12 ? 'Öffnet am 1. Dezember' : waiting > 0 ? (waiting === 1 ? 'Ein Türchen wartet auf dich' : `${waiting} Türchen warten auf dich`) : 'Alle Türchen bis heute geöffnet'}</small></span>{waiting > 0 && <span className="adv-badge">{waiting}</span>}<span className="adv-go">Öffnen</span></button>
      {advOpen && <Advent modal onClose={() => setAdvOpen(false)} onChange={setAdv} />}
      <GameGrid />
    </main>
  )
}
const Maint = ({ title }) => <main><h1>{title}</h1><p className="muted">Wird gerade auf den Server umgestellt, damit niemand schummeln kann. Kommt im nächsten Schritt zurück.</p></main>
const Soon = ({ title, phase }) => <main><h1>{title}</h1><p className="muted">Dieser Bereich wird in Phase {phase} umgesetzt.</p></main>

function Banned() {
  const { p } = useWallet()
  return <main className="welcome"><h1>Konto gesperrt</h1><p>{p.banReason || 'Dein Konto wurde gesperrt.'}</p><button className="btn" onClick={async () => { await supabase.auth.signOut(); localStorage.clear(); window.location.href = '/' }}>Abmelden</button></main>
}
export default function App() {
  const { p, ready } = useWallet()
  const location = useLocation()
  useEffect(() => { if (p) applyTheme(p.eq) }, [p?.eq?.bg, p?.eq?.accent, p?.eq?.felt, p?.eq?.chip, p?.eq?.dice, p?.eq?.anim])
  // Der Zug-Simulator ist die Startseite und braucht keinen Login. Das Royale-Casino bleibt unter /royale.
  if (location.pathname === '/' || location.pathname === '/simulator' || location.pathname.startsWith('/simulator/')) return <DbSimulator />
  if (!ready) return <main className="welcome"><Coin size={90} spin /></main>
  if (!p) return <Welcome />
  if (p.banned) return <Banned />
  return (<>
    <Nav />
    <DmWatcher />
    <Routes>
      <Route path="/royale" element={<Lobby />} />
      <Route path="/spiele" element={<main><h1>Spiele</h1><GameGrid /></main>} />
      <Route path="/spiele/slots" element={<Entrance key="slots"><Slots /></Entrance>} />
      <Route path="/spiele/roulette" element={<Entrance key="roulette"><Roulette /></Entrance>} />
      <Route path="/spiele/blackjack" element={<Entrance key="blackjack"><Blackjack /></Entrance>} />
      <Route path="/spiele/poker" element={<Entrance key="poker"><VideoPoker /></Entrance>} />
      <Route path="/spiele/rubbellose" element={<Entrance key="scratch"><Scratch /></Entrance>} />
      <Route path="/spiele/plinko" element={<Entrance key="plinko"><Plinko /></Entrance>} />
      <Route path="/spiele/gluecksrad" element={<Entrance key="wheel"><Wheel /></Entrance>} />
      <Route path="/spiele/muenzwurf" element={<Entrance key="coin"><CoinFlip /></Entrance>} />
      <Route path="/spiele/wuerfeltisch" element={<Entrance key="dice"><DiceGame /></Entrance>} />
      <Route path="/quests" element={<Quests />} />
      <Route path="/mini" element={<Arcade />} />
      <Route path="/advent" element={<Advent />} />
      <Route path="/admin" element={<AdminPanel />} />
      <Route path="/shop" element={<Shop />} />
      <Route path="/inventar" element={<Inventory />} />
      <Route path="/multiplayer" element={<Multiplayer />} />
      <Route path="/rangliste" element={<Leaderboard />} />
      <Route path="/nachrichten" element={<Messages />} />
      <Route path="/nachrichten/:id" element={<Messages />} />
      <Route path="/profil" element={<Profile />} />
      <Route path="/profil/:id" element={<Profile />} />
    </Routes>
  </>)
}
