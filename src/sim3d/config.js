// Zentrale Konfiguration der 3D-Welt.
// Alle Längen in Metern, Geschwindigkeiten in m/s, sofern nicht anders beschriftet.

// Weltabschnitte entlang der Streckenachse (die Strecken selbst kommen aus world/geo.js).
export const CHUNK = 64
export const VIEW_AHEAD = 11
export const VIEW_BEHIND = 9

// Sichtweite/Sky der 3D-Engine. Nebelweite und Himmel kommen aus der jeweiligen Landschaftsregion.
export const RENDER = {
  fovOutside: 46,
  fovCab: 62,
  fovChase: 55,
  fogNear: 120,
  fogFar: 1100,
  far: 16000,
}

// Kamera-Presets (lokal zum Zug: Ursprung = Zugspitze, +Z = Wagen folgen hinter der Spitze)
export const CAMERA = {
  outside: { radius: 15.4, az: -0.43, elev: 0.18, look: { x: 0.15, y: 2.2, z: 3.0 }, fov: RENDER.fovOutside },
  cab: { x: 0, y: 3.08, z: 5.78, lookAhead: 70, fov: RENDER.fovCab },
  chase: { x: -5.8, y: 3.3, z: 15.0, look: { x: -0.3, y: 2.3, z: -8.0 }, fov: RENDER.fovChase },
}

// Alte Themenpaletten (nur noch für den 2D-Fallback und als Referenz).
export const WORLD_THEMES = {
  nord: { label: 'Norddeutsche Tiefebene', skyTop: '#3d7dbb', skyHorizon: '#eadfcb', skyGround: '#c9d6d5', fog: '#d5dfe3' },
  west: { label: 'Städte, Wälder und Flusstäler', skyTop: '#3d76b3', skyHorizon: '#ead7c3', skyGround: '#cfc8ba', fog: '#d9d6cc' },
  alpen: { label: 'Alpenvorland und Bergketten', skyTop: '#3477bf', skyHorizon: '#dce7e8', skyGround: '#bccbc8', fog: '#d3e1e6' },
}
