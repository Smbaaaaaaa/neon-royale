import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import { useWin } from './WinBanner.jsx'
const fmt = n => Number(n).toLocaleString('de-DE')
// Geschenke, Events und der Adventskalender erscheinen oben auf der Startseite
export default function EventBanners() {
  const { events, call, refresh, refreshEvents } = useWallet(), showWin = useWin(), [adv, setAdv] = useState(null)
  useEffect(() => { call('advent_state').then(r => { if (!r?.error) setAdv(r) }) }, [call])
  const left = e => Math.max(0, Math.round((new Date(e.ends_at) - Date.now()) / 60000))
  const advOpen = adv && adv.month === 12 ? Array.from({ length: Math.min(adv.day, 24) }, (_, i) => i + 1).filter(d => !adv.opened.includes(d)).length : 0
  const claim = async e => {
    const r = await call('gift_claim', { p_id: e.id }); if (r?.error) return alert(r.error)
    sfx.win('big'); showWin(Number(r.coins) || 0, 'big', 'GESCHENK'); refreshEvents(); refresh()
  }
  return (
    <div className="banners">
      {(events || []).map(e => e.kind === 'gift'
        ? <div key={e.id} className="banner gift"><div><b>Geschenk: {e.title}</b><span>{e.body} {e.coins > 0 && `${fmt(e.coins)} RC`}{e.potion && ` + ${POTIONS[e.potion]?.name}`} · noch {left(e)} Min</span></div>
            <button className="btn sm" disabled={e.claimed} onClick={() => claim(e)}>{e.claimed ? 'Abgeholt ✓' : 'Abholen'}</button></div>
        : <div key={e.id} className="banner boost"><div><b>Event: {e.title}</b><span>{e.body} Mini-Spiele zahlen {e.mult}-fach, noch {left(e)} Min</span></div><Link className="btn sm" to="/mini">Zu den Mini-Spielen</Link></div>)}
      {advOpen > 0 && <div className="banner advent-b"><div><b>Adventskalender</b><span>{advOpen === 1 ? 'Ein Türchen wartet' : `${advOpen} Türchen warten`} auf dich.</span></div><Link className="btn sm" to="/advent">Öffnen</Link></div>}
    </div>
  )
}
