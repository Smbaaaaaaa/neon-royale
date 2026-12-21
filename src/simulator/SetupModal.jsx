import { TRAINS, ROUTES } from './data.js'
import GermanyMap from './GermanyMap.jsx'
import TrainArt from './TrainArt.jsx'
import { IconClose, IconArrow, IconRail, IconChevron } from './Icons.jsx'
import { zeroToMaxSeconds, getPhysicsSummary, formatPhysicsDistance } from './physics.js'

const fmt = (n) => new Intl.NumberFormat('de-DE').format(n)
const fmt1 = (n) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(n)
const MODEL_NOTE = { ice4: '3D-Detailmodell', ice3: '3D-Variante', ic2: '3D-Variante, vereinfacht', spezial: '3D-Sondervariante' }

function zeroToMax(t) { return `${fmt1(zeroToMaxSeconds(t))} s` }
function planTime(t, r) {
  if (t.maxSpeed >= 100000) return `${fmt1(r.lengthKm / t.maxSpeed * 3600)} s`
  const h = Math.floor(r.cruiseMinutes / 60), m = Math.round(r.cruiseMinutes % 60)
  return `ca. ${h}:${String(m).padStart(2, '0')} h`
}

export default function SetupModal({ sel, train, route, onChange, onStart, onClose, canClose }) {
  const phys = getPhysicsSummary(train)
  return (
    <div className="dbs-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && canClose) onClose() }}>
      <section className="dbs-modal" role="dialog" aria-modal="true" aria-labelledby="dbs-picker-title">
        <header className="dbs-modal-head">
          <div className="dbs-modal-brand">
            <span className="dbs-modal-mark"><IconRail /></span>
            <div><small>DB Fernverkehr · 3D-Simulator · Fanprojekt</small><h2 id="dbs-picker-title">Zug &amp; Strecke</h2></div>
          </div>
          {canClose && <button className="dbs-modal-close" onClick={onClose} aria-label="Auswahl schließen"><IconClose /></button>}
        </header>
        <div className="dbs-modal-body">
          <div className="dbs-picker">
            <section>
              <div className="dbs-label"><span>01</span> Dein Zug</div>
              <div className="dbs-train-list" role="radiogroup" aria-label="Zug wählen">
                {TRAINS.map(t => (
                  <button key={t.id} role="radio" aria-checked={sel.trainId === t.id} className={`dbs-train-opt livery-${t.livery} ${t.special ? 'is-special' : ''}`} onClick={() => onChange({ trainId: t.id, ...(t.special ? { mode: 'free' } : {}) })}>
                    <span className="dbs-badge">{t.badge}</span>
                    <span className="dbs-opt-main"><b>{t.name}</b><small>{t.tagline}</small></span>
                    <span className="dbs-opt-speed">{fmt(t.maxSpeed)}<small>km/h</small></span>
                  </button>
                ))}
              </div>
            </section>
            <section>
              <div className="dbs-label"><span>02</span> Deine Strecke</div>
              <div className="dbs-route-list" role="radiogroup" aria-label="Strecke wählen">
                {ROUTES.map(r => (
                  <button key={r.id} role="radio" aria-checked={sel.routeId === r.id} className="dbs-route-opt" onClick={() => onChange({ routeId: r.id })}>
                    <span className="dbs-route-main"><b>{r.name}</b><small>{r.region} · {fmt(Math.round(r.lengthKm))} km im Spiel · {r.stations.length} Halte</small></span>
                    <span className="dbs-route-line">{r.line}</span>
                    <IconArrow />
                  </button>
                ))}
              </div>
            </section>
            <section>
              <div className="dbs-label"><span>03</span> Fahrtmodus</div>
              <div className="dbs-mode" role="group" aria-label="Fahrtmodus">
                <button aria-pressed={sel.mode === 'plan'} onClick={() => onChange({ mode: 'plan' })}><b>Fahrplan</b><small>Bis zum Zielbahnhof</small></button>
                <button aria-pressed={sel.mode === 'free'} onClick={() => onChange({ mode: 'free' })}><b>Freie Fahrt</b><small>Ohne Halt bis ans Streckenende</small></button>
              </div>
              {train.special && (
                <p className="dbs-hint">{sel.mode === 'free' ? 'Rekordmodus: mit 1.000.000 km/h über die ganze Strecke.' : 'Achtung: Das Ziel ist in wenigen Sekunden erreicht.'}</p>
              )}
            </section>
            <div className="dbs-picker-tip" aria-hidden="true"><span><kbd>W</kbd>Fahren</span><span><kbd>S</kbd>Bremsen</span><span><kbd>T</kbd>Türen</span><span><kbd>G</kbd>Freie Fahrt</span><span><kbd>C</kbd>Kamera</span></div>
            <button className="dbs-start" onClick={onStart}>
              <span className="dbs-start-txt"><b>Fahrt starten</b><small>{train.name} · {route.fromShort} → {route.toShort}</small></span>
              <span className="dbs-start-arrow"><IconArrow /></span>
            </button>
          </div>
          <aside className="dbs-preview">
            <div className="dbs-map-head">
              <span className="dbs-map-title"><i /> Streckennetz Deutschland · 1:10</span>
              <span className="dbs-map-chips"><span>{fmt(Math.round(route.lengthKm))} km im Spiel</span><span>real ca. {fmt(route.realKm)} km</span><span>{route.stations.length} Halte</span></span>
            </div>
            <div className="dbs-map-wrap"><GermanyMap route={route} /></div>
            <div className={`dbs-detail ${train.special ? 'is-special' : ''}`}>
              <div className="dbs-detail-art"><TrainArt train={train} /></div>
              <div className="dbs-detail-info">
                <small>{train.special ? 'Sonderfahrt · Rekordzug' : `${train.service} · ${route.line}`} · {MODEL_NOTE[train.id]}</small>
                <h3>{train.name}</h3>
                <p>{train.description}</p>
              </div>
              <dl className="dbs-specs">
                <div><dt>Höchsttempo</dt><dd className={train.special ? 'hot' : ''}>{fmt(train.maxSpeed)} <small>km/h</small></dd></div>
                <div><dt>0 → Max</dt><dd>{zeroToMax(train)}</dd></div>
                <div><dt>Reisezeit</dt><dd>{planTime(train, route)}</dd></div>
                <div><dt>Zeitraffer</dt><dd>×{train.timeScale}</dd></div>
              </dl>
              <p className="dbs-phys-note">
                {train.special
                  ? `Masse ${fmt(phys.massT)} t · Sondermodus mit extremer Zug- und Bremskraft`
                  : `Masse ${fmt(phys.massT)} t · Zugkraft ${fmt(phys.tractionKN)} kN · Bremsweg aus Max ${formatPhysicsDistance(phys.brakingFromMaxM)}`}
              </p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  )
}

