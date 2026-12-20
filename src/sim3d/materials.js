import * as THREE from 'three'
import {
  makeGroundTexture, makeBallastTexture, makeConcreteTexture, makeTactileTexture,
  makeStoneTexture, makeLogoTexture, makeGlowTexture, makeSpeedSignTexture, makeTunnelSignTexture,
} from './textures.js'

/**
 * Gemeinsame Materialien für Welt, Bahnhof und Vegetation.
 * Texturen werden prozedural erzeugt und einmalig angelegt.
 */
export function createSharedMaterials(renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const texGround = makeGroundTexture(); texGround.anisotropy = aniso
  const texBallast = makeBallastTexture(); texBallast.anisotropy = aniso
  const texConcrete = makeConcreteTexture(); texConcrete.anisotropy = aniso
  const texTactile = makeTactileTexture(); texTactile.anisotropy = aniso
  const texStone = makeStoneTexture(); texStone.anisotropy = aniso; texStone.repeat.set(5, 4)
  const texStoneWarm = makeStoneTexture('#c8b59d'); texStoneWarm.anisotropy = aniso; texStoneWarm.repeat.set(6, 3)

  const M = {
    textures: { texGround, texBallast, texConcrete, texTactile, texStone, texStoneWarm },
    terrain: new THREE.MeshStandardMaterial({ vertexColors: true, map: texGround, roughness: 1, metalness: 0 }),
    water: new THREE.MeshStandardMaterial({ color: '#3f6f86', roughness: 0.14, metalness: 0.25, envMapIntensity: 1.35, side: THREE.DoubleSide }),
    ballast: new THREE.MeshStandardMaterial({ map: texBallast, color: '#c9c5bc', roughness: 0.96, metalness: 0.02 }),
    rail: new THREE.MeshStandardMaterial({ color: '#c4cbd1', roughness: 0.2, metalness: 0.96, envMapIntensity: 1.25 }),
    railRust: new THREE.MeshStandardMaterial({ color: '#6f5a4b', roughness: 0.8, metalness: 0.35 }),
    sleeper: new THREE.MeshStandardMaterial({ color: '#a09c94', roughness: 0.92, metalness: 0.02 }),
    steel: new THREE.MeshStandardMaterial({ color: '#48545b', roughness: 0.52, metalness: 0.62 }),
    steelLight: new THREE.MeshStandardMaterial({ color: '#879399', roughness: 0.42, metalness: 0.7, envMapIntensity: 1.0 }),
    wire: new THREE.MeshStandardMaterial({ color: '#1d2429', roughness: 0.55, metalness: 0.45 }),
    concrete: new THREE.MeshStandardMaterial({ map: texConcrete, color: '#c4c3bc', roughness: 0.9, metalness: 0.02 }),
    platformTop: new THREE.MeshStandardMaterial({ map: texConcrete, color: '#d7d3c9', roughness: 0.86, metalness: 0.02 }),
    concreteDark: new THREE.MeshStandardMaterial({ map: texConcrete, color: '#8f908d', roughness: 0.92 }),
    tactile: new THREE.MeshStandardMaterial({ map: texTactile, roughness: 0.9 }),
    safetyLine: new THREE.MeshStandardMaterial({ color: '#efefe8', roughness: 0.75 }),
    stone: new THREE.MeshStandardMaterial({ map: texStoneWarm, color: '#e0cdb2', roughness: 0.9, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: '#a89682', roughness: 0.92 }),
    stationRoof: new THREE.MeshStandardMaterial({ color: '#3f464c', roughness: 0.7, metalness: 0.25, side: THREE.DoubleSide }),
    shedSteel: new THREE.MeshStandardMaterial({ color: '#35454d', roughness: 0.48, metalness: 0.55 }),
    shedGlass: new THREE.MeshPhysicalMaterial({
      color: '#bcd2e4', roughness: 0.16, metalness: 0.05, transparent: true, opacity: 0.27,
      side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.1, clearcoat: 0.4,
    }),
    stationGlass: new THREE.MeshStandardMaterial({ color: '#14283a', roughness: 0.12, metalness: 0.72, envMapIntensity: 1.45 }),
    windowDark: new THREE.MeshStandardMaterial({ color: '#1e2d3a', roughness: 0.2, metalness: 0.5, envMapIntensity: 1.0 }),
    benchWood: new THREE.MeshStandardMaterial({ color: '#6b4e33', roughness: 0.78 }),
    benchMetal: new THREE.MeshStandardMaterial({ color: '#2e383e', roughness: 0.45, metalness: 0.65 }),
    lampWarm: new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffd58a', emissiveIntensity: 1.9, roughness: 0.4 }),
    lampCool: new THREE.MeshStandardMaterial({ color: '#f4fbff', emissive: '#d9ecff', emissiveIntensity: 1.5, roughness: 0.4 }),
    trashBin: new THREE.MeshStandardMaterial({ color: '#35434c', roughness: 0.55, metalness: 0.45 }),
    trunk: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 }),
    settlement: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide }),
    whitePlate: new THREE.MeshBasicMaterial({ color: '#f2f1eb', side: THREE.DoubleSide }),
    settlementWindows: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.6, envMapIntensity: 1.15, side: THREE.DoubleSide }),
    turbine: new THREE.MeshStandardMaterial({ color: '#eef1f1', roughness: 0.48, metalness: 0.12 }),
    turbineBase: new THREE.MeshStandardMaterial({ color: '#b9bcb9', roughness: 0.82 }),
    overpass: new THREE.MeshStandardMaterial({ map: texConcrete, color: '#b1b2ad', roughness: 0.9 }),
    asphalt: new THREE.MeshStandardMaterial({ color: '#3d4145', roughness: 0.95 }),
    signalBody: new THREE.MeshStandardMaterial({ color: '#161b1e', roughness: 0.55, metalness: 0.35 }),
    signalGreen: new THREE.MeshBasicMaterial({ color: '#5dff92', toneMapped: false }),
    signalOff: new THREE.MeshStandardMaterial({ color: '#1d2427', roughness: 0.35, metalness: 0.3 }),
    signPost: new THREE.MeshStandardMaterial({ color: '#6d777c', roughness: 0.6, metalness: 0.45 }),
    balise: new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.6 }),
    relay: new THREE.MeshStandardMaterial({ color: '#9aa2a2', roughness: 0.7, metalness: 0.25 }),
    // Tunnel: dunkle Röhrenauskleidung, hellere Rippen, Gehwege, Portal und warme Leuchtleisten
    tunnelLining: new THREE.MeshStandardMaterial({
      map: texConcrete, color: '#5c6062', roughness: 0.95, metalness: 0.03, side: THREE.DoubleSide,
      emissive: '#141719', emissiveIntensity: 0.65, envMapIntensity: 0.25,
    }),
    tunnelRib: new THREE.MeshStandardMaterial({
      map: texConcrete, color: '#8d908e', roughness: 0.88, metalness: 0.04, side: THREE.DoubleSide,
      emissive: '#191c1e', emissiveIntensity: 0.35, envMapIntensity: 0.3,
    }),
    tunnelWalk: new THREE.MeshStandardMaterial({
      map: texConcrete, color: '#a8a7a1', roughness: 0.94, metalness: 0.02,
      emissive: '#101213', emissiveIntensity: 0.3,
    }),
    tunnelPortal: new THREE.MeshStandardMaterial({ map: texConcrete, color: '#b8b3a8', roughness: 0.9, metalness: 0.02 }),
    tunnelPortalTrim: new THREE.MeshStandardMaterial({ map: texConcrete, color: '#d3cfc4', roughness: 0.86, metalness: 0.02 }),
    tunnelLamp: new THREE.MeshBasicMaterial({ color: '#ffe7b5', toneMapped: false }),
  }
  M.tunnelSignMats = new Map()
  M.tunnelSign = (name) => {
    if (!M.tunnelSignMats.has(name)) {
      const tex = makeTunnelSignTexture(name)
      M.tunnelSignMats.set(name, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -3 }))
    }
    return M.tunnelSignMats.get(name)
  }
  M.logoTexture = makeLogoTexture()
  M.glowTexture = makeGlowTexture()
  M.logoMat = new THREE.MeshBasicMaterial({ map: M.logoTexture, transparent: true, alphaTest: 0.08, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: true })
  M.signMats = new Map()
  M.signMat = (tex) => {
    if (!M.signMats.has(tex)) M.signMats.set(tex, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }))
    return M.signMats.get(tex)
  }
  M.screenMat = (tex) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide })
  M.speedSign = (num) => {
    const key = 'speed:' + num
    if (!M.signMats.has(key)) M.signMats.set(key, new THREE.MeshStandardMaterial({ map: makeSpeedSignTexture(num), roughness: 0.55, metalness: 0.05, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }))
    return M.signMats.get(key)
  }
  M.dispose = () => {
    for (const k of Object.keys(M)) {
      const v = M[k]
      if (v && v.isMaterial) v.dispose()
    }
    for (const t of Object.values(M.textures)) t.dispose()
    M.logoTexture.dispose(); M.glowTexture.dispose()
    for (const [k, mat] of M.signMats) {
      if (k.startsWith('speed:')) mat.map?.dispose()
      mat.dispose()
    }
    M.signMats.clear()
    for (const mat of M.tunnelSignMats.values()) { mat.map?.dispose(); mat.dispose() }
    M.tunnelSignMats.clear()
  }
  return M
}
