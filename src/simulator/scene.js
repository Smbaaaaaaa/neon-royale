import { THEMES } from './data.js'

const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
function rgba(hex, a = 1) {
  const v = hex.replace('#', '')
  const n = parseInt(v.length === 3 ? v.split('').map(c => c + c).join('') : v, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
function quad(ctx, a, b, c, d, fill) {
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath()
  ctx.fillStyle = fill; ctx.fill()
}

// ---------- Himmel, Berge, Skyline, Felder ----------
function ridge(ctx, w, base, amp, freq, phase, color, step = 14) {
  ctx.beginPath(); ctx.moveTo(0, base + 80)
  for (let x = 0; x <= w + step; x += step) {
    const t = x * freq + phase
    const y = base - amp * (0.56 * Math.sin(t) + 0.28 * Math.sin(t * 2.27 + 1.3) + 0.16 * Math.sin(t * 4.13 + 0.4))
    ctx.lineTo(x, y)
  }
  ctx.lineTo(w, base + 80); ctx.closePath(); ctx.fillStyle = color; ctx.fill()
}

function drawSky(ctx, w, h, horizon, th, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 24)
  sky.addColorStop(0, th.skyTop); sky.addColorStop(0.56, th.skyMid); sky.addColorStop(1, th.skyBot)
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon + 30)
  const sx = w * th.sunX, sy = h * th.sunY
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, Math.max(w, h) * 0.46)
  glow.addColorStop(0, rgba(th.sun, 0.95)); glow.addColorStop(0.08, rgba(th.sun, 0.55)); glow.addColorStop(0.34, rgba(th.sun, 0.16)); glow.addColorStop(1, rgba(th.sun, 0))
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, horizon + 30)
  ctx.beginPath(); ctx.arc(sx, sy, Math.min(w, h) * 0.036, 0, TAU); ctx.fillStyle = rgba('#fffaf0', 0.96); ctx.fill()
  // weiche Wolkenbänder
  for (let i = 0; i < 7; i++) {
    const drift = t * (3 + i * 0.8) + hash(i * 3.7) * w * 1.4
    const span = w + 420
    const x = ((drift % span) + span) % span - 210
    const y = horizon * (0.18 + hash(i + 11) * 0.56)
    const sc = (0.55 + hash(i + 4) * 0.95) * Math.min(w, h) / 800
    const alpha = 0.2 + hash(i + 21) * 0.24
    for (let k = 0; k < 5; k++) {
      const ox = x + (k - 2) * 44 * sc + hash(i * 5 + k) * 22 * sc, oy = y + (hash(i + k) - 0.5) * 12 * sc
      const rx = (76 - Math.abs(k - 2) * 20) * sc, ry = (24 + hash(i + k * 3) * 13) * sc
      ctx.save(); ctx.translate(ox, oy); ctx.scale(rx, ry)
      const cg = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1)
      cg.addColorStop(0, `rgba(255,255,255,${alpha})`); cg.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.55})`); cg.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore()
    }
  }
}

function drawAlps(ctx, w, horizon, th, seed) {
  // zwei Gebirgszüge mit schneebedeckten Gipfeln
  const layers = [
    { n: 9, base: horizon + 4, hMax: 74, col: '#a9bdd4', snow: 0.34, off: 0.2 },
    { n: 7, base: horizon + 12, hMax: 108, col: '#8098b6', snow: 0.42, off: 1.7 },
  ]
  for (const L of layers) {
    const pts = []
    for (let i = 0; i <= L.n; i++) {
      const x = (i / L.n) * (w + 160) - 80 + (hash(i * 2.1 + seed + L.off) - 0.5) * (w / L.n) * 0.4
      const hh = L.hMax * (0.35 + hash(i * 5.3 + seed + L.off) * 0.65) * Math.min(1, Math.max(0.55, w / 900))
      pts.push({ x, y: L.base - hh })
    }
    ctx.beginPath(); ctx.moveTo(-100, L.base + 20)
    ctx.lineTo(pts[0].x, L.base)
    for (const p of pts) ctx.lineTo(p.x, p.y)
    ctx.lineTo(w + 100, L.base + 20); ctx.closePath()
    const g = ctx.createLinearGradient(0, L.base - L.hMax, 0, L.base + 10)
    g.addColorStop(0, '#c9d8e6'); g.addColorStop(0.3, L.col); g.addColorStop(1, th.hillFar)
    ctx.fillStyle = g; ctx.fill()
    // Schneekappen
    for (const p of pts) {
      const capW = (w / L.n) * 0.3, capH = L.hMax * L.snow
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - capW, p.y + capH); ctx.lineTo(p.x - capW * 0.35, p.y + capH * 0.72)
      ctx.lineTo(p.x, p.y + capH * 0.95); ctx.lineTo(p.x + capW * 0.4, p.y + capH * 0.66); ctx.lineTo(p.x + capW, p.y + capH); ctx.closePath()
      ctx.fillStyle = 'rgba(245,249,252,0.9)'; ctx.fill()
    }
  }
}

function drawSkyline(ctx, w, horizon, th, t) {
  ctx.save()
  const par = 0.72 // Parallaxe: Kulisse zieht nur leicht
  ctx.translate(w * (1 - par) * 0.5, 0)
  ctx.fillStyle = rgba(th.skyline, 0.82)
  ctx.scale(par, 1)
  const H = Math.max(26, Math.min(64, w * 0.038))
  if (th.skylineType === 'west') {
    // Kölner Dom (links) und Berliner Fernsehturm (rechts)
    const cx = w * 0.19, b = horizon + 6
    ctx.fillRect(cx - 26, b - H * 0.4, 52, H * 0.44)
    for (const dx of [-19, 15]) {
      ctx.beginPath(); ctx.moveTo(cx + dx - 5, b - H * 0.36); ctx.lineTo(cx + dx, b - H * 1.62); ctx.lineTo(cx + dx + 5, b - H * 0.36); ctx.closePath(); ctx.fill()
      ctx.fillRect(cx + dx - 4, b - H * 0.72, 8, H * 0.4)
    }
    const tx = w * 0.79, tb = horizon + 6
    ctx.fillRect(tx - 2.4, tb - H * 1.05, 4.8, H * 1.06)
    ctx.beginPath(); ctx.arc(tx, tb - H * 0.86, H * 0.15, 0, TAU); ctx.fill()
    ctx.beginPath(); ctx.moveTo(tx - 1.4, tb - H * 1.55); ctx.lineTo(tx, tb - H * 2.42); ctx.lineTo(tx + 1.4, tb - H * 1.55); ctx.closePath(); ctx.fill()
    for (let i = 0; i < 7; i++) {
      const x = w * (0.3 + i * 0.055), bh = H * (0.25 + hash(i + 3) * 0.5)
      ctx.fillRect(x, horizon + 6 - bh, w * 0.036, bh + 8)
    }
  } else if (th.skylineType === 'alpen') {
    // Münchner Frauenkirche mit Zwiebeltürmen
    const cx = w * 0.6, b = horizon + 6
    for (const dx of [-15, 15]) {
      ctx.fillRect(cx + dx - 5, b - H * 0.9, 10, H * 0.95)
      ctx.beginPath(); ctx.ellipse(cx + dx, b - H * 0.96, 8, H * 0.2, 0, 0, TAU); ctx.fill()
      ctx.beginPath(); ctx.moveTo(cx + dx - 1.5, b - H * 1.14); ctx.lineTo(cx + dx, b - H * 1.36); ctx.lineTo(cx + dx + 1.5, b - H * 1.14); ctx.closePath(); ctx.fill()
    }
    ctx.fillRect(cx - 22, b - H * 0.55, 44, H * 0.6)
  } else {
    // Küstenkulisse mit Kirchturm und Hafenkränen
    const cx = w * 0.2, b = horizon + 6
    ctx.fillRect(cx - 5, b - H * 0.8, 10, H * 0.85)
    ctx.beginPath(); ctx.moveTo(cx - 6, b - H * 0.8); ctx.lineTo(cx, b - H * 1.65); ctx.lineTo(cx + 6, b - H * 0.8); ctx.closePath(); ctx.fill()
    for (let i = 0; i < 4; i++) {
      const x = w * (0.62 + i * 0.07), bh = H * (0.3 + hash(i + 8) * 0.45)
      ctx.fillRect(x, horizon + 6 - bh, w * 0.034, bh + 8)
    }
    const kx = w * 0.9
    ctx.strokeStyle = rgba(th.skyline, 0.82); ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(kx, horizon + 6); ctx.lineTo(kx, horizon + 6 - H * 1.2); ctx.lineTo(kx - w * 0.075, horizon + 6 - H * 1.55); ctx.moveTo(kx, horizon + 6 - H * 1.2); ctx.lineTo(kx + w * 0.05, horizon + 6 - H * 1.3); ctx.stroke()
  }
  ctx.restore()
}

function drawFields(ctx, w, h, horizon, th, s, proj, nearZ) {
  const ground = ctx.createLinearGradient(0, horizon, 0, h)
  ground.addColorStop(0, th.hillNear); ground.addColorStop(0.12, th.fieldC); ground.addColorStop(0.5, th.fieldA); ground.addColorStop(1, '#3f5140')
  ctx.fillStyle = ground; ctx.fillRect(0, horizon, w, h - horizon + 2)
  const span = 24, count = 14
  const off = s.worldMeters % span
  for (let i = count; i >= 0; i--) {
    const z0 = nearZ + i * span - off, z1 = z0 + span
    const za = Math.max(nearZ, z0); if (z1 <= za + 0.05) continue
    const band = Math.floor((s.worldMeters + za) / span)
    const col = band % 2 === 0 ? th.fieldA : th.fieldB
    const alpha = 0.48 * (0.32 + 0.68 * clamp(1 - i / (count + 1), 0, 1))
    for (const side of [-1, 1]) {
      quad(ctx, proj(za, side * 3.3, 0), proj(za, side * 140, 0), proj(z1, side * 140, 0), proj(z1, side * 3.3, 0), rgba(col, alpha))
    }
  }
}

// ---------- Gleis, Oberleitung, Bahnsteig, Landschaft ----------
function drawTrack(ctx, w, h, horizon, th, s, proj, nearZ, warp) {
  const zFar = 1500
  const bl = proj(nearZ, -4.1, 0), br = proj(nearZ, 4.1, 0), fr = proj(zFar, 4.1, 0), fl = proj(zFar, -4.1, 0)
  const bg = ctx.createLinearGradient(0, horizon, 0, h)
  bg.addColorStop(0, rgba(th.ballastTop, 0.9)); bg.addColorStop(0.35, th.ballastTop); bg.addColorStop(1, th.ballastBot)
  quad(ctx, bl, br, fr, fl, bg)
  // Schotterkanten
  ctx.strokeStyle = 'rgba(20,24,26,0.28)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(bl.x, bl.y); ctx.lineTo(fl.x, fl.y); ctx.moveTo(br.x, br.y); ctx.lineTo(fr.x, fr.y); ctx.stroke()
  // Schwellen
  const spacing = 0.68, phase = s.worldMeters % spacing
  const nMax = Math.ceil(118 / spacing)
  if (warp < 0.55) {
    for (let i = nMax; i >= 0; i--) {
      const z = nearZ + i * spacing - phase
      if (z < nearZ - 0.05) continue
      const a = clamp(1 - z / 160, 0, 1) * (1 - warp * 1.8)
      if (a <= 0.02) continue
      const z2 = z + 0.28
      quad(ctx, proj(z, -1.46, 0.02), proj(z, 1.46, 0.02), proj(z2, 1.46, 0.02), proj(z2, -1.46, 0.02), `rgba(42,37,34,${0.96 * a})`)
    }
  }
  // Schienen
  const zs = [nearZ, nearZ + 1.3, nearZ + 3.2, 14, 18, 24, 32, 44, 60, 86, 120, 180, 300, 900].filter(z => z > nearZ - 0.01)
  for (const side of [-1, 1]) {
    const cxRail = side * 0.7175, half = 0.055
    ctx.beginPath()
    zs.forEach((z, i) => { const p = proj(z, cxRail - half, 0.06); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y) })
    for (let i = zs.length - 1; i >= 0; i--) { const p = proj(zs[i], cxRail + half, 0.06); ctx.lineTo(p.x, p.y) }
    ctx.closePath()
    const rg = ctx.createLinearGradient(0, horizon, 0, h)
    rg.addColorStop(0, rgba(th.rail, 0.55)); rg.addColorStop(0.4, th.rail); rg.addColorStop(1, '#f4f7f8')
    ctx.fillStyle = rg; ctx.fill()
    ctx.strokeStyle = rgba(th.railSide, 0.55); ctx.lineWidth = 1; ctx.stroke()
    // Glanzkante
    ctx.beginPath()
    zs.forEach((z, i) => { const p = proj(z, cxRail - half * 0.35, 0.06); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y) })
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.1; ctx.stroke()
  }
  // Gleisbett-Mitte leicht abdunkeln
  quad(ctx, proj(nearZ, -0.56, 0.01), proj(nearZ, 0.56, 0.01), proj(600, 0.56, 0.01), proj(600, -0.56, 0.01), 'rgba(25,27,28,0.16)')
}

function drawCatenary(ctx, w, h, horizon, th, s, proj, nearZ, warp, t) {
  const mA = clamp(1 - warp * 1.7, 0, 1)
  if (mA > 0.03) {
    const spacing = 50, phase = s.worldMeters % spacing
    for (let i = 5; i >= 0; i--) {
      const z = spacing - phase + i * spacing
      if (z < nearZ + 0.3) continue
      const fade = mA * clamp(1 - z / 380, 0.15, 1)
      for (const side of [-1, 1]) {
        const X = side * 4.5
        const base = proj(z, X, 0), top = proj(z, X, 8.2), arm = proj(z, side * 0.12, 6.2), brace = proj(z, X, 7.1)
        ctx.strokeStyle = `rgba(38,45,52,${0.9 * fade})`
        ctx.lineWidth = Math.max(1.1, 0.17 * base.k); ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y)
        ctx.moveTo(top.x, top.y); ctx.lineTo(arm.x, arm.y); ctx.moveTo(arm.x, arm.y); ctx.lineTo(brace.x, brace.y); ctx.stroke()
        ctx.lineWidth = Math.max(1, 0.1 * base.k)
        ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x + side * -0.5 * base.k, top.y - 0.2 * base.k); ctx.stroke()
      }
    }
  }
  const wA = clamp(1 - warp * 0.5, 0.25, 1)
  const drawWire = (height, color, width, sagAmp) => {
    ctx.beginPath()
    for (let i = 0; i <= 24; i++) {
      const z = nearZ + Math.pow(i / 24, 2.2) * 520
      const frac = ((s.worldMeters + z) / 50) % 1
      const sag = sagAmp * Math.pow(Math.sin(Math.PI * frac), 2)
      const p = proj(z, 0, height - sag)
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)
    }
    ctx.strokeStyle = rgba(color, wA); ctx.lineWidth = width; ctx.stroke()
  }
  if (warp < 0.9) { drawWire(6.85, '#2e363d', 1.5, 0.55); drawWire(5.65, '#2a3036', 1.9, 0) }
  else { drawWire(5.65, '#fff2c4', 2.4, 0) }
}

function drawStation(ctx, w, h, horizon, th, s, proj, nearZ, warp, t) {
  if (warp > 0.4) return
  const gap = 1450, rem = gap - (s.worldMeters % gap)
  if (rem > 1000 || rem <= nearZ + 0.5) return
  const zA = Math.max(nearZ + 0.15, rem - 470), zB = rem, topY = 0.55
  const a = proj(zA, 2.95, topY), b = proj(zA, 6.9, topY), c = proj(zB, 6.9, topY), d = proj(zB, 2.95, topY)
  // Bahnsteigkante (Seitenfläche) und Belag
  quad(ctx, proj(zA, 2.95, 0), proj(zA, 2.95, topY), proj(zB, 2.95, topY), proj(zB, 2.95, 0), '#8e9395')
  const pg = ctx.createLinearGradient(0, c.y, 0, a.y); pg.addColorStop(0, '#e3e5e4'); pg.addColorStop(1, th.platform)
  quad(ctx, a, b, c, d, pg)
  quad(ctx, proj(zA, 2.97, topY + 0.012), proj(zA, 3.38, topY + 0.012), proj(zB, 3.38, topY + 0.012), proj(zB, 2.97, topY + 0.012), 'rgba(240,200,58,0.92)')
  // Bahnsteigdach andeuten
  if (b.x - a.x > 40) {
    quad(ctx, proj(zA, 4.2, 4.3), proj(zA, 7.6, 4.0), proj(zB, 7.6, 4.0), proj(zB, 4.2, 4.3), 'rgba(52,64,74,0.82)')
    for (const f of [0.25, 0.72]) {
      const z = lerp(zA, zB, f), p0 = proj(z, 6.6, 0), p1 = proj(z, 6.6, 4.15)
      ctx.strokeStyle = 'rgba(44,52,59,0.8)'; ctx.lineWidth = Math.max(1, 0.14 * p0.k); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
    }
  }
  // Stationsschild am Bahnsteigende
  const zS = rem + 1.5, alpha = clamp((rem - nearZ) / 30, 0, 1)
  if (zS < nearZ + 0.5 || alpha <= 0.02) return
  const pBase = proj(zS, 5.9, 0), pPole = proj(zS, 5.9, 2.7), tl = proj(zS, 3.15, 3.68), br = proj(zS, 8.75, 2.72)
  ctx.save(); ctx.globalAlpha = alpha
  ctx.strokeStyle = 'rgba(46,54,60,0.9)'; ctx.lineWidth = Math.max(1.2, 0.16 * pBase.k)
  ctx.beginPath(); ctx.moveTo(pBase.x, pBase.y); ctx.lineTo(pPole.x, pPole.y); ctx.stroke()
  const bw = br.x - tl.x, bh = br.y - tl.y
  if (bw > 6 && bh > 2) {
    ctx.fillStyle = '#0b2133'; ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = Math.max(1, bh * 0.035)
    ctx.beginPath(); ctx.roundRect(tl.x, tl.y, bw, bh, Math.min(4, bh * 0.14)); ctx.fill(); ctx.stroke()
    const db = bh * 0.6, dbx = tl.x + bh * 0.2, dby = tl.y + bh * 0.2
    ctx.fillStyle = '#e2001a'; ctx.fillRect(dbx, dby, db, db)
    ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(4, db * 0.62)}px "Barlow Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('DB', dbx + db / 2, dby + db * 0.55)
    const avail = bw - db * 1.6
    const label = (s.stationName || '').toUpperCase()
    ctx.font = '800 10px "Barlow Condensed", "Arial Narrow", sans-serif'
    const tw = Math.max(1, ctx.measureText(label).width)
    const fs = Math.min(bh * 0.56, (avail * 0.9) / tw * 10)
    if (fs > 1.2) {
      ctx.font = `800 ${fs}px "Barlow Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'
      ctx.fillText(label, dbx + db + bh * 0.22, tl.y + bh * 0.53)
    }
  }
  ctx.restore()
}

