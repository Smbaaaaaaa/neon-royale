// Kleine, React- und Three-freie Mathe-/Rauschhelfer für die Weltgenerierung.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
export function hash2(a, b) { return hash(a * 12.9898 + b * 78.233 + 37.719) }
function hashCode(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
export { hashCode }

// 2D-Value-Noise, deterministisch, ohne Kachelung (Weltkoordinaten).
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1)
  return lerp(lerp(a, b, u), lerp(c, d, u), v)
}
/** Fraktales Rauschen 0..1. */
export function fbm2(x, y, oct = 4) {
  let v = 0, amp = 0.5, f = 1, norm = 0
  for (let i = 0; i < oct; i++) {
    v += amp * vnoise(x * f + i * 17.3, y * f - i * 9.1)
    norm += amp; amp *= 0.5; f *= 2.03
  }
  return v / norm
}

// ---------- Farben ----------
export function hexToRgb(hex) {
  const h = String(hex || '#808080').replace('#', '')
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6)
  const n = parseInt(v, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export function rgbToHex(r, g, b) {
  const c = (x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')
  return '#' + c(r) + c(g) + c(b)
}
export function lerpHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b)
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t))
}
export function shadeHex(hex, f) {
  const c = hexToRgb(hex)
  return rgbToHex(c[0] * f, c[1] * f, c[2] * f)
}
/** Mischt eine Farbe in eine andere (t = 0..1). */
export function mixHex(hex, toward, t) { return lerpHex(hex, toward, clamp(t, 0, 1)) }
