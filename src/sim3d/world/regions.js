// Landschaftsregionen Deutschland: Parameter für Gelände, Pflanzen, Siedlungen, Himmel.
// Die Regionen werden entlang der Strecke weich ineinander überblendet (siehe alignment.js).
import { clamp, lerp, lerpHex } from './noise.js'

const baseSky = {
  top: '#3d7dbb', horizon: '#eadfcb', ground: '#c9d6d5', sunColor: '#fff1d4', sunAz: 0.62, sunEl: 0.44,
  cloudAmount: 0.40, cloudColor: '#fff8ec', cloudShade: '#c5ced8', exposure: 1.02,
  hemiSky: '#d3e6ff', hemiGround: '#69754f', hemiIntensity: 0.82, sunIntensity: 2.85, sunLight: '#fff0d2',
  fog: '#d5dfe3',
}

// Alle Regionen teilen dasselbe Schema, damit sie überblendet werden können.
export const REGIONS = {
  north: {
    label: 'Norddeutsche Tiefebene',
    sky: { ...baseSky },
    fogNear: 130, fogFar: 1150,
    hillAmp: 2.6, hillRamp0: 28, hillRamp1: 360, hillFreq: 0.00075, hillRidge: 0, detail: 0.45,
    mountain: 0,
    grass: ['#6c8a4f', '#799652', '#5f7e49', '#7c9250'],
    fields: ['#86a257', '#98a85d', '#c2b06a', '#6e9152', '#a3a45b', '#b9a968', '#7b9a50', '#5d8a4a'],
    forest: '#30563b', leaves: ['#38603f', '#4c7343', '#608348', '#2e5439', '#778f4b'],
    heath: 0, conifer: 0.12, treeDensity: 15, forestShare: 0.30, bushDensity: 8, fieldScale: 1.0,
    windTurbine: 0.5,
    settleDensity: 0.55, blockChance: 0.06, hallChance: 0.04, towerChance: 0, maxFloors: 3, church: 0.85, style: 'brick',
  },
  heide: {
    label: 'Lüneburger Heide',
    sky: { ...baseSky, top: '#427fba', horizon: '#ecdfc9', cloudAmount: 0.38 },
    fogNear: 130, fogFar: 1100,
    hillAmp: 5.5, hillRamp0: 30, hillRamp1: 340, hillFreq: 0.0011, hillRidge: 0, detail: 0.5,
    mountain: 0,
    grass: ['#7d8a52', '#8b9159', '#6f7f4c', '#958a62'],
    fields: ['#8f9a58', '#a5a763', '#b9a968', '#778b50', '#a3926c', '#7e9554'],
    forest: '#3a5838', leaves: ['#45633e', '#566f42', '#6f7f47', '#39543a', '#8a8a4e'],
    heath: 0.55, conifer: 0.42, treeDensity: 15, forestShare: 0.36, bushDensity: 10, fieldScale: 0.9,
    windTurbine: 0.62,
    settleDensity: 0.36, blockChance: 0.02, hallChance: 0.02, towerChance: 0, maxFloors: 2, church: 0.7, style: 'brick',
  },
  lowmountain: {
    label: 'Weserbergland',
    sky: { ...baseSky, top: '#3a76b4', horizon: '#e6dccd', cloudAmount: 0.40 },
    fogNear: 110, fogFar: 920,
    hillAmp: 52, hillRamp0: 34, hillRamp1: 380, hillFreq: 0.0010, hillRidge: 0.25, detail: 0.6,
    mountain: 0,
    grass: ['#68854d', '#758f50', '#5c7a48', '#7b8c4e'],
    fields: ['#819b52', '#9a9b58', '#b3a264', '#6c8a4d', '#8f9c55', '#a7ad68'],
    forest: '#31533b', leaves: ['#3a5e40', '#4d6e44', '#638047', '#2f4d39', '#7c874a'],
    heath: 0, conifer: 0.38, treeDensity: 21, forestShare: 0.52, bushDensity: 8, fieldScale: 0.8,
    windTurbine: 0.32,
    settleDensity: 0.62, blockChance: 0.04, hallChance: 0.03, towerChance: 0, maxFloors: 3, church: 0.9, style: 'timber',
  },
  uplands: {
    label: 'Mittelgebirge',
    sky: { ...baseSky, top: '#3973b0', horizon: '#e4ddd2', cloudAmount: 0.42 },
    fogNear: 100, fogFar: 820,
    hillAmp: 86, hillRamp0: 38, hillRamp1: 430, hillFreq: 0.0010, hillRidge: 0.35, detail: 0.62,
    mountain: 0.05,
    grass: ['#637f4b', '#708a4d', '#577546', '#74854c'],
    fields: ['#7a9550', '#909756', '#a89f62', '#66844b', '#879153', '#99995a'],
    forest: '#2c4f3a', leaves: ['#33593f', '#466a43', '#5a7b46', '#2a4937', '#707f47'],
    heath: 0, conifer: 0.56, treeDensity: 26, forestShare: 0.62, bushDensity: 7, fieldScale: 0.75,
    windTurbine: 0.22,
    settleDensity: 0.42, blockChance: 0.03, hallChance: 0.03, towerChance: 0, maxFloors: 2, church: 0.9, style: 'timber',
  },
  franken: {
    label: 'Franken',
    sky: { ...baseSky, top: '#3d7cbb', horizon: '#ecdfc8', cloudAmount: 0.38, sunAz: 0.52 },
    fogNear: 130, fogFar: 1050,
    hillAmp: 30, hillRamp0: 36, hillRamp1: 380, hillFreq: 0.00095, hillRidge: 0.18, detail: 0.5,
    mountain: 0.05,
    grass: ['#6c8b4f', '#7a9653', '#5f7d49', '#7f9252'],
    fields: ['#89a257', '#9ca95d', '#c0ac68', '#719352', '#a5a55c', '#b7ae6b', '#88a155'],
    forest: '#31533c', leaves: ['#3b6041', '#506f44', '#658047', '#304f3a', '#7e8a4b'],
    heath: 0, conifer: 0.3, treeDensity: 17, forestShare: 0.38, bushDensity: 8, fieldScale: 0.95,
    windTurbine: 0.2,
    settleDensity: 0.75, blockChance: 0.06, hallChance: 0.05, towerChance: 0, maxFloors: 3, church: 1, style: 'plaster',
  },
  rhein: {
    label: 'Rheinland',
    sky: { ...baseSky, top: '#3a77b8', horizon: '#ecdcc6', cloudAmount: 0.36, sunAz: 0.78 },
    fogNear: 140, fogFar: 1150,
    hillAmp: 16, hillRamp0: 36, hillRamp1: 400, hillFreq: 0.0009, hillRidge: 0.15, detail: 0.55,
    mountain: 0.05,
    grass: ['#6a874d', '#78904f', '#5c7947', '#7c8b4c'],
    fields: ['#819b52', '#9a9b58', '#bca963', '#6c8a4d', '#a29157', '#8f9d55', '#c0b26e'],
    forest: '#34513b', leaves: ['#3c5d3f', '#527044', '#687f45', '#304b37', '#7d8748'],
    heath: 0, conifer: 0.24, treeDensity: 15, forestShare: 0.30, bushDensity: 7, fieldScale: 0.9,
    windTurbine: 0.22,
    settleDensity: 0.95, blockChance: 0.16, hallChance: 0.14, towerChance: 0.06, maxFloors: 5, church: 0.95, style: 'plaster',
  },
  ruhr: {
    label: 'Ruhrgebiet',
    sky: { ...baseSky, top: '#3b72b0', horizon: '#e4d6c4', cloudAmount: 0.42, sunAz: 0.82, exposure: 0.98 },
    fogNear: 110, fogFar: 850,
    hillAmp: 10, hillRamp0: 40, hillRamp1: 420, hillFreq: 0.001, hillRidge: 0.1, detail: 0.5,
    mountain: 0,
    grass: ['#647f4a', '#71884c', '#587346', '#75824a'],
    fields: ['#7a8f4f', '#8c9053', '#9e9559', '#688049', '#84884e'],
    forest: '#34503a', leaves: ['#3c5a3e', '#506a42', '#627744', '#324a38', '#727c46'],
    heath: 0, conifer: 0.26, treeDensity: 11, forestShare: 0.22, bushDensity: 6, fieldScale: 0.85,
    windTurbine: 0.04,
    settleDensity: 1.35, blockChance: 0.52, hallChance: 0.36, towerChance: 0.12, maxFloors: 7, church: 0.55, style: 'city',
  },
  alpenvorland: {
    label: 'Alpenvorland',
    sky: { ...baseSky, top: '#3779bf', horizon: '#e2e4dc', cloudAmount: 0.34, sunAz: 0.44, sunEl: 0.5 },
    fogNear: 150, fogFar: 1450,
    hillAmp: 44, hillRamp0: 40, hillRamp1: 440, hillFreq: 0.0009, hillRidge: 0.3, detail: 0.55,
    mountain: 0.55,
    grass: ['#698b51', '#769553', '#5c7d49', '#799050'],
    fields: ['#7fa055', '#90a55b', '#b7aa66', '#698f51', '#9da25a', '#a8b56a', '#789a52'],
    forest: '#2e553e', leaves: ['#366246', '#4a7448', '#5d834b', '#2b523c', '#708f4c'],
    heath: 0, conifer: 0.52, treeDensity: 21, forestShare: 0.46, bushDensity: 7, fieldScale: 0.95,
    windTurbine: 0.08,
    settleDensity: 0.64, blockChance: 0.06, hallChance: 0.05, towerChance: 0, maxFloors: 3, church: 1, style: 'plaster',
  },
  alpen: {
    label: 'Alpen',
    sky: { ...baseSky, top: '#2f74c2', horizon: '#dfe9ec', cloudAmount: 0.28, sunAz: 0.4, sunEl: 0.56 },
    fogNear: 170, fogFar: 2300,
    hillAmp: 250, hillRamp0: 45, hillRamp1: 560, hillFreq: 0.00085, hillRidge: 0.72, detail: 0.6,
    mountain: 1,
    grass: ['#5f8350', '#6b8c52', '#547648', '#6f8850'],
    fields: ['#749854', '#84a05a', '#a8a468', '#61884f', '#939c5a'],
    forest: '#274d3b', leaves: ['#2f5942', '#3f6a45', '#527849', '#254b39', '#628347'],
    heath: 0, conifer: 0.82, treeDensity: 20, forestShare: 0.58, bushDensity: 6, fieldScale: 0.9,
    windTurbine: 0,
    settleDensity: 0.28, blockChance: 0.02, hallChance: 0.02, towerChance: 0, maxFloors: 2, church: 0.75, style: 'chalet',
  },
}