function drawWind(ctx, w, th, s, proj, t, alpha) {
  if (!th.wind || alpha <= 0.03) return
  const gap = 470, n0 = Math.floor(s.worldMeters / gap)
  for (let n = n0 + 2; n >= n0; n--) {
    const abs = n * gap + hash(n * 2.31) * 200, z = abs - s.worldMeters
    if (z < 40 || z > 780) continue
    const side = hash(n * 4.13) > 0.5 ? 1 : -1
    const X = side * (58 + hash(n * 6.9) * 58)
    const base = proj(z, X, 0), k = base.k, hubY = base.y - 22 * k, R = 7.6 * k
    if (base.x < -R - 40 || base.x > w + R + 40) continue
    const a = alpha * clamp(1 - z / 820, 0.25, 1)
    ctx.save(); ctx.globalAlpha = a
    ctx.strokeStyle = '#e9edf0'; ctx.lineWidth = Math.max(1, 0.34 * k); ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, hubY); ctx.stroke()
    const ang = t * 1.4 + hash(n * 9.3) * TAU
    ctx.lineWidth = Math.max(0.9, 0.26 * k)
    ctx.beginPath()
    for (let b = 0; b < 3; b++) { const aa = ang + b * TAU / 3; ctx.moveTo(base.x, hubY); ctx.lineTo(base.x + Math.cos(aa) * R, hubY + Math.sin(aa) * R) }
    ctx.stroke()
    ctx.fillStyle = '#f5f7f8'; ctx.beginPath(); ctx.arc(base.x, hubY, Math.max(1, 0.45 * k), 0, TAU); ctx.fill()
    ctx.restore()
  }
}

