import * as THREE from 'three'
import { mulberry32 } from './geometry.js'

const FONT_COND = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif'
const FONT_UI = 'Inter, "Segoe UI", Arial, sans-serif'

function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return { c, ctx: c.getContext('2d') }
}

export function canvasTexture(canvas, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]) }
  tex.anisotropy = aniso
  tex.needsUpdate = true
  return tex
}

// ---------- Kachelbare Oberflächen ----------
export function makeGroundTexture() {
  const { c, ctx } = makeCanvas(256, 256)
  const rng = mulberry32(91)
  ctx.fillStyle = '#e2e2da'; ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 6500; i++) {
    const x = rng() * 256, y = rng() * 256
    const v = 190 + Math.floor(rng() * 60)
    ctx.fillStyle = `rgba(${v},${v + 3},${v - 6},${0.22 + rng() * 0.25})`
    ctx.fillRect(x, y, 1 + rng() * 2.2, 1 + rng() * 2.6)
  }
  for (let i = 0; i < 900; i++) {
    ctx.strokeStyle = `rgba(${110 + Math.floor(rng() * 40)},${125 + Math.floor(rng() * 35)},${85 + Math.floor(rng() * 30)},0.25)`
    ctx.lineWidth = 1
    const x = rng() * 256, y = rng() * 256
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 3, y - 2 - rng() * 4); ctx.stroke()
  }
  return canvasTexture(c, { repeat: [1, 1] })
}

export function makeBallastTexture() {
  const { c, ctx } = makeCanvas(256, 256)
  const rng = mulberry32(414)
  ctx.fillStyle = '#77756d'; ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const x = rng() * 256, y = rng() * 256, s = 2 + rng() * 5
    const v = 92 + Math.floor(rng() * 105), warm = Math.floor((rng() - 0.5) * 14)
    ctx.fillStyle = `rgba(${v + warm},${v + warm * 0.6},${v - 4},${0.65 + rng() * 0.35})`
    ctx.beginPath(); ctx.ellipse(x, y, s, s * (0.55 + rng() * 0.4), rng() * 3.14, 0, 6.283); ctx.fill()
  }
  // dunkle Fugen
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = `rgba(30,30,28,${0.2 + rng() * 0.25})`
    ctx.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 1 + rng() * 2)
  }
  return canvasTexture(c)
}

export function makeConcreteTexture() {
  const { c, ctx } = makeCanvas(256, 256)
  const rng = mulberry32(77)
  ctx.fillStyle = '#cfcfca'; ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3600; i++) {
    const v = 160 + Math.floor(rng() * 80)
    ctx.fillStyle = `rgba(${v},${v},${v - 5},${0.1 + rng() * 0.16})`
    ctx.fillRect(rng() * 256, rng() * 256, 1 + rng() * 3, 1 + rng() * 3)
  }
  ctx.strokeStyle = 'rgba(70,72,72,0.2)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke()
  return canvasTexture(c)
}

export function makeTactileTexture() {
  const { c, ctx } = makeCanvas(64, 64)
  ctx.fillStyle = '#c9c4b4'; ctx.fillRect(0, 0, 64, 64)
  for (let y = 8; y < 64; y += 16) for (let x = 8; x < 64; x += 16) {
    ctx.fillStyle = '#e3dfd0'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 4.2, 0, 6.283); ctx.fill()
    ctx.fillStyle = 'rgba(80,74,60,0.25)'; ctx.beginPath(); ctx.arc(x + 1, y + 2, 4.2, 0, 6.283); ctx.fill()
  }
  return canvasTexture(c, { repeat: [1, 1] })
}

export function makeStoneTexture(base = '#b7a48e') {
  const { c, ctx } = makeCanvas(256, 256)
  const rng = mulberry32(311)
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 64) {
    const off = (Math.floor(y / 32) % 2) * 32
    const v = (rng() - 0.5) * 22
    ctx.fillStyle = v > 0 ? `rgba(255,245,230,${v / 255})` : `rgba(30,24,18,${-v / 255})`
    ctx.fillRect(x + off, y, 62, 30)
  }
  ctx.strokeStyle = 'rgba(60,50,40,0.22)'; ctx.lineWidth = 2
  for (let y = 0; y <= 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke() }
  for (let y = 0; y < 256; y += 32) {
    const off = (Math.floor(y / 32) % 2) * 32
    for (let x = 0; x <= 256; x += 64) { ctx.beginPath(); ctx.moveTo(x + off, y); ctx.lineTo(x + off, y + 32); ctx.stroke() }
  }
  return canvasTexture(c, { repeat: [1, 1] })
}

