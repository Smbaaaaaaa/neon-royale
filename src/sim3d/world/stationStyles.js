// Bahnhofsstile je Halt: reale Vorbilder in vereinfachter, comic-hafter Form.
// Reines JS (kein Three.js) – auch in Node prüfbar (scripts/check-world.mjs).
//
// b = Empfangsgebäude (Fassade, Dach, Türme, Schilder)
// h = Bahnsteighalle / -dach
// Alle Maße in Metern, Fensterachsen entlang der Strecke (ds = Abstand ab Bahnsteiganfang).
// Farben sind Näherungen an das heutige Erscheinungsbild (siehe docs/ENTWICKLUNG.md, Abschnitt 13).

const PI = Math.PI

// ---------- Vorlagen: Bahnsteighalle ----------
const H_ARCH = { type: 'arch', cx: 0.7, rx: 11.4, ry: 7.8, y0: 4.9, bay: 13, skin: 'glass', steel: '#3f4d53' }
const H_ARCH_WIDE = { ...H_ARCH, rx: 11.9 }
const H_VAULT = { type: 'vault', cx: 0.7, rx: 11.4, ry: 5.4, y0: 5.2, bay: 11, steel: '#dfe5e8' }
const H_FLAT = { type: 'flat', cx: 5.55, w: 6.6, yTop: 4.45, cols: [3.0, 8.25], colStep: 28, roofC: '#3f464c', steel: '#9aa2a5', glassTop: true, lamp: true }
const H_SMALL = { type: 'small' }

const H = (base, o = {}) => ({ ...base, ...o })

// ---------- Vorlagen: Empfangsgebäude ----------
const B_HIST = {
  kind: 'hist', x: 12.4, depth: 10.5, start: 34, len: 140, h: 11.0,
  wall: '#d6c8ad', trim: '#b6a78b', roof: '#434b51', roofType: 'hip', roofRise: 3.2,
  floors: 2, bay: 7.6, win: 'arch', style: 'pilaster', ground: 'glass', sign: 'facade', tone: 'dark',
}
const B_CLASSIC = {
  kind: 'classic', x: 12.4, depth: 10, start: 26, len: 96, h: 9.4,
  wall: '#ded4be', trim: '#b9aa8e', roof: '#485157', roofType: 'hip', roofRise: 2.9,
  floors: 2, bay: 7.0, win: 'arch', style: 'pilaster', ground: 'glass', sign: 'facade', tone: 'dark',
}
const B_BRICK = {
  kind: 'brick', x: 12.4, depth: 10, start: 26, len: 90, h: 9.6,
  wall: '#9c4f3d', trim: '#d8c9ae', roof: '#3c4348', roofType: 'gable', roofRise: 3.5,
  floors: 2, bay: 6.8, win: 'arch', style: 'brickBand', ground: 'arch', sign: 'facade', tone: 'dark',
}
const B_POSTWAR = {
  kind: 'postwar', x: 12.4, depth: 11, start: 28, len: 96, h: 8.2,
  wall: '#d6d3cb', trim: '#eef0ee', roof: '#555b5f', roofType: 'flat', roofRise: 0,
  floors: 1, bay: 5.4, win: 'ribbon', style: 'postwar', ground: 'glass', sign: 'roof', tone: 'light',
}
const B_GLASS = {
  kind: 'glass', x: 12.4, depth: 12, start: 34, len: 100, h: 9.0,
  wall: '#51626d', trim: '#e8eded', roof: '#65727a', roofType: 'flat', roofRise: 0,
  floors: 1, bay: 4.2, win: 'none', style: 'curtain', ground: 'plain', sign: 'glass', tone: 'light',
}
const B_ALPINE = {
  kind: 'alpine', x: 12.2, depth: 9.5, start: 22, len: 40, h: 7.0,
  wall: '#ece1ca', trim: '#845536', roof: '#5a4034', roofType: 'gable', roofRise: 3.1,
  floors: 1, bay: 5.6, win: 'rect', style: 'alpine', ground: 'glass', sign: 'facade', tone: 'dark',
}
const B_HALT = {
  kind: 'halt', x: 12.0, depth: 7.5, start: 20, len: 24, h: 5.2,
  wall: '#e2d8c4', trim: '#a8957c', roof: '#494541', roofType: 'gable', roofRise: 2.6,
  floors: 0, bay: 5.2, win: 'rect', style: 'plain', ground: 'door', sign: 'none', tone: 'dark',
}
const B = (base, o = {}) => ({ ...base, ...o })

