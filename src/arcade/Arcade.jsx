import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import Machine from './Machine.jsx'
import { Sprite } from './sprites.jsx'
import { GAMES, TIER } from './registry.js'
import './arcade.css'

const fmt = n => Number(n).toLocaleString('de-DE')
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const useFx = () => {
  const [fx, setFx] = useState(() => { try { const v = localStorage.getItem('px_fx'); return v ? v === 'on' : !reduced() } catch { return !reduced() } })
  const toggle = () => setFx(f => { const n = !f; try { localStorage.setItem('px_fx', n ? 'on' : 'off') } catch { /* egal */ } return n })
  return [fx, toggle]
}
function useCount(target, ms, go) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!go) return; let raf, t0 = 0
    const step = n => { if (!t0) t0 = n; const q = Math.min(1, (n - t0) / ms); setV(Math.round(target * (1 - (1 - q) ** 3))); if (q < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [target, ms, go])
  return v
}
const Stars = ({ n, max = 3 }) => <span className="stars" aria-label={`Schwierigkeit ${n} von ${max}`}>{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>

// Auswertung: Punkte zählen, Stufe wird gestempelt, Coins zählen hoch, Trank
function Result({ res, left, onAgain, onMenu }) {
  const [stage, setStage] = useState(0), capped = res.capped
  useEffect(() => {
    const t = [setTimeout(() => { setStage(1); sfx.chip() }, 1200)]
    if (!capped) { t.push(setTimeout(() => { setStage(2); sfx.win(res.tier >= 4 ? 'big' : 'small') }, 2100), setTimeout(() => { setStage(3); if (res.potion) sfx.reveal?.('epic') }, 4000), setTimeout(() => setStage(4), 4700)) } else t.push(setTimeout(() => setStage(4), 2000))
    return () => t.forEach(clearTimeout)
  }, [])
  const pts = useCount(res.points, 1000, true), coins = useCount(Number(res.coins), 1700, stage >= 2 && !capped)
  useEffect(() => { if (stage !== 2) return; const iv = setInterval(() => sfx.coin(), 140), t = setTimeout(() => clearInterval(iv), 1700); return () => { clearInterval(iv); clearTimeout(t) } }, [stage])
  return (
    <div className="px-res">
      {stage >= 2 && !capped && Array.from({ length: 18 }, (_, i) => <i key={i} className="px-spark" style={{ '--dx': Math.cos(i / 18 * 6.283) * 110 + 'px', '--dy': Math.sin(i / 18 * 6.283) * 90 + 'px', '--dl': (i % 4) * 0.06 + 's' }} />)}
      <div className="px-pts"><b>{pts}</b><small>PUNKTE</small></div>
      {stage >= 1 && <div className={'px-stamp t' + res.tier}>{TIER[res.tier]}</div>}
      {stage >= 1 && res.record && <div className="px-record blink">★ NEUER REKORD ★</div>}
      {stage >= 2 && !capped && <div className="px-coins">+{fmt(coins)} RC{res.mult > 1 && <small> EVENT x{res.mult}</small>}</div>}
      {stage >= 3 && !capped && (res.potion ? <div className="px-potion">TRANK: <b>{POTIONS[res.potion]?.name}</b></div> : <div className="px-potion none">DIESMAL KEIN TRANK</div>)}
      {stage >= 1 && capped && <div className="px-potion none">BELOHNUNG FÜR HEUTE AUFGEBRAUCHT. DU SPIELST FÜR DEN HIGHSCORE.</div>}
      {stage >= 4 && <div className="px-actions"><button className="pxbtn" onClick={onAgain}>NOCHMAL</button><button className="pxbtn alt" onClick={onMenu}>MENÜ</button>{!capped && <small>NOCH {left} BELOHNTE RUNDE{left === 1 ? '' : 'N'} HEUTE</small>}</div>}
    </div>
  )
}

// Der Bildschirm des Automaten: Menü, Countdown, Spiel, Auswertung
function Screen({ onExit, fx, toggleFx }) {
  const { call, refresh, p } = useWallet()
  const [status, setStatus] = useState(null), [stats, setStats] = useState({}), [sel, setSel] = useState(0), [phase, setPhase] = useState('menu'), [run, setRun] = useState(null), [res, setRes] = useState(null), [err, setErr] = useState(''), [cd, setCd] = useState(3), [pend, setPend] = useState(null), [wipe, setWipe] = useState(true)
  const cells = useMemo(() => Array.from({ length: 96 }, () => Math.random() * 0.7), [])
  const g = GAMES[sel], st = stats[g.id] || {}, mult = status?.by?.[g.id] || 1
  const load = useCallback(async () => { const [a, b] = await Promise.all([call('mini_status'), call('arcade_stats')]); if (!a?.error) setStatus(a); if (!b?.error) setStats(b) }, [call])
  useEffect(() => { load(); const t = setTimeout(() => setWipe(false), 1200); return () => clearTimeout(t) }, [])
  const start = async () => {
    setErr(''); const r = await call('mini_start', { p_game: g.id }); if (r?.error) { setErr(r.error); return }
    sfx.unlock(); setRun({ game: g.id, id: r }); setCd(3); setRes(null); setPhase('count')
    let n = 3; const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); sfx.coin(); setPhase('play') } else { setCd(n); sfx.chip() } }, 800)
  }
  const settle = async (id, pts) => {
    setPhase('wait'); const r = await call('mini_finish', { p_id: id, p_points: pts })
    if (r?.error) { setErr(r.error); setPend({ id, pts }); setPhase('fail'); return }
    setPend(null); setRes(r); setPhase('result'); refresh(); load()
  }
  const menu = () => { setPhase('menu'); setRes(null); setErr(''); load() }
  useEffect(() => {
    if (phase !== 'menu') return
    const k = e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { setSel(s => (s + 1) % GAMES.length); sfx.chip() } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { setSel(s => (s + GAMES.length - 1) % GAMES.length); sfx.chip() } else if (e.key === 'Enter') start()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })
  const Game = g.Comp
  return (
    <div className="px px-screen crt" data-fx={fx ? 'on' : 'off'}>
      <header className="px-top"><button className="pxbtn sm alt" onClick={onExit} aria-label="Zurück zum Automaten">◀ AUTOMAT</button>
        <span className="px-title">ROYAL ARCADE</span><span className="px-rc">{fmt(p?.coins ?? 0)} RC</span>
        <button className="pxbtn sm alt" onClick={toggleFx} aria-pressed={fx} title="Effekte an oder aus">FX {fx ? 'AN' : 'AUS'}</button></header>
      <div className="px-body">
        {phase === 'menu' && <>
          <h1 className="px-h blink2">WÄHLE DEIN SPIEL</h1>
          {status?.mult > 1 && <div className="px-event">★ EVENT: BIS ZU x{status.mult} BELOHNUNG ★</div>}
          <div className="px-grid">{GAMES.map((x, i) => { const s = stats[x.id] || {}, m = status?.by?.[x.id] || 1
            return <button key={x.id} className={'px-tile' + (i === sel ? ' sel' : '')} onClick={() => { setSel(i); sfx.chip() }} onDoubleClick={start} aria-pressed={i === sel}>
              {i === sel && <span className="cursor" aria-hidden="true">▶</span>}<Sprite name={x.icon} scale={5} /><b>{x.name.toUpperCase()}</b><small>HI {s.best ?? '--'}</small>{m > 1 && <em>x{m}</em>}</button> })}</div>
          <section className="pxbox detail">
            <div className="d-head"><Sprite name={g.icon} scale={4} /><h2>{g.name.toUpperCase()}</h2></div>
            <p>{g.desc}</p>
            <ul className="d-rules">{g.rules.map(r => <li key={r}>{r}</li>)}</ul>
            <dl className="d-meta"><div><dt>SCHWER</dt><dd><Stars n={g.diff} /></dd></div><div><dt>SPIELER</dt><dd>{g.players.toUpperCase()}</dd></div><div><dt>STEUERUNG</dt><dd>{g.ctrl.toUpperCase()}</dd></div>
              <div><dt>DEIN BESTER</dt><dd>{st.best ?? '--'}</dd></div><div><dt>REKORD</dt><dd>{st.top ? `${st.top.points} ${st.top.name.toUpperCase().slice(0, 10)}` : '--'}</dd></div><div><dt>BELOHNUNG HEUTE</dt><dd>{st.left ?? 3} VON 3</dd></div></dl>
            {err && <p className="px-err">{err}</p>}
            <button className="pxbtn big" onClick={start}>START</button>
          </section></>}
        {phase === 'count' && <div className="px-count" key={cd}>{cd}</div>}
        {phase === 'play' && <div className="px-play"><Suspense fallback={<div className="px-h blink">LADE …</div>}><Game onDone={pts => settle(run.id, pts)} /></Suspense></div>}
        {phase === 'wait' && <div className="px-h blink">AUSWERTUNG …</div>}
        {phase === 'fail' && <div className="px-fail"><h2>FEHLER</h2><p>{err}</p><p>Deine Runde ist nicht verloren.</p><button className="pxbtn" onClick={() => settle(pend.id, pend.pts)}>ERNEUT ABRECHNEN</button><button className="pxbtn alt" onClick={menu}>MENÜ</button></div>}
        {phase === 'result' && res && <Result res={res} left={res.left} onAgain={start} onMenu={menu} />}
      </div>
      {wipe && <div className="px-wipe" aria-hidden="true">{cells.map((d, i) => <i key={i} style={{ animationDelay: d + 's' }} />)}</div>}
    </div>
  )
}