function isHex(v) { return typeof v === 'string' && v[0] === '#' }
/** Blendet zwei Parameterwerte (Zahl, Farbe, Array oder Objekt) weich. */
export function blendValue(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, t)
  if (isHex(a) && isHex(b)) return lerpHex(a, b, t)
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.min(a.length, b.length), out = []
    for (let i = 0; i < n; i++) out.push(blendValue(a[i % a.length], b[i % b.length], t))
    // Bei unterschiedlich langen Paletten die übrigen Farben der näheren Region behalten
    for (let i = n; i < a.length; i++) out.push(t < 0.5 ? a[i] : blendValue(a[i], b[i % b.length], t))
    for (let i = n; i < b.length; i++) out.push(t < 0.5 ? blendValue(b[i], a[i % a.length], t) : b[i])
    return out
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const out = {}
    for (const k of Object.keys(a)) out[k] = blendValue(a[k], b[k], t)
    return out
  }
  return t < 0.5 ? a : b
}
export function blendRegion(keyA, keyB, t) {
  const A = REGIONS[keyA] || REGIONS.north, B = REGIONS[keyB] || REGIONS.north
  if (t <= 0) return A
  if (t >= 1) return B
  const out = blendValue(A, B, clamp(t, 0, 1))
  out.label = t < 0.5 ? A.label : B.label
  out._blend = [keyA, keyB, t]
  return out
}