// ---------- Schilder, Logos, Anzeigen ----------
export function makeLogoTexture() {
  const { c, ctx } = makeCanvas(256, 184)
  ctx.clearRect(0, 0, 256, 184)
  ctx.fillStyle = '#e2001a'
  const r = 14
  ctx.beginPath(); ctx.roundRect(10, 10, 236, 164, r); ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.save(); ctx.translate(128, 104); ctx.transform(1, 0, -0.12, 1, 0, 0)
  ctx.font = `900 108px Arial, Helvetica, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText('DB', 2, 0); ctx.restore()
  ctx.fillRect(48, 142, 138, 14)
  return canvasTexture(c)
}

export function makeDestinationTexture(text) {
  const { c, ctx } = makeCanvas(1024, 96)
  ctx.fillStyle = '#050708'; ctx.fillRect(0, 0, 1024, 96)
  const label = (text || 'ICE').toUpperCase()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  let fs = 66
  ctx.font = `700 ${fs}px ${FONT_COND}`
  while (ctx.measureText(label).width > 940 && fs > 28) { fs -= 2; ctx.font = `700 ${fs}px ${FONT_COND}` }
  ctx.fillStyle = '#ffb52e'; ctx.shadowColor = '#ff8c15'; ctx.shadowBlur = 14
  ctx.fillText(label, 512, 52)
  ctx.shadowBlur = 0
  // LED-Pixelraster andeuten
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  for (let x = 0; x < 1024; x += 6) ctx.fillRect(x, 0, 1.6, 96)
  for (let y = 0; y < 96; y += 6) ctx.fillRect(0, y, 1024, 1.4)
  return canvasTexture(c)
}

export function makeSideLetteringTexture(title, sub) {
  const { c, ctx } = makeCanvas(512, 128)
  ctx.clearRect(0, 0, 512, 128)
  ctx.fillStyle = '#202a31'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  ctx.font = `800 56px ${FONT_COND}`
  ctx.fillText(title, 8, 48)
  ctx.font = `600 28px ${FONT_UI}`; ctx.fillStyle = '#4a565e'
  ctx.fillText(sub, 10, 98)
  return canvasTexture(c)
}

export function makePlatformSignTexture(name, platform, platformRow = null) {
  const { c, ctx } = makeCanvas(1024, 320)
  ctx.fillStyle = '#f6f5f0'; ctx.fillRect(0, 0, 1024, 320)
  ctx.strokeStyle = '#173a60'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 1014, 310)
  ctx.fillStyle = '#e2001a'; ctx.beginPath(); ctx.roundRect(36, 34, 112, 86, 7); ctx.fill()
  ctx.fillStyle = '#fff'; ctx.font = '900 66px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('DB', 92, 80)
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  ctx.fillStyle = '#14375e'
  let fs = 70
  ctx.font = `800 ${fs}px ${FONT_COND}`
  while (ctx.measureText(name).width > 930 && fs > 30) { fs -= 2; ctx.font = `800 ${fs}px ${FONT_COND}` }
  ctx.fillText(name, 38, 190)
  ctx.fillStyle = '#14375e'; ctx.fillRect(38, 242, 948, 4)
  ctx.font = `700 38px ${FONT_UI}`
  ctx.fillText(platformRow ? `${platformRow} · ${platform}` : platform, 40, 278)
  return canvasTexture(c)
}

export function makeHangingSignTexture(name, platformRow) {
  const { c, ctx } = makeCanvas(1024, 224)
  ctx.fillStyle = '#123a61'; ctx.fillRect(0, 0, 1024, 224)
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1024, 8)
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'
  ctx.font = `800 92px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.fillText(platformRow, 112, 118)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(206, 32, 3, 160)
  ctx.textAlign = 'left'; ctx.font = `700 68px ${FONT_COND}`
  let fs = 68; let w = ctx.measureText(name).width
  while (w > 740 && fs > 28) { fs -= 2; ctx.font = `700 ${fs}px ${FONT_COND}`; w = ctx.measureText(name).width }
  ctx.fillText(name, 238, 92)
  ctx.font = `600 34px ${FONT_UI}`; ctx.fillStyle = 'rgba(255,255,255,0.78)'
  ctx.fillText('Gleis ' + platformRow.replace(/^Gleis\s*/i, ''), 240, 164)
  return canvasTexture(c)
}

