import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import { useWin } from './WinBanner.jsx'
const fmt = n => Number(n).toLocaleString('de-DE')
const GN = { catch: 'Münzregen', memory: 'Royal Memory', timing: 'Timing-Meister' }
const EVTXT = { boost: e => `${e.game ? GN[e.game] : 'Mini-Spiele'} zahlen ${e.mult}-fach`, daily: e => `Täglicher Bonus ${e.mult}-fach`, quest: e => `Quest-Belohnungen ${e.mult}-fach`, box: e => (e.mult === 2 ? 'Mystery Boxen zum halben Preis' : `Mystery Boxen ${e.mult}-mal günstiger`) }
const EVLINK = { boost: '/mini', daily: '/', quest: '/quests', box: '/shop' }
const EVBTN = { boost: 'Zu den Mini-Spielen', daily: 'Zur Lobby', quest: 'Zu den Quests', box: 'Zum Shop' }
// Geschenke, Events und der Adventskalender erscheinen oben auf der Startseite
export default function EventBanners() {
  const { events, call, refresh, refreshEvents } = useWallet(), showWin = useWin()
  const left = e => Math.max(0, Math.round((new Date(e.ends_at) - Date.now()) / 60000))
  const claim = async e => {
    const r = await call('gift_claim', { p_id: e.id }); if (r?.error) return alert(r.error)
    sfx.win('big'); showWin(Number(r.coins) || 0, 'big', 'GESCHENK'); refreshEvents(); refresh()
  }
  return (
    <div className="banners">
      {(events || []).map(e => e.kind === 'gift'
        ? <div key={e.id} className="banner gift"><div><b>Geschenk: {e.title}</b><span>{e.body} {e.coins > 0 && `${fmt(e.coins)} RC`}{e.potion && ` + ${POTIONS[e.potion]?.name}`} · noch {left(e)} Min</span></div>
            <button className="btn sm" disabled={e.claimed} onClick={() => claim(e)}>{e.claimed ? 'Abgeholt ✓' : 'Abholen'}</button></div>
        : <div key={e.id} className="banner boost"><div><b>Event: {e.title}</b><span>{e.body} {EVTXT[e.kind]?.(e)}, noch {left(e)} Min</span></div>{EVTXT[e.kind] && <Link className="btn sm" to={EVLINK[e.kind]}>{EVBTN[e.kind]}</Link>}</div>)}
    </div>
  )
}
