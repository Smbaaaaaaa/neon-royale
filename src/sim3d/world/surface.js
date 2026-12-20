// Geländehöhe und Landbedeckung entlang der Strecke (deterministisch, weltbezogen).
// Reines JS – wird von Weltabschnitten, Gebäuden und Prüfskripten genutzt.
import { waterInfluence, tunnelHillAt } from './plan.js'
import { clamp, lerp, smoothstep, fbm2, hash, mixHex, shadeHex } from './noise.js'

// Geländehöhe relativ zum Gleis (Gleis liegt bei y = 0, Untergrund bei -0.5).
// wx/wz = Weltkoordinate, s/d = Bogenlänge/Querabstand.
export function terrainY(plan, P, s, d, wx, wz) {
  const ad = Math.abs(d)
  const h = Math.max(0.0001, P.hillFreq || 0.001)
  const n1 = fbm2(wx * h + 31.7, wz * h - 11.3, 4)
  const n2 = fbm2(wx * h * 3.2 + 5.1, wz * h * 3.2 + 9.7, 3)
  const ridgeN = 1 - Math.abs(fbm2(wx * h * 1.35 + 3.3, wz * h * 1.35 - 8.2, 4) * 2 - 1)
  const ramp = smoothstep(P.hillRamp0, P.hillRamp1, ad)
  const ridgeW = P.hillRidge || 0
  const shape = (1 - ridgeW) * (0.12 + 0.88 * n1) + ridgeW * (0.16 + 0.84 * Math.pow(ridgeN, 1.35))
  const detail = (n2 - 0.5) * 2 * (P.detail ?? 0.5)
  let hill = ramp * P.hillAmp * (shape * (0.84 + 0.32 * detail) + 0.08 * detail)
  hill += smoothstep(18, 170, ad) * P.hillAmp * 0.06 * (n1 - 0.5)
  // Hügel in weiter Ferne etwas anheben (Bergsilhouette statt Tafelberg-Kante)
  hill += smoothstep(300, 860, ad) * P.hillAmp * 0.35 * (0.35 + 0.65 * n1)
  let y = -0.5 + Math.max(0, hill)
  // Flüsse und Seen schneiden sich ins Gelände ein (auch unter Brücken hindurch)
  const w = waterInfluence(plan, s, d)
  if (w) y = lerp(y, -w.depth, w.w)
  // Tunnelhügel: Der Kamm liegt über der Röhre und läuft an den Portalen seitlich aus.
  // Dieselbe Funktion nutzen die äußeren Geländebänder und die Kammfläche über dem Gleis.
  const th = tunnelHillAt(plan, s, d)
  if (th > 0) y += th
  return y
}

const ROCK = '#8d9198', ROCK_D = '#6c7079', SNOW = '#eef2f5', SNOW_SH = '#cdd7e0'

