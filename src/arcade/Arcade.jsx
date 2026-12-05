import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWallet } from '../context/Wallet.jsx'
import { POTIONS } from '../games/potions.js'
import { sfx } from '../audio.js'
import Machine from './Machine.jsx'
import { Sprite } from './sprites.jsx'
import { GAMES, TIER } from './registry.js'
import DuelFlow from './duel/DuelFlow.jsx'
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

// Bildschirm im Wartemodus (Halle)
function Attract() {
  return <div className="px-attract"><div className="px-fall">{Array.from({ length: 8 }, (_, i) => <span key={i} style={{ left: 6 + i * 11 + '%', animationDelay: -i * 0.7 + 's', animationDuration: 3 + (i % 3) * 0.8 + 's' }}><Sprite name={i % 4 === 3 ? 'star' : 'coin'} u={2} /></span>)}</div>
    <b>ROYAL</b><b className="c2">ARCADE</b><span className="blink">PRESS START</span></div>
}

// Auswertung: Punkte zählen, Stufe wird gestempelt, Coins zählen hoch, dann der Trank
function Result({ res, onReady }) {
  const [stage, setStage] = useState(0), capped = res.capped
  useEffect(() => {
    const t = [setTimeout(() => { setStage(1); sfx.chip() }, 1200)]
    if (!capped) t.push(setTimeout(() => { setStage(2); sfx.win(res.tier >= 4 ? 'big' : 'small') }, 2100), setTimeout(() => { setStage(3); if (res.potion) sfx.reveal?.('epic') }, 4000), setTimeout(() => { setStage(4); onReady() }, 4700))
    else t.push(setTimeout(() => { setStage(4); onReady() }, 2000))
    return () => t.forEach(clearTimeout)
  }, [])
  const pts = useCount(res.points, 1000, true), coins = useCount(Number(res.coins), 1700, stage >= 2 && !capped)
  useEffect(() => { if (stage !== 2) return; const iv = setInterval(() => sfx.coin(), 140), t = setTimeout(() => clearInterval(iv), 1700); return () => { clearInterval(iv); clearTimeout(t) } }, [stage])
  return (
    <div className="px-res">
      {stage >= 2 && !capped && Array.from({ length: 18 }, (_, i) => <i key={i} className="px-spark" style={{ '--dx': Math.cos(i / 18 * 6.283) * 40, '--dy': Math.sin(i / 18 * 6.283) * 34, '--dl': (i % 4) * 0.06 + 's' }} />)}
      <div className="px-pts"><b>{pts}</b><small>PUNKTE</small></div>
      {stage >= 1 && <div className={'px-stamp t' + res.tier}>{TIER[res.tier]}</div>}
      {stage >= 1 && res.record && <div className="px-record blink">★ NEUER REKORD ★</div>}
      {stage >= 2 && !capped && <div className="px-coins">+{fmt(coins)} RC{res.mult > 1 && <small> EVENT x{res.mult}</small>}</div>}
      {stage >= 3 && !capped && (res.potion ? <div className="px-potion">TRANK: <b>{POTIONS[res.potion]?.name}</b></div> : <div className="px-potion none">DIESMAL KEIN TRANK</div>)}
      {stage >= 1 && capped && <div className="px-potion none">BELOHNUNG FÜR HEUTE AUFGEBRAUCHT. DU SPIELST FÜR DEN HIGHSCORE.</div>}
      {stage >= 4 && <div className="px-hint">A = NOCHMAL · B = MENÜ{!capped && ` · NOCH ${res.left} BELOHNT`}</div>}
      {stage >= 4 && <div className="px-actions"><button className="pxbtn" onClick={() => onReady('a')}>NOCHMAL</button><button className="pxbtn alt" onClick={() => onReady('b')}>MENÜ</button></div>}
    </div>
  )
}

