// Fahrzeug- und Streckendaten für die Oberfläche.
// Die Strecken selbst stammen aus den echten Geodaten (src/sim3d/world/geo.js):
// Länge und Halteabstände werden aus der 1:10-Streckenachse berechnet.
import { LINES, LINE_REAL_KM } from '../sim3d/world/geo.js'
import { getAlignment } from '../sim3d/world/alignment.js'

export const TRAINS = [
  {
    id: 'ice4', badge: 'ICE', name: 'ICE 4', service: 'Baureihe 412', number: '9012',
    tagline: 'Das Rückgrat des Fernverkehrs.',
    description: 'Der universelle Flaggschiffzug: leise, geräumig und made in Germany.',
    maxSpeed: 250, accel: 16, brake: 24, coast: 1.2, timeScale: 1, worldSpeed: 70,
    livery: 'ice', length: '346 m', seats: '918', power: '9.500 kW',
  },
  {
    id: 'ice3', badge: 'ICE', name: 'ICE 3', service: 'Baureihe 403', number: '3718',
    tagline: 'Schnellster Regelzug der DB.',
    description: '320 km/h, aerodynamische Nase und das Zeug zum Rekordhalter.',
    maxSpeed: 320, accel: 18, brake: 26, coast: 1.2, timeScale: 1, worldSpeed: 89,
    livery: 'ice', length: '200 m', seats: '392', power: '8.000 kW',
  },
  {
    id: 'ic2', badge: 'IC', name: 'IC 2', service: 'Intercity 2', number: '2860',
    tagline: 'Doppelstock für jede Region.',
    description: 'Der zuverlässige Klassiker. Gemütlich über Land und durch die Flusstäler.',
    maxSpeed: 160, accel: 11, brake: 20, coast: 1.2, timeScale: 1, worldSpeed: 46,
    livery: 'ic', length: '256 m', seats: '468', power: '4.000 kW',
  },
  {
    id: 'spezial', badge: 'SPZ', name: 'ICE Spezial', service: 'Sonderfahrt', number: '0001',
    tagline: 'Eine Million Stundenkilometer.',
    description: 'Der schnellste Zug der Welt. In 1,3 Sekunden auf Rekordtempo – halte gut fest.',
    maxSpeed: 1000000, accel: 800000, brake: 800000, coast: 5000, timeScale: 1, worldSpeed: 160000,
    livery: 'spezial', length: '1.024 m', seats: '–', power: 'Sondergenehmigung', special: true,
  },
]

function buildRoute(line) {
  const align = getAlignment(line.id)
  const stations = align.stations.map(st => ({
    id: st.id, name: st.name, short: st.short, km: +st.km.toFixed(3), platform: st.platform,
    map: st.map, rank: st.rank, lat: st.lat, lon: st.lon, sM: st.sM,
  }))
  const from = stations[0], to = stations[stations.length - 1]
  const lengthKm = +align.lengthKm.toFixed(3)
  // Sichtbares Höhenprofil für die Fahrtenanzeige: Höhe über dem Startbahnhof entlang der Strecke
  const baseH = align.heightAt(align.firstStationS)
  const PROF_N = 120
  const hs = []
  for (let i = 0; i <= PROF_N; i++) hs.push(align.heightAt(align.firstStationS + (i / PROF_N) * lengthKm * 1000) - baseH)
  const hMin = Math.min(0, ...hs), hMax = Math.max(0, ...hs)
  const hRange = Math.max(20, hMax - hMin)
  const profX = (km) => 1.5 + Math.max(0, Math.min(1, km / lengthKm)) * 97
  const profY = (h) => 4 + 32 * (1 - (h - hMin) / hRange)
  const profAt = (km) => {
    const f = Math.max(0, Math.min(1, km / lengthKm)) * PROF_N
    const i = Math.min(PROF_N - 1, Math.floor(f)), t = f - i
    return { x: profX(km), y: profY(hs[i] + (hs[i + 1] - hs[i]) * t) }
  }
  const elevation = {
    samples: hs.map((h, i) => ({ km: (i / PROF_N) * lengthKm, h, x: profX((i / PROF_N) * lengthKm), y: profY(h) })),
    min: hMin, max: hMax,
    heightAtKm: (km) => {
      const f = Math.max(0, Math.min(1, km / lengthKm)) * PROF_N
      const i = Math.min(PROF_N - 1, Math.floor(f)), t = f - i
      return hs[i] + (hs[i + 1] - hs[i]) * t
    },
    pointAtKm: profAt,
    tunnels: align.tunnels.map(t => ({
      name: t.name,
      fromKm: (t.s0 - align.firstStationS) / 1000,
      toKm: (t.s1 - align.firstStationS) / 1000,
      x: profX((t.s0 - align.firstStationS) / 1000),
      w: profX((t.s1 - align.firstStationS) / 1000) - profX((t.s0 - align.firstStationS) / 1000),
    })),
  }
  return {
    id: line.id, line: line.line, name: line.name, region: line.region,
    fromShort: line.fromShort, toShort: line.toShort, from: from.name, to: to.name,
    theme: line.theme, seed: line.seed, description: line.description,
    stations, lengthKm, realKm: LINE_REAL_KM[line.id] || Math.round(lengthKm * 10),
    cruiseMinutes: lengthKm / 250 * 60 + stations.length * 2,
    mapPath: 'M ' + stations.map(s => s.map.join(' ')).join(' L '),
    scale: 10,
    gradientProfile: { grades: align.grades, stepKm: align.gradeStep },
    elevation,
  }
}

