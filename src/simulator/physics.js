// Eigenständiges Fahrphysik-Modul (Phase 4).
//
// Rechnet in SI-Einheiten (Meter, Sekunden, Newton, Watt) und ist unabhängig vom
// Zeitraffer der Strecke: Die Physik läuft immer in Echtzeit-Schritten (dt in Sekunden),
// der Zeitraffer (train.timeScale) skaliert nur Streckenfortschritt und Uhr.
//
// Modell:
//   - träge Masse inkl. rotierender Massen (Räder, Motoren, Getriebe),
//   - Zugkraft = min(maximale Zugkraft, Leistung / Geschwindigkeit),
//   - Fahrwiderstand = Rollwiderstand + Luftwiderstand (0,5 * rho * CdA * v²),
//   - Bremskraft als konstante Verzögerung auf die träge Masse,
//   - Steigung/Gefälle als Hangabtrieb m * g * sin(arctan(Neigung)),
//   - Bremsweg und Bremszeit werden aus demselben Modell numerisch berechnet.
//
// Hinweis zur Skalierung: Die Kräfte sind für den Zeitrafferbetrieb spieltauglich
// skaliert (deutlich stärker als beim realen Vorbild). Masse, Trägheit, Zugkraft,
// Leistung, Widerstand, Steigung und Bremsweg hängen aber physikalisch zusammen.

export const G = 9.81
const AIR_DENSITY = 1.2
const SUBSTEP_S = 0.05
const MAX_ZERO_TO_MAX_S = 600

export const PHYSICS_SPECS = {
  ice4: {
    massKg: 520000, rotatingMassFactor: 0.06,
    maxTractionN: 1400000, maxPowerW: 80000000,
    brakeDecelMs2: 3.4, aeroCdA: 18, rollingResistanceCoeff: 0.0025,
  },
  ice3: {
    massKg: 420000, rotatingMassFactor: 0.06,
    maxTractionN: 1250000, maxPowerW: 75000000,
    brakeDecelMs2: 3.6, aeroCdA: 14, rollingResistanceCoeff: 0.0025,
  },
  ic2: {
    massKg: 300000, rotatingMassFactor: 0.06,
    maxTractionN: 720000, maxPowerW: 28000000,
    brakeDecelMs2: 2.9, aeroCdA: 16, rollingResistanceCoeff: 0.0028,
  },
  spezial: {
    // Sondermodus: enorme Kräfte, damit 1.000.000 km/h in gut einer Sekunde erreicht
    // und wieder gebremst werden können. Masse und Trägheit bleiben Teil des Modells.
    massKg: 520000, rotatingMassFactor: 0.06,
    maxTractionN: 1.25e11, maxPowerW: 4.0e16,
    brakeDecelMs2: 800000 / 3.6, aeroCdA: 0, rollingResistanceCoeff: 0,
    constantResistanceN: 5000 / 3.6 * 520000 * 1.06, special: true,
  },
}

export function getPhysicsSpec(train) {
  return PHYSICS_SPECS[train?.id] || PHYSICS_SPECS.ice4
}

export function effectiveMassKg(train) {
  const spec = getPhysicsSpec(train)
  return spec.massKg * (1 + spec.rotatingMassFactor)
}

/**
 * Neigungsprofil in Promille (positiv = bergauf).
 * Mit echten Streckendaten kommt das Profil aus den Bahnhofshöhen der Geo-Strecke
 * (route.gradientProfile, siehe src/sim3d/world/alignment.js). Ohne Profil gilt die
 * bisherige deterministische Ersatzfunktion nach Landschaftsthema.
 */
