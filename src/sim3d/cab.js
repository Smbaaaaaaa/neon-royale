import * as THREE from 'three'
import { clamp } from './geometry.js'
import { canvasTexture } from './textures.js'

const COND = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif'
const UI = 'Inter, "Segoe UI", Arial, sans-serif'
const fmt = (n) => new Intl.NumberFormat('de-DE').format(Math.round(n))

function makeScreen(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d')
  const tex = canvasTexture(c, { aniso: 4 })
  return { c, ctx, tex, w, h }
}

function fitFont(ctx, text, weight, family, maxWidth, startSize, minSize = 16) {
  let s = startSize
  ctx.font = `${weight} ${s}px ${family}`
  while (ctx.measureText(text).width > maxWidth && s > minSize) { s -= 2; ctx.font = `${weight} ${s}px ${family}` }
  return s
}

function panelBase(ctx, w, h, title, accent = '#ffd231') {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#0c1a25'); g.addColorStop(1, '#050c12')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(160,200,225,0.28)'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, w - 8, h - 8)
  ctx.fillStyle = accent; ctx.fillRect(18, 22, 6, 24)
  ctx.fillStyle = '#d6e4ec'; ctx.font = `700 19px ${UI}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillText(title, 34, 35)
  ctx.strokeStyle = 'rgba(160,200,225,0.2)'; ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.moveTo(18, 56); ctx.lineTo(w - 18, 56); ctx.stroke()
}

function drawMain(c, s) {
  const { ctx, w, h } = c
  panelBase(ctx, w, h, `${s.trainName || 'ICE'}  ·  DIAGNOSE`, s.special ? '#ffb43c' : '#ffd231')
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#8fa7b6'; ctx.font = `600 17px ${UI}`
  ctx.fillText('GESCHWINDIGKEIT', 26, 92)
  const speedStr = fmt(s.speed)
  ctx.fillStyle = s.special ? '#ffd66a' : '#f5fbff'
  ctx.shadowColor = s.special ? '#ff9a28' : '#4fb6ff'; ctx.shadowBlur = 16
  fitFont(ctx, speedStr, 700, COND, w * 0.60, 122, 48)
  ctx.fillText(speedStr, 24, 196)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#b8cbd6'; ctx.font = `700 25px ${COND}`
  ctx.fillText('km/h', 28, 229)
  // Tempolimit rund
  ctx.beginPath(); ctx.arc(w - 84, 146, 54, 0, 6.283); ctx.fillStyle = '#f4f3ec'; ctx.fill()
  ctx.lineWidth = 8; ctx.strokeStyle = s.special ? '#ffc23c' : '#e2001a'; ctx.stroke()
  ctx.textAlign = 'center'; ctx.fillStyle = '#141a1e'
  ctx.font = `700 12px ${UI}`; ctx.fillText('VMAX', w - 84, 123)
  fitFont(ctx, s.special ? '1 MIO' : String(s.maxSpeed), 800, COND, 80, 35, 16)
  ctx.fillText(s.special ? '1 MIO' : String(s.maxSpeed), w - 84, 156)
  // Statuszeile
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(20, 250, w - 40, 1.5)
  const gradient = s.gradientPermille || 0
  const gradCol = gradient > 0.5 ? '#ffb86b' : gradient < -0.5 ? '#7cffb0' : '#b8cbd6'
  const rows = [
    ['ANTRIEB', s.throttle ? 'LEISTUNG' : '—', s.throttle ? '#7cffb0' : '#607886'],
    ['BREMSE', s.brakeActive ? 'AKTIV' : '—', s.brakeActive ? '#ff7b6e' : '#607886'],
    ['TÜREN', s.doorsOpen ? 'OFFEN' : 'GESCHLOSSEN', s.doorsOpen ? '#ffc857' : '#7cffb0'],
    ['NEIGUNG', s.gradientText || '0 ‰', gradCol],
    ['BREMSWEG', s.brakingDistanceText || '—', '#d6e4ec'],
  ]
  rows.forEach(([k, v, col], i) => {
    const y = 276 + i * 20.5
    ctx.textAlign = 'left'; ctx.fillStyle = '#7f97a6'; ctx.font = `600 14px ${UI}`; ctx.fillText(k, 26, y)
    ctx.textAlign = 'right'; ctx.fillStyle = col; ctx.font = `700 14px ${UI}`; ctx.fillText(v, w - 26, y)
  })
  c.tex.needsUpdate = true
}

function drawLeft(c, s) {
  const { ctx, w, h } = c
  panelBase(ctx, w, h, 'ANTRIEB / BREMSE', '#ff8f6b')
  const x0 = 38, x1 = 96, yTop = 92, yBot = h - 52
  const drawBar = (x, label, val, col, active) => {
    ctx.fillStyle = '#0b1620'; ctx.fillRect(x, yTop, 46, yBot - yTop)
    ctx.strokeStyle = 'rgba(160,200,225,0.3)'; ctx.lineWidth = 2; ctx.strokeRect(x, yTop, 46, yBot - yTop)
    const bh = (yBot - yTop - 8) * clamp(val, 0, 1)
    const g = ctx.createLinearGradient(0, yBot, 0, yTop)
    g.addColorStop(0, col); g.addColorStop(1, active ? '#ffffff' : col)
    ctx.fillStyle = g; ctx.fillRect(x + 4, yBot - 4 - bh, 38, bh)
    for (let i = 1; i < 6; i++) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, yTop + (yBot - yTop) * i / 6, 46, 2) }
    ctx.fillStyle = '#9fb4c2'; ctx.font = `600 14px ${UI}`; ctx.textAlign = 'center'; ctx.fillText(label, x + 23, yBot + 26)
  }
  drawBar(x0, 'ZUG', s.throttle ? Math.max(0.25, s.ratio) : 0, '#5fe08f', s.throttle)
  drawBar(x1, 'BREMS', s.brakeActive ? 0.78 : 0, '#ff6d5f', s.brakeActive)
  // Rechte Spalte
  const px = 180
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  ctx.fillStyle = '#86a0b0'; ctx.font = `600 15px ${UI}`; ctx.fillText('AFB', px, 104)
  ctx.fillStyle = '#eaf4fa'; ctx.font = `700 44px ${COND}`; ctx.fillText(s.special ? '1.000.000' : String(s.maxSpeed), px, 148)
  ctx.fillStyle = '#86a0b0'; ctx.font = `600 15px ${UI}`; ctx.fillText('km/h Soll', px, 178)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(px, 198, w - px - 26, 1.5)
  ctx.fillStyle = '#86a0b0'; ctx.font = `600 14px ${UI}`; ctx.fillText('TÜREN', px, 224)
  ctx.fillStyle = s.doorsOpen ? '#ffc857' : '#7cffb0'; ctx.font = `700 20px ${COND}`
  ctx.fillText(s.doorsOpen ? 'OFFEN' : 'VERRIEGELT', px, 250)
  ctx.fillStyle = '#86a0b0'; ctx.font = `600 14px ${UI}`; ctx.fillText('STATUS', px, 278)
  ctx.fillStyle = '#eaf4fa'; ctx.font = `700 20px ${COND}`; ctx.fillText(s.status || 'BEREIT', px, 302)
  c.tex.needsUpdate = true
}

function drawRight(c, s) {
  const { ctx, w, h } = c
  panelBase(ctx, w, h, `FAHRPLAN  ·  ${s.line || ''}`, '#77c6ff')
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillStyle = '#86a0b0'; ctx.font = `600 15px ${UI}`
  ctx.fillText(s.freeMode ? 'FREIE FAHRT' : 'NÄCHSTER HALT', 26, 92)
  ctx.fillStyle = '#f2f9fd'
  fitFont(ctx, s.nextName || '—', 700, COND, w - 52, 48, 22)
  ctx.fillText(s.nextName || '—', 24, 137)
  ctx.fillStyle = '#ffd257'; ctx.font = `700 31px ${COND}`
  ctx.fillText(s.nextDistText || '', 26, 181)
  if (s.nextSub) { ctx.fillStyle = '#8fa9b8'; ctx.font = `600 17px ${UI}`; ctx.textAlign = 'right'; ctx.fillText(s.nextSub, w - 26, 181) }
  // Fortschrittsbalken
  const bx = 26, by = 214, bw = w - 52
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(bx, by, bw, 6)
  ctx.fillStyle = s.special ? '#ffbe4a' : '#ffd257'; ctx.fillRect(bx, by, bw * clamp(s.progress ?? 0, 0, 1), 6)
  // Untere Zeile
  ctx.textAlign = 'left'; ctx.fillStyle = '#86a0b0'; ctx.font = `600 15px ${UI}`; ctx.fillText('UHRZEIT', 26, 262)
  ctx.fillStyle = '#f2f9fd'; ctx.font = `700 32px ${COND}`; ctx.fillText(s.clock || '--:--', 24, 292)
  ctx.textAlign = 'right'; ctx.fillStyle = '#86a0b0'; ctx.font = `600 15px ${UI}`; ctx.fillText('MODUS', w - 26, 262)
  ctx.fillStyle = '#f2f9fd'; ctx.font = `700 28px ${COND}`; ctx.fillText(s.freeMode ? 'FREIE FAHRT' : 'FAHRPLAN', w - 26, 292)
  if (s.special) {
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffd66a'; ctx.font = `700 22px ${COND}`
    ctx.fillText('SONDERFAHRT · 1.000.000 km/h', 26, 332)
  }
  c.tex.needsUpdate = true
}

/**
 * Dreidimensionaler Führerstand, passend zur Kameraposition im Frontwagen.
 * Die Anzeigen sind echte Canvas-Texturen und werden aus dem Simulationszustand gespeist.
 */
export function createCabInterior(spec, trainMats, M) {
  const group = new THREE.Group(); group.name = 'cab-interior'; group.visible = false
  const disposables = [], textures = []
  const ownMats = {}

  const mat = (name, opts) => { const m = new THREE.MeshStandardMaterial(opts); ownMats[name] = m; return m }
  const cm = {
    sideGlass: (() => { const m = new THREE.MeshPhysicalMaterial({ color: '#0b1620', roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.2 }); ownMats.sideGlass = m; return m })(),
    dark: mat('dark', { color: '#171d22', roughness: 0.78, metalness: 0.08 }),
    mid: mat('mid', { color: '#2a3239', roughness: 0.66, metalness: 0.2 }),
    soft: mat('soft', { color: '#3a444c', roughness: 0.9, metalness: 0.02 }),
    alu: mat('alu', { color: '#9da7ad', roughness: 0.32, metalness: 0.75 }),
    black: mat('black', { color: '#070a0d', roughness: 0.4, metalness: 0.25 }),
    red: mat('red', { color: '#c9151b', roughness: 0.45, metalness: 0.15 }),
    yellow: mat('yellow', { color: '#e8b520', roughness: 0.55, metalness: 0.1 }),
    warm: mat('warm', { color: '#fff3da', emissive: '#ffe4ae', emissiveIntensity: 0.9, roughness: 0.4 }),
  }
  ownMats.warm.userData.noShadow = true
  const addMesh = (geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, material)
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz)
    m.castShadow = false; m.receiveShadow = false
    group.add(m)
    return m
  }
  const B = (w, h, d, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d); disposables.push(g)
    return addMesh(g, material, x, y, z, rx, ry, rz)
  }
  const beam = (a, b, thick, material) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b)
    const dir = vb.clone().sub(va), len = dir.length()
    const g = new THREE.BoxGeometry(thick, len, thick)
    const m = new THREE.Mesh(g, material)
    m.position.copy(va).add(vb).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    group.add(m); disposables.push(g)
    return m
  }

  // ----- Karosserie-Innenraum -----
  B(2.62, 0.07, 3.5, cm.dark, 0, 0.90, 6.05)               // Boden
  B(2.64, 0.07, 3.55, cm.mid, 0, 3.455, 6.08)              // Dachhimmel
  B(1.2, 0.025, 0.5, cm.warm, 0, 3.41, 5.65)               // Innenleuchte
  B(2.66, 0.12, 0.26, cm.dark, 0, 3.40, 4.98)              // Dachholm vorn
  B(2.6, 1.55, 0.08, cm.dark, 0, 1.70, 4.42)               // Stirnwand unter dem Tisch
  for (const sx of [-1, 1]) {
    // A-Säulen
    beam([sx * 1.24, 2.52, 4.46], [sx * 1.08, 3.40, 4.98], 0.12, cm.dark)
    // Seitenwände mit Fensteröffnung (z 4.85..6.55, y 2.55..3.23)
    B(0.08, 1.66, 3.5, cm.mid, sx * 1.33, 1.72, 6.08)      // unteres Panel
    B(0.08, 0.22, 3.5, cm.mid, sx * 1.33, 3.34, 6.08)      // oberer Streifen
    B(0.08, 0.68, 0.5, cm.mid, sx * 1.33, 2.89, 4.60)
    B(0.08, 0.68, 1.28, cm.mid, sx * 1.33, 2.89, 7.19)
    // Fensterglas + Rahmen
    const wg = new THREE.PlaneGeometry(1.7, 0.68); disposables.push(wg)
    addMesh(wg, cm.sideGlass, sx * 1.295, 2.89, 5.70, 0, sx * Math.PI / 2, 0)
    B(0.05, 0.05, 1.74, cm.alu, sx * 1.29, 2.55, 5.70)
    B(0.05, 0.05, 1.74, cm.alu, sx * 1.29, 3.23, 5.70)
    B(0.05, 0.68, 0.05, cm.alu, sx * 1.29, 2.89, 4.83)
    B(0.05, 0.68, 0.05, cm.alu, sx * 1.29, 2.89, 6.57)
    // Seitliche Bedienkonsole
    B(0.24, 0.12, 1.5, cm.mid, sx * 1.17, 2.52, 5.52)
    B(0.2, 0.04, 1.36, cm.soft, sx * 1.15, 2.60, 5.52)
    // Kippschalter / Taster
    for (let i = 0; i < 5; i++) {
      B(0.055, 0.035, 0.09, i === 2 ? cm.red : cm.black, sx * 1.11, 2.63, 5.02 + i * 0.19)
    }
    B(0.045, 0.025, 0.045, cm.warm, sx * 1.06, 2.635, 4.96)
    // Türholm / Griff
    B(0.05, 0.32, 0.06, cm.alu, sx * 1.27, 2.35, 4.62)
  }

  // ----- Armaturenträger -----
  B(2.58, 0.16, 0.58, cm.mid, 0, 2.44, 4.76)               // Haupttisch
  B(2.58, 0.05, 0.2, cm.soft, 0, 2.535, 4.55)              // vordere Kante
  for (const sx of [-1, 1]) {
    B(0.62, 0.16, 0.86, cm.mid, sx * 1.00, 2.45, 4.92, 0, sx * -0.26, 0)
    B(0.12, 0.34, 0.72, cm.dark, sx * 1.24, 2.25, 4.86, 0, sx * -0.26, 0)
  }
  // Instrumentenkonsole (leicht zum Fahrer geneigt)
  B(1.82, 0.62, 0.22, cm.dark, 0, 2.67, 4.49, -0.16, 0, 0)
  B(1.86, 0.08, 0.28, cm.soft, 0, 2.385, 4.55)
  // Ablagefach / Lüftungsdüsen
  for (const sx of [-0.52, 0.52]) {
    B(0.42, 0.045, 0.04, cm.black, sx, 2.535, 4.47, -0.34, 0, 0)
    B(0.42, 0.045, 0.04, cm.black, sx, 2.475, 4.49, -0.34, 0, 0)
  }

  // ----- Displays -----
  const mainS = makeScreen(512, 384), leftS = makeScreen(384, 300), rightS = makeScreen(512, 360)
  textures.push(mainS.tex, leftS.tex, rightS.tex)
  const screenMat = (s) => new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })
  const addScreen = (s, w, h, x, y, z, ry) => {
    const dark = ownMats.black
    B(w + 0.045, h + 0.045, 0.035, dark, x, y, z - 0.018, -0.34, ry, 0)
    const g = new THREE.PlaneGeometry(w, h); disposables.push(g)
    const m = new THREE.Mesh(g, screenMat(s))
    m.position.set(x, y, z + 0.004); m.rotation.set(-0.34, ry, 0); group.add(m)
    return m
  }
  // mittleres Hauptdisplay etwas größer, seitliche Displays angewinkelt.
  // Die Displays sitzen auf der fahrerseitigen Fläche des Instrumententrägers (z ≈ 4.6),
  // damit sie nicht hinter dem Konsolenblock liegen.
  addScreen(mainS, 0.62, 0.465, 0, 2.80, 4.615, 0)
  addScreen(leftS, 0.42, 0.328, -0.58, 2.79, 4.625, 0.24)
  addScreen(rightS, 0.50, 0.352, 0.565, 2.79, 4.62, -0.25)

  // ----- Fahr- und Bremshebel -----
  const mkLever = (x, knobMat) => {
    B(0.2, 0.055, 0.38, cm.alu, x, 2.55, 4.86, 0, 0.1, 0)
    const g = new THREE.BoxGeometry(0.05, 0.26, 0.05); disposables.push(g)
    const slot = B(0.045, 0.02, 0.26, cm.black, x, 2.585, 4.86, 0, 0.1, 0)
    slot.position.z = 4.86
    const pivot = new THREE.Group(); pivot.position.set(x, 2.58, 4.86); group.add(pivot)
    const arm = new THREE.Mesh(g, cm.alu); arm.position.y = 0.13; pivot.add(arm)
    const kg = new THREE.BoxGeometry(0.12, 0.085, 0.17); disposables.push(kg)
    const knob = new THREE.Mesh(kg, knobMat); knob.position.y = 0.275; pivot.add(knob)
    const sg = new THREE.BoxGeometry(0.125, 0.022, 0.05); disposables.push(sg)
    const stripe = new THREE.Mesh(sg, cm.warm); stripe.position.set(0, 0.3, 0.045); pivot.add(stripe)
    return pivot
  }
  const tractionLever = mkLever(-0.73, cm.black)
  const brakeLever = mkLever(0.73, cm.red)
  tractionLever.rotation.z = 0.05; brakeLever.rotation.z = -0.05

  // ----- Taster, Notbremsung, Funkgerät -----
  B(0.2, 0.04, 0.2, cm.yellow, 0.96, 2.545, 4.72)
  const estopGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.06, 18); disposables.push(estopGeo)
  addMesh(estopGeo, cm.red, 0.96, 2.59, 4.72)
  // Drucktaster (Türen, Sifa, etc.)
  const btnPositions = [[-0.98, 4.78], [-0.9, 4.68], [0.38, 4.66], [0.48, 4.66], [0.58, 4.66], [-0.32, 4.64], [-0.22, 4.64], [-0.12, 4.64]]
  btnPositions.forEach(([bx, bz], i) => B(0.065, 0.035, 0.065, i === 1 ? cm.red : cm.black, bx, 2.55, bz))
  const ledDoor = B(0.04, 0.02, 0.04, cm.warm, 0.42, 2.56, 4.60)
  // Funkgerät mit Hörer
  B(0.26, 0.09, 0.2, cm.dark, -0.42, 2.555, 4.76)
  B(0.07, 0.22, 0.06, cm.black, -0.62, 2.56, 4.72, 0.2, 0, 0.2)
  // Kaffeebecher? Nein – sachlich bleiben. Dafür Notizzettel/Klemmbrett:
  B(0.22, 0.012, 0.3, cm.soft, 0.16, 2.532, 4.86, 0, 0.15, 0)

  const cabLight = new THREE.PointLight('#ffe6c0', 0.75, 3.4, 2)
  cabLight.position.set(0, 2.98, 5.15); group.add(cabLight)

  // ----- Anzeigenlogik -----
  let lastKey = ''
  let lastDraw = 0
  let routeInfo = { line: '', special: spec.id === 'spezial' }
  let doorAmt = -1

  function redraw(s) {
    drawMain(mainS, s); drawLeft(leftS, s); drawRight(rightS, s)
  }
  const defaultState = {
    speed: 0, maxSpeed: 250, ratio: 0, doorsOpen: true, throttle: false, brakeActive: false,
    nextName: '—', nextDistText: '', nextSub: '', clock: '08:12', progress: 0, freeMode: false, mode: 'plan',
    line: '', trainName: spec.label, special: spec.id === 'spezial', status: 'BEREIT',
    gradientPermille: 0, gradientText: '0 ‰', brakingDistanceText: '—',
  }

  const api = {
    group,
    setRoute(route) {
      routeInfo = { line: route.line || '', special: spec.id === 'spezial' }
      lastKey = ''
    },
    update(dt, state, time) {
      if (!group.visible) return
      const s = { ...defaultState, ...(state || {}), line: (state && state.line) || routeInfo.line, trainName: spec.label, special: spec.id === 'spezial' }
      // Hebelstellung weich nachführen
      const tTarget = s.throttle ? -0.5 : 0
      const bTarget = s.brakeActive ? 0.5 : 0
      const k = 1 - Math.exp(-dt * 12)
      tractionLever.rotation.x += (tTarget - tractionLever.rotation.x) * k
      brakeLever.rotation.x += (bTarget - brakeLever.rotation.x) * k
      // Tür-LED
      ledDoor.material = s.doorsOpen ? cm.yellow : cm.warm
      // Anzeigen nur bei Änderungen neu zeichnen (max. ca. 5 Hz)
      const key = [Math.round(s.speed), s.maxSpeed, s.doorsOpen, s.throttle, s.brakeActive, s.nextName, s.nextDistText, s.nextSub, s.clock, Math.round((s.progress || 0) * 200), s.freeMode, s.line, s.status, s.gradientText, s.brakingDistanceText, Math.round((s.gradientPermille || 0) * 10)].join('|')
      if (key !== lastKey && time - lastDraw > 0.12) { lastKey = key; lastDraw = time; redraw(s) }
    },
    dispose() {
      for (const g of disposables) g.dispose()
      for (const t of textures) t.dispose()
      for (const m of Object.values(ownMats)) m.dispose()
      // Display-Materialien
      group.traverse(o => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial) o.material.dispose() })
    },
  }
  redraw(defaultState)
  return api
}
