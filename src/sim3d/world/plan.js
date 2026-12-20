// Streckenplan: ordnet Bahnhöfe, Städte, Dörfer, Flüsse, Seen, Brücken, Windräder
// und Wahrzeichen deterministisch entlang der echten Streckenachse an.
// Reines JS (kein Three) – Grundlage für Weltabschnitte, HUD und Prüfskripte.
import { LINES, STATIONS } from './geo.js'
import { getAlignment, platformLengthFor } from './alignment.js'
import { CHUNK } from '../config.js'
import { clamp, hash, hashCode, mulberry32, smoothstep } from './noise.js'

const PLAN_CACHE = new Map()

export function riverS(r, d) {
  return r.sR + d * Math.tan(r.angle)
    + Math.sin(d * 0.0045 + r.phase) * r.meander
    + Math.sin(d * 0.0016 + r.phase * 2.3) * r.meander * 1.9
}
export function lakeDist(l, s, d) {
  const x = (s - l.sL) / l.rx, y = (d - l.d) / l.rz
  return x * x + y * y
}

/** Wassereinfluss an (s, d): w = 0..1 (1 = Flussbett/Seemitte). */
export function waterInfluence(plan, s, d) {
  let best = null
  if (Math.abs(d) < 1150) {
    for (const r of plan.rivers) {
      const dist = Math.abs(s - riverS(r, d)) * Math.cos(r.angle)
      const half = r.width / 2
      if (dist < half + 52) {
        const w = 1 - smoothstep(half - 3, half + 52, dist)
        if (!best || w > best.w) best = { w, kind: 'river', depth: r.depth }
      }
    }
  }
  for (const l of plan.lakes) {
    const e = lakeDist(l, s, d)
    if (e < 1.32) {
      const w = 1 - smoothstep(0.76, 1.3, e)
      if (w > 0.002 && (!best || w > best.w)) best = { w, kind: 'lake', depth: 4.6 }
    }
  }
  return best
}

/** Weltkoordinate (x, z) für Bogenlänge s und Querabstand d. */
export function worldAtSD(align, s, d) {
  const p = align.poseAt(s)
  return { x: p.x + Math.cos(p.h) * d, z: p.z + Math.sin(p.h) * d }
}

export const RANK_RADIUS = { metro: 520, hbf: 380, bhf: 240, halt: 90 }