export function gradientAt(distanceM, route) {
  const gp = route?.gradientProfile
  if (gp && gp.grades && gp.grades.length > 1) {
    const last = gp.grades.length - 1
    const km = Math.max(0, Math.min(last * gp.stepKm, Math.max(0, distanceM) / 1000))
    const f = km / gp.stepKm, i = Math.floor(f), t = f - i
    return gp.grades[i] * (1 - t) + gp.grades[Math.min(last, i + 1)] * t
  }
  const theme = route?.theme || 'nord'
  const amp = theme === 'alpen' ? 22 : theme === 'west' ? 14 : 9
  const seed = route?.seed ?? 1
  const d = Math.max(0, distanceM)
  const ramp = smoothstep(0, 1200, d) // Bahnhofsbereich bleibt eben
  const raw = 0.55 * Math.sin(d * 0.00042 + seed * 1.7)
    + 0.30 * Math.sin(d * 0.0011 + seed * 4.1)
    + 0.15 * Math.sin(d * 0.0027 + seed * 2.3)
  return ramp * amp * raw
}

/** Verfügbare Zugkraft in Newton (leistungs- und zugkraftbegrenzt). */
export function tractionForceN(train, speedMs) {
  const spec = getPhysicsSpec(train)
  const v = Math.max(0.5, speedMs)
  return Math.min(spec.maxTractionN, spec.maxPowerW / v)
}

/** Fahrwiderstand in Newton (Roll- und Luftwiderstand). */
export function resistanceForceN(train, speedMs) {
  const spec = getPhysicsSpec(train)
  if (spec.constantResistanceN != null) return spec.constantResistanceN
  const rolling = spec.rollingResistanceCoeff * spec.massKg * G
  const aero = 0.5 * AIR_DENSITY * spec.aeroCdA * speedMs * speedMs
  return rolling + aero
}

/** Bremskraft in Newton (konstante Verzögerung auf die träge Masse). */
export function brakingForceN(train) {
  const spec = getPhysicsSpec(train)
  return spec.brakeDecelMs2 * effectiveMassKg(train)
}

export function createPhysicsState() {
  return { speedMs: 0, distanceM: 0 }
}

/**
 * Integriert einen Zeitschritt in Echtzeit (nicht mit timeScale multiplizieren).
 * input: { power, brake, hold } – hold friert die Bewegung ein (z. B. Türschließvorgang).
 * opts: { gradientPermille, route } – ohne gradientPermille wird das Profil aus route/distanceM bestimmt.
 */