function drawObjects(ctx, w, h, horizon, th, s, proj, nearZ, warp, alphaAll, t) {
  if (alphaAll <= 0.03) return
  const objs = []
  // Bäume
  const tGap = 23, t0 = Math.floor(s.worldMeters / tGap)
  for (let n = t0; n <= t0 + 18; n++) {
    for (const side of [-1, 1]) {
      const hs = n * 3.17 + (side > 0 ? 7.7 : 1.3)
      if (hash(hs * 1.91) < 0.16) continue
      const abs = n * tGap + hash(n * 1.37 + side) * 11, z = abs - s.worldMeters
      if (z < nearZ + 1 || z > 660) continue
      const X = side * (8.2 + hash(hs * 5.3) * 19)
      objs.push({ kind: 'tree', z, X, h: 6.8 + hash(hs * 7.1) * 9.5, conifer: hash(hs * 9.7) > 0.44, ci: Math.floor(hash(hs * 11.3) * 4), seed: hs })
    }
  }
  // Häuser und Stadtblöcke
  const hGap = 58, h0 = Math.floor(s.worldMeters / hGap)
  const extra = th.city > 1 ? 7 : 5
  for (let n = h0; n <= h0 + extra; n++) {
    const abs = n * hGap + hash(n * 4.31) * 28, z = abs - s.worldMeters
    if (z < nearZ + 3 || z > 720) continue
    const hs = n * 2.71 + 0.37
    const side = hash(hs * 1.9) > 0.5 ? 1 : -1
    const city = hash(hs * 6.3) < (th.city - 0.55) * 0.55
    objs.push({ kind: 'house', z, X: side * (21 + hash(hs * 4.7) * (city ? 28 : 21)), w: city ? 13 + hash(hs * 8.1) * 12 : 9 + hash(hs * 8.1) * 7, h: city ? 11 + hash(hs * 3.9) * 18 : 6 + hash(hs * 3.9) * 6.5, city, roofH: 3.2 + hash(hs * 12.1) * 2.6, seed: hs })
  }
  objs.sort((a, b) => b.z - a.z)
  for (const o of objs) {
    const base = proj(o.z, o.X, 0), k = base.k
    if (base.x < -160 || base.x > w + 160) continue
    const fade = alphaAll * clamp(1.18 - o.z / 760, 0.28, 1)
    if (o.kind === 'tree') {
      const hp = o.h * k, tw = Math.max(1, hp * 0.075)
      const col = [th.leafA, th.leafB, th.leafC, th.leafD][o.ci % 4]
      ctx.save(); ctx.globalAlpha = fade
      ctx.fillStyle = th.trunk; ctx.fillRect(base.x - tw / 2, base.y - hp * 0.42, tw, hp * 0.42)
      if (o.conifer) {
        ctx.fillStyle = th.forest
        for (let l = 0; l < 3; l++) {
          const yb = base.y - hp * (0.28 + l * 0.2), wt = hp * (0.34 - l * 0.075), yt = yb - hp * 0.42
          ctx.beginPath(); ctx.moveTo(base.x, yt); ctx.lineTo(base.x - wt, yb); ctx.lineTo(base.x + wt, yb); ctx.closePath(); ctx.fill()
        }
        ctx.fillStyle = rgba(col, 0.5)
        ctx.beginPath(); ctx.moveTo(base.x, base.y - hp * 1.05); ctx.lineTo(base.x - hp * 0.11, base.y - hp * 0.72); ctx.lineTo(base.x + hp * 0.05, base.y - hp * 0.7); ctx.closePath(); ctx.fill()
      } else {
        for (let l = 0; l < 5; l++) {
          const a = l * 1.3 + o.seed, rr = hp * (0.25 + hash(o.seed + l) * 0.07)
          ctx.fillStyle = l % 2 ? col : l === 0 ? th.forest : th.leafA
          ctx.beginPath(); ctx.arc(base.x + Math.cos(a) * hp * 0.17, base.y - hp * 0.65 + Math.sin(a) * hp * 0.14, rr, 0, TAU); ctx.fill()
        }
        ctx.fillStyle = rgba(th.leafD, 0.35); ctx.beginPath(); ctx.arc(base.x - hp * 0.08, base.y - hp * 0.8, hp * 0.16, 0, TAU); ctx.fill()
      }
      ctx.restore()
    } else {
      const bw = o.w * k, bh = o.h * k, x = base.x - bw / 2, yb = base.y, yt = yb - bh
      if (bw < 1.2 || bh < 1.2) continue
      ctx.save(); ctx.globalAlpha = fade
      const wall = o.city ? th.block : th.house
      const wg = ctx.createLinearGradient(x, 0, x + bw, 0); wg.addColorStop(0, rgba(th.blockDark, 0.75)); wg.addColorStop(0.35, wall); wg.addColorStop(1, wall)
      ctx.fillStyle = wg; ctx.fillRect(x, yt, bw, bh + Math.max(1, yb - yt < 2 ? 2 : 0))
      ctx.fillStyle = rgba(o.city ? '#4f4a48' : th.roof, 0.95)
      if (o.city) ctx.fillRect(x - bw * 0.02, yt - Math.max(1, bh * 0.035), bw * 1.04, Math.max(1, bh * 0.05))
      else {
        ctx.beginPath(); ctx.moveTo(x - bw * 0.07, yt + 1); ctx.lineTo(x + bw * 0.5, yt - o.roofH * k); ctx.lineTo(x + bw * 1.07, yt + 1); ctx.closePath(); ctx.fill()
      }
      // Fenster
      if (bw > 24 && bh > 16) {
        const cols = Math.max(2, Math.round(bw / (bw > 90 ? 20 : 13))), rows = Math.max(1, Math.min(5, Math.round(bh / (bh > 90 ? 19 : 14))))
        ctx.fillStyle = o.city ? 'rgba(40,58,72,0.72)' : 'rgba(52,64,72,0.62)'
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          if (hash(o.seed * 7 + r * 3.1 + c * 1.7) < 0.18) continue
          ctx.fillRect(x + bw * (0.12 + c * 0.76 / cols), yt + bh * (0.12 + r * 0.72 / rows), bw * 0.42 / cols, bh * 0.36 / rows)
        }
      }
      ctx.restore()
    }
  }
}

