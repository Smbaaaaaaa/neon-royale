import { ROUTES, GERMANY_PATH } from './data.js'

function Pill({ x, y, text, below, right }) {
  const w = Math.max(46, text.length * 6.15 + 20), h = 18
  const cx = Math.max(w / 2 + 6, Math.min(400 - w / 2 - 6, x))
  let px = cx - w / 2
  let ty = below ? y + 13 : y - h - 12
  if (right) { px = Math.min(400 - w - 6, x + 12); ty = y - h - 16 }
  return (
    <g transform={`translate(${px},${ty})`}>
      <rect width={w} height={h} rx="4" fill="rgba(7,16,24,0.94)" stroke="rgba(255,210,49,0.65)" />
      <text x={w / 2} y="12.3" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="700" fontSize="10.5" letterSpacing="0.3" fill="#ffd231">{text}</text>
    </g>
  )
}

export default function GermanyMap({ route }) {
  const stations = route.stations
  const first = stations[0], last = stations[stations.length - 1]
  const endBelow = route.id !== 'nord-sued' && route.id !== 'muenchen-alpen'
  return (
    <svg viewBox="0 0 400 450" className="dbs-map" role="img" aria-label={`Karte von Deutschland mit der Strecke ${route.name}`}>
      <defs>
        <pattern id="dbsGrid" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0V22" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="0.8" />
        </pattern>
        <linearGradient id="dbsLand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1a2d3d" /><stop offset="1" stopColor="#0e1c28" /></linearGradient>
        <radialGradient id="dbsMapGlow" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stopColor="#1e5a7a" stopOpacity="0.28" /><stop offset="1" stopColor="#0a141d" stopOpacity="0" /></radialGradient>
        <filter id="dbsRouteGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <rect width="400" height="450" fill="url(#dbsGrid)" />
      <rect width="400" height="450" fill="url(#dbsMapGlow)" />
      {/* Nachbarländer andeuten */}
      <path d="M-20 70 L120 40 L70 140 L-20 160 Z" fill="rgba(255,255,255,0.018)" />
      <path d="M380 70 L430 90 L430 300 L372 280 Z" fill="rgba(255,255,255,0.018)" />
      <path d="M300 420 L430 400 L430 470 L290 470 Z" fill="rgba(255,255,255,0.02)" />
      <path d={GERMANY_PATH} fill="url(#dbsLand)" stroke="#45647c" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={GERMANY_PATH} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" strokeLinejoin="round" />
      {ROUTES.filter(r => r.id !== route.id).map(r => (
        <g key={r.id}>
          <polyline points={r.stations.map(s => s.map.join(',')).join(' ')} fill="none" stroke="#38546a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 5" opacity="0.85" />
          {r.stations.map((s, i) => <circle key={i} cx={s.map[0]} cy={s.map[1]} r="1.7" fill="#67849b" />)}
        </g>
      ))}
      <polyline points={route.stations.map(s => s.map.join(',')).join(' ')} fill="none" stroke="#e2001a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity="0.22" />
      <polyline points={route.stations.map(s => s.map.join(',')).join(' ')} fill="none" stroke="#ffd231" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#dbsRouteGlow)" />
      {stations.map((s, i) => {
        const edge = i === 0 || i === stations.length - 1
        return (
          <g key={i}>
            {edge && <circle cx={s.map[0]} cy={s.map[1]} r="7.5" fill="rgba(255,210,49,0.14)" stroke="rgba(255,210,49,0.5)" strokeWidth="1" />}
            <circle cx={s.map[0]} cy={s.map[1]} r={edge ? 4.2 : 2.5} fill={edge ? '#fff9e8' : '#0b1823'} stroke={edge ? '#ffd231' : '#fff4cf'} strokeWidth={edge ? 1.6 : 1.4} />
          </g>
        )
      })}
      <circle r="4" fill="#ffffff" filter="url(#dbsRouteGlow)">
        <animateMotion dur="6.5s" repeatCount="indefinite" path={route.mapPath} />
      </circle>
      <circle r="8" fill="rgba(255,255,255,0.16)">
        <animateMotion dur="6.5s" repeatCount="indefinite" path={route.mapPath} />
      </circle>
      <Pill x={first.map[0]} y={first.map[1]} text={`Start · ${route.fromShort}`} below={first.map[1] < 120 || route.id === 'nord-sued' || route.id === 'berlin-koeln'} />
      <Pill x={last.map[0]} y={last.map[1]} text={`Ziel · ${route.toShort}`} below={endBelow} right={route.id === 'muenchen-alpen'} />
      {/* Nordpfeil */}
      <g transform="translate(372,36)" opacity="0.65">
        <path d="M0 -13 L5 4 L0 1 L-5 4 Z" fill="#9fb5c6" />
        <text x="0" y="17" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="8" fontWeight="700" fill="#9fb5c6">N</text>
      </g>
      <text x="16" y="434" fontFamily="Inter, sans-serif" fontSize="8" fill="rgba(255,255,255,0.3)">Schematische Karte · Fanprojekt</text>
    </svg>
  )
}