export function stepPhysics(state, train, input = {}, dt, opts = {}) {
  const spec = getPhysicsSpec(train)
  const maxMs = train.maxSpeed / 3.6
  const mEff = effectiveMassKg(train)
  const gradientPermille = opts.gradientPermille ?? gradientAt(state.distanceM, opts.route)
  const theta = Math.atan(gradientPermille / 1000)
  const gravityAlong = spec.massKg * G * Math.sin(theta) // positiv = bergauf
  const safeDt = Math.max(0, Math.min(1, dt || 0))
  const steps = Math.max(1, Math.ceil(safeDt / SUBSTEP_S))
  const h = safeDt / steps
  const v0 = state.speedMs
  let v = v0
  let dist = state.distanceM
  let tractionN = 0, brakeN = 0, resistN = 0, accel = 0, powerW = 0

  for (let i = 0; i < steps; i++) {
    const hold = !!input.hold
    const wantPower = !hold && !!input.power && !input.brake
    const wantBrake = !hold && !!input.brake && !input.power
    tractionN = wantPower ? tractionForceN(train, v) : 0
    brakeN = wantBrake ? brakingForceN(train) : 0
    resistN = hold ? 0 : resistanceForceN(train, v)

    let netN
    if (hold) {
      netN = 0
    } else if (v <= 1e-6) {
      v = 0
      if (wantBrake) {
        netN = 0
      } else {
        // Aus dem Stand: nur anfahren, wenn Zugkraft Widerstand und Gefälle übersteigt.
        const startN = tractionN - resistN - gravityAlong
        netN = startN > 0 ? startN : 0
      }
    } else {
      netN = tractionN - brakeN - resistN - gravityAlong
    }
    const a = netN / mEff
    let vNext = v + a * h
    if (vNext < 0) vNext = 0
    if (vNext > maxMs) vNext = maxMs
    if (!Number.isFinite(vNext)) vNext = v
    v = vNext
    dist += v * h
    powerW = tractionN * v
  }

  state.speedMs = v
  state.distanceM = dist
  accel = safeDt > 0 ? (v - v0) / safeDt : 0
  const brakeInfo = brakingInfo(v, train, gradientPermille)
  return {
    speedMs: v,
    speedKmh: v * 3.6,
    accelMs2: accel,
    tractionForceN: tractionN,
    brakingForceN: brakeN,
    resistanceForceN: resistN,
    gradientForceN: gravityAlong,
    gradientPermille,
    effectiveMassKg: mEff,
    powerW,
    brakingDistanceM: brakeInfo.distanceM,
    brakingTimeS: brakeInfo.timeS,
  }
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Numerische Bremsweg-Berechnung aus Geschwindigkeit, Bremskraft, Widerstand und Neigung. */
export function brakingInfo(speedMs, train, gradientPermille = 0) {
  const spec = getPhysicsSpec(train)
  const mEff = effectiveMassKg(train)
  const theta = Math.atan(gradientPermille / 1000)
  const gravityAlong = spec.massKg * G * Math.sin(theta)
  const v0 = Math.max(0, speedMs)
  if (v0 < 1e-6) return { distanceM: 0, timeS: 0, meanDecelMs2: 0 }
  const h = 0.05
  let v = v0, dist = 0, t = 0
  for (let i = 0; i < 40000 && v > 0.01; i++) {
    const resist = resistanceForceN(train, v)
    const decel = (brakingForceN(train) + resist + gravityAlong) / mEff
    if (!(decel > 1e-6)) return { distanceM: Infinity, timeS: Infinity, meanDecelMs2: 0 }
    const vNext = Math.max(0, v - decel * h)
    dist += (v + vNext) * 0.5 * h
    v = vNext
    t += h
  }
  return { distanceM: dist, timeS: t, meanDecelMs2: dist > 0 ? (v0 * v0) / (2 * dist) : 0 }
}

export function brakingDistanceM(speedMs, train, gradientPermille = 0) {
  return brakingInfo(speedMs, train, gradientPermille).distanceM
}

const zeroCache = new Map()
/** Beschleunigungszeit 0 → Höchstgeschwindigkeit auf ebener Strecke (Simulation). */
export function zeroToMaxSeconds(train) {
  const key = train?.id || 'ice4'
  if (zeroCache.has(key)) return zeroCache.get(key)
  const maxMs = train.maxSpeed / 3.6
  const state = createPhysicsState()
  let t = 0
  const dt = 0.02
  while (state.speedMs < maxMs - 0.02 && t < MAX_ZERO_TO_MAX_S) {
    stepPhysics(state, train, { power: true }, dt, { gradientPermille: 0 })
    t += dt
  }
  zeroCache.set(key, t)
  return t
}

const summaryCache = new Map()
/** Kennzahlen für Auswahlfenster und Anzeigen. */
export function getPhysicsSummary(train) {
  const key = train?.id || 'ice4'
  if (summaryCache.has(key)) return summaryCache.get(key)
  const spec = getPhysicsSpec(train)
  const maxMs = train.maxSpeed / 3.6
  const brake = brakingInfo(maxMs, train, 0)
  const summary = {
    massT: spec.massKg / 1000,
    effectiveMassT: effectiveMassKg(train) / 1000,
    tractionKN: spec.maxTractionN / 1000,
    powerMW: spec.maxPowerW / 1e6,
    brakeDecelMs2: spec.brakeDecelMs2,
    zeroToMaxS: zeroToMaxSeconds(train),
    brakingFromMaxM: brake.distanceM,
    brakingFromMaxS: brake.timeS,
    special: !!spec.special,
  }
  summaryCache.set(key, summary)
  return summary
}

// ---------- Formatierung für HUD und Führerstand ----------
const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
export function formatGradient(permille) {
  const v = Number.isFinite(permille) ? permille : 0
  const rounded = Math.abs(v) < 0.05 ? 0 : v
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  return `${sign}${nf.format(Math.abs(rounded))} ‰`
}
export function formatPhysicsDistance(m) {
  if (!Number.isFinite(m)) return '—'
  if (m >= 1000) return `${nf.format(m / 1000)} km`
  return `${Math.round(m)} m`
}
