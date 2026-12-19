export const TRAINS = [
  {
    id: 'ice4', badge: 'ICE', name: 'ICE 4', service: 'Baureihe 412', number: '9012',
    tagline: 'Das Rückgrat des Fernverkehrs.',
    description: 'Der universelle Flaggschiffzug: leise, geräumig und made in Germany.',
    maxSpeed: 250, accel: 16, brake: 24, coast: 1.2, timeScale: 100, worldSpeed: 92,
    livery: 'ice', length: '346 m', seats: '918', power: '9.500 kW',
  },
  {
    id: 'ice3', badge: 'ICE', name: 'ICE 3', service: 'Baureihe 403', number: '3718',
    tagline: 'Schnellster Regelzug der DB.',
    description: '320 km/h, aerodynamische Nase und das Zeug zum Rekordhalter.',
    maxSpeed: 320, accel: 18, brake: 26, coast: 1.2, timeScale: 100, worldSpeed: 122,
    livery: 'ice', length: '200 m', seats: '392', power: '8.000 kW',
  },
  {
    id: 'ic2', badge: 'IC', name: 'IC 2', service: 'Intercity 2', number: '2860',
    tagline: 'Doppelstock für jede Region.',
    description: 'Der zuverlässige Klassiker. Gemütlich über Land und durch die Flusstäler.',
    maxSpeed: 160, accel: 11, brake: 20, coast: 1.2, timeScale: 100, worldSpeed: 64,
    livery: 'ic', length: '256 m', seats: '468', power: '4.000 kW',
  },
  {
    id: 'spezial', badge: 'SPZ', name: 'ICE Spezial', service: 'Sonderfahrt', number: '0001',
    tagline: 'Eine Million Stundenkilometer.',
    description: 'Der schnellste Zug der Welt. In 1,3 Sekunden auf Rekordtempo – halte gut fest.',
    maxSpeed: 1000000, accel: 800000, brake: 800000, coast: 5000, timeScale: 1, worldSpeed: 160000,
    livery: 'spezial', length: '1.024 m', seats: '–', power: 'Sondergenehmigung', special: true,
  },
]

export const ROUTES = [
  {
    id: 'nord-sued', line: 'ICE 25', name: 'Hamburg – München', region: 'Nord – Süd',
    fromShort: 'Hamburg', toShort: 'München', from: 'Hamburg Hbf', to: 'München Hbf',
    theme: 'nord', seed: 1.3,
    description: 'Von der Elbe über das Weserbergland und Franken bis an die Alpen.',
    stations: [
      { name: 'Hamburg Hbf', km: 0, map: [180, 91], platform: 'Gleis 14' },
      { name: 'Hannover Hbf', km: 154, map: [169, 156], platform: 'Gleis 7' },
      { name: 'Göttingen', km: 261, map: [178, 202], platform: 'Gleis 4' },
      { name: 'Kassel-Wilhelmshöhe', km: 330, map: [160, 214], platform: 'Gleis 2' },
      { name: 'Fulda', km: 421, map: [167, 256], platform: 'Gleis 1' },
      { name: 'Würzburg Hbf', km: 511, map: [177, 297], platform: 'Gleis 5' },
      { name: 'Nürnberg Hbf', km: 626, map: [223, 316], platform: 'Gleis 9' },
      { name: 'Ingolstadt Hbf', km: 723, map: [237, 354], platform: 'Gleis 3' },
      { name: 'München Hbf', km: 804, map: [243, 388], platform: 'Gleis 22' },
    ],
  },
  {
    id: 'berlin-koeln', line: 'ICE 10', name: 'Berlin – Köln', region: 'Ost – West',
    fromShort: 'Berlin', toShort: 'Köln', from: 'Berlin Hbf', to: 'Köln Hbf',
    theme: 'west', seed: 4.1,
    description: 'Von der Spree über Hannover und das Ruhrgebiet an den Rhein.',
    stations: [
      { name: 'Berlin Hbf', km: 0, map: [316, 147], platform: 'Gleis 12' },
      { name: 'Wolfsburg Hbf', km: 180, map: [211, 153], platform: 'Gleis 4' },
      { name: 'Hannover Hbf', km: 256, map: [169, 156], platform: 'Gleis 9' },
      { name: 'Bielefeld Hbf', km: 362, map: [121, 174], platform: 'Gleis 3' },
      { name: 'Hamm (Westf)', km: 447, map: [93, 194], platform: 'Gleis 5' },
      { name: 'Dortmund Hbf', km: 468, map: [79, 203], platform: 'Gleis 16' },
      { name: 'Essen Hbf', km: 495, map: [60, 207], platform: 'Gleis 8' },
      { name: 'Duisburg Hbf', km: 509, map: [50, 208], platform: 'Gleis 11' },
      { name: 'Düsseldorf Hbf', km: 533, map: [52, 220], platform: 'Gleis 19' },
      { name: 'Köln Hbf', km: 573, map: [57, 234], platform: 'Gleis 6' },
    ],
  },
  {
    id: 'frankfurt-muenchen', line: 'ICE 41', name: 'Frankfurt – München', region: 'Rhein – Main – Alpen',
    fromShort: 'Frankfurt', toShort: 'München', from: 'Frankfurt (Main) Hbf', to: 'München Hbf',
    theme: 'alpen', seed: 7.7,
    description: 'Über Mannheim, Stuttgart und Ulm vorbei an der Schwäbischen Alb bis zu den Alpen.',
    stations: [
      { name: 'Frankfurt (Main) Hbf', km: 0, map: [127, 280], platform: 'Gleis 7' },
      { name: 'Mannheim Hbf', km: 87, map: [119, 314], platform: 'Gleis 3' },
      { name: 'Stuttgart Hbf', km: 207, map: [147, 353], platform: 'Gleis 15' },
      { name: 'Ulm Hbf', km: 302, map: [180, 374], platform: 'Gleis 2' },
      { name: 'Augsburg Hbf', km: 366, map: [216, 376], platform: 'Gleis 5' },
      { name: 'München Hbf', km: 425, map: [243, 388], platform: 'Gleis 21' },
    ],
  },
]

