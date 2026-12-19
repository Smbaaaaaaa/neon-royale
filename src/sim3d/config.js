// Zentrale Konfiguration der 3D-Welt.
// Alle Längen in Metern, Geschwindigkeiten in m/s, sofern nicht anders beschriftet.

export const CHUNK = 56
export const START_CHUNK = -10
export const VIEW_AHEAD = 12
export const VIEW_BEHIND = 8

// Der Bahnhof am Start ist ein vereinfachter, eigens gebauter Durchgangsbahnhof mit großer Bogenhalle.
// Die Beschilderung kommt aus den Streckendaten (route.from / route.stations[0].platform).
export const STATION = {
  firstChunk: -7,
  lastChunk: 0,
  start: -388,
  facadeEnd: 42,
  platformStart: -380,
  platformEnd: 46,
  platformX0: 2.25,
  platformX1: 8.75,
  platformY: 0.55,
  canopyCx: 0.45,
  canopyRx: 10.85,
  canopyRy: 9.3,
  canopyY0: 4.5,
  bay: 14,
  facadeX: 11.95,
  facadeDepth: 12,
  facadeHeight: 12.6,
}

// Streng begrenzte Sichtweite hält die Zahl der geladenen Weltabschnitte konstant.
// (Grundlage für späteres Nachladen größerer Weltbereiche.)
export const RENDER = {
  fovOutside: 46,
  fovCab: 62,
  fovChase: 55,
  fogNear: 120,
  fogFar: 720,
}

export const WORLD_THEMES = {
  nord: {
    label: 'Norddeutsche Tiefebene',
    skyTop: '#3d7dbb', skyHorizon: '#eadfcb', skyGround: '#c9d6d5',
    sunColor: '#fff1d4', sunAz: 0.62, sunEl: 0.46,
    cloudAmount: 0.50, cloudColor: '#fff8ec', cloudShade: '#c5ced8',
    fog: '#d5dfe3', exposure: 1.02,
    hemiSky: '#d3e6ff', hemiGround: '#69754f', hemiIntensity: 0.82,
    sunIntensity: 2.85, sunLight: '#fff0d2',
    grass: ['#6c8a4f', '#799652', '#5f7e49', '#7c9250'],
    fields: ['#86a257', '#98a85d', '#c2b06a', '#6e9152', '#a3a45b', '#b9a968', '#7b9a50'],
    forest: '#30563b', leaves: ['#38603f', '#4c7343', '#608348', '#2e5439', '#778f4b'],
    conifer: 0.14, treeDensity: 13, bushDensity: 8, buildingDensity: 0.52, turbineDensity: 0.42,
    curve: 0.95, terrainAmp: 1.6,
    horizon: [
      { radius: 1000, amp: 26, base: '#94a9a6', peak: '#718c84', snow: 0 },
      { radius: 1420, amp: 48, base: '#a9b9ba', peak: '#8fa4a7', snow: 0 },
    ],
  },
  west: {
    label: 'Städte, Wälder und Flusstäler',
    skyTop: '#3d76b3', skyHorizon: '#ead7c3', skyGround: '#cfc8ba',
    sunColor: '#ffe9c8', sunAz: 0.85, sunEl: 0.42,
    cloudAmount: 0.44, cloudColor: '#fff1e2', cloudShade: '#bcc4d2',
    fog: '#d9d6cc', exposure: 1.0,
    hemiSky: '#cfe0ff', hemiGround: '#6a6650', hemiIntensity: 0.78,
    sunIntensity: 2.7, sunLight: '#ffe8c9',
    grass: ['#6c854d', '#7b8f4f', '#5e7a47', '#7a8a4b'],
    fields: ['#819b52', '#9a9b58', '#bdab65', '#6c8a4d', '#a39157', '#8e9c55', '#c1b36f'],
    forest: '#34503b', leaves: ['#3c5d3f', '#527044', '#687f45', '#304b37', '#7d8748'],
    conifer: 0.26, treeDensity: 14, bushDensity: 7, buildingDensity: 0.9, turbineDensity: 0.16,
    curve: 0.85, terrainAmp: 3.0,
    horizon: [
      { radius: 1000, amp: 42, base: '#97a5ae', peak: '#748692', snow: 0 },
      { radius: 1420, amp: 74, base: '#afb9c3', peak: '#909fac', snow: 0 },
    ],
  },
  alpen: {
    label: 'Alpenvorland und Bergketten',
    skyTop: '#3477bf', skyHorizon: '#dce7e8', skyGround: '#bccbc8',
    sunColor: '#fff4da', sunAz: 0.42, sunEl: 0.55,
    cloudAmount: 0.38, cloudColor: '#fffaf1', cloudShade: '#bcc9d8',
    fog: '#d3e1e6', exposure: 1.02,
    hemiSky: '#d6e9ff', hemiGround: '#5d6f55', hemiIntensity: 0.86,
    sunIntensity: 2.95, sunLight: '#fff3dc',
    grass: ['#698b51', '#759553', '#5c7d49', '#789050'],
    fields: ['#7fa055', '#90a55b', '#b7aa66', '#698f51', '#9da25a', '#a8b56a', '#789a52'],
    forest: '#2c533e', leaves: ['#346045', '#477247', '#5a814a', '#2a503b', '#6d8e4b'],
    conifer: 0.55, treeDensity: 22, bushDensity: 7, buildingDensity: 0.42, turbineDensity: 0.08,
    curve: 1.15, terrainAmp: 8.0,
    horizon: [
      { radius: 1000, amp: 118, base: '#93a7b7', peak: '#6c8499', snow: 0.74 },
      { radius: 1460, amp: 215, base: '#b3c1cf', peak: '#93a8bc', snow: 0.62 },
    ],
  },
}

export function themeOf(route) {
  return WORLD_THEMES[route?.theme] || WORLD_THEMES.nord
}

export function sunDirection(theme) {
  // Einheitsvektor: x rechts, y oben, z in Blickrichtung des Zuges gespiegelt.
  const ce = Math.cos(theme.sunEl)
  return { x: Math.sin(theme.sunAz) * ce, y: Math.sin(theme.sunEl), z: Math.cos(theme.sunAz) * ce }
}

// Kamera-Presets (lokal zum Zug: Ursprung = Zugspitze, +Z = Wagen folgen hinter der Spitze)
export const CAMERA = {
  outside: { radius: 15.4, az: -0.43, elev: 0.18, look: { x: 0.15, y: 2.2, z: 3.0 }, fov: RENDER.fovOutside },
  cab: { x: 0, y: 3.08, z: 5.78, lookAhead: 70, fov: RENDER.fovCab },
  chase: { x: -5.8, y: 3.3, z: 15.0, look: { x: -0.3, y: 2.3, z: -8.0 }, fov: RENDER.fovChase },
}