// ---------- Zugfront und Führerstand ----------
function drawTrainNose(ctx, w, h, train, ratio, s, special) {
  const nw = Math.min(w * (w < 700 ? 0.7 : 0.35), h * 0.56)
  const nh = nw * 1.02, cx = w * 0.5, top = h - nh * 0.92
  const L = cx - nw * 0.48, R = cx + nw * 0.48, B = h + 30
  const ic = train.livery === 'ic'
  if (special && ratio > 0.08) {
    const aura = ctx.createRadialGradient(cx, top + nh * 0.55, nw * 0.1, cx, top + nh * 0.55, nw * 1.25)
    aura.addColorStop(0, `rgba(255,196,88,${0.34 * ratio})`); aura.addColorStop(0.45, `rgba(226,0,26,${0.2 * ratio})`); aura.addColorStop(1, 'rgba(255,120,40,0)')
    ctx.fillStyle = aura; ctx.beginPath(); ctx.ellipse(cx, top + nh * 0.6, nw * 1.25, nh * 0.95, 0, 0, TAU); ctx.fill()
  }
  const body = () => {
    ctx.beginPath(); ctx.moveTo(L, B)
    ctx.bezierCurveTo(L + nw * 0.005, top + nh * 0.6, cx - nw * 0.455, top + nh * 0.2, cx - nw * 0.34, top + nh * 0.065)
    ctx.quadraticCurveTo(cx, top - nh * 0.012, cx + nw * 0.34, top + nh * 0.065)
    ctx.bezierCurveTo(cx + nw * 0.455, top + nh * 0.2, R - nw * 0.005, top + nh * 0.6, R, B)
    ctx.closePath()
  }
  // Schatten unter dem Zug
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx, h - 2, nw * 0.56, Math.max(8, nh * 0.06), 0, 0, TAU); ctx.fill(); ctx.restore()
  // Karosserie
  ctx.save(); body()
  const bg = ctx.createLinearGradient(cx - nw * 0.5, top, cx + nw * 0.5, B)
  if (special) { bg.addColorStop(0, '#0a0c10'); bg.addColorStop(0.22, '#262c35'); bg.addColorStop(0.5, '#141920'); bg.addColorStop(0.78, '#2a1116'); bg.addColorStop(1, '#06080b') }
  else if (ic) { bg.addColorStop(0, '#a9b0b5'); bg.addColorStop(0.24, '#f1f3f4'); bg.addColorStop(0.55, '#ffffff'); bg.addColorStop(0.82, '#d9dee1'); bg.addColorStop(1, '#98a2a8') }
  else { bg.addColorStop(0, '#a9b4bd'); bg.addColorStop(0.24, '#f7f9fa'); bg.addColorStop(0.55, '#ffffff'); bg.addColorStop(0.82, '#dde4e8'); bg.addColorStop(1, '#96a2ab') }
  ctx.fillStyle = bg; ctx.fill(); ctx.clip()
  // Dachband
  ctx.fillStyle = special ? 'rgba(255,210,49,0.12)' : 'rgba(86,99,110,0.22)'; ctx.fillRect(L, top - 20, nw, nh * 0.15)
  if (special) {
    ctx.strokeStyle = 'rgba(255,210,49,0.55)'; ctx.lineWidth = Math.max(1.2, nw * 0.006)
    ctx.beginPath(); ctx.moveTo(L, top + nh * 0.135); ctx.quadraticCurveTo(cx, top + nh * 0.085, R, top + nh * 0.135); ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.moveTo(L, top + nh * 0.18); ctx.quadraticCurveTo(cx, top + nh * 0.13, R, top + nh * 0.18); ctx.stroke()
  }
  // Farbbänder
  const band = (f1, f2, fill) => {
    const y1 = top + nh * f1, y2 = top + nh * f2
    ctx.beginPath(); ctx.moveTo(L, y1 + nh * 0.012); ctx.quadraticCurveTo(cx, y1 - nh * 0.022, R, y1 + nh * 0.012)
    ctx.lineTo(R, y2 + nh * 0.018); ctx.quadraticCurveTo(cx, y2 - nh * 0.016, L, y2 + nh * 0.018); ctx.closePath(); ctx.fillStyle = fill; ctx.fill()
  }
  if (special) {
    band(0.462, 0.535, '#d90a1e'); band(0.462, 0.474, '#ffd231')
    // rote Flügel an den Flanken
    ctx.fillStyle = 'rgba(226,0,26,0.78)'
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + side * nw * 0.5, top + nh * 0.34); ctx.quadraticCurveTo(cx + side * nw * 0.39, top + nh * 0.55, cx + side * nw * 0.5, top + nh * 0.82); ctx.closePath(); ctx.fill()
    }
    ctx.strokeStyle = 'rgba(255,214,90,0.7)'; ctx.lineWidth = Math.max(1.2, nw * 0.007); ctx.beginPath(); ctx.moveTo(cx - nw * 0.49, top + nh * 0.445); ctx.quadraticCurveTo(cx, top + nh * 0.41, cx + nw * 0.49, top + nh * 0.445); ctx.stroke()
  } else {
    band(ic ? 0.458 : 0.465, ic ? 0.548 : 0.535, '#e2001a')
    band(ic ? 0.548 : 0.535, ic ? 0.558 : 0.544, 'rgba(255,255,255,0.24)')
  }
  // DB-Schriftzug mittig im roten Band – oberhalb der HUD-Zone
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = `800 ${nh * 0.05}px "Barlow Condensed", "Arial Narrow", sans-serif`; ctx.fillStyle = '#ffffff'
  if (special) { ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = nh * 0.02 }
  ctx.fillText('DB', cx, top + nh * 0.501); ctx.shadowBlur = 0
  // Unterer Schürzenbereich
  const sk = ctx.createLinearGradient(0, top + nh * 0.85, 0, B); sk.addColorStop(0, special ? '#1b2027' : '#3a4249'); sk.addColorStop(1, '#0a0d10')
  ctx.fillStyle = sk; ctx.fillRect(L, top + nh * 0.875, nw, nh * 0.2)
  if (special) { ctx.fillStyle = 'rgba(255,60,50,0.85)'; ctx.fillRect(cx - nw * 0.2, top + nh * 0.879, nw * 0.4, Math.max(2, nh * 0.012)) }
  // Kupplungsklappe
  ctx.fillStyle = 'rgba(16,20,24,0.9)'; ctx.beginPath(); ctx.roundRect(cx - nw * 0.095, top + nh * 0.885, nw * 0.19, nh * 0.075, nw * 0.02); ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1; ctx.stroke()
  // Frontscheibe
  const wx0 = cx - nw * 0.315, wx1 = cx + nw * 0.315, wy0 = top + nh * 0.19, wy1 = top + nh * 0.462
  const shield = () => {
    ctx.beginPath(); ctx.moveTo(wx0 + nw * 0.04, wy0); ctx.quadraticCurveTo(cx, wy0 - nh * 0.03, wx1 - nw * 0.04, wy0)
    ctx.lineTo(wx1, wy0 + nh * 0.055); ctx.quadraticCurveTo(wx1 - nw * 0.008, wy1, wx1 - nw * 0.075, wy1)
    ctx.lineTo(wx0 + nw * 0.075, wy1); ctx.quadraticCurveTo(wx0 + nw * 0.008, wy1, wx0, wy0 + nh * 0.055); ctx.closePath()
  }
  ctx.save(); shield()
  const wg = ctx.createLinearGradient(0, wy0, 0, wy1)
  if (special) { wg.addColorStop(0, '#0b0710'); wg.addColorStop(0.52, '#2a0a18'); wg.addColorStop(0.58, '#ff9d3d'); wg.addColorStop(0.66, '#7a1424'); wg.addColorStop(1, '#090b10') }
  else { wg.addColorStop(0, '#0a1219'); wg.addColorStop(0.5, '#243945'); wg.addColorStop(0.66, '#57758b'); wg.addColorStop(1, '#1a262e') }
  ctx.fillStyle = wg; ctx.fill(); ctx.clip()
  // Spiegelung im Glas
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.moveTo(wx0, wy0 + nh * 0.2); ctx.lineTo(wx0 + nw * 0.14, wy0 - nh * 0.02); ctx.lineTo(wx0 + nw * 0.24, wy0 - nh * 0.02); ctx.lineTo(wx0 + nw * 0.05, wy1); ctx.lineTo(wx0 - nw * 0.04, wy1); ctx.closePath(); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.moveTo(wx1 - nw * 0.12, wy0 - nh * 0.02); ctx.lineTo(wx1 - nw * 0.07, wy0 - nh * 0.02); ctx.lineTo(wx1 - nw * 0.22, wy1); ctx.lineTo(wx1 - nw * 0.27, wy1); ctx.closePath(); ctx.fill()
  if (special) { ctx.fillStyle = 'rgba(255,238,200,0.8)'; for (let i = 0; i < 12; i++) { const sx = cx + (hash(i * 3.3) - 0.5) * nw * 0.5, sy = wy0 + hash(i * 7.1 + 2) * (wy1 - wy0) * 0.5; ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.7, nw * 0.0035), 0, TAU); ctx.fill() } }
  ctx.restore()
  ctx.save(); shield(); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(1.2, nw * 0.006); ctx.stroke(); ctx.restore()
  // Scheibenwischer
  ctx.strokeStyle = 'rgba(8,12,16,0.92)'; ctx.lineWidth = Math.max(1.4, nw * 0.007); ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(cx - nw * 0.025, wy1 + nh * 0.005); ctx.lineTo(cx - nw * 0.2, wy0 + nh * 0.05); ctx.moveTo(cx + nw * 0.025, wy1 + nh * 0.005); ctx.lineTo(cx + nw * 0.225, wy0 + nh * 0.06); ctx.stroke()
  // Zielanzeige
  const dx = cx - nw * 0.235, dy = top + nh * 0.083, dw = nw * 0.47, dh = nh * 0.075
  ctx.fillStyle = '#080b0e'; ctx.beginPath(); ctx.roundRect(dx, dy, dw, dh, nw * 0.014); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1; ctx.stroke()
  const dest = (s.route?.to || 'München Hbf').replace(' Hbf', '').replace(' (Main) Hbf', '').toUpperCase()
  const label = special ? 'ICE SPEZIAL · 1.000.000 km/h' : `${ic ? 'IC 2' : 'ICE'} → ${dest}`
  ctx.font = '700 10px "Barlow Condensed", "Arial Narrow", sans-serif'
  const mw = Math.max(1, ctx.measureText(label).width)
  const fsz = Math.min(dh * 0.6, (dw * 0.86) / mw * 10)
  ctx.font = `700 ${fsz}px "Barlow Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillStyle = special ? '#ffd45c' : '#ffc94d'; ctx.shadowColor = special ? '#ffb02e' : '#ff9d1e'; ctx.shadowBlur = special ? fsz * 0.6 : fsz * 0.25
  ctx.fillText(label, cx, dy + dh * 0.54); ctx.shadowBlur = 0
  // Scheinwerfer
  ctx.save()
  const glowCol = special ? '#ffd27a' : '#dff3ff'
  ctx.shadowColor = glowCol; ctx.shadowBlur = nw * (special ? 0.1 : 0.055); ctx.fillStyle = special ? '#fff6dc' : '#f7fcff'
  if (special) {
    for (const side of [-1, 1]) {
      const hx = cx + side * nw * 0.345, hy = top + nh * 0.5
      ctx.beginPath(); ctx.moveTo(hx - nw * 0.07, hy + nh * 0.004); ctx.lineTo(hx + side * nw * 0.035, hy - nh * 0.017); ctx.lineTo(hx + side * nw * 0.065, hy + nh * 0.011); ctx.lineTo(hx - nw * 0.035, hy + nh * 0.025); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#9fe9ff'; ctx.fillRect(hx - nw * 0.03, top + nh * 0.478, nw * 0.075, Math.max(1.6, nh * 0.006)); ctx.fillStyle = '#fff6dc'
    }
  } else {
    for (const side of [-1, 1]) {
      const hx = cx + side * nw * 0.348, hy = top + nh * (ic ? 0.498 : 0.486)
      ctx.beginPath(); ctx.roundRect(hx - nw * 0.048, hy - nh * 0.019, nw * 0.096, nh * 0.038, nw * 0.017); ctx.fill()
    }
  }
  ctx.restore()
  // Die untere Zugfront bleibt bewusst frei: Dort liegen die HUD-Texte (nächster Halt, Tempo).
  ctx.restore()
  // Kontur
  ctx.save(); body(); ctx.strokeStyle = special ? 'rgba(255,214,90,0.3)' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1.2, nw * 0.005); ctx.stroke(); ctx.restore()
}

function drawCab(ctx, w, h, special, ratio) {
  const dy = h * 0.792
  // Dachhimmel
  const roof = ctx.createLinearGradient(0, 0, 0, h * 0.07); roof.addColorStop(0, '#04070a'); roof.addColorStop(1, '#111a21')
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.055); ctx.quadraticCurveTo(w * 0.5, h * 0.018, 0, h * 0.055); ctx.closePath(); ctx.fill()
  // A-Säulen
  const pillar = ctx.createLinearGradient(0, 0, w * 0.07, 0); pillar.addColorStop(0, '#04070a'); pillar.addColorStop(1, '#162129')
  ctx.fillStyle = pillar
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.06, 0); ctx.lineTo(w * 0.036, h * 0.82); ctx.lineTo(0, h * 0.82); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w * 0.94, 0); ctx.lineTo(w * 0.964, h * 0.82); ctx.lineTo(w, h * 0.82); ctx.closePath(); ctx.fill()
  // Armaturenbrett
  const dg = ctx.createLinearGradient(0, dy - 16, 0, h); dg.addColorStop(0, '#17222b'); dg.addColorStop(0.22, '#0b1218'); dg.addColorStop(1, '#04070a')
  ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(0, dy + 14); ctx.quadraticCurveTo(w * 0.5, dy - 24, w, dy + 14); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = special ? 'rgba(255,205,90,0.5)' : 'rgba(160,190,210,0.32)'; ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.moveTo(0, dy + 14); ctx.quadraticCurveTo(w * 0.5, dy - 24, w, dy + 14); ctx.stroke()
  // Lüftungsschlitze
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1
  for (let i = 0; i < 5; i++) { const y = dy + 42 + i * 9; ctx.beginPath(); ctx.moveTo(w * 0.5 - 70, y); ctx.lineTo(w * 0.5 + 70, y); ctx.stroke() }
  // Kleine Kontrollleuchten
  const cols = special ? ['#ffd231', '#ff5964', '#ffd231'] : ['#58d68d', '#ffd231', '#58d68d']
  cols.forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(w * 0.5 + (i - 1) * 34, dy + 16, 2.6, 0, TAU); ctx.fill() })
  ctx.globalAlpha = 1
}

// ---------- Effekte und Hauptfunktion ----------
function drawHorizonGlow(ctx, w, h, vpx, horizon, k, special) {
  const g = ctx.createRadialGradient(vpx, horizon, 2, vpx, horizon, Math.max(w, h) * 0.42)
  if (special) { g.addColorStop(0, `rgba(255,245,215,${0.65 * k})`); g.addColorStop(0.1, `rgba(255,205,95,${0.4 * k})`); g.addColorStop(0.38, `rgba(255,100,60,${0.14 * k})`); g.addColorStop(1, 'rgba(255,90,40,0)') }
  else { g.addColorStop(0, `rgba(255,250,235,${0.4 * k})`); g.addColorStop(0.3, `rgba(255,235,200,${0.12 * k})`); g.addColorStop(1, 'rgba(255,255,255,0)') }
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
}

function drawStreaks(ctx, w, h, vpx, horizon, t, inten, special, reduceMotion) {
  const count = Math.floor((special ? 24 + 46 * inten : 10 + 14 * inten) * (reduceMotion ? 0.4 : 1))
  const R = Math.max(w, h) * 0.82
  ctx.save(); ctx.lineCap = 'round'
  const palette = special ? ['#fff8e4', '#ffd45c', '#ff6a6a', '#bfeaff'] : ['#ffffff', '#eaf4ff']
  for (let i = 0; i < count; i++) {
    const ang = hash(i * 3.17 + 0.7) * TAU
    const dx = Math.cos(ang), dy = Math.sin(ang) * 0.62
    const sp = 0.32 + hash(i * 7.31 + 1.3) * 0.62
    const prog = (t * sp * (0.5 + inten * 2.1) + hash(i * 2.13 + 4.7)) % 1
    const r0 = (0.13 + 0.98 * prog * prog) * R
    const r1 = r0 + (0.05 + 0.3 * inten) * R * (0.35 + prog)
    const alpha = clamp(1 - Math.abs(prog - 0.55) * 1.25, 0, 1) * inten * (special ? 0.62 : 0.36)
    if (alpha < 0.015) continue
    const x0 = vpx + dx * r0, y0 = horizon + dy * r0, x1 = vpx + dx * r1, y1 = horizon + dy * r1
    if (Math.max(x0, x1) < -40 || Math.min(x0, x1) > w + 40 || Math.max(y0, y1) < -40 || Math.min(y0, y1) > h + 40) continue
    ctx.strokeStyle = rgba(palette[i % palette.length], alpha)
    ctx.lineWidth = Math.max(1, (special ? 1.2 + inten * 2.4 : 1.1) * (0.4 + prog * 0.9))
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
  }
  ctx.restore()
}

function drawVignette(ctx, w, h, special) {
  const R = Math.hypot(w, h) * 0.5
  const g = ctx.createRadialGradient(w * 0.5, h * 0.46, R * 0.42, w * 0.5, h * 0.5, R * 1.12)
  g.addColorStop(0, 'rgba(4,8,12,0)'); g.addColorStop(0.62, 'rgba(4,8,12,0.1)'); g.addColorStop(0.86, `rgba(4,8,12,${0.44 + special * 0.1})`); g.addColorStop(1, `rgba(2,5,8,${0.7 + special * 0.12})`)
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  if (special > 0.02) {
    const tg = ctx.createLinearGradient(0, 0, 0, h)
    tg.addColorStop(0, `rgba(255,170,60,${0.1 * special})`); tg.addColorStop(0.35, 'rgba(255,90,40,0)'); tg.addColorStop(0.72, 'rgba(226,0,26,0)'); tg.addColorStop(1, `rgba(255,70,40,${0.12 * special})`)
    ctx.fillStyle = tg; ctx.fillRect(0, 0, w, h)
  }
}

export function renderScene(ctx, w, h, s) {
  if (!ctx || w < 2 || h < 2) return
  const th = THEMES[s.route.theme] || THEMES.nord
  const train = s.train, special = !!train.special
  const ratio = clamp(s.speed / train.maxSpeed, 0, 1)
  const outside = s.camera !== 'cab'
  const horizon = h * (outside ? 0.392 : 0.43)
  const nearZ = outside ? 8.5 : 6.1
  const camH = outside ? 4.2 : 3.2
  const focal = Math.min(w * 1.05, h * 1.25) * (outside ? 1.02 : 0.97) * (1 + 0.05 * ratio)
  const bend = (s.bendN || 0) * w * 0.06
  const vpx = w * 0.5 + bend
  const t = s.time || 0
  const warp = special ? clamp((ratio - 0.006) / 0.18, 0, 1) : 0
  const proj = (z, x, y = 0) => { const zz = Math.max(z, nearZ); const k = focal / zz; return { x: w * 0.5 + bend * (1 - nearZ / zz) + x * k, y: horizon + (camH - y) * k, k } }
  const shake = s.reduceMotion ? 0 : (special ? ratio * ratio * 5.5 : ratio * ratio * 1.15)

  ctx.save()
  ctx.lineJoin = 'round'
  if (shake > 0.05) {
    ctx.translate((hash(t * 137.1) - 0.5) * 2 * shake, (hash(t * 91.7 + 3) - 0.5) * 2 * shake)
    ctx.scale(1.018, 1.018); ctx.translate(-w * 0.009, -h * 0.009)
  }
  drawSky(ctx, w, h, horizon, th, t)
  if (th.alps) drawAlps(ctx, w, horizon, th, s.route.seed)
  else {
    ridge(ctx, w, horizon + 8, Math.min(h * 0.1, 82), 0.0042, s.route.seed * 2.7, rgba(th.hillFar, 0.9))
    ridge(ctx, w, horizon + 24, Math.min(h * 0.07, 58), 0.0063, s.route.seed * 5.1, rgba(th.hillNear, 0.96))
  }
  drawSkyline(ctx, w, horizon, th, t)
  drawFields(ctx, w, h, horizon, th, s, proj, nearZ)
  drawTrack(ctx, w, h, horizon, th, s, proj, nearZ, warp)
  drawWind(ctx, w, th, s, proj, t, clamp(1 - warp * 2.4, 0, 1))
  drawObjects(ctx, w, h, horizon, th, s, proj, nearZ, warp, clamp(1 - warp * 2.1, 0, 1), t)
  drawStation(ctx, w, h, horizon, th, s, proj, nearZ, warp, t)
  drawCatenary(ctx, w, h, horizon, th, s, proj, nearZ, warp, t)
  ctx.restore()

  const streak = special ? warp : clamp((ratio - 0.76) / 0.24, 0, 1) * 0.3
  if (streak > 0.015) {
    drawHorizonGlow(ctx, w, h, vpx, horizon, special ? streak : streak * 0.5, special)
    // Schienen und Zug bleiben bei Glow/Streifen stabil – nur die Lichtspuren liegen darüber
    drawStreaks(ctx, w, h, vpx, horizon, t, streak, special, s.reduceMotion)
  }
  if (s.camera === 'cab') drawCab(ctx, w, h, special, ratio)
  else if (s.camera !== 'front') drawTrainNose(ctx, w, h, train, ratio, s, special)
  drawVignette(ctx, w, h, special ? warp : 0)
}
