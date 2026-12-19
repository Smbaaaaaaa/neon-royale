import { useId } from 'react'

// Stilisierte Zugfront für die Auswahlkarte (SVG, keine externen Bilder).
export default function TrainArt({ train }) {
  const uid = useId().replace(/:/g, '')
  const special = train.livery === 'spezial', ic = train.livery === 'ic'
  const P = special
    ? { skyA: '#1a0b14', skyB: '#5e1420', sun: '#ffd45c', hill: '#2b1018', ground: '#120a0e', ballast: '#2a2226', rail: '#ffd45c', bodyA: '#07090c', bodyB: '#2b323c', bodyC: '#13080c', band: '#e2001a', band2: '#ffd231', shieldA: '#120812', shieldB: '#5a1020', glass: '#ffb14a', line: '#ffd231' }
    : ic
      ? { skyA: '#1a2d3d', skyB: '#6287a1', sun: '#ffe2b0', hill: '#38556a', ground: '#22362f', ballast: '#4d5357', rail: '#dfe5e8', bodyA: '#9aa5ac', bodyB: '#ffffff', bodyC: '#d2d8dc', band: '#e2001a', band2: '#a40013', shieldA: '#13212b', shieldB: '#5a7789', glass: '#7fa4ba', line: '#ffffff' }
      : { skyA: '#1a2c3d', skyB: '#7196b5', sun: '#ffe7bd', hill: '#34536a', ground: '#243a31', ballast: '#4d5357', rail: '#e2e8eb', bodyA: '#96a3ac', bodyB: '#ffffff', bodyC: '#d5dde2', band: '#e2001a', band2: '#a40013', shieldA: '#0f1c25', shieldB: '#57758a', glass: '#83a8bf', line: '#ffffff' }
  const body = 'M76 202 C78 160 90 112 110 89 Q160 58 210 89 C230 112 242 160 244 202 Z'
  const shield = 'M114 93 Q160 74 206 93 L215 122 Q212 134 197 135 L123 135 Q108 134 105 122 Z'
  const rails = []
  for (let i = 0; i < 7; i++) { const t = i / 6, y = 126 + t * t * 78, half = 9 + t * t * 72; rails.push(<line key={i} x1={160 - half} y1={y} x2={160 + half} y2={y} stroke={P.rail} strokeWidth={0.7 + t * 2.2} opacity={0.45 + t * 0.3} />) }
  return (
    <svg viewBox="0 0 320 200" className="dbs-art" role="img" aria-label={`${train.name} in Frontansicht`}>
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={P.skyA} /><stop offset="1" stopColor={P.skyB} /></linearGradient>
        <linearGradient id={`${uid}body`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={P.bodyA} /><stop offset="0.28" stopColor={P.bodyB} /><stop offset="0.58" stopColor={P.bodyB} /><stop offset="0.85" stopColor={P.bodyC} /><stop offset="1" stopColor={P.bodyA} /></linearGradient>
        <linearGradient id={`${uid}glass`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={P.shieldA} /><stop offset="0.62" stopColor={P.shieldB} /><stop offset="0.72" stopColor={P.glass} /><stop offset="1" stopColor={P.shieldA} /></linearGradient>
        <linearGradient id={`${uid}ground`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={P.hill} /><stop offset="1" stopColor={P.ground} /></linearGradient>
        <radialGradient id={`${uid}glow`} cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor={P.special ? '#ffd45c' : '#ffffff'} stopOpacity={special ? 0.4 : 0.22} /><stop offset="1" stopColor={P.special ? '#ff5a2a' : '#ffffff'} stopOpacity="0" /></radialGradient>
        <clipPath id={`${uid}clip`}><path d={body} /></clipPath>
        <clipPath id={`${uid}shield`}><path d={shield} /></clipPath>
      </defs>
      <rect width="320" height="200" fill={`url(#${uid}sky)`} />
      <circle cx="252" cy="42" r="42" fill={`url(#${uid}glow)`} /><circle cx="252" cy="42" r="15" fill={P.sun} opacity="0.95" />
      <path d="M0 116 L42 98 L82 110 L126 88 L182 112 L236 94 L288 110 L320 102 L320 140 L0 140 Z" fill={P.hill} opacity="0.8" />
      <rect y="114" width="320" height="86" fill={`url(#${uid}ground)`} />
      <polygon points="144,114 176,114 286,200 34,200" fill={P.ballast} opacity="0.9" />
      {rails}
      <line x1="156" y1="114" x2="70" y2="200" stroke={P.rail} strokeWidth="2.4" opacity="0.8" /><line x1="164" y1="114" x2="250" y2="200" stroke={P.rail} strokeWidth="2.4" opacity="0.8" />
      {special && <ellipse cx="160" cy="168" rx="122" ry="56" fill="#ffb03a" opacity="0.35" filter="none" />}
      <ellipse cx="160" cy="198" rx="96" ry="9" fill="#000" opacity="0.45" />
      <g clipPath={`url(#${uid}clip)`}>
        <rect x="60" y="50" width="200" height="160" fill={`url(#${uid}body)`} />
        {special ? (
          <>
            <path d="M64 122 Q160 104 256 122 L256 138 Q160 120 64 138 Z" fill={P.band} />
            <path d="M64 122 Q160 104 256 122 L256 127 Q160 109 64 127 Z" fill={P.band2} />
            <path d="M70 142 Q160 126 250 142 L250 145 Q160 129 70 145 Z" fill={P.band2} opacity="0.65" />
            <path d="M84 100 C70 130 68 170 72 200 L92 200 C88 166 92 128 104 100 Z" fill="#e2001a" opacity="0.6" />
            <path d="M236 100 C250 130 252 170 248 200 L228 200 C232 166 228 128 216 100 Z" fill="#e2001a" opacity="0.6" />
            <rect x="60" y="182" width="200" height="22" fill="#07090c" opacity="0.9" />
          </>
        ) : (
          <>
            <path d={ic ? 'M68 134 Q160 118 252 134 L252 151 Q160 135 68 151 Z' : 'M68 133 Q160 117 252 133 L252 145 Q160 129 68 145 Z'} fill={P.band} />
            <path d={ic ? 'M68 151 Q160 135 252 151 L252 154 Q160 138 68 154 Z' : 'M68 145 Q160 129 252 145 L252 147.5 Q160 131.5 68 147.5 Z'} fill={P.band2} opacity="0.6" />
            <rect x="60" y="176" width="200" height="30" fill="#1b2228" opacity="0.94" />
          </>
        )}
        <path d={shield} fill={`url(#${uid}glass)`} />
        <g clipPath={`url(#${uid}shield)`}>
          <polygon points="118,84 144,84 116,140 104,140" fill="#fff" opacity="0.15" />
          <polygon points="196,84 208,84 186,140 178,140" fill="#fff" opacity="0.08" />
          {special && <><circle cx="136" cy="104" r="0.9" fill="#fff8e4" /><circle cx="172" cy="100" r="0.7" fill="#fff8e4" /><circle cx="190" cy="112" r="0.8" fill="#fff8e4" /><circle cx="152" cy="116" r="0.6" fill="#fff8e4" /></>}
        </g>
        <path d={shield} fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="1.3" />
        <path d="M155 135 L132 96 M165 135 L188 97" stroke="#080c10" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <rect x="126" y="65" width="68" height="13" rx="2.5" fill="#07090c" stroke="#ffffff" strokeOpacity="0.2" />
      <text x="160" y="74.2" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="700" fontSize="7.6" fill="#ffd05a">{special ? 'SPEZIAL · 1.000.000' : `${train.badge} → MÜNCHEN`}</text>
      {special ? (
        <>
          <path d="M100 143 L114 137 L124 143 L109 151 Z" fill="#fff7e0" /><path d="M220 143 L206 137 L196 143 L211 151 Z" fill="#fff7e0" />
          <rect x="94" y="156" width="132" height="2" fill="#ffd231" opacity="0.85" />
        </>
      ) : (
        <>
          <rect x="86" y={ic ? 130 : 132} width="19" height="8" rx="4" fill="#f6fcff" /><rect x="215" y={ic ? 130 : 132} width="19" height="8" rx="4" fill="#f6fcff" />
          <circle cx="95" cy="168" r="3.4" fill="#fff3d2" /><circle cx="225" cy="168" r="3.4" fill="#fff3d2" />
        </>
      )}
      <rect x="149" y={special ? 154 : 157} width="22" height="17" rx="2" fill="#e2001a" stroke={special ? '#ffd231' : 'none'} strokeWidth="1.2" />
      <text x="160" y="167.6" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="800" fontSize="12" fill="#fff">DB</text>
      {special && <text x="160" y="186" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="700" fontSize="12" fill="#ffd45c">1.000.000 km/h</text>}
      <path d={body} fill="none" stroke={special ? '#ffd231' : '#ffffff'} strokeOpacity={special ? 0.35 : 0.5} strokeWidth="1.2" />
    </svg>
  )
}