// Inhalt des Bildschirms: Menü, Countdown, Spiel, Auswertung. Steuerung kommt von Tasten, Joystick und Knöpfen des Automaten.
function ScreenApp({ ctl, onExit, toggleFx }) {
  const { call, refresh } = useWallet()
  const [status, setStatus] = useState(null), [stats, setStats] = useState({}), [sel, setSel] = useState(0), [phase, setPhase] = useState('menu'), [run, setRun] = useState(null), [res, setRes] = useState(null), [err, setErr] = useState(''), [cd, setCd] = useState(3), [pend, setPend] = useState(null), [ready, setReady] = useState(false), [wipe, setWipe] = useState(true)
  const cells = useMemo(() => Array.from({ length: 80 }, () => Math.random() * 0.7), [])
  const listRef = useRef(null), g = GAMES[sel], st = stats[g.id] || {}
  const load = useCallback(async () => { const [a, b] = await Promise.all([call('mini_status'), call('arcade_stats')]); if (!a?.error) setStatus(a); if (!b?.error) setStats(b) }, [call])
  useEffect(() => { load(); const t = setTimeout(() => setWipe(false), 1200); return () => clearTimeout(t) }, [])
  useEffect(() => { listRef.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }) }, [sel])
  const start = async () => {
    if (g.mp) { setPhase('duel'); return }
    setErr(''); const r = await call('mini_start', { p_game: g.id }); if (r?.error) { setErr(r.error); return }
    sfx.unlock(); setRun({ game: g.id, id: r }); setCd(3); setRes(null); setReady(false); setPhase('count')
    let n = 3; const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); sfx.coin(); setPhase('play') } else { setCd(n); sfx.chip() } }, 800)
  }
  const settle = async (id, pts) => {
    setPhase('wait'); const r = await call('mini_finish', { p_id: id, p_points: pts })
    if (r?.error) { setErr(r.error); setPend({ id, pts }); setPhase('fail'); return }
    setPend(null); setRes(r); setPhase('result'); refresh(); load()
  }
  const menu = () => { setPhase('menu'); setRes(null); setErr(''); setReady(false); load() }
  const move = d => { if (phase !== 'menu') return; setSel(s => (s + (d === 'down' || d === 'right' ? 1 : GAMES.length - 1)) % GAMES.length); sfx.chip() }
  const onResult = k => { if (k === 'a') start(); else if (k === 'b') menu(); else setReady(true) }
  ctl.current = {
    dir: move,
    a: () => { if (phase === 'menu') start(); else if (phase === 'result' && ready) start(); else if (phase === 'fail') settle(pend.id, pend.pts) },
    b: () => { if (phase === 'menu') onExit(); else if ((phase === 'result' && ready) || phase === 'fail') menu() },
    c: toggleFx
  }
  useEffect(() => {
    const k = e => {
      if (phase === 'play' || phase === 'count' || phase === 'duel') return
      const m = { ArrowUp: ['dir', 'up'], ArrowLeft: ['dir', 'left'], ArrowDown: ['dir', 'down'], ArrowRight: ['dir', 'right'], Enter: ['a'], Escape: ['b'] }[e.key]
      if (!m) return; e.preventDefault(); m[0] === 'dir' ? ctl.current.dir(m[1]) : ctl.current[m[0]]()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [phase])
  const Game = g.Comp
  return (
    <div className="px-app">
      {phase === 'menu' && <>
        <div className="px-h blink2">WÄHLE DEIN SPIEL</div>
        {status?.mult > 1 && <div className="px-event">★ EVENT x{status.mult} ★</div>}
        <div className="px-list" ref={listRef}>{GAMES.map((x, i) => { const s = stats[x.id] || {}, m = status?.by?.[x.id] || 1
          return <button key={x.id} className={'px-row' + (i === sel ? ' sel' : '')} onClick={() => { setSel(i); sfx.chip() }} onDoubleClick={start}>
            <Sprite name={x.icon} u={1.6} /><b>{x.name.toUpperCase()}</b>{m > 1 && <em>x{m}</em>}<small>{x.mp ? 'PVP' : (s.best ?? '--')}</small></button> })}</div>
        <div className="px-detail">
          <p>{g.desc}</p>
          <div className="px-meta"><span>SCHWER <Stars n={g.diff} /></span><span>{g.players.toUpperCase()}</span></div>
          {g.mp ? <div className="px-meta"><span>ONLINE GEGEN FREUNDE · KEINE BELOHNUNG</span></div> : <><div className="px-meta"><span>BESTE {st.best ?? '--'}</span><span>REKORD {st.top ? `${st.top.points} ${st.top.name.toUpperCase().slice(0, 8)}` : '--'}</span></div>
          <div className="px-meta"><span>BELOHNUNG HEUTE {st.left ?? 3}/3</span></div></>}
          {err && <div className="px-err">{err}</div>}
          <button className="pxbtn" onClick={start}>▶ START</button>
        </div></>}
      {phase === 'duel' && <DuelFlow key={g.id} kind={g.mp} onExit={menu} />}
      {phase === 'count' && <div className="px-count" key={cd}>{cd}</div>}
      {phase === 'play' && <div className="px-play"><Suspense fallback={<div className="px-h blink">LADE …</div>}><Game onDone={pts => settle(run.id, pts)} /></Suspense></div>}
      {phase === 'wait' && <div className="px-h blink">AUSWERTUNG …</div>}
      {phase === 'fail' && <div className="px-fail"><div className="px-h" style={{ color: '#ff3b5c' }}>FEHLER</div><p>{err}</p><p>Deine Runde ist nicht verloren.</p><button className="pxbtn" onClick={() => settle(pend.id, pend.pts)}>ERNEUT ABRECHNEN</button><button className="pxbtn alt" onClick={menu}>MENÜ</button></div>}
      {phase === 'result' && res && <Result res={res} onReady={onResult} />}
      {wipe && <div className="px-wipe" aria-hidden="true">{cells.map((d, i) => <i key={i} style={{ animationDelay: d + 's' }} />)}</div>}
    </div>
  )
}

// Nahansicht: derselbe Automat, so groß dass er das Fenster füllt. Die Größe rastet auf ganze Gerätepixel ein, damit alle Pixel gleich groß sind.
function closeSize() {
  const vw = innerWidth, vh = innerHeight, dpr = devicePixelRatio || 1
  const dev = Math.max(1, Math.floor(Math.min(vw * 0.98, vh * 0.98 * 144 / 248) * dpr / 144)), tw = 144 * dev / dpr, th = 248 * dev / dpr
  return { tw, th, left: Math.round((vw - tw) / 2 * dpr) / dpr, top: Math.round((vh - th) / 2 * dpr) / dpr }
}
function Closeup({ size, fx, toggleFx, onExit }) {
  const { p } = useWallet(), ctl = useRef({}), [tilt, setTilt] = useState(''), [down, setDown] = useState([])
  const press = id => { setDown([id]); setTimeout(() => setDown([]), 140); sfx.chip(); ctl.current[id]?.() }
  const dir = d => { setTilt(d); setTimeout(() => setTilt(''), 160); ctl.current.dir?.(d) }
  return (
    <div className="px px-close" data-fx={fx ? 'on' : 'off'}>
      <Machine className="close" live fx={fx} tilt={tilt} down={down} onDir={dir} onBtn={press} lcd={`${fmt(p?.coins ?? 0)} RC`} style={{ width: size.tw, height: size.th, left: size.left, top: size.top }}>
        <ScreenApp ctl={ctl} onExit={onExit} toggleFx={toggleFx} />
      </Machine>
    </div>
  )
}

export default function Arcade() {
  const [view, setView] = useState('hall'), [fx, toggleFx] = useFx(), [zoom, setZoom] = useState(null), [navH, setNavH] = useState(60), [size, setSize] = useState(null)
  const mach = useRef(null), zoomer = useRef(null), timers = useRef([])
  useEffect(() => { const h = () => { setNavH(document.querySelector('header.nav')?.offsetHeight || 60); setSize(closeSize()) }; h(); addEventListener('resize', h); return () => { removeEventListener('resize', h); timers.current.forEach(clearTimeout) } }, [])
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms))
  const go = () => {
    if (view !== 'hall') return; sfx.unlock(); sfx.coin()
    const m = mach.current.getBoundingClientRect(), z = zoomer.current.getBoundingClientRect(), sz = closeSize(); setSize(sz)
    setZoom({ ox: m.left + m.width / 2 - z.left, oy: m.top + m.height / 2 - z.top, dx: sz.left + sz.tw / 2 - (m.left + m.width / 2), dy: sz.top + sz.th / 2 - (m.top + m.height / 2), s: sz.th / m.height })
    setView('zoom'); later(() => setView('screen'), fx ? 1700 : 200)
  }
  const exit = () => { setView('zoomout'); later(() => { setView('hall'); setZoom(null) }, fx ? 800 : 100) }
  const zoomed = view === 'zoom' || view === 'screen'
  const style = zoom ? { transformOrigin: `${zoom.ox}px ${zoom.oy}px`, transform: zoomed ? `translate(${zoom.dx}px, ${zoom.dy}px) scale(${zoom.s})` : 'none', transition: fx ? `transform ${view === 'zoomout' ? 0.8 : 1.7}s cubic-bezier(.55,0,.3,1)` : 'none' } : undefined
  return (
    <>
      <div className={'px px-hall' + (view !== 'hall' ? ' up' : '')} data-fx={fx ? 'on' : 'off'} style={{ '--navh': navH + 'px' }}>
        <div className="px-bg" aria-hidden="true"><div className="px-stars" /><div className="px-floor" /></div>
        <div className="px-stage" style={{ visibility: view === 'screen' ? 'hidden' : 'visible' }}>
          <div className="px-zoomer" ref={zoomer} style={style}>
            <img className="px-side l" src="/arcade/automat.png" alt="" aria-hidden="true" />
            <Machine ref={mach} className="hall" live fx={fx}><Attract /></Machine>
            <img className="px-side r" src="/arcade/automat.png" alt="" aria-hidden="true" />
          </div>
          <div className={'px-cta' + (view !== 'hall' ? ' gone' : '')}><button className="pxbtn big" onClick={go}>SPIELEN</button><button className="pxbtn sm alt" onClick={toggleFx} aria-pressed={fx}>EFFEKTE {fx ? 'AN' : 'AUS'}</button></div>
        </div>
        {view === 'zoom' && fx && <div className="px-flash" aria-hidden="true" />}
      </div>
      {view === 'screen' && size && <Closeup size={size} fx={fx} toggleFx={toggleFx} onExit={exit} />}
    </>
  )
}
