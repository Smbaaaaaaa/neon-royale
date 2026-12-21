// QA-Smoketest: baut jeden Abschnitt mit Bahnhofsteil für alle 4 Strecken in Node (ohne Browser).
// Fängt Laufzeitfehler in der Bahnhofs- und Abschnittsgenerierung ab und meldet Dreieckszahlen.
import * as THREE from 'three'

// --- Minimaler Canvas-/DOM-Ersatz für die Texturerzeugung ---
const noop = () => {}
const grad = { addColorStop: noop }
function makeCtx() {
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === 'measureText') return (s) => ({ width: String(s).length * 20 })
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad
      if (k === 'createPattern') return () => null
      if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      if (typeof k === 'string') return (...a) => undefined
      return undefined
    },
    set() { return true },
  })
  return ctx
}
globalThis.document = {
  createElement(tag) {
    return { width: 0, height: 0, style: {}, getContext: () => makeCtx(), toDataURL: () => '', addEventListener: noop }
  },
}
globalThis.window = globalThis
if (!globalThis.self) globalThis.self = globalThis

const { LINES } = await import('../src/sim3d/world/geo.js')
const { getRoutePlan } = await import('../src/sim3d/world/plan.js')
const { CHUNK } = await import('../src/sim3d/config.js')
const { createSharedMaterials } = await import('../src/sim3d/materials.js')
const { createStationKit } = await import('../src/sim3d/station.js')
const { buildChunk } = await import('../src/sim3d/chunks.js')

const M = createSharedMaterials({ capabilities: { getMaxAnisotropy: () => 4 } })
let failures = 0
for (const line of Object.values(LINES)) {
  const plan = getRoutePlan(line.id)
  const align = plan.align
  const route = { id: line.id, line: line.line, name: line.name, stations: align.stations, seed: line.seed }
  const kit = createStationKit(route, M)
  const chunkIdx = new Set()
  for (const z of plan.stationZones) {
    for (let i = Math.floor(z.s0 / CHUNK); i <= Math.floor(z.s1 / CHUNK); i++) chunkIdx.add(i)
  }
  let totalTris = 0, maxTris = 0, maxIdx = -1, stationChunks = 0
  for (const idx of chunkIdx) {
    const pose = align.chunkPoses[idx]
    const chunk = { index: idx, start: idx * CHUNK, chunk: CHUNK, kappa: pose.kappa, pose }
    try {
      const group = buildChunk(chunk, { plan, align, M, kit, line: plan.line, themeName: 'north', seed: line.seed })
      let tris = 0
      group.traverse((o) => {
        if (o.isMesh && o.geometry) {
          const g = o.geometry
          const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3
          tris += n * (o.isInstancedMesh ? o.count : 1)
        }
      })
      totalTris += tris; stationChunks++
      if (tris > maxTris) { maxTris = tris; maxIdx = idx }
    } catch (e) {
      failures++
      console.error(`FEHLER ${line.id} Abschnitt ${idx}: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`)
    }
  }
  console.log(`${line.id}: ${stationChunks} Bahnhofsabschnitte gebaut, Fehler: ${failures}, Dreiecke im Schnitt ${Math.round(totalTris / Math.max(1, stationChunks))}, max ${Math.round(maxTris)} (Abschnitt ${maxIdx})`)
  kit.dispose()
}
if (failures) { console.error(`${failures} Fehler`); process.exit(1) }
console.log('Smoketest bestanden.')
process.exit(0)