const KEYS = [['W / ↑', 'Fahren'], ['S / ↓', 'Bremsen'], ['T', 'Türen'], ['G', 'Fahrplan / Freie Fahrt'], ['C', 'Kamera wechseln'], ['H', 'Signalhorn'], ['M', 'Ton'], ['F', 'Vollbild'], ['Esc', 'Pause']]

export function PauseOverlay({ train, route, onResume, onRestart, onPicker }) {
  return (
    <div className="dbs-overlay-wrap">
      <section className="dbs-overlay" role="dialog" aria-modal="true" aria-labelledby="dbs-pause-title">
        <button className="dbs-overlay-x" onClick={onResume} aria-label="Weiterfahren"><IconClose /></button>
        <small className="dbs-overlay-eyebrow">Pause · {train.name}</small>
        <h2 id="dbs-pause-title">Kurze Verschnaufpause.</h2>
        <p className="dbs-overlay-sub">{route.line} · {route.from} → {route.to}</p>
        <div className="dbs-keys">{KEYS.map(([k, v]) => <div key={k}><kbd>{k}</kbd><span>{v}</span></div>)}</div>
        <p className="dbs-overlay-note">Außenansicht: Szene mit Maus oder Finger ziehen, um den Zug zu umrunden. Mausrad zoomt. Taste C wechselt zwischen Außenansicht, Führerstand und Seitenverfolgung.</p>
        <div className="dbs-overlay-actions">
          <button className="dbs-btn gold" onClick={onResume}>Weiterfahren <span><IconArrow /></span></button>
          <button className="dbs-btn" onClick={onRestart}>Neu starten</button>
          <button className="dbs-btn" onClick={onPicker}>Zug &amp; Strecke wechseln</button>
        </div>
      </section>
    </div>
  )
}

export function ArrivalOverlay({ train, route, hud, onFree, onRestart, onPicker }) {
  const record = train.special && hud.topSpeed >= train.maxSpeed - 1
  const text = record
    ? 'Wahnsinn. 1.000.000 km/h – Deutschland in wenigen Sekunden.'
    : hud.topSpeed >= train.maxSpeed - 1
      ? `${fmt(Math.round(hud.topSpeed))} km/h erreicht. Sauber angekommen.`
      : `Angekommen mit ${fmt(Math.round(hud.topSpeed))} km/h Spitzentempo.`
  return (
    <div className="dbs-overlay-wrap">
      <section className={`dbs-overlay dbs-arrival ${record ? 'is-record' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dbs-arrive-title">
        <small className="dbs-overlay-eyebrow">Fahrt beendet · {train.name}</small>
        <h2 id="dbs-arrive-title">Angekommen in {route.toShort}.</h2>
        <p className="dbs-overlay-sub">{route.line} · {route.from} → {route.to} · {text}</p>
        <div className="dbs-arrival-stats">
          <div><small>Spitzentempo</small><b>{hud.topSpeedText} <em>km/h</em></b></div>
          <div><small>Strecke</small><b>{fmt(Math.round(route.lengthKm))} <em>km</em></b></div>
          <div><small>Fahrzeit</small><b>{hud.elapsedText}</b></div>
        </div>
        <div className="dbs-overlay-actions">
          <button className="dbs-btn gold" onClick={onFree}>Freie Fahrt weiter <span><IconArrow /></span></button>
          <button className="dbs-btn" onClick={onRestart}>Nochmal fahren</button>
          <button className="dbs-btn" onClick={onPicker}>Zug &amp; Strecke wechseln</button>
        </div>
      </section>
    </div>
  )
}

export { IconChevron }
