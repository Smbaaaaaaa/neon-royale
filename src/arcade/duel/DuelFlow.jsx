import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../supabase.js'
import { useWallet } from '../../context/Wallet.jsx'
import RoomChat from '../../chat/RoomChat.jsx'
import { sfx } from '../../audio.js'

const NAMES = { draw: 'QUICK DRAW', arm: 'ARMDRÜCKEN' }
// Duell gegen einen echten Spieler: Raum anlegen oder beitreten, dann spielt der Server den Schiedsrichter
export default function DuelFlow({ kind, onExit }) {
  const { call, p } = useWallet()
  const [code, setCode] = useState(''), [input, setInput] = useState(''), [st, setSt] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const codeRef = useRef(''), stRef = useRef(null), recv = useRef(0), roundKey = useRef(''), [fire, setFire] = useState(false), fireAt = useRef(0), tapsRef = useRef(0), [taps, setTaps] = useState(0), [mine, setMine] = useState(null), [rec, setRec] = useState(null)
  codeRef.current = code; stRef.current = st
  const load = useCallback(async () => {
    const c = codeRef.current; if (!c) return
    const r = await call('duel_get', { p_code: c }); if (r?.error) { setErr(r.error); return }
    recv.current = performance.now(); setSt(r)
  }, [call])
  useEffect(() => { call('duel_record').then(r => { if (!r?.error) setRec(r) }) }, [call, st?.phase === 'done'])
  // Echtzeit-Signal vom Server plus Nachfragen als Sicherheitsnetz
  useEffect(() => {
    if (!code) return
    load()
    const ch = supabase.channel('duel-' + code).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'duel_pulse', filter: `code=eq.${code}` }, () => load()).subscribe()
    const iv = setInterval(() => { const s = stRef.current; if (!s || ['play'].includes(s.phase)) load(); else if (performance.now() - recv.current > 2500) load() }, 350)
    return () => { clearInterval(iv); supabase.removeChannel(ch) }
  }, [code, load])
  // Beim Verlassen des Bildschirms den Raum verlassen
  useEffect(() => () => { if (codeRef.current) call('duel_leave', { p_code: codeRef.current }) }, [call])
  // Neue Runde: Signal und Zähler zurücksetzen
  useEffect(() => {
    if (!st || st.phase !== 'play') return
    const key = st.round + ':' + st.game
    if (roundKey.current === key) return; roundKey.current = key
    setFire(false); setMine(null); tapsRef.current = 0; setTaps(0)
    if (st.game === 'draw') { const t = setTimeout(() => { fireAt.current = performance.now(); setFire(true); sfx.coin() }, Math.max(0, st.signal_in_ms - 40)); return () => clearTimeout(t) }
    if (st.game === 'arm') { const t = setTimeout(() => { fireAt.current = performance.now(); setFire(true); sfx.coin() }, Math.max(0, st.go_in_ms)); return () => clearTimeout(t) }
  }, [st?.phase, st?.round])
  // Armdrücken: eigene Schläge regelmäßig melden
  useEffect(() => {
    if (!st || st.game !== 'arm' || st.phase !== 'play' || !fire) return
    const iv = setInterval(() => call('duel_taps', { p_code: code, p_n: tapsRef.current }), 250)
    return () => { clearInterval(iv); call('duel_taps', { p_code: code, p_n: tapsRef.current }) }
  }, [st?.phase, st?.round, fire])
  const create = async () => { setBusy(true); const r = await call('duel_create', { p_game: kind }); setBusy(false); if (r?.error) setErr(r.error); else { setErr(''); setCode(r) } }
  const join = async () => { setBusy(true); const r = await call('duel_join', { p_code: input }); setBusy(false); if (r?.error) { setErr(r.error); return } if (r !== kind) { call('duel_leave', { p_code: input.toUpperCase().trim() }); setErr('Das ist ein Raum für ein anderes Duell.'); return } setErr(''); setCode(input.toUpperCase().trim()) }
  const start = async () => { setBusy(true); const r = await call('duel_start', { p_code: code }); setBusy(false); if (r?.error) setErr(r.error); else load() }
  const leave = async () => { if (code) await call('duel_leave', { p_code: code }); codeRef.current = ''; setCode(''); setSt(null); onExit() }
  const shoot = () => {
    if (!st || st.game !== 'draw' || st.phase !== 'play' || mine !== null || st.shot) return
    const ms = fire ? Math.round(performance.now() - fireAt.current) + 40 : -1
    setMine(ms); ms < 0 ? sfx.lose() : sfx.chip(); call('duel_shoot', { p_code: code, p_ms: ms })
  }
  const tap = () => { if (st?.game === 'arm' && st.phase === 'play' && fire) { tapsRef.current++; setTaps(tapsRef.current); sfx.chip() } }

  if (!code) return (
    <div className="px-duelbox"><div className="px-h">{NAMES[kind]}</div>
      <p>Spiele gegen einen echten Spieler. Einer legt einen Raum an, der andere gibt den Code ein.</p>
      {rec && <small className="px-rec">DEINE BILANZ {rec.w} SIEGE · {rec.l} NIEDERLAGEN</small>}
      <button className="pxbtn" onClick={create} disabled={busy}>RAUM ERSTELLEN</button>
      <div className="px-codein"><input value={input} onChange={e => setInput(e.target.value.toUpperCase())} maxLength={5} placeholder="CODE" aria-label="Raumcode" /><button className="pxbtn alt" onClick={join} disabled={busy || input.trim().length < 5}>BEITRETEN</button></div>
      {err && <div className="px-err">{err}</div>}<button className="pxbtn sm alt" onClick={leave}>◀ ZURÜCK</button></div>)
  if (!st) return <div className="px-h blink">LADE …</div>
  const me = st.me, opp = me === 1 ? st.p2 : st.p1, myW = me === 1 ? st.w1 : st.w2, opW = me === 1 ? st.w2 : st.w1, need = st.game === 'draw' ? 3 : 2
  const last = st.last, side = last?.side, iWon = side === me, myT = me === 1 ? st.t1 : st.t2, opT = me === 1 ? st.t2 : st.t1
  const bar = (st.game === 'arm' && st.phase === 'play') ? Math.round((Math.max(myT, taps) + 1) / (Math.max(myT, taps) + opT + 2) * 100) : 50
  return (
    <div className="px-duelbox wide">
      <div className="px-vs"><span className="me">{(p.name || 'DU').toUpperCase().slice(0, 9)}<b>{myW}</b></span><i>VS</i><span className="op">{opp ? opp.name.toUpperCase().slice(0, 9) : '...'}<b>{opW}</b></span></div>
      {st.phase === 'lobby' && <><div className="px-h">{NAMES[kind]}</div><div className="px-code">CODE <b>{code}</b></div>
        <p>{st.p2 ? (me === 1 ? 'Dein Gegner ist da. Starte das Duell!' : 'Warte, bis der Gastgeber startet.') : 'Teile den Code mit deinem Gegner.'}</p>
        {me === 1 && <button className="pxbtn" onClick={start} disabled={busy || !st.p2}>DUELL STARTEN</button>}</>}
      {st.phase === 'play' && st.game === 'draw' && <button className={'px-fire ' + (fire ? 'go' : '')} onPointerDown={shoot}><span>{mine !== null || st.shot ? (mine === -1 ? 'ZU FRÜH!' : 'WARTE …') : fire ? 'FEUER!' : 'BEREIT …'}</span><small>RUNDE {st.round} · ERSTER MIT {need} SIEGEN</small></button>}
      {st.phase === 'play' && st.game === 'arm' && <button className={'px-fire arm ' + (fire ? 'go' : '')} onPointerDown={tap}><span>{fire ? 'TIPPEN!' : 'BEREIT …'}</span><div className="px-rope"><i style={{ width: bar + '%' }} /></div><small>DEINE SCHLÄGE {taps}</small></button>}
      {st.phase === 'round_end' && last && <div className="px-fire done"><span className={side === 0 ? '' : iWon ? 'win' : 'lose'}>{side === 0 ? 'UNENTSCHIEDEN' : iWon ? 'RUNDE GEWONNEN' : 'RUNDE VERLOREN'}</span>
        <small>{st.game === 'draw' ? `DU ${(me === 1 ? last.a : last.b) === -1 ? 'ZU FRÜH' : (me === 1 ? last.a : last.b) >= 9999 ? 'ZU LANGSAM' : (me === 1 ? last.a : last.b) + ' MS'} · GEGNER ${(me === 1 ? last.b : last.a) === -1 ? 'ZU FRÜH' : (me === 1 ? last.b : last.a) >= 9999 ? 'ZU LANGSAM' : (me === 1 ? last.b : last.a) + ' MS'}` : `DU ${me === 1 ? last.a : last.b} · GEGNER ${me === 1 ? last.b : last.a} SCHLÄGE`}</small></div>}
      {st.phase === 'done' && <><div className={'px-h ' + (st.winner === p.id ? 'win' : 'lose')}>{st.winner === p.id ? 'SIEG!' : 'NIEDERLAGE'}</div><p>{st.last?.forfeit ? 'Dein Gegner hat aufgegeben.' : `Endstand ${myW} : ${opW}`}</p>
        {me === 1 && st.p2 && <button className="pxbtn" onClick={start} disabled={busy}>REVANCHE</button>}{me === 2 && <small className="px-rec">WARTE AUF DIE REVANCHE DES GASTGEBERS</small>}</>}
      {err && <div className="px-err">{err}</div>}
      <button className="pxbtn sm alt" onClick={leave}>VERLASSEN</button>
      <RoomChat code={code} z={130} />
    </div>
  )
}