/** Landfarbe für ein Geländestück (Boden, Wald, Felder, Fels/Schnee, Ufer). */
export function landColor(plan, P, s, d, wx, wz, y, seed) {
  const ad = Math.abs(d)
  const w = waterInfluence(plan, s, d)
  if (w && w.w > 0.32) {
    return w.w > 0.7 ? shadeHex('#6f6c58', 0.72) : mixHex('#a39a80', '#7b7a5e', hash(wx * 0.07 + wz * 0.05))
  }
  // Tunnelhügel: Wald und Wiese auf dem Kamm, damit Kamm und Hang nahtlos zusammenwirken
  const th = tunnelHillAt(plan, s, d)
  let hillCol = null
  if (th > 0.4) {
    const n = fbm2(wx * 0.006 + 3.7, wz * 0.006 + 8.9, 3)
    const v = 0.88 + 0.22 * hash(wx * 0.041 + wz * 0.037)
    const base = mixHex(P.grass[Math.floor(hash(wx * 0.02 + 1.3) * P.grass.length) % P.grass.length], P.forest, clamp(0.28 + n * 0.55, 0, 0.86))
    hillCol = shadeHex(base, v)
  }
  // Fels und Schnee in den Alpen
  if (P.hillAmp > 120) {
    const v = 0.9 + 0.2 * hash(wx * 0.031 + wz * 0.027)
    if (y > 150) return shadeHex(mixHex(ROCK_D, SNOW, smoothstep(152, 218, y)), v)
    if (y > 76) return shadeHex(mixHex(mixHex('#4c5c45', '#6b7357', 0.3), ROCK, smoothstep(76, 134, y)), v)
  }
  if (hillCol) return hillCol
  const hb = hash(wx * 0.0011 + 4.2) * 0.5 + hash(wz * 0.0011 + 9.4) * 0.5
  const forestField = clamp(((fbm2(wx * 0.00095 + 13.1 + seed * 0.7, wz * 0.00095 + 7.7 - seed * 0.3, 4) - 0.5) * 2.4) + 0.5, 0, 1)
  const forestThr = 1 - clamp(P.forestShare, 0, 0.9) * 0.86
  let col
  let isForest = forestField > forestThr
  if (P.hillAmp > 120 && y > 104) isForest = forestField > forestThr + 0.22
  if (isForest) {
    const f = forestField - forestThr
    col = mixHex(P.forest, P.leaves[Math.floor(hb * P.leaves.length) % P.leaves.length], 0.18 + f * 0.5)
    col = shadeHex(col, 0.9 + 0.2 * hash(wx * 0.021 + wz * 0.013))
  } else {
    // Felder als große, leicht versetzte Blöcke in Streckenkoordinaten
    const fs = P.fieldScale || 1
    const BS = 196 * fs, BD = 152 * fs
    const ss = s + 4000, dd = d + 4000
    const bi = Math.floor(ss / BS), bj = Math.floor(dd / BD)
    const frS = ss / BS - bi, frD = dd / BD - bj
    const hf = hash(bi * 37.13 + bj * 91.71 + seed * 5.1 + 0.37)
    if (ad < 13) {
      col = P.grass[Math.floor(hb * P.grass.length) % P.grass.length]
    } else if (ad < 30) {
      col = hf < 0.5 ? P.grass[Math.floor(hf * 7) % P.grass.length] : P.fields[Math.floor(hf * 13) % P.fields.length]
    } else {
      // Heideflächen (Lüneburger Heide): lila-braune Flecken zwischen den Feldern
      if (P.heath > 0.05) {
        const hm = clamp((fbm2(wx * 0.0021 + 5.5, wz * 0.0021 + 9.1, 3) - 0.52) * 3.0, 0, 1)
        if (hm > 0.25 && hf < P.heath) {
          col = shadeHex(mixHex('#7c6b4e', '#8a6a7c', hash(wx * 0.04 + wz * 0.03)), 0.92 + 0.16 * hash(bi + bj))
        }
      }
      if (!col) {
        if (hf < 0.14 * (1 - (P.fieldScale || 1) * 0.5)) col = P.grass[Math.floor(hb * P.grass.length) % P.grass.length]
        else col = P.fields[Math.floor(hf * 97 + bj * 13) % P.fields.length]
      }
      // Hecken/Wirtschaftswege an Feldgrenzen andeuten
      const edge = Math.min(Math.min(frS, 1 - frS) * BS, Math.min(frD, 1 - frD) * BD)
      if (edge < 2.4) col = shadeHex(col, 0.8)
      col = shadeHex(col, 0.94 + 0.12 * hash(wx * 0.009 + wz * 0.011))
    }
  }
  // Rund ums Gleis immer Wiese
  if (ad < 10.5) col = P.grass[Math.floor(hb * P.grass.length) % P.grass.length]
  return col
}

/** Waldanteil an einer Stelle (für Baumpflanzung). */
export function forestAt(P, wx, wz, seed) {
  const f = clamp(((fbm2(wx * 0.00095 + 13.1 + seed * 0.7, wz * 0.00095 + 7.7 - seed * 0.3, 4) - 0.5) * 2.4) + 0.5, 0, 1)
  const thr = 1 - clamp(P.forestShare, 0, 0.9) * 0.86
  return f > thr ? clamp((f - thr) * 5, 0.25, 1) : 0
}

/** Farbe für Berge im Hintergrund (nach Höhe und Himmelsdunst). */
export function mountainColor(hNorm, haze, hazeColor) {
  let c
  if (hNorm > 0.66) c = mixHex(ROCK, SNOW, smoothstep(0.68, 0.9, hNorm))
  else if (hNorm > 0.32) c = mixHex('#4c6a4a', ROCK, smoothstep(0.34, 0.68, hNorm))
  else c = mixHex('#3d5c45', '#587a58', smoothstep(0, 0.34, hNorm))
  return mixHex(c, hazeColor, haze)
}
