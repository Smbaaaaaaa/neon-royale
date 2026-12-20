// Streckenplan: ordnet Bahnhöfe, Städte, Dörfer, Flüsse, Seen, Brücken, Windräder
// und Wahrzeichen deterministisch entlang der echten Streckenachse an.
// Reines JS (kein Three) – Grundlage für Weltabschnitte, HUD und Prüfskripte.
import { LINES, STATIONS } from './geo.js'
import { getAlignment, platformLengthFor, riverS } from './alignment.js'
import { CHUNK } from '../config.js'
import { clamp, hash, hashCode, mulberry32, smoothstep } from './noise.js'

const PLAN_CACHE = new Map()

export { riverS }
export function lakeDist(l, s, d) {
  const x = (s - l.sL) / l.rx, y = (d - l.d) / l.rz
  return x * x + y * y
}

// ---------- Tunnel: Lage, Höhenkamm über der Röhre ----------
// Die Röhre liegt in einem bewaldeten Höhenkamm. Direkt hinter dem Portal (GAP) beginnt
// der Kamm in voller Breite über der Röhre; außerhalb der Röhre läuft der Hang seitlich
// vor dem Portal aus. So bleibt die Portalöffnung frei und der Berg liegt trotzdem über der Röhre.
export const TUNNEL_RIM = 5.2 // halbe Breite des Kamms über der Röhre (= Beginn der äußeren Geländebänder)
export const TUNNEL_GAP = 0.6 // Abstand zwischen Portalwand und Beginn des Kamms
const TUNNEL_INNER_RAMP = 72 // Länge, über die der Kamm hinter dem Portal seine volle Höhe erreicht
const TUNNEL_SIDE_RAMP = 56 // Vorlauf des Hügelfußes neben dem Portal
const TUNNEL_PORTAL_CREST = 10.6 // Höhe des Kamms am Portal (wird von der Portalwand verdeckt)
const TUNNEL_SIDE_LATERAL = 30 // Querabstand, bis zu dem der Hügel neben dem Portal aufläuft
export const TUNNEL_PORTAL_DEPTH = 1.7 // Dicke der Portalwand (halbe Tiefe = 0,85 m vor/nach der Portalfläche)
// Wasserspiegel relativ zum örtlichen Gleis (Fluss bzw. See); das Flussbett liegt 4,4 m tiefer.
export const WATER_RIVER_DROP = 1.66
export const WATER_LAKE_DROP = 1.70

/** Geländestützstellen eines Abschnitts im Bereich eines Tunnels (inklusive Portalvorder- und -rückseite). */
export function tunnelTerrainColumns(t, cs, chunk) {
  const out = []
  const add = (s) => { const u = s - cs; if (u > 0.05 && u < chunk - 0.05) out.push(u) }
  const a0 = t.s0 + TUNNEL_GAP, a1 = t.s1 - TUNNEL_GAP, hw = TUNNEL_PORTAL_DEPTH / 2
  // Portalvorder- und -rückseite: außerhalb liegt normaler Boden, innerhalb der Kamm,
  // dazwischen verdeckt die Portalwand die Naht.
  add(t.s0 - hw); add(t.s0 + hw); add(t.s1 - hw); add(t.s1 + hw)
  add(a0); add(a1)
  for (const d of [7, 20, 38, 56, 72]) { add(a0 + d); add(a1 - d) }
  add(t.s0 - 30); add(t.s1 + 30)
  return out
}

/**
 * Kammfläche über dem Gleis (|d| < 5,2 m): normaler Boden außerhalb des Tunnels, Kamm
 * zwischen den Portalrückseiten; Felder in der Portalwand oder über die Naht werden ausgelassen.
 */
export function tunnelLidAllows(sA, sB, tunnels) {
  // Toleranz größer als der Stützstellen-Mindestabstand (0,08 m): Portalstützstellen, die
  // sehr dicht an einer 4-m-Rasterstütze liegen, werden zusammengefasst; die kleine
  // Abweichung verschwindet in der 1,7 m dicken Portalwand.
  const eps = 0.1, hw = TUNNEL_PORTAL_DEPTH / 2
  for (const t of tunnels || []) {
    if (sB <= t.s0 - hw + eps || sA >= t.s1 + hw - eps) continue // ganz außerhalb
    if (sA >= t.s0 + hw - eps && sB <= t.s1 - hw + eps) return true // ganz auf dem Kamm
    return false
  }
  return true
}

export function tunnelAt(plan, s, margin = 0) {
  const list = plan?.tunnels || []
  for (let i = 0; i < list.length; i++) {
    const t = list[i]
    if (s >= t.s0 - margin && s <= t.s1 + margin) return t
  }
  return null
}