function buildPlan(lineId) {
  const line = LINES[lineId]
  if (!line) throw new Error('Unbekannte Strecke: ' + lineId)
  const align = getAlignment(lineId)
  const total = align.totalLen
  const stations = align.stations
  const rng = mulberry32(hashCode(lineId) + 1337)

  // ---------- Flüsse und Seen ----------
  const rivers = (line.rivers || []).map((r, i) => {
    const st = stations[align.idxOfWp.get(r.near)]
    const sR = clamp((st ? st.sM : total * 0.5) + r.offset, align.leadIn + 120, total - 260)
    return {
      id: 'river-' + i, name: r.name, sR, width: r.width, angle: r.angle, depth: 4.4,
      phase: rng() * 6.283, meander: 18 + rng() * 26,
    }
  })
  const lakes = (line.lakes || []).map((l, i) => {
    const st = stations[align.idxOfWp.get(l.near)]
    return {
      id: 'lake-' + i, name: l.name, sL: clamp(st.sM + l.offset, 300, total - 300),
      d: l.d, rx: l.rx, rz: l.rz,
    }
  })

  // ---------- Bahnhofsbereiche ----------
  const stationZones = stations.map(st => {
    const pl = platformLengthFor(st)
    return { s0: st.sM - 44, s1: st.sM + pl + 46, pl, st }
  })
  const inStationZone = (s, margin = 0) => stationZones.some(z => s > z.s0 - margin && s < z.s1 + margin)

  // ---------- Siedlungen ----------
  const settlements = []
  const overlaps = (sC, dC, Rs, Rd) => settlements.some(o =>
    Math.abs(o.sC - sC) < (o.Rs + Rs) * 0.72 && Math.abs(o.dC - dC) < (o.Rd + Rd) * 0.72)
  const blockedByWater = (sC, dC, Rs, Rd) => {
    for (const r of rivers) {
      if (Math.abs(sC - riverS(r, dC)) * Math.cos(r.angle) < r.width / 2 + 42 + Rd * 0.45) return true
    }
    for (const l of lakes) {
      const x = (sC - l.sL) / (l.rx + Rs * 0.5 + 25), y = (dC - l.d) / (l.rz + Rd * 0.5 + 25)
      if (x * x + y * y < 1) return true
    }
    return false
  }
  const pushSettlement = (o) => {
    if (overlaps(o.sC, o.dC, o.Rs, o.Rd)) return false
    if (blockedByWater(o.sC, o.dC, o.Rs, o.Rd)) return false
    if (Math.abs(o.dC) + o.Rd > 450) return false
    const s0 = o.sC - o.Rs - 14, s1 = o.sC + o.Rs + 14
    settlements.push({ ...o, s0, s1 })
    return true
  }

  // Stadtsiedlungen an jedem Bahnhof
  for (const st of stations) {
    const R = RANK_RADIUS[st.rank] || 200
    const pl = platformLengthFor(st)
    const seed = hash(hashCode(st.id) * 0.017 + 3.1) * 1000
    if (st.rank === 'halt') {
      pushSettlement({ kind: 'village', sC: st.sM + 95, dC: 86, Rs: 118, Rd: 72, density: 0.62, seed, stationId: st.id, side: 1 })
      pushSettlement({ kind: 'hamlet', sC: st.sM + 40, dC: -84, Rs: 62, Rd: 48, density: 0.5, seed: seed + 11, stationId: st.id, side: -1 })
    } else {
      // Stadtgebiete liegen zwischen Bahnhofsvorplatz (34 m) und dem Rand des
      // bebauten Geländestreifens (440 m). Die Ausdehnung entlang der Strecke ist größer
      // als die quer dazu – so entstehen lange, glaubwürdige Stadtbänder beidseits der Gleise.
      const Rs1 = Math.min(560, R * 1.28), Rd1 = Math.min(205, R * 0.62)
      const sC = st.sM + pl * 0.44
      pushSettlement({ kind: 'city', sC, dC: 34 + Rd1, Rs: Rs1, Rd: Rd1, density: 1, seed, stationId: st.id, side: 1, rank: st.rank })
      const Rs2 = Math.min(460, R * 1.02), Rd2 = Math.min(180, R * 0.5)
      pushSettlement({ kind: 'city', sC: st.sM + pl * 0.4, dC: -(34 + Rd2), Rs: Rs2, Rd: Rd2, density: 0.88, seed: seed + 7, stationId: st.id, side: -1, rank: st.rank })
    }
  }
  const cities = settlements.slice()
  const nearCity = (s, margin) => cities.some(c => s > c.s0 - margin && s < c.s1 + margin)

  // Dörfer, Weiler und Bauernhöfe zwischen den Bahnhöfen
  {
    let s = align.leadIn + 520
    while (s < total - 420) {
      const P = align.profileAt(s)
      const dens = clamp(P.settleDensity ?? 0.5, 0, 1.4)
      const roll = rng()
      if (roll < dens * 0.9 && !inStationZone(s, 150)) {
        const side = rng() > 0.5 ? 1 : -1
        const typeRoll = rng()
        if (typeRoll < 0.3) {
          // Bauernhof
          pushSettlement({ kind: 'farm', sC: s, dC: side * (110 + rng() * 190), Rs: 52, Rd: 42, density: 1, seed: rng() * 1000, side })
        } else {
          const Rs = 54 + rng() * 66
          const dC = side * (72 + Rs * 0.7 + rng() * 120)
          pushSettlement({ kind: Rs > 78 ? 'village' : 'hamlet', sC: s, dC, Rs, Rd: Rs * 0.72, density: 0.62 + rng() * 0.3, seed: rng() * 1000, side })
        }
      }
      s += 330 + rng() * 520
    }
  }

  // ---------- Wahrzeichen großer Städte ----------
  const landmarks = []
  for (const st of stations) {
    if (!st.landmark) continue
    const pl = platformLengthFor(st)
    const off = st.landmark === 'tv' ? 190 : st.landmark === 'skyline' ? 210 : 200
    const d = st.landmark === 'castle' ? 230 : 178
    landmarks.push({ id: 'lm-' + st.id, type: st.landmark, stationId: st.id, sM: st.sM + Math.min(pl * 0.55, off + 30), d, seed: hash(hashCode(st.id) + 5) * 1000 })
  }

  // ---------- Straßenüberführungen ----------
  const overpasses = []
  {
    let s = stations[0].sM + platformLengthFor(stations[0]) + 260
    while (s < total - 420) {
      const ok = !inStationZone(s, 110)
        && rivers.every(r => Math.abs(s - r.sR) > r.width + 150)
        && lakes.every(l => lakeDist(l, s, 0) > 3 || Math.abs(s - l.sL) > l.rx + 120)
      if (ok) overpasses.push({ sM: s, angle: (rng() - 0.5) * 0.16, width: 7.4 })
      s += 1500 + rng() * 1200
    }
  }

  // ---------- Windräder ----------
  const turbines = []
  {
    let s = align.leadIn + 900
    while (s < total - 520) {
      const P = align.profileAt(s)
      const p = P.windTurbine ?? 0
      if (p > 0.02 && rng() < p * 0.75) {
        const side = rng() > 0.5 ? 1 : -1
        const d = side * (150 + rng() * 220)
        const sT = s + rng() * 260
        const nearSettle = settlements.some(o => sT > o.s0 - 30 && sT < o.s1 + 30 && Math.abs(d - o.dC) < o.Rd + 40)
        const nearRiver = rivers.some(r => Math.abs(sT - riverS(r, d)) * Math.cos(r.angle) < r.width / 2 + 26)
        const nearLake = lakes.some(l => lakeDist(l, sT, d) < 1.5)
        if (!nearSettle && !nearRiver && !nearLake && !inStationZone(sT, 60) && Math.abs(d) < 400) {
          turbines.push({ sM: sT, d, size: 0.82 + rng() * 0.38, yaw: rng() * 6.283 })
        }
      }
      s += 560 + rng() * 420
    }
  }

  // ---------- Abschnitts-Zuordnung (gecacht) ----------
  let chunkCache = new Map()
  function chunkData(idx) {
    if (chunkCache.has(idx)) return chunkCache.get(idx)
    const a = idx * CHUNK, b = a + CHUNK
    const stationsHere = []
    for (const z of stationZones) {
      if (z.s1 > a - 2 && z.s0 < b + 2) stationsHere.push(z)
    }
    const data = {
      stations: stationsHere,
      settlements: settlements.filter(o => o.s1 > a && o.s0 < b),
      rivers: rivers.filter(r => {
        const half = r.width / 2 + 60
        return Math.abs(riverS(r, 0) - (a + b) / 2) < half + CHUNK + Math.abs(Math.tan(r.angle)) * 100 && Math.abs(r.sR - (a + b) / 2) < 1200
      }),
      lakes: lakes.filter(l => Math.abs(l.sL - (a + b) / 2) < l.rx + CHUNK + 40),
      bridgeRivers: rivers.filter(r => b > r.sR - r.width / 2 / Math.cos(r.angle) - 26 && a < r.sR + r.width / 2 / Math.cos(r.angle) + 26),
      overpasses: overpasses.filter(o => o.sM > a - 14 && o.sM < b + 14),
      landmarks: landmarks.filter(l => l.sM > a - 70 && l.sM < b + 70),
      turbines: turbines.filter(t => t.sM >= a && t.sM < b),
    }
    chunkCache.set(idx, data)
    return data
  }

  return {
    lineId, line, align, total, chunk: CHUNK,
    stations, stationZones, settlements, cities, rivers, lakes, landmarks, overpasses, turbines,
    chunkData, inStationZone,
    profileAt: align.profileAt,
    poseAt: align.poseAt,
    gradientAtM: align.gradientAtM,
    worldAtSD: (s, d) => worldAtSD(align, s, d),
    clearCache() { chunkCache = new Map() },
  }
}

export function getRoutePlan(lineOrId) {
  const id = typeof lineOrId === 'string' ? lineOrId : lineOrId?.id
  if (!LINES[id]) return getRoutePlan('nord-sued')
  if (!PLAN_CACHE.has(id)) PLAN_CACHE.set(id, buildPlan(id))
  return PLAN_CACHE.get(id)
}