// ---------- Alle 62 Halte ----------
export const STATION_STYLES = {
  // ===== Hamburg – München =====
  'hamburg-hbf': {
    // 1906: Sandsteinbau, zwei Uhrentürme, gewaltige Stahlbogenhalle
    b: B(B_HIST, {
      start: 32, len: 160, h: 12.2, wall: '#cdb892', trim: '#b29b78', roof: '#5a6a64', roofRise: 3.8, bay: 8.0,
      titleAt: 0.2, titleY: 11.0,
      risalit: { at: 0.5, w: 15, rise: 4.4, clock: true, clockR: 1.15 },
      tower: { kind: 'clock', at: 0.5, twin: 0.31, w: 5.4, h: 17, cap: 'pyramidSteep', capH: 6.5, roof: '#5a6a64' },
    }),
    h: H(H_ARCH_WIDE, { rx: 12.1, ry: 9.5, y0: 5.5, bay: 14, skin: 'copper', steel: '#5f7169', copper: '#5c8d7c' }),
  },
  'hamburg-harburg': {
    // 1897: Backstein mit romanisch-gotischen Formen, Bahnsteigdächer aus Eisen
    b: B(B_BRICK, {
      start: 30, len: 96, wall: '#98503e', trim: '#dccfb6', roofRise: 3.4,
      risalit: { at: 0.5, w: 9, rise: 3.8, clock: true },
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 24, steel: '#8c979b' }),
  },
  'lueneburg': {
    // 1847: klassizistischer Putzbau mit Sandsteingliederung, erhöhter Mittelbau
    b: B(B_CLASSIC, {
      start: 26, len: 108, h: 9.6, wall: '#e3d5b8', trim: '#c8b48f', roof: '#4b545a', roofRise: 3.0,
      risalit: { at: 0.5, w: 11, rise: 3.2, clock: true }, titleAt: 0.22,
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 26 }),
  },
  'uelzen': {
    // Hundertwasser-Bahnhof (2000): bunte Keramikfassade, goldene Zwiebeltürme, grüne Dächer
    b: {
      kind: 'hundert', x: 12.2, depth: 10, start: 14, len: 78, h: 8.0,
      wall: '#e2b24a', trim: '#e8d9b8', roof: '#5c8a4c', roofType: 'flat', roofRise: 0,
      floors: 1, bay: 6, win: 'rect', style: 'hundert', ground: 'plain', sign: 'facade', tone: 'dark',
      titleAt: 0.2, titleY: 6.7, titleW: 10,
    },
    h: H(H_FLAT, {
      type: 'wave', cx: 6.6, w: 4.6, yTop: 4.3, cols: [4.75, 8.55], colStep: 24,
      roofC: '#d9a23c', steel: '#e8d9b8', glassTop: false, lamp: true, colorful: true, start: 16, end: 132,
    }),
  },
  'celle': {
    // 1922–24: schlichter Massivbau; als Lichtkunstbahnhof mit leuchtender Fassade bekannt
    b: B(B_CLASSIC, {
      start: 24, len: 84, h: 8.8, wall: '#e7d9bf', trim: '#c2a67e', roof: '#4a4640', roofRise: 3.2, win: 'rect',
      risalit: { at: 0.5, w: 8, rise: 2.8, clock: true }, lightArt: true,
    }),
    h: H(H_FLAT, { yTop: 4.45, colStep: 26 }),
  },
  'hannover-hbf': {
    // 1879: gelber Backstein mit roten Bändern, Rundbogenstil, drei riesige Eingangsbögen
    b: B(B_HIST, {
      start: 32, len: 150, h: 11.6, wall: '#d8b16b', trim: '#b5523c', roof: '#4a5257', roofRise: 3.5, bay: 7.8,
      titleAt: 0.2, titleY: 10.4,
      risalit: { at: 0.5, w: 23, rise: 4.8, clock: true, clockR: 1.2, arches: 3 },
    }),
    h: H(H_FLAT, { cx: 0, w: 18.6, cols: [-7.5, -3.0, 3.0, 7.5], yTop: 4.9, colStep: 24, roofC: '#7c8589', steel: '#b9c0c2', glassTop: true }),
  },
  'hildesheim': {
    // 1961: niedriger funktionalistischer Kasten, 2013–16 saniert
    b: B(B_POSTWAR, { start: 28, len: 78, h: 7.4, wall: '#dcdad3', floors: 1, bay: 6.0, win: 'rect', style: 'plain' }),
    h: H(H_FLAT, { yTop: 4.45, colStep: 26 }),
  },
  'northeim': {
    // Ende der 1960er: schlichter moderner Kasten
    b: B(B_HALT, {
      kind: 'postwar', start: 26, len: 44, h: 5.8, wall: '#d9d5cc', trim: '#ecebe6', roof: '#5a5f62',
      roofType: 'flat', roofRise: 0, floors: 0, bay: 6.0, ground: 'glass', sign: 'facade', style: 'plain',
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'goettingen': {
    // 1854: breiter Sandstein-Rundbogenbau mit langen Pavillonflügeln
    b: B(B_HIST, {
      start: 30, len: 130, h: 10.6, wall: '#c9bca2', trim: '#aa9c83', roof: '#4a5055', roofRise: 3.2, bay: 7.6,
      risalit: { at: 0.5, w: 13, rise: 3.4, clock: true }, titleAt: 0.23,
    }),
    h: H(H_FLAT, { yTop: 4.6, colStep: 24, steel: '#aeb5b7' }),
  },
  'kassel': {
    // 1991: ICE-Durchgangsbahnhof, gläserne Brückenbau, riesiges flaches Vorplatzdach
    b: B(B_GLASS, {
      start: 158, len: 84, h: 8.8, wall: '#5c6d78', trim: '#eef1f2', roof: '#7b878d',
      floors: 2, bay: 4.2, sign: 'roof', tone: 'light',
    }),
    h: H(H_FLAT, {
      cx: 0, w: 20.0, cols: [-9.4, -6.0, -2.0, 1.6, 5.0, 8.8], yTop: 5.7, colStep: 18,
      roofC: '#d3d7d8', steel: '#c3c8ca', glassTop: false, lamp: true, wideLamp: true,
    }),
  },
  'melsungen': {
    // Historischer Kern, heute Bildungsbahnhof – Fachwerk-Anmutung im Fachwerkstädtchen
    b: B(B_HALT, { start: 20, len: 24, h: 5.2, wall: '#e8dcc3', trim: '#6b4a33', roof: '#6a4a3a', roofRise: 2.7, bay: 4.5, style: 'timber' }),
    h: H_SMALL,
  },
  'bad-hersfeld': {
    // 1883: neuromanischer Sandsteinbau mit mittlerem Giebelrisalit und Uhr
    b: B(B_CLASSIC, {
      start: 24, len: 60, h: 8.6, wall: '#b48a72', trim: '#cdb89a', roof: '#454b50', roofRise: 3.0, bay: 6.4,
      risalit: { at: 0.5, w: 8.5, rise: 3.4, clock: true },
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'fulda': {
    // 1946–54: breiter symmetrischer Zweiflügelbau, Putzfassade, erhöhte Stahlglas-Mittelhalle
    b: B(B_POSTWAR, {
      start: 30, len: 124, h: 10.2, wall: '#d9d2c2', trim: '#b9b0a0', roof: '#4c5256', roofType: 'hip', roofRise: 1.7,
      floors: 2, bay: 7.0, win: 'rect', style: 'pilaster', ground: 'arch', sign: 'facade',
      risalit: { at: 0.5, w: 13, rise: 1.6, top: 12.2, tall: 5, clock: true, clockR: 0.9 },
    }),
    h: H(H_FLAT, { yTop: 4.6, colStep: 24 }),
  },
  'schluechtern': {
    // 1868: zweigeschossiger Putzbau, Rundbogenfenster
    b: B(B_CLASSIC, { start: 22, len: 46, h: 7.6, wall: '#d9cbb0', trim: '#b09a7c', roof: '#4a4e52', roofRise: 2.8, bay: 6.4 }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 28 }),
  },
  'gemuenden': {
    // um 1870: Neorenaissance-Dreiflügelbau, Sockel mit Rundbögen, verputzte Obergeschosse
    b: B(B_CLASSIC, {
      start: 22, len: 66, h: 8.6, wall: '#e0d8c6', trim: '#bfa98a', base: '#a79b86', roof: '#4a4e50', roofRise: 2.9,
      bay: 6.6, ground: 'arch', risalit: { at: 0.5, w: 9, rise: 2.8, clock: false },
    }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 28 }),
  },
  'wuerzburg': {
    // 1953–61: vollständig verglaste Front, Betonstützen unter flach auskragendem Dach
    b: B(B_POSTWAR, {
      start: 30, len: 92, h: 8.2, wall: '#b9b8b2', trim: '#e9ebe9', roof: '#4b5155', floors: 1, bay: 4.4,
      win: 'none', style: 'curtain', ground: 'plain', cols: true, sign: 'roof',
    }),
    h: H(H_FLAT, { yTop: 4.6, colStep: 24 }),
  },
  'neustadt-aisch': {
    // 1864/65: spätklassizistischer Sandsteinbau, flaches Walmdach
    b: B(B_CLASSIC, { start: 24, len: 42, h: 9.6, wall: '#d3c4a4', trim: '#b5a27f', roof: '#4d5257', roofRise: 2.4, bay: 6.2, win: 'rect' }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 28 }),
  },
  'fuerth': {
    // 1863/64: spätklassizistischer Sandsteinbau, drei Eingangsbögen, flaches Walmdach
    b: B(B_CLASSIC, {
      start: 28, len: 72, h: 10.4, wall: '#cdbb98', trim: '#b09c7c', roof: '#4c5257', roofRise: 2.6, bay: 6.4,
      ground: 'arch', risalit: { at: 0.5, w: 10, rise: 2.0, clock: false, arches: 3 },
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 26 }),
  },
  'nuernberg': {
    // 1900–06: Neobarock, Muschelkalk, Mittelrisalit mit Kuppel und Portal
    b: B(B_HIST, {
      start: 32, len: 156, h: 11.6, wall: '#d9d0bc', trim: '#b8ab92', roof: '#4a5156', roofRise: 3.4, bay: 7.8,
      titleAt: 0.2, titleY: 10.4,
      risalit: { at: 0.5, w: 17, rise: 3.8, dome: true, domeR: 5.0, domeH: 4.2, clock: true, clockR: 1.1 },
    }),
    h: H(H_ARCH, { steel: '#46555a', rx: 11.3, ry: 7.6, y0: 4.9, bay: 13 }),
  },
  'allersberg': {
    // 2006: Hochgeschwindigkeits-Haltepunkt ohne Empfangsgebäude, nur Technikgebäude
    b: { kind: 'none', x: 14.5, depth: 3.2, start: 132, len: 5.2, h: 2.9, wall: '#bfc2be', trim: '#9da29f', roof: '#6d7275', hutOnly: true, sign: 'none', tone: 'dark' },
    h: H_SMALL,
  },
  'kinding': {
    // 2006: schlichter Haltepunkt im Altmühltal, Technikgebäude
    b: { kind: 'none', x: 14.5, depth: 3.2, start: 138, len: 5.2, h: 2.9, wall: '#bfc2be', trim: '#9da29f', roof: '#6d7275', hutOnly: true, sign: 'none', tone: 'dark' },
    h: H_SMALL,
  },
  'ingolstadt': {
    // 1957: zweigeschossiger Nachkriegskasten, Flachdach, 2013 saniert
    b: B(B_POSTWAR, { start: 30, len: 84, h: 9.6, wall: '#dcd8ce', trim: '#f0efea', roof: '#555b5f', floors: 2, bay: 6.0, win: 'rect', style: 'plain' }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 24 }),
  },
  'pfaffenhofen': {
    // 1867: bayerischer Standardbau, zweigeschossig, flaches Walmdach
    b: B(B_CLASSIC, {
      start: 22, len: 44, h: 8.2, wall: '#d2b28a', trim: '#b29a78', roof: '#4c4f52', roofRise: 2.2, bay: 6.0,
      ground: 'arch', style: 'brickBand',
    }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 28 }),
  },
  'dachau': {
    // 1867: Satteldachbau, mehrfach erweitert
    b: B(B_CLASSIC, {
      start: 24, len: 54, h: 7.8, wall: '#ddd0b6', trim: '#b7a482', roof: '#4b4a48', roofType: 'gable', roofRise: 2.8, bay: 6.2,
      risalit: { at: 0.5, w: 7.5, rise: 2.6, clock: false },
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 26 }),
  },
  'muenchen-pasing': {
    // 1873: bayerische Neorenaissance, Quaderbau, eiserne Bahnsteigdächer
    b: B(B_HIST, {
      start: 26, len: 110, h: 10.2, wall: '#d8c9a8', trim: '#b6a380', roof: '#474e54', roofRise: 2.9, bay: 7.2,
      ground: 'arch', risalit: { at: 0.5, w: 11, rise: 3.0, clock: true }, titleAt: 0.22,
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 22 }),
  },
  'muenchen-hbf': {
    // 1958–60: große Flachdach-Gleishalle mit hellen Stahlbindern, gläserne Bahnhofsfront
    b: B(B_GLASS, {
      start: 34, len: 150, h: 10.4, wall: '#7b8890', trim: '#eef1f2', roof: '#8f979c', floors: 2, bay: 4.6, sign: 'roof',
    }),
    h: H(H_VAULT, { rx: 11.7, ry: 6.0, y0: 5.6, bay: 16, steel: '#dfe4e6' }),
  },
  // ===== München – Mittenwald =====
  'holzkirchen': {
    // 1860: zweigeschossig, Satteldach, Rundbogenfenster
    b: B(B_CLASSIC, {
      start: 22, len: 46, h: 8.4, wall: '#e2d7be', trim: '#b9a685', roof: '#4a4a48', roofType: 'gable', roofRise: 3.0, bay: 6.0,
      risalit: { at: 0.5, w: 7, rise: 2.8, clock: true },
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'lenggries': {
    // um 1924: alpenländischer Bau mit flachem Giebel, Arkaden und Holzbalcon
    b: B(B_ALPINE, { start: 22, len: 34, h: 6.6, roofRise: 3.2, bay: 5.2, ground: 'glass' }),
    h: H_SMALL,
  },
  'garmisch-partenkirchen': {
    // DB-Empfangsgebäude (saniert) + moderner Zugspitz-Bahnhof aus Glas und Holz
    b: B(B_ALPINE, {
      start: 70, len: 56, h: 7.8, roofRise: 3.0, bay: 6.2, ground: 'glass',
      annex: { start: 26, len: 30, h: 6.6, depth: 11, wall: '#3f464b', wood: '#b98a55', kind: 'woodglass' },
    }),
    h: H(H_FLAT, { yTop: 4.6, colStep: 24, steel: '#b9bebf' }),
  },
  'mittenwald': {
    // 1912: alpenländischer Bau mit Giebel und Freskenband, kleine Bahnsteigunterstände
    b: B(B_ALPINE, { start: 20, len: 40, h: 6.8, roofRise: 3.3, bay: 5.6, ground: 'door', fresco: '#b4553f' }),
    h: H_SMALL,
  },
  // ===== Berlin – Köln =====
  'berlin-hbf': {
    // 2006: gläserne Bahnhofshalle mit blau-grauem Tonnendach, hoher gläserner Kubus (Bügel)
    b: {
      kind: 'cube', x: 12.9, depth: 19, start: 40, len: 42, h: 22.0,
      wall: '#55687a', trim: '#e7ecef', roof: '#9db3c4', roofType: 'flat', roofRise: 3.2,
      floors: 3, bay: 4.2, win: 'none', style: 'curtain', ground: 'plain', sign: 'glass', tone: 'light',
    },
    h: H(H_VAULT, { rx: 11.6, ry: 5.8, y0: 5.3, bay: 10, steel: '#e2e8ec' }),
  },
  'berlin-spandau': {
    // 1998: lange blau-graue Glas-Tonnengewölbe über den Bahnsteigen, Backsteinpfeiler
    b: B(B_GLASS, {
      start: 30, len: 100, h: 9.0, wall: '#8e5847', trim: '#e4e7e8', roof: '#66737a', bay: 6.0, sign: 'roof',
    }),
    h: H(H_VAULT, { rx: 11.4, ry: 5.2, y0: 5.2, bay: 10, steel: '#dfe5e8' }),
  },
  'stendal': {
    // 1869–71: roter Backstein, zwei hohe Giebel, dunkles Satteldach
    b: B(B_BRICK, {
      start: 30, len: 86, h: 10.0, roofRise: 4.2, bay: 6.6,
      risalit: [{ at: 0.3, w: 9, rise: 4.4, clock: true }, { at: 0.7, w: 9, rise: 4.4, clock: false }],
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'oebisfelde': {
    // 1871: Gründerzeit-Backsteinbau, graues Satteldach
    b: B(B_BRICK, { start: 18, len: 44, h: 7.8, roofRise: 3.2, bay: 6.0, risalit: { at: 0.5, w: 7, rise: 3.2, clock: true } }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 30 }),
  },
  'wolfsburg': {
    // 1957: Denkmalgeschützter Funktionalismus der 1950er, helle Fassade, Flachdach
    b: B(B_POSTWAR, { start: 28, len: 92, h: 8.2, wall: '#dcd9d0', floors: 1, bay: 5.0, win: 'ribbon', style: 'postwar' }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 24 }),
  },
  'gifhorn': {
    // 1988: schlichter eingeschossiger Zweckbau
    b: B(B_HALT, {
      kind: 'postwar', start: 20, len: 40, h: 5.8, wall: '#d7d3c8', trim: '#eceae4', roof: '#5a5f62', roofType: 'flat', roofRise: 0,
      floors: 0, bay: 5.5, ground: 'glass', sign: 'facade', style: 'plain',
    }),
    h: H(H_FLAT, { yTop: 4.3, colStep: 28 }),
  },
  'lehrte': {
    // 1844: klassizistischer Putzbau, helle Farbe, Walmdach
    b: B(B_CLASSIC, {
      start: 24, len: 70, h: 8.8, wall: '#e0d7c2', trim: '#bcab8e', roof: '#4a5054', roofRise: 2.6, bay: 6.4, win: 'rect',
      risalit: { at: 0.5, w: 8, rise: 2.6, clock: true },
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 26 }),
  },
  'minden': {
    // 1847/48: romantische Porta-Sandsteinarchitektur, symmetrische Doppelgiebel mit Türmchen
    b: B(B_HIST, {
      start: 28, len: 76, h: 9.2, wall: '#c9bda5', trim: '#a99c84', roof: '#4a5054', roofType: 'gable', roofRise: 3.8,
      bay: 6.6, style: 'pilaster',
      risalit: [{ at: 0.27, w: 9, rise: 4.2, stepped: true, clock: false }, { at: 0.73, w: 9, rise: 4.2, stepped: true, clock: false }],
      tower: { kind: 'turret', at: 0.5, w: 3.0, h: 5.5, cap: 'pyramidSteep', capH: 4.0, roof: '#4a5054' },
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'herford': {
    // 1902: Historismus/Jugendstil, reiche Steingliederung, graugrünes Schieferdach, Chor-förmige Wartehalle
    b: B(B_HIST, {
      start: 26, len: 68, h: 9.4, wall: '#d9cdb6', trim: '#b6a88f', roof: '#56605c', roofRise: 3.0, bay: 6.6,
      risalit: { at: 0.5, w: 11, rise: 3.6, clock: true, arches: 3 }, titleAt: 0.22,
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'bielefeld': {
    // 1907–10: Spätjugendstil, grau-beiger Kalkstein, vierbogiges Eingangsportal, dunkle Dächer
    b: B(B_HIST, {
      start: 30, len: 128, h: 11.0, wall: '#c9c2b0', trim: '#a8a08c', roof: '#3f4549', roofType: 'gable', roofRise: 3.6, bay: 7.6,
      titleAt: 0.2, titleY: 10.0,
      risalit: { at: 0.5, w: 20, rise: 3.8, arches: 4, clock: true, clockR: 1.0 },
    }),
    h: H(H_FLAT, { yTop: 4.6, colStep: 24, steel: '#aab2b5' }),
  },
  'guetersloh': {
    // 1951–53: funktionalistische Halle neben dem erhaltenen Walmdachflügel der 1920er
    b: B(B_POSTWAR, {
      start: 34, len: 62, h: 8.0, wall: '#d8d4c9', floors: 1, bay: 5.5, win: 'ribbon',
      annex: { start: 8, len: 24, h: 9.0, depth: 9.5, wall: '#d4c9b2', trim: '#bfb093', roof: '#4b4f52', kind: 'wing' },
    }),
    h: H(H_FLAT, { yTop: 4.45, colStep: 26 }),
  },
  'hamm': {
    // 1920: neobarocker Putzbau, heller Putz, graues Walmdach, große Uhr im Mittelgiebel
    b: B(B_HIST, {
      start: 28, len: 84, h: 9.8, wall: '#e2d5b8', trim: '#c0ab88', roof: '#474d52', roofRise: 3.4, bay: 6.8,
      risalit: { at: 0.5, w: 11, rise: 3.6, clock: true, clockR: 1.15 }, titleAt: 0.21,
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 26 }),
  },
  'dortmund': {
    // 1952: Funktionalismus der 1950er, helle Steinfassade mit großer Glasfront, flaches Dach
    b: B(B_POSTWAR, {
      start: 32, len: 110, h: 8.6, wall: '#b9b8b2', floors: 1, bay: 4.2, win: 'none',
      style: 'curtain', ground: 'plain', cols: true, sign: 'roof',
    }),
    h: H(H_FLAT, { yTop: 4.7, colStep: 24, steel: '#b9c0c2' }),
  },
  'essen': {
    // 1952–65: Nachkriegsmoderne, helle Fassade, 13-geschossiges Hochhaus, große Wartehalle
    b: B(B_POSTWAR, {
      start: 30, len: 96, h: 8.4, wall: '#d6d4cd', floors: 1, bay: 4.6, win: 'ribbon',
      tower: { kind: 'block', at: 0.24, w: 13, h: 34, wall: '#cfcdc6', trim: '#e8eae8', glass: '#3f5567' },
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 24 }),
  },
  'duisburg': {
    // 1931–34: grauer Funktionalismus; 2022–28 neue wellenförmige Hallenschale über den Gleisen
    b: B(B_POSTWAR, { start: 28, len: 92, h: 8.2, wall: '#c9c7c0', floors: 1, bay: 4.8, win: 'ribbon' }),
    h: H(H_FLAT, {
      type: 'wave', cx: 0, w: 18.8, cols: [-7.4, -3.0, 3.0, 7.4], yTop: 5.2, colStep: 20,
      roofC: '#e4e8ea', steel: '#c9cfd1', glassTop: false, lamp: true,
    }),
  },
  'duesseldorf': {
    // 1932–36: Neue Sachlichkeit, rotbrauner Backstein mit Sockel, rechteckiger Uhrturm; vier Tonnen quer
    b: B(B_POSTWAR, {
      kind: 'brick', start: 30, len: 106, h: 8.8, wall: '#8f4a3b', trim: '#cfc4ae', roof: '#4b5052', roofRise: 0,
      floors: 1, bay: 5.2, win: 'ribbon', style: 'brickBand', sign: 'roof', tone: 'light',
      tower: { kind: 'clock', at: 0.17, w: 6.6, h: 15, cap: 'flat', capH: 1.4, roof: '#4b5052', wall: '#8f4a3b' },
    }),
    h: H(H_ARCH, { cx: 0.7, rx: 11.6, ry: 4.8, y0: 5.0, bay: 11, steel: '#b9bec0' }),
  },
  'koeln': {
    // 1957: gläserne Empfangshalle, rote Klinkerwände; dreischiffige Stahl-Glas-Tonnenhalle
    b: B(B_GLASS, {
      start: 30, len: 130, h: 10.4, wall: '#9c4c3d', trim: '#e6e2d8', roof: '#73797d', floors: 1, bay: 4.4, sign: 'roof',
    }),
    h: H(H_ARCH_WIDE, { rx: 11.8, ry: 9.0, y0: 5.4, bay: 12, steel: '#51636b' }),
  },
  // ===== Frankfurt – München =====
  'frankfurt': {
    // 1883–88: Neorenaissance, gelber Sandstein, Mittelgiebel mit Atlas, fünf Tonnenhallen
    b: B(B_HIST, {
      start: 30, len: 172, h: 12.2, wall: '#d9b679', trim: '#b8945a', roof: '#4c5359', roofRise: 3.8, bay: 8.0,
      titleAt: 0.24, titleY: 10.9, ground: 'arch',
      risalit: { at: 0.5, w: 17, rise: 5.4, clock: true, clockR: 1.25, atlas: true },
    }),
    h: H(H_ARCH, { steel: '#3c474b', rx: 11.4, ry: 8.0, y0: 5.2, bay: 12 }),
  },
  'frankfurt-flughafen': {
    // 1999: gläserne Fernbahnhof-Halle unter dem „Squaire“, daneben der Flughafen-Tower
    b: B(B_GLASS, {
      start: 34, len: 128, h: 9.2, wall: '#4f6370', trim: '#e8edef', roof: '#66737a', floors: 1, bay: 4.2, atc: true,
    }),
    h: H(H_VAULT, { rx: 11.5, ry: 5.6, y0: 5.2, bay: 10, steel: '#e3e8ea' }),
  },
  'gross-gerau': {
    // 1956/57: Stahlskelett, hohe verglaste Schalterhalle, niedrige Flachdachflügel
    b: B(B_POSTWAR, {
      start: 24, len: 44, h: 7.4, wall: '#c9c3b4', trim: '#e9eae7', floors: 1, bay: 4.2, win: 'none',
      style: 'curtain', ground: 'plain', cols: true, sign: 'roof',
    }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 28 }),
  },
  'biblis': {
    // 1869: steiles dunkles Satteldach, helle Fassade
    b: B(B_HALT, { start: 22, len: 26, h: 5.6, wall: '#e1d7c2', trim: '#b6a589', roof: '#453f3c', roofRise: 3.0, bay: 5.0 }),
    h: H_SMALL,
  },
  'mannheim': {
    // 1872–76: Neorenaissance, gelb-grauer Sandstein, Triumphbogenportal, Glaskuppel, Tonnenhallen
    b: B(B_HIST, {
      start: 30, len: 150, h: 11.6, wall: '#d6c193', trim: '#b59d74', roof: '#4a5056', roofRise: 3.4, bay: 7.8,
      titleAt: 0.25, titleY: 10.3, ground: 'arch',
      risalit: { at: 0.5, w: 19, rise: 3.0, dome: true, domeR: 5.8, domeH: 4.8, arches: 3, clock: false },
    }),
    h: H(H_ARCH, { steel: '#46565b', rx: 11.4, ry: 8.0, y0: 5.0, bay: 12 }),
  },
  'vaihingen': {
    // 1986–91: postmodernes Ensemble aus rundem Glas-Pavillon und rotem Backstein-Signalturm
    b: {
      kind: 'pavilion', x: 12.4, depth: 11, start: 14, len: 44, h: 7.4,
      wall: '#9a4d3c', trim: '#e3e6e6', roof: '#525a5e', roofType: 'flat', roofRise: 0,
      floors: 1, bay: 5, win: 'none', style: 'plain', ground: 'plain', sign: 'facade', tone: 'dark',
    },
    h: H(H_FLAT, { yTop: 4.4, colStep: 28, steel: '#c3c8ca' }),
  },
  'stuttgart': {
    // 1914–28: Bonatzbau, grauer Muschelkalk, 56 m hoher Uhrturm mit Stern, große Halle
    b: B(B_HIST, {
      start: 32, len: 150, h: 11.2, wall: '#b9b5aa', trim: '#9c988d', roof: '#454b50', roofRise: 3.6, bay: 7.8,
      titleAt: 0.27, titleY: 10.0, ground: 'arch',
      tower: { kind: 'clock', at: 0.5, w: 7.2, h: 24, cap: 'pyramidSteep', capH: 6.0, roof: '#454b50', star: true, clockR: 1.35 },
    }),
    h: H(H_ARCH, { steel: '#3f4b4f', rx: 11.4, ry: 8.4, y0: 5.2, bay: 12 }),
  },
  'esslingen': {
    // 1882/83: italienische Renaissance, grau-beiger Sandstein, 15-achsige Arkade, Walmdach
    b: B(B_CLASSIC, {
      start: 28, len: 92, h: 9.8, wall: '#cfc5ad', trim: '#aea487', roof: '#4a5056', roofRise: 3.0, bay: 6.2,
      style: 'arcade', ground: 'arch', risalit: { at: 0.5, w: 9, rise: 3.0, clock: true, arches: 1 }, titleAt: 0.2,
    }),
    h: H(H_FLAT, { yTop: 4.45, colStep: 26 }),
  },
  'goeppingen': {
    // 1961–64: Nachkriegsmoderne, helle Fassade, hohe gläserne Eingangshalle, Flachdach
    b: B(B_POSTWAR, {
      start: 26, len: 78, h: 8.2, wall: '#d5d2c9', floors: 1, bay: 4.6, win: 'ribbon',
      risalit: { at: 0.5, w: 9, rise: 1.8, top: 10.0, tall: 4, clock: false, glass: true },
    }),
    h: H(H_FLAT, { yTop: 4.5, colStep: 24 }),
  },
  'geislingen': {
    // 1849: Rundbogenstil, helle Putz-/Sandsteinfassade, Walmdach, am Fuß der Steige
    b: B(B_CLASSIC, {
      start: 22, len: 52, h: 8.0, wall: '#e0d6bf', trim: '#b7a483', roof: '#4a4e52', roofRise: 2.6, bay: 6.0,
      ground: 'arch', risalit: { at: 0.5, w: 8, rise: 2.6, clock: true },
    }),
    h: H(H_FLAT, { yTop: 4.35, colStep: 28 }),
  },
  'ulm': {
    // 1953, saniert 2024–27: schwarze Aluminium-Glas-Fassade, Holz-Glas-Atrium, Flachdach
    b: B(B_GLASS, {
      start: 30, len: 96, h: 10.4, wall: '#2f3539', trim: '#3d4449', roof: '#4c5256', floors: 2, bay: 4.2,
      sign: 'roof', risalit: { at: 0.5, w: 13, rise: 4.2, top: 10.4, glass: true, wood: '#b98852', clock: false },
    }),
    h: H(H_FLAT, { yTop: 4.7, colStep: 24, steel: '#c4c9cb' }),
  },
  'guenzburg': {
    // 1853: heller klassizistischer Putzbau, graues Walmdach, Uhrengiebel
    b: B(B_CLASSIC, {
      start: 22, len: 50, h: 8.2, wall: '#e3d9c4', trim: '#b8a785', roof: '#4a4f53', roofRise: 2.6, bay: 6.2,
      risalit: { at: 0.5, w: 8, rise: 2.8, clock: true },
    }),
    h: H(H_FLAT, { yTop: 4.4, colStep: 28 }),
  },
  'augsburg': {
    // 1843–46: romantischer Spätklassizismus, helle Putzfassade, Portikus mit Gusseisensäulen, Dachlaterne
    b: B(B_HIST, {
      start: 30, len: 128, h: 10.6, wall: '#e2d8c2', trim: '#c0b292', roof: '#4b5156', roofRise: 3.4, bay: 7.4,
      titleAt: 0.2, titleY: 9.6, ground: 'arch',
      portico: { at: 0.5, w: 17, cols: 6, depth: 4.0 },
      risalit: { at: 0.5, w: 12, rise: 2.6, top: 11.6, lantern: true, clock: false },
    }),
    h: H(H_FLAT, { yTop: 4.6, colStep: 24 }),
  },
  'mering': {
    // 1910er: niedriger eingeschossiger Bau mit Satteldach
    b: B(B_HALT, { start: 20, len: 24, h: 5.2, wall: '#e4dbc8', trim: '#b7a888', roof: '#55504b', roofRise: 2.4, bay: 5.0 }),
    h: H_SMALL,
  },
  'olching': {
    // 1972: niedriger funktionaler S-Bahn-Bau
    b: B(B_HALT, {
      kind: 'postwar', start: 18, len: 34, h: 5.4, wall: '#d6d3cb', trim: '#ebebe8', roof: '#5a5e61', roofType: 'flat', roofRise: 0,
      floors: 0, bay: 5.0, ground: 'glass', sign: 'facade', style: 'plain',
    }),
    h: H_SMALL,
  },
}

// Rang-Vorlage, falls ein Bahnhof (z. B. in Tests) keinen eigenen Stil hat.
const FALLBACK = {
  metro: { b: B(B_HIST), h: H(H_ARCH) },
  hbf: { b: B(B_CLASSIC), h: H(H_FLAT, { yTop: 4.6 }) },
  bhf: { b: B(B_CLASSIC, { len: 80, h: 8.6 }), h: H(H_FLAT, { yTop: 4.4 }) },
  halt: { b: B(B_HALT), h: H_SMALL },
}

export function getStationStyle(st) {
  const s = STATION_STYLES[st.id]
  if (s) return s
  return FALLBACK[st.rank] || FALLBACK.bhf
}

/**
 * Platz und Breite der NamensTafel am Empfangsgebäude.
 * Der Name darf nicht hinter Risalit, Turm oder Portikus liegen; bevorzugt wird die Mitte,
 * sonst die freie Seite. Bei sehr schmalen Fassaden wird die Tafel schmaler.
 * Rückgabe: { at: Anteil 0..1 der Gebäudelänge, tw: Tafelbreite in Metern }.
 */
export function placeTitle(B, maxW) {
  const len = B.len
  const ris = B.risalit ? (Array.isArray(B.risalit) ? B.risalit : [B.risalit]) : []
  const obstacles = [
    ...ris.map(r => ({ at: r.at ?? 0.5, half: (r.w ?? 8) / 2 })),
    ...(B.tower ? (B.tower.twin ? [B.tower.at - B.tower.twin, B.tower.at + B.tower.twin] : [B.tower.at ?? 0.5])
      .map(at => ({ at, half: (B.tower.w ?? 5) / 2 })) : []),
    ...(B.portico ? [{ at: B.portico.at ?? 0.5, half: (B.portico.w ?? 10) / 2 }] : []),
  ]
  const fits = (frac, planeW) => {
    const dc = frac * len, textHalf = Math.max(1.5, planeW * 0.4), planeHalf = planeW / 2
    if (dc - planeHalf < 0.6 || dc + planeHalf > len - 0.6) return false
    return obstacles.every(o => Math.abs(dc - o.at * len) > o.half + textHalf + 0.4)
  }
  const explicit = B.titleAt
  const cands = explicit != null ? [explicit] : []
  cands.push(0.5, 0.25, 0.75, 0.2, 0.8, 0.16, 0.84, 0.3, 0.7, 0.12, 0.88)
  for (const w of [maxW, Math.min(maxW, len * 0.24), Math.min(maxW, len * 0.18)]) {
    for (const c of cands) if (fits(c, w)) return { at: c, tw: w }
  }
  return { at: explicit ?? 0.25, tw: maxW }
}
