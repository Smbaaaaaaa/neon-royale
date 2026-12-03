import { useEffect, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
const GN = { catch: 'Münzregen', memory: 'Royal Memory', timing: 'Timing-Meister' }
// Vorlagen für Events (kind: boost = Mini-Spiele, daily = Tagesbonus, quest = Quests, box = Boxen billiger) und Geschenke
const PRESETS = [
  { group: 'Mini-Spiele', items: [
    { name: 'Mini-Spiel-Stunde ×2', kind: 'boost', mult: 2, min: 60, body: 'Alle Mini-Spiele zahlen doppelt.' },
    { name: 'Mini-Spiel-Rausch ×3 (30 Min)', kind: 'boost', mult: 3, min: 30, body: 'Alle Mini-Spiele zahlen dreifach.' },
    { name: 'Mini-Spiel-Blitz ×5 (15 Min)', kind: 'boost', mult: 5, min: 15, body: 'Kurz und mit fünffacher Belohnung.' },
    { name: 'Mini-Spiel-Wochenende ×2 (48 Std)', kind: 'boost', mult: 2, min: 2880, body: 'Zwei Tage lang doppelte Belohnung.' },
    { name: 'Münzregen-Event ×3', kind: 'boost', mult: 3, min: 60, game: 'catch', body: 'Fang Münzen, die Belohnung ist dreifach.' },
    { name: 'Memory-Event ×3', kind: 'boost', mult: 3, min: 60, game: 'memory', body: 'Finde die Paare, die Belohnung ist dreifach.' },
    { name: 'Timing-Event ×3', kind: 'boost', mult: 3, min: 60, game: 'timing', body: 'Triff die Mitte, die Belohnung ist dreifach.' } ] },
  { group: 'Boni und Quests', items: [
    { name: 'Doppelter Tagesbonus (24 Std)', kind: 'daily', mult: 2, min: 1440, body: 'Der tägliche Bonus ist doppelt so hoch.' },
    { name: 'Dreifacher Tagesbonus (24 Std)', kind: 'daily', mult: 3, min: 1440, body: 'Der tägliche Bonus ist dreimal so hoch.' },
    { name: 'Doppelte Quest-Belohnung (24 Std)', kind: 'quest', mult: 2, min: 1440, body: 'Quests zahlen doppelt.' },
    { name: 'Dreifache Quest-Belohnung (6 Std)', kind: 'quest', mult: 3, min: 360, body: 'Quests zahlen dreifach.' } ] },
  { group: 'Mystery Boxen', items: [
    { name: 'Boxen zum halben Preis (3 Std)', kind: 'box', mult: 2, min: 180, body: 'Mystery Box und Toxic Box kosten die Hälfte.' },
    { name: 'Box-Rausch, ein Viertel des Preises (30 Min)', kind: 'box', mult: 4, min: 30, body: 'Alle Boxen kosten nur ein Viertel.' } ] },
  { group: 'Geschenke für alle', items: [
    { name: 'Kleines Geschenk: 100.000 RC', gift: true, coins: 100000, hours: 24, body: 'Ein kleines Dankeschön.' },
    { name: 'Geschenk: 1.000.000 RC', gift: true, coins: 1000000, hours: 24, body: 'Hol dir deine Million.' },
    { name: 'Großes Geschenk: 10.000.000 RC', gift: true, coins: 10000000, hours: 24, body: 'Ein großes Geschenk für alle.' },
    { name: 'Glückstrank +5 %', gift: true, potion: 'luck5', hours: 24, body: 'Ein Trank für alle.' },
    { name: 'Glückstrank +10 % und 500.000 RC', gift: true, coins: 500000, potion: 'luck10', hours: 24, body: 'Trank und Coins für alle.' },
    { name: 'Mega-Paket: 25.000.000 RC und +15 %', gift: true, coins: 25000000, potion: 'luck15', hours: 12, body: 'Das große Paket, nur 12 Stunden.' } ] }
]
const fmt = n => Number(n).toLocaleString('de-DE')
export default function AdminPanel() {
  const { p, call, events, refreshEvents } = useWallet()
  const [q, setQ] = useState(''), [rows, setRows] = useState([]), [msg, setMsg] = useState(''), [gift, setGift] = useState(null)
  const [g, setG] = useState({ title: '', body: '', coins: '', potion: '', hours: 24 }), [ev, setEv] = useState({ title: '', body: '', mult: 2, minutes: 60 })
  const load = async () => { const r = await call('admin_players', { p_q: q || null }); if (!r?.error) setRows(r) }
  useEffect(() => { if (p.isAdmin) load() }, [])
  if (!p.isAdmin) return <main><h1>Admin</h1><p className="muted">Kein Zugriff.</p></main>
  const run = async (fn, args, ok) => { setMsg(''); const r = await call(fn, args); if (r?.error) setMsg(r.error); else { setMsg(ok || 'Erledigt'); load(); refreshEvents() } return r }
  const potionOpts = <><option value="">kein Trank</option>{Object.entries(POTIONS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</>
  return (
    <main className="admin"><h1>Admin</h1>{msg && <p className="tag">{msg}</p>}
      <section className="tile"><h2>Event-Vorlagen</h2><p className="muted">Klapp eine Gruppe auf und tipp auf „Starten“. Das Event steht sofort auf der Startseite.</p>
        {PRESETS.map(gr => <details key={gr.group} className="acc"><summary><b>{gr.group}</b> <span className="muted">{gr.items.length} Vorlagen</span></summary>
          {gr.items.map(it => <div key={it.name} className="fr-row"><span>{it.name}</span>
            <button className="btn sm" onClick={() => it.gift
              ? run('admin_gift_all', { p_title: it.name, p_body: it.body, p_coins: it.coins || 0, p_potion: it.potion || '', p_hours: it.hours }, 'Geschenk ist online')
              : run('admin_event2', { p_kind: it.kind, p_title: it.name, p_body: it.body, p_mult: it.mult, p_minutes: it.min, p_game: it.game || null }, 'Event läuft')}>Starten</button></div>)}</details>)}</section>
      <section className="tile"><h2>Geschenk an alle</h2><p className="muted">Erscheint auf der Startseite, jeder kann es einmal abholen.</p>
        <div className="row"><input placeholder="Titel" value={g.title} onChange={e => setG({ ...g, title: e.target.value })} /><input placeholder="Text" value={g.body} onChange={e => setG({ ...g, body: e.target.value })} />
          <input type="number" placeholder="Coins" value={g.coins} onChange={e => setG({ ...g, coins: e.target.value })} style={{ width: '9rem' }} />
          <select value={g.potion} onChange={e => setG({ ...g, potion: e.target.value })}>{potionOpts}</select>
          <input type="number" min="1" value={g.hours} onChange={e => setG({ ...g, hours: e.target.value })} style={{ width: '5rem' }} aria-label="Stunden" /><span className="muted">Stunden gültig</span>
          <button className="btn" onClick={() => run('admin_gift_all', { p_title: g.title, p_body: g.body, p_coins: Number(g.coins) || 0, p_potion: g.potion, p_hours: Number(g.hours) || 24 }, 'Geschenk ist online')}>Verschicken</button></div></section>
      <section className="tile"><h2>Eigenes Mini-Spiel-Event</h2><p className="muted">Mini-Spiel-Event: Belohnungen werden vervielfacht und das Event steht auf der Startseite.</p>
        <div className="row"><input placeholder="Titel" value={ev.title} onChange={e => setEv({ ...ev, title: e.target.value })} /><input placeholder="Text" value={ev.body} onChange={e => setEv({ ...ev, body: e.target.value })} />
          <label className="muted">Faktor <input type="number" min="1" max="10" value={ev.mult} onChange={e => setEv({ ...ev, mult: e.target.value })} style={{ width: '4rem' }} /></label>
          <label className="muted">Minuten <input type="number" min="1" value={ev.minutes} onChange={e => setEv({ ...ev, minutes: e.target.value })} style={{ width: '5rem' }} /></label>
          <button className="btn" onClick={() => run('admin_event2', { p_kind: 'boost', p_title: ev.title, p_body: ev.body, p_mult: Number(ev.mult) || 2, p_minutes: Number(ev.minutes) || 60, p_game: null }, 'Event läuft')}>Starten</button></div></section>
      <section className="tile"><h2>Aktive Events und Geschenke</h2>{!(events || []).length && <p className="muted">Gerade ist nichts aktiv.</p>}
        {(events || []).map(e => <div key={e.id} className="fr-row"><span><b>{e.title}</b> ({e.kind === 'gift' ? 'Geschenk' : 'Event ×' + e.mult + (e.game ? ', ' + GN[e.game] : '')}), endet {new Date(e.ends_at).toLocaleString('de-DE')}</span>
          <button className="btn sm ghost" onClick={() => run('admin_end_event', { p_id: e.id }, 'Beendet')}>Beenden</button></div>)}</section>
      <section className="tile"><h2>Spieler</h2>
        <div className="row"><input placeholder="Name suchen" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} /><button className="btn sm" onClick={load}>Suchen</button></div>
        {rows.map(r => <div key={r.id} className="fr-block"><div className="fr-row"><span><b>{r.name}</b>{r.is_admin ? ' (Admin)' : ''}{r.banned ? ' · gesperrt' : ''}{r.hidden_lb ? ' · nicht in der Rangliste' : ''} · {fmt(r.coins)} RC</span>
          <button className="btn sm ghost" onClick={() => run('admin_hide_lb', { p_id: r.id, p_hide: !r.hidden_lb }, r.hidden_lb ? 'Wieder in der Rangliste' : 'Aus der Rangliste entfernt')}>{r.hidden_lb ? 'In Rangliste' : 'Aus Rangliste'}</button>
          <button className="btn sm" onClick={() => setGift(gift?.id === r.id ? null : { id: r.id, coins: '', potion: '' })}>Geschenk</button>
          {!r.is_admin && <><button className="btn sm ghost" onClick={() => run('admin_ban', { p_id: r.id, p_ban: !r.banned, p_reason: r.banned ? null : (prompt('Grund für die Sperre (optional):') || 'Vom Admin gesperrt') }, r.banned ? 'Entsperrt' : 'Gesperrt')}>{r.banned ? 'Entsperren' : 'Sperren'}</button>
            <button className="btn sm ghost" onClick={() => confirm(`${r.name} wirklich endgültig löschen?`) && run('admin_delete', { p_id: r.id }, 'Gelöscht')}>Löschen</button></>}</div>
          {gift?.id === r.id && <div className="fr-send"><input type="number" placeholder="Coins" value={gift.coins} onChange={e => setGift({ ...gift, coins: e.target.value })} style={{ width: '9rem' }} />
            <select value={gift.potion} onChange={e => setGift({ ...gift, potion: e.target.value })}>{potionOpts}</select>
            <button className="btn sm" onClick={async () => { const x = await run('admin_gift_player', { p_id: r.id, p_coins: Number(gift.coins) || 0, p_potion: gift.potion || null }, 'Geschenk gesendet'); if (!x?.error) setGift(null) }}>Senden</button></div>}</div>)}</section>
    </main>
  )
}