export default function Arcade() {
  const [view, setView] = useState('hall'), [fx, toggleFx] = useFx(), [zoom, setZoom] = useState(null), [navH, setNavH] = useState(60)
  const mach = useRef(null), scr = useRef(null), timers = useRef([])
  useEffect(() => { const h = () => setNavH(document.querySelector('header.nav')?.offsetHeight || 60); h(); addEventListener('resize', h); return () => { removeEventListener('resize', h); timers.current.forEach(clearTimeout) } }, [])
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms))
  const go = () => {
    if (view !== 'hall') return; sfx.unlock(); sfx.coin()
    const r = scr.current.getBoundingClientRect(), m = mach.current.getBoundingClientRect(), vw = innerWidth, vh = innerHeight
    const s = Math.min(vw * 0.98 / r.width, vh * 0.98 / r.height)
    setZoom({ ox: r.left + r.width / 2 - m.left, oy: r.top + r.height / 2 - m.top, dx: vw / 2 - (r.left + r.width / 2), dy: vh / 2 - (r.top + r.height / 2), s })
    setView('zoom'); later(() => setView('screen'), fx ? 1500 : 200)
  }
  const exit = () => { setView('zoomout'); later(() => { setView('hall'); setZoom(null) }, fx ? 700 : 100) }
  const zoomed = view === 'zoom' || view === 'screen'
  const style = zoom ? { transformOrigin: `${zoom.ox}px ${zoom.oy}px`, transform: zoomed ? `translate(${zoom.dx}px, ${zoom.dy}px) scale(${zoom.s})` : 'none', transition: fx ? `transform ${view === 'zoomout' ? 0.7 : 1.5}s cubic-bezier(.65,0,.35,1)` : 'none' } : undefined
  return (
    <>
      <div className={'px px-hall' + (view !== 'hall' ? ' up' : '')} data-fx={fx ? 'on' : 'off'} style={{ '--navh': navH + 'px' }}>
        <div className="px-bg" aria-hidden="true"><div className="px-stars" /><div className="px-floor" /></div>
        <div className="px-stage">
          <div className="px-zoomer" style={style}><Machine ref={mach} screenRef={scr} /></div>
          <div className={'px-cta' + (view !== 'hall' ? ' gone' : '')}><button className="pxbtn big" onClick={go}>SPIELEN</button><button className="pxbtn sm alt" onClick={toggleFx} aria-pressed={fx}>EFFEKTE {fx ? 'AN' : 'AUS'}</button></div>
        </div>
        {view === 'zoom' && fx && <div className="px-flash" aria-hidden="true" />}
      </div>
      {view === 'screen' && <Screen onExit={exit} fx={fx} toggleFx={toggleFx} />}
    </>
  )
}