export const ROUTES = Object.values(LINES).map(buildRoute)

export const GERMANY_PATH = 'M 157 23 L 184 50 L 228 44 L 208 72 L 264 61 L 316 39 L 348 72 L 356 105 L 362 157 L 356 190 L 380 223 L 372 237 L 320 264 L 268 270 L 308 347 L 318 365 L 300 413 L 296 424 L 236 429 L 188 429 L 160 418 L 84 421 L 92 396 L 116 341 L 120 314 L 108 286 L 46 300 L 60 330 L 36 314 L 24 243 L 52 220 L 28 184 L 16 179 L 60 162 L 68 121 L 68 99 L 104 91 L 128 73 L 136 66 L 140 39 Z'

// Themen des 2D-Fallbacks (unverändert)
export const THEMES = {
  nord: {
    skyTop: '#4f8fc8', skyMid: '#9ec6e2', skyBot: '#f3d9bf', sun: '#ffe5b8', sunX: 0.72, sunY: 0.17,
    hillFar: '#90a8ba', hillNear: '#5d8071', fieldA: '#6f9b54', fieldB: '#8aa95d', fieldC: '#547a4a',
    forest: '#2f5c43', leafA: '#3b6f48', leafB: '#5b873f', leafC: '#2b553a', leafD: '#8a9b46',
    trunk: '#4b3a2c', house: '#ece2d0', roof: '#94503e', block: '#b7a89a', blockDark: '#7e736b',
    ballastTop: '#81817b', ballastBot: '#4b4e50', rail: '#dbe1e4', railSide: '#7c858a',
    platform: '#c7c9c7', skyline: '#41596b', wind: true, skylineType: 'coast', alps: false, city: 0.75,
  },
  west: {
    skyTop: '#4a7fbb', skyMid: '#93b7da', skyBot: '#f1d2b9', sun: '#ffddb0', sunX: 0.2, sunY: 0.18,
    hillFar: '#8594aa', hillNear: '#566d76', fieldA: '#77924f', fieldB: '#9a9e58', fieldC: '#59784a',
    forest: '#345443', leafA: '#3e6847', leafB: '#66823f', leafC: '#2e4f3c', leafD: '#96954c',
    trunk: '#4b3a2c', house: '#e7dfd2', roof: '#7e4a41', block: '#b9aca0', blockDark: '#716b68',
    ballastTop: '#7d7c78', ballastBot: '#4a4c50', rail: '#d8dfe3', railSide: '#778086',
    platform: '#c4c7c8', skyline: '#3d4e63', wind: true, skylineType: 'west', alps: false, city: 1.35,
  },
  alpen: {
    skyTop: '#3f86cf', skyMid: '#90c0e4', skyBot: '#dcebf1', sun: '#fff2cf', sunX: 0.68, sunY: 0.14,
    hillFar: '#8fa5c2', hillNear: '#4f7565', fieldA: '#6f9d55', fieldB: '#8eaf60', fieldC: '#4f7c4d',
    forest: '#2d5a45', leafA: '#3a6d49', leafB: '#5c8940', leafC: '#2a5540', leafD: '#7f9845',
    trunk: '#4b3a2c', house: '#f0e8da', roof: '#74483c', block: '#c2b6a6', blockDark: '#83796e',
    ballastTop: '#85847f', ballastBot: '#4d4f52', rail: '#dfe5e8', railSide: '#7f878c',
    platform: '#cdcfce', skyline: '#48617a', wind: false, skylineType: 'alpen', alps: true, city: 0.6,
  },
}