for (const r of ROUTES) {
  r.lengthKm = r.stations[r.stations.length - 1].km
  r.mapPath = 'M ' + r.stations.map(s => s.map.join(' ')).join(' L ')
  r.cruiseMinutes = r.lengthKm / 250 * 60 + r.stations.length * 2
}

export const GERMANY_PATH = 'M 157 23 L 184 50 L 228 44 L 208 72 L 264 61 L 316 39 L 348 72 L 356 105 L 362 157 L 356 190 L 380 223 L 372 237 L 320 264 L 268 270 L 308 347 L 318 365 L 300 413 L 296 424 L 236 429 L 188 429 L 160 418 L 84 421 L 92 396 L 116 341 L 120 314 L 108 286 L 46 300 L 60 330 L 36 314 L 24 243 L 52 220 L 28 184 L 16 179 L 60 162 L 68 121 L 68 99 L 104 91 L 128 73 L 136 66 L 140 39 Z'

export const THEMES = {
  nord: {
    skyTop: '#4f8fc8', skyMid: '#9ec6e2', skyBot: '#f3d9bf', sun: '#ffe5b8', sunX: 0.72, sunY: 0.17,
    hillFar: '#90a8ba', hillNear: '#5d8071', fieldA: '#6f9b54', fieldB: '#8aa95d', fieldC: '#547a4a',
    forest: '#2f5c43', leafA: '#3b6f48', leafB: '#5b873f', leafC: '#2b553a', leafD: '#8a9b46',
    trunk: '#4b3a2c', house: '#ece2d0', roof: '#94503e', block: '#b7a89a', blockDark: '#7e736b',
    ballastTop: '#81817b', ballastBot: '#4b4e50', rail: '#dbe1e4', railSide: '#7c858a',
    platform: '#c7c9c7', skyline: '#41596b', wind: true, skylineType: 'coast', alps: false, city: 0.75,
  },
  west: {
    skyTop: '#4a7fbb', skyMid: '#93b7da', skyBot: '#f1d2b9', sun: '#ffddb0', sunX: 0.2, sunY: 0.18,
    hillFar: '#8594aa', hillNear: '#566d76', fieldA: '#77924f', fieldB: '#9a9e58', fieldC: '#59784a',
    forest: '#345443', leafA: '#3e6847', leafB: '#66823f', leafC: '#2e4f3c', leafD: '#96954c',
    trunk: '#4b3a2c', house: '#e7dfd2', roof: '#7e4a41', block: '#b9aca0', blockDark: '#716b68',
    ballastTop: '#7d7c78', ballastBot: '#4a4c50', rail: '#d8dfe3', railSide: '#778086',
    platform: '#c4c7c8', skyline: '#3d4e63', wind: true, skylineType: 'west', alps: false, city: 1.35,
  },
  alpen: {
    skyTop: '#3f86cf', skyMid: '#90c0e4', skyBot: '#dcebf1', sun: '#fff2cf', sunX: 0.68, sunY: 0.14,
    hillFar: '#8fa5c2', hillNear: '#4f7565', fieldA: '#6f9d55', fieldB: '#8eaf60', fieldC: '#4f7c4d',
    forest: '#2d5a45', leafA: '#3a6d49', leafB: '#5c8940', leafC: '#2a5540', leafD: '#7f9845',
    trunk: '#4b3a2c', house: '#f0e8da', roof: '#74483c', block: '#c2b6a6', blockDark: '#83796e',
    ballastTop: '#85847f', ballastBot: '#4d4f52', rail: '#dfe5e8', railSide: '#7f878c',
    platform: '#cdcfce', skyline: '#48617a', wind: false, skylineType: 'alpen', alps: true, city: 0.6,
  },
}