export function makeDepartureBoardTexture(route, clock = '08:12') {
  const { c, ctx } = makeCanvas(768, 512)
  ctx.fillStyle = '#05090d'; ctx.fillRect(0, 0, 768, 512)
  ctx.fillStyle = '#15202a'; ctx.fillRect(0, 0, 768, 74)
  ctx.fillStyle = '#f2f2ee'; ctx.font = `800 42px ${FONT_UI}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  ctx.fillText('Abfahrt', 28, 38)
  ctx.fillStyle = '#ffc13b'; ctx.font = `700 24px ${FONT_UI}`; ctx.textAlign = 'right'; ctx.fillText('Fernverkehr', 740, 40)
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2
  const rows = route.stations.slice(0, 4)
  rows.forEach((st, i) => {
    const y = 108 + i * 92
    if (i === 0) ctx.fillStyle = 'rgba(255,193,59,0.10)', ctx.fillRect(10, y - 40, 748, 80)
    ctx.fillStyle = '#ffd057'; ctx.font = `700 40px ${FONT_COND}`; ctx.textAlign = 'left'
    const mins = Math.round((st.km || 0) / 2.2) + 2
    const hh = 8 + Math.floor((12 + mins) / 60), mm = (12 + mins) % 60
    ctx.fillText(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, 26, y)
    ctx.fillStyle = '#e9eef2'; ctx.font = `700 38px ${FONT_UI}`
    let fs = 38; let label = st.name
    ctx.font = `700 ${fs}px ${FONT_UI}`
    while (ctx.measureText(label).width > 380 && fs > 22) { fs -= 2; ctx.font = `700 ${fs}px ${FONT_UI}` }
    ctx.fillText(label, 160, y)
    ctx.fillStyle = '#ffd057'; ctx.font = `700 34px ${FONT_COND}`; ctx.textAlign = 'right'
    ctx.fillText(`${route.line}  ${st.platform.replace(/^Gleis\s*/i, '')}`, 738, y)
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.beginPath(); ctx.moveTo(22, y + 42); ctx.lineTo(746, y + 42); ctx.stroke()
  })
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = `600 22px ${FONT_UI}`; ctx.textAlign = 'left'
  ctx.fillText(`Stand ${clock} · Alle Angaben ohne Gewähr`, 28, 482)
  return canvasTexture(c)
}

export function makeClockTexture(clock = '08:12') {
  const { c, ctx } = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)
  ctx.fillStyle = '#e2001a'; ctx.beginPath(); ctx.arc(128, 128, 122, 0, 6.283); ctx.fill()
  ctx.fillStyle = '#fbfbf7'; ctx.beginPath(); ctx.arc(128, 128, 108, 0, 6.283); ctx.fill()
  ctx.strokeStyle = '#1c2429'; ctx.fillStyle = '#1c2429'
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, major = i % 5 === 0
    ctx.lineWidth = major ? 6 : 2
    ctx.beginPath()
    ctx.moveTo(128 + Math.sin(a) * (major ? 82 : 90), 128 - Math.cos(a) * (major ? 82 : 90))
    ctx.lineTo(128 + Math.sin(a) * 98, 128 - Math.cos(a) * 98)
    ctx.stroke()
  }
  const [hh, mm] = clock.split(':').map(Number)
  const ma = ((mm || 0) / 60) * Math.PI * 2
  const ha = (((hh || 0) % 12 + (mm || 0) / 60) / 12) * Math.PI * 2
  ctx.lineCap = 'round'
  ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(ha) * 54, 128 - Math.cos(ha) * 54); ctx.stroke()
  ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(ma) * 82, 128 - Math.cos(ma) * 82); ctx.stroke()
  ctx.strokeStyle = '#e2001a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(0.8) * 88, 128 - Math.cos(0.8) * 88); ctx.stroke()
  ctx.fillStyle = '#1c2429'; ctx.beginPath(); ctx.arc(128, 128, 7, 0, 6.283); ctx.fill()
  return canvasTexture(c)
}

export function makeSpeedSignTexture(num) {
  const { c, ctx } = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)
  ctx.fillStyle = '#f8f8f4'; ctx.beginPath(); ctx.arc(128, 128, 118, 0, 6.283); ctx.fill()
  ctx.strokeStyle = '#111'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(128, 128, 110, 0, 6.283); ctx.stroke()
  ctx.fillStyle = '#111'; ctx.font = `800 ${String(num).length > 2 ? 104 : 124}px ${FONT_COND}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(String(num), 128, 136)
  return canvasTexture(c)
}

export function makeStationTitleTexture(name) {
  const { c, ctx } = makeCanvas(2048, 160)
  ctx.clearRect(0, 0, 2048, 160)
  const label = (name || 'BAHNHOF').toUpperCase()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  let fs = 118
  ctx.font = `800 ${fs}px ${FONT_COND}`
  while (ctx.measureText(label).width > 1900 && fs > 44) { fs -= 4; ctx.font = `800 ${fs}px ${FONT_COND}` }
  ctx.fillStyle = 'rgba(20,16,12,0.55)'; ctx.fillText(label, 1030, 88)
  ctx.fillStyle = '#2c2b29'; ctx.fillText(label, 1024, 82)
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillText(label, 1022, 79)
  return canvasTexture(c)
}

export function makeTunnelSignTexture(name) {
  const { c, ctx } = makeCanvas(1024, 160)
  ctx.fillStyle = '#132433'; ctx.fillRect(0, 0, 1024, 160)
  ctx.strokeStyle = 'rgba(255,210,49,0.85)'; ctx.lineWidth = 6; ctx.strokeRect(9, 9, 1006, 142)
  const label = (name || 'TUNNEL').toUpperCase()
  let fs = 104
  ctx.font = `800 ${fs}px ${FONT_COND}`
  while (ctx.measureText(label).width > 900 && fs > 40) { fs -= 4; ctx.font = `800 ${fs}px ${FONT_COND}` }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(label, 516, 88)
  ctx.fillStyle = '#f7f4ea'; ctx.fillText(label, 512, 84)
  return canvasTexture(c)
}

export function makeGlowTexture() {
  const { c, ctx } = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,0.6)'); g.addColorStop(0.55, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128)
  return canvasTexture(c, { srgb: false })
}
