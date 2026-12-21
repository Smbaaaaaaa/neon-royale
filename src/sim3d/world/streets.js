// Straßenraster in Städten: Die Stadtfläche ist in Zellen geteilt (CELL_S × CELL_D).
// Straßen laufen auf jeder dritten Zellreihe (Quer- und Längsstraßen), dazwischen liegen
// 2×2-Zellen-Blöcke. Ein Teil der Blockecken sind kleine Parks. Reines JS (kein Three),
// damit Gebäude, Verkehr und Prüfskript dieselbe Einteilung nutzen.

export const CELL_S = 21
export const CELL_D = 19
export const STREET_PERIOD = 3
export const ROAD_HALF = 4.4 // halbe Fahrbahnbreite (8,8 m Straße)
export const WALK_W = 2.4 // Bürgersteigbreite
export const PARK_PERIOD = 6

export const mod = (n, m) => ((n % m) + m) % m
export function isCrossLine(i) { return mod(i, STREET_PERIOD) === 0 }
export function isLengthLine(j) { return mod(j, STREET_PERIOD) === 0 }

/** Straßenart einer Zelle: 'cross' (läuft quer zur Strecke), 'length' (längs), 'junction' oder null. */
export function streetCellType(i, j) {
  const ci = isCrossLine(i), lj = isLengthLine(j)
  if (ci && lj) return 'junction'
  if (ci) return 'cross'
  if (lj) return 'length'
  return null
}

/** Parkzelle: jede vierte Blockecke (nicht auf Straßen). */
export function isParkCell(i, j) {
  if (streetCellType(i, j)) return false
  return mod(i, PARK_PERIOD) === 2 && mod(j, PARK_PERIOD) === 2
}