/** Höhe des Tunnel-Hügels über dem normalen Gelände an (s, d) in Metern. */
export function tunnelHillAt(plan, s, d) {
  const list = plan?.tunnels
  if (!list || !list.length) return 0
  const ad = Math.abs(d)
  let best = 0
  for (let i = 0; i < list.length; i++) {
    const t = list[i]
    const fade = t.fade ?? 56
    if (ad > fade || s < t.s0 - TUNNEL_SIDE_RAMP - 6 || s > t.s1 + TUNNEL_SIDE_RAMP + 6) continue
    const a0 = t.s0 + TUNNEL_GAP, a1 = t.s1 - TUNNEL_GAP
    const portalC = Math.min(0.5, TUNNEL_PORTAL_CREST / t.height)
    let cover = 0, lateral = 1
    if (s >= a0 && s <= a1) {
      const inRamp = smoothstep(0, TUNNEL_INNER_RAMP, s - a0)
      const outRamp = smoothstep(0, TUNNEL_INNER_RAMP, a1 - s)
      cover = portalC + (1 - portalC) * Math.min(inRamp, outRamp)
    } else if (ad > TUNNEL_RIM) {
      if (s < a0) cover = portalC * smoothstep(t.s0 - TUNNEL_SIDE_RAMP, a0, s)
      else cover = portalC * (1 - smoothstep(a1, t.s1 + TUNNEL_SIDE_RAMP, s))
      // Neben dem Portal läuft der Hügel seitlich aus, statt als hohe Wand direkt am Gleis zu stehen.
      lateral = smoothstep(TUNNEL_RIM + 1.0, TUNNEL_SIDE_LATERAL, ad)
    }
    if (cover <= 0 || lateral <= 0) continue
    const cross = ad <= TUNNEL_RIM ? 1 : 1 - smoothstep(TUNNEL_RIM + 1.0, fade, ad)
    // Natürliche Höhenschwankung des Kamms (deterministisch, an der Naht Kamm/Hang identisch)
    const w1 = 0.5 + 0.5 * Math.sin(s * 0.011 + t.seed * 9.1)
    const w2 = 0.5 + 0.5 * Math.sin(s * 0.027 + ad * 0.05 + t.seed * 4.7)
    const relief = 0.86 + 0.24 * (0.62 * w1 + 0.38 * w2)
    best = Math.max(best, t.height * cover * cross * lateral * relief)
  }
  return best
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
  // Lage, Mäander und Brückenbereich kommen aus der Streckenachse (alignment.js).
  // Die Zufallsfolge wird wie zuvor fortgeführt, damit die Lage der Siedlungen stabil bleibt.
  const rivers = align.rivers
  for (let i = 0; i < rivers.length; i++) { rng(); rng() }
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
  const tunnels = align.tunnels || []
  const inTunnelZone = (s, margin = 0) => tunnels.some(t => s > t.s0 - margin && s < t.s1 + margin)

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
    // Keine Häuser in Tunnel, Portal oder auf dem Tunnelhügel
    if (tunnels.some(t => s1 > t.s0 - 28 && s0 < t.s1 + 28)) return false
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
      // Klappt eine Seite nicht (Fluss, Überlappung mit Nachbarort), wird sie kleiner versucht.
      const pushCity = (side, sC, Rs, Rd, density, sd) => {
        for (const k of [1, 0.8, 0.62]) {
          const rS = Rs * k, rD = Math.min(205, Rd * k)
          if (pushSettlement({ kind: 'city', sC, dC: side * (34 + rD), Rs: rS, Rd: rD, density, seed: sd, stationId: st.id, side, rank: st.rank })) return true
        }
        return false
      }
      const Rs1 = Math.min(560, R * 1.28), Rd1 = Math.min(205, R * 0.62)
      pushCity(1, st.sM + pl * 0.44, Rs1, Rd1, 1, seed)
      const Rs2 = Math.min(460, R * 1.02), Rd2 = Math.min(180, R * 0.5)
      pushCity(-1, st.sM + pl * 0.4, Rs2, Rd2, 0.88, seed + 7)
    }
  }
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
      const ok = !inStationZone(s, 110) && !inTunnelZone(s, 36)
        && rivers.every(r => s < r.bridgeS0 - 36 || s > r.bridgeS1 + 36)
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
        if (!nearSettle && !nearRiver && !nearLake && !inStationZone(sT, 60) && !inTunnelZone(sT, 40) && Math.abs(d) < 400) {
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
      bridgeRivers: rivers.filter(r => b > r.bridgeS0 - 2 && a < r.bridgeS1 + 2),
      overpasses: overpasses.filter(o => o.sM > a - 14 && o.sM < b + 14),
      landmarks: landmarks.filter(l => l.sM > a - 70 && l.sM < b + 70),
      turbines: turbines.filter(t => t.sM >= a && t.sM < b),
      tunnels: tunnels.filter(t => b > t.s0 - TUNNEL_SIDE_RAMP - 8 && a < t.s1 + TUNNEL_SIDE_RAMP + 8),
    }
    chunkCache.set(idx, data)
    return data
  }

  return {
    lineId, line, align, total, chunk: CHUNK,
    stations, stationZones, settlements, rivers, lakes, landmarks, overpasses, turbines, tunnels,
    chunkData, inStationZone, inTunnelZone, tunnelAt: (s, margin = 0) => tunnelAt({ tunnels }, s, margin),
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
