// Geodaten-Grundlage der Deutschland-Spielwelt.
//
// Maßstab 1:10 (100 km echte Entfernung = 10 km im Spiel). Die Projektion ist eine
// einfache äquirektanguläre Abbildung um die Mitte Deutschlands (51° N, 10,5° O).
// x zeigt nach Osten, z nach Süden (Norden = -z), Einheit: Meter im Spiel.
// Alle Koordinaten sind Näherungswerte echter Bahnhöfe und Streckenverläufe.

export const SCALE = 10
export const GEO_CENTER = { lat: 51.0, lon: 10.5 }
const M_PER_DEG_LAT = 111320
const COS_LAT0 = Math.cos(GEO_CENTER.lat * Math.PI / 180)
const M_PER_DEG_LON = 111320 * COS_LAT0

export function projectGeo(lat, lon) {
  return {
    x: ((lon - GEO_CENTER.lon) * M_PER_DEG_LON) / SCALE,
    z: (-(lat - GEO_CENTER.lat) * M_PER_DEG_LAT) / SCALE,
  }
}

// ---------- Bahnhöfe (echte Koordinaten, Rang für die Ausbaustufe) ----------
// rank: 'metro' = großer Hauptbahnhof mit Bogenhalle, 'hbf' = großer Bahnhof,
//       'bhf' = mittlerer Bahnhof, 'halt' = kleiner Haltepunkt auf dem Land.
// ele: ungefähre echte Höhe in Metern (nur für das Neigungsprofil der Fahrphysik).
// map: Position auf der Übersichtskarte im Auswahlfenster (SVG 400x450).
const S = (id, name, short, lat, lon, ele, rank, platform, map, extra = {}) =>
  ({ id, name, short, lat, lon, ele, rank, platform, map, ...extra })

export const STATIONS = {
  // Hamburg – München (ICE 25)
  'hamburg-hbf': S('hamburg-hbf', 'Hamburg Hbf', 'Hamburg', 53.5528, 10.0067, 6, 'metro', 'Gleis 14', [180, 91], { landmark: 'tv' }),
  'hamburg-harburg': S('hamburg-harburg', 'Hamburg-Harburg', 'Harburg', 53.4560, 9.9910, 8, 'bhf', 'Gleis 3', [186, 106]),
  'lueneburg': S('lueneburg', 'Lüneburg', 'Lüneburg', 53.2492, 10.4104, 12, 'bhf', 'Gleis 2', [206, 127]),
  'uelzen': S('uelzen', 'Uelzen', 'Uelzen', 52.9647, 10.5610, 42, 'halt', 'Gleis 1', [218, 146]),
  'celle': S('celle', 'Celle', 'Celle', 52.6226, 10.0805, 40, 'bhf', 'Gleis 3', [204, 160]),
  'hannover-hbf': S('hannover-hbf', 'Hannover Hbf', 'Hannover', 52.3767, 9.7411, 55, 'hbf', 'Gleis 7', [169, 156]),
  'hildesheim': S('hildesheim', 'Hildesheim Hbf', 'Hildesheim', 52.1507, 9.9536, 90, 'bhf', 'Gleis 4', [183, 181]),
  'northeim': S('northeim', 'Northeim', 'Northeim', 51.7022, 9.9972, 120, 'halt', 'Gleis 2', [180, 193]),
  'goettingen': S('goettingen', 'Göttingen', 'Göttingen', 51.5365, 9.9269, 150, 'hbf', 'Gleis 4', [178, 202]),
  'kassel': S('kassel', 'Kassel-Wilhelmshöhe', 'Kassel', 51.3117, 9.4467, 170, 'hbf', 'Gleis 2', [160, 214]),
  'melsungen': S('melsungen', 'Melsungen', 'Melsungen', 51.1300, 9.5450, 180, 'halt', 'Gleis 1', [165, 226]),
  'bad-hersfeld': S('bad-hersfeld', 'Bad Hersfeld', 'Bad Hersfeld', 50.8680, 9.7080, 210, 'halt', 'Gleis 2', [171, 238]),
  'fulda': S('fulda', 'Fulda', 'Fulda', 50.5547, 9.6839, 280, 'hbf', 'Gleis 1', [167, 256]),
  'schluechtern': S('schluechtern', 'Schlüchtern', 'Schlüchtern', 50.3480, 9.5260, 240, 'halt', 'Gleis 2', [158, 266]),
  'gemuenden': S('gemuenden', 'Gemünden (Main)', 'Gemünden', 50.0500, 9.6900, 160, 'halt', 'Gleis 3', [156, 284]),
  'wuerzburg': S('wuerzburg', 'Würzburg Hbf', 'Würzburg', 49.8017, 9.9364, 180, 'hbf', 'Gleis 5', [177, 297]),
  'neustadt-aisch': S('neustadt-aisch', 'Neustadt (Aisch)', 'Neustadt', 49.5800, 10.6100, 290, 'halt', 'Gleis 2', [197, 305]),
  'fuerth': S('fuerth', 'Fürth (Bay) Hbf', 'Fürth', 49.4700, 10.9900, 295, 'bhf', 'Gleis 4', [218, 312]),
  'nuernberg': S('nuernberg', 'Nürnberg Hbf', 'Nürnberg', 49.4457, 11.0826, 310, 'hbf', 'Gleis 9', [223, 316], { landmark: 'castle' }),
  'allersberg': S('allersberg', 'Allersberg', 'Allersberg', 49.2500, 11.2400, 390, 'halt', 'Gleis 1', [228, 330]),
  'kinding': S('kinding', 'Kinding', 'Kinding', 48.9900, 11.3700, 380, 'halt', 'Gleis 2', [233, 343]),
  'ingolstadt': S('ingolstadt', 'Ingolstadt Hbf', 'Ingolstadt', 48.7444, 11.4364, 370, 'hbf', 'Gleis 3', [237, 354]),
  'pfaffenhofen': S('pfaffenhofen', 'Pfaffenhofen (Ilm)', 'Pfaffenhofen', 48.5300, 11.5100, 430, 'halt', 'Gleis 1', [240, 365]),
  'dachau': S('dachau', 'Dachau', 'Dachau', 48.2600, 11.4500, 480, 'bhf', 'Gleis 2', [238, 379]),
  'muenchen-pasing': S('muenchen-pasing', 'München-Pasing', 'Pasing', 48.1500, 11.4600, 510, 'bhf', 'Gleis 6', [240, 385]),
  'muenchen-hbf': S('muenchen-hbf', 'München Hbf', 'München', 48.1402, 11.5585, 520, 'metro', 'Gleis 22', [243, 388], { landmark: 'frauenkirche' }),

  // München – Mittenwald (Alpenstrecke, südlich von München)
  'holzkirchen': S('holzkirchen', 'Holzkirchen', 'Holzkirchen', 47.9172, 11.7010, 690, 'bhf', 'Gleis 2', [249, 401]),
  'lenggries': S('lenggries', 'Lenggries', 'Lenggries', 47.6818, 11.5750, 680, 'halt', 'Gleis 1', [243, 414]),
  'garmisch-partenkirchen': S('garmisch-partenkirchen', 'Garmisch-Partenkirchen', 'Garmisch', 47.4917, 11.0956, 708, 'hbf', 'Gleis 2', [224, 424]),
  'mittenwald': S('mittenwald', 'Mittenwald', 'Mittenwald', 47.4424, 11.2625, 913, 'bhf', 'Gleis 1', [234, 431]),

  // Berlin – Köln (ICE 10)
  'berlin-hbf': S('berlin-hbf', 'Berlin Hbf', 'Berlin', 52.5251, 13.3694, 35, 'metro', 'Gleis 12', [316, 147], { landmark: 'tv' }),
  'berlin-spandau': S('berlin-spandau', 'Berlin-Spandau', 'Spandau', 52.5340, 13.1970, 35, 'bhf', 'Gleis 4', [296, 147]),
  'stendal': S('stendal', 'Stendal', 'Stendal', 52.5940, 11.8500, 32, 'bhf', 'Gleis 2', [248, 142]),
  'oebisfelde': S('oebisfelde', 'Oebisfelde', 'Oebisfelde', 52.4300, 10.9800, 60, 'halt', 'Gleis 1', [219, 150]),
  'wolfsburg': S('wolfsburg', 'Wolfsburg Hbf', 'Wolfsburg', 52.4291, 10.7877, 60, 'hbf', 'Gleis 4', [211, 153]),
  'gifhorn': S('gifhorn', 'Gifhorn', 'Gifhorn', 52.4780, 10.5450, 55, 'halt', 'Gleis 2', [198, 152]),
  'lehrte': S('lehrte', 'Lehrte', 'Lehrte', 52.3730, 9.9700, 58, 'halt', 'Gleis 3', [180, 154]),
  'minden': S('minden', 'Minden (Westf)', 'Minden', 52.2920, 8.9260, 45, 'bhf', 'Gleis 5', [139, 169]),
  'herford': S('herford', 'Herford', 'Herford', 52.1150, 8.6700, 65, 'bhf', 'Gleis 3', [124, 177]),
  'bielefeld': S('bielefeld', 'Bielefeld Hbf', 'Bielefeld', 52.0290, 8.5325, 110, 'hbf', 'Gleis 3', [121, 174]),
  'guetersloh': S('guetersloh', 'Gütersloh Hbf', 'Gütersloh', 51.9000, 8.3800, 75, 'bhf', 'Gleis 2', [107, 185]),
  'hamm': S('hamm', 'Hamm (Westf)', 'Hamm', 51.6781, 7.8078, 60, 'bhf', 'Gleis 5', [93, 194]),
  'dortmund': S('dortmund', 'Dortmund Hbf', 'Dortmund', 51.5175, 7.4591, 90, 'hbf', 'Gleis 16', [79, 203]),
  'essen': S('essen', 'Essen Hbf', 'Essen', 51.4514, 7.0140, 115, 'hbf', 'Gleis 8', [60, 207]),
  'duisburg': S('duisburg', 'Duisburg Hbf', 'Duisburg', 51.4295, 6.7750, 35, 'bhf', 'Gleis 11', [50, 208]),
  'duesseldorf': S('duesseldorf', 'Düsseldorf Hbf', 'Düsseldorf', 51.2203, 6.7939, 40, 'hbf', 'Gleis 19', [52, 220]),
  'koeln': S('koeln', 'Köln Hbf', 'Köln', 50.9430, 6.9587, 55, 'metro', 'Gleis 6', [57, 234], { landmark: 'cathedral' }),

  // Frankfurt – München (ICE 41)
  'frankfurt': S('frankfurt', 'Frankfurt (Main) Hbf', 'Frankfurt', 50.1070, 8.6630, 100, 'metro', 'Gleis 7', [127, 280], { landmark: 'skyline' }),
  'frankfurt-flughafen': S('frankfurt-flughafen', 'Frankfurt Flughafen Fernbf', 'Flughafen', 50.0530, 8.5700, 105, 'bhf', 'Gleis 6', [124, 288]),
  'gross-gerau': S('gross-gerau', 'Groß-Gerau', 'Groß-Gerau', 49.9200, 8.4850, 90, 'halt', 'Gleis 1', [121, 295]),
  'biblis': S('biblis', 'Biblis', 'Biblis', 49.6850, 8.4700, 90, 'halt', 'Gleis 2', [119, 305]),
  'mannheim': S('mannheim', 'Mannheim Hbf', 'Mannheim', 49.4797, 8.4693, 95, 'hbf', 'Gleis 3', [119, 314]),
  'vaihingen': S('vaihingen', 'Vaihingen (Enz)', 'Vaihingen', 48.9800, 9.0300, 220, 'halt', 'Gleis 2', [132, 334]),
  'stuttgart': S('stuttgart', 'Stuttgart Hbf', 'Stuttgart', 48.7838, 9.1817, 245, 'hbf', 'Gleis 15', [147, 353], { landmark: 'tv' }),
  'esslingen': S('esslingen', 'Esslingen (Neckar)', 'Esslingen', 48.7400, 9.3000, 240, 'bhf', 'Gleis 2', [153, 357]),
  'goeppingen': S('goeppingen', 'Göppingen', 'Göppingen', 48.7000, 9.6500, 320, 'bhf', 'Gleis 4', [164, 362]),
  'geislingen': S('geislingen', 'Geislingen (Steige)', 'Geislingen', 48.6200, 9.8300, 470, 'halt', 'Gleis 2', [173, 370]),
  'ulm': S('ulm', 'Ulm Hbf', 'Ulm', 48.3990, 9.9835, 480, 'hbf', 'Gleis 2', [180, 374]),
  'guenzburg': S('guenzburg', 'Günzburg', 'Günzburg', 48.4500, 10.2800, 450, 'halt', 'Gleis 1', [196, 376]),
  'augsburg': S('augsburg', 'Augsburg Hbf', 'Augsburg', 48.3654, 10.8855, 490, 'hbf', 'Gleis 5', [216, 376]),
  'mering': S('mering', 'Mering', 'Mering', 48.2650, 11.0850, 510, 'halt', 'Gleis 2', [226, 381]),
  'olching': S('olching', 'Olching', 'Olching', 48.2100, 11.3300, 500, 'halt', 'Gleis 1', [234, 384]),
}

// ---------- Strecken: echte Verläufe als Stützpunkte ----------
// Ein Eintrag ist entweder eine Bahnhofs-ID (String) oder [lat, lon] für einen
// Zwischenpunkt ohne Halt. Jede Strecke hat einen eigenen Namen, eigene Regionen
// (Landschaftswechsel) und Brücken/Flüsse.
export const LINES = {
  'nord-sued': {
    id: 'nord-sued', line: 'ICE 25', name: 'Hamburg – München', region: 'Nord – Süd', theme: 'north',
    fromShort: 'Hamburg', toShort: 'München', seed: 1.3,
    description: 'Von der Elbe über die Lüneburger Heide, Weserbergland, Rhön und Franken bis an die Alpen.',
    waypoints: [
      'hamburg-hbf', 'hamburg-harburg', [53.36, 10.14], 'lueneburg', [53.10, 10.52], 'uelzen', [52.80, 10.34],
      'celle', [52.50, 9.92], 'hannover-hbf', [52.27, 9.86], 'hildesheim', [51.93, 9.99], 'northeim', [51.62, 9.94],
      'goettingen', [51.44, 9.68], 'kassel', [50.99, 9.58], 'melsungen', [50.90, 9.64], 'bad-hersfeld', [50.72, 9.67],
      'fulda', [50.46, 9.55], 'schluechtern', [50.16, 9.62], 'gemuenden', [49.94, 9.83], 'wuerzburg',
      [49.70, 10.25], 'neustadt-aisch', 'fuerth', 'nuernberg', [49.34, 11.16], 'allersberg', [49.12, 11.31],
      'kinding', [48.86, 11.44], 'ingolstadt', [48.64, 11.49], 'pfaffenhofen', [48.40, 11.47], 'dachau',
      'muenchen-pasing', 'muenchen-hbf',
    ],
    regions: [
      { until: 'lueneburg', region: 'north', label: 'Norddeutsche Tiefebene' },
      { until: 'celle', region: 'heide', label: 'Lüneburger Heide' },
      { until: 'hannover-hbf', region: 'north', label: 'Niedersächsische Tiefebene' },
      { until: 'goettingen', region: 'lowmountain', label: 'Leinebergland' },
      { until: 'kassel', region: 'lowmountain', label: 'Weserbergland' },
      { until: 'bad-hersfeld', region: 'uplands', label: 'Knüll & Rhön' },
      { until: 'wuerzburg', region: 'uplands', label: 'Spessart & Rhön' },
      { until: 'nuernberg', region: 'franken', label: 'Fränkisches Weinland' },
      { until: 'ingolstadt', region: 'franken', label: 'Fränkische Alb' },
      { until: 'muenchen-hbf', region: 'alpenvorland', label: 'Bayerisches Alpenvorland' },
    ],
    rivers: [
      { name: 'Elbe', near: 'hamburg-harburg', offset: 520, width: 74, angle: 0.32 },
      { name: 'Aller', near: 'celle', offset: 300, width: 40, angle: -0.28 },
      { name: 'Leine', near: 'northeim', offset: 420, width: 24, angle: 0.3 },
      { name: 'Fulda', near: 'fulda', offset: -520, width: 34, angle: 0.22 },
      { name: 'Main', near: 'gemuenden', offset: 120, width: 40, angle: -0.34 },
      { name: 'Regnitz', near: 'fuerth', offset: -380, width: 26, angle: 0.3 },
      { name: 'Donau', near: 'ingolstadt', offset: 420, width: 62, angle: 0.24 },
      { name: 'Isar', near: 'muenchen-pasing', offset: -380, width: 34, angle: -0.3 },
    ],
    lakes: [],
    alpine: true,
  },
  'berlin-koeln': {
    id: 'berlin-koeln', line: 'ICE 10', name: 'Berlin – Köln', region: 'Ost – West', theme: 'west',
    fromShort: 'Berlin', toShort: 'Köln', seed: 4.1,
    description: 'Von der Spree über die Altmark, Hannover und das Weserbergland durch das Ruhrgebiet an den Rhein.',
    waypoints: [
      'berlin-hbf', 'berlin-spandau', [52.56, 12.60], 'stendal', [52.52, 11.42], 'oebisfelde', 'wolfsburg',
      'gifhorn', 'lehrte', 'hannover-hbf', [52.35, 9.42], 'minden', 'herford', 'bielefeld', 'guetersloh',
      [51.79, 8.08], 'hamm', 'dortmund', 'essen', [51.43, 6.90], 'duisburg', [51.32, 6.78], 'duesseldorf',
      'koeln',
    ],
    regions: [
      { until: 'berlin-spandau', region: 'north', label: 'Havelland' },
      { until: 'stendal', region: 'north', label: 'Altmark' },
      { until: 'oebisfelde', region: 'heide', label: 'Altmärkische Heide' },
      { until: 'hannover-hbf', region: 'north', label: 'Niedersächsische Tiefebene' },
      { until: 'bielefeld', region: 'lowmountain', label: 'Weserbergland & Wiehengebirge' },
      { until: 'hamm', region: 'north', label: 'Westfälische Bucht' },
      { until: 'essen', region: 'ruhr', label: 'Ruhrgebiet' },
      { until: 'koeln', region: 'rhein', label: 'Rheinland' },
    ],
    rivers: [
      { name: 'Havel', near: 'berlin-spandau', offset: 620, width: 42, angle: 0.3 },
      { name: 'Elbe', near: 'oebisfelde', offset: -380, width: 58, angle: -0.3 },
      { name: 'Aller', near: 'gifhorn', offset: 320, width: 28, angle: 0.24 },
      { name: 'Leine', near: 'lehrte', offset: 460, width: 24, angle: -0.26 },
      { name: 'Weser', near: 'minden', offset: 340, width: 56, angle: 0.3 },
      { name: 'Werre', near: 'herford', offset: 260, width: 22, angle: -0.3 },
      { name: 'Ruhr', near: 'essen', offset: -420, width: 34, angle: 0.28 },
      { name: 'Rhein', near: 'duesseldorf', offset: 2300, width: 92, angle: -0.24 },
    ],
    lakes: [],
    alpine: false,
  },
  'frankfurt-muenchen': {
    id: 'frankfurt-muenchen', line: 'ICE 41', name: 'Frankfurt – München', region: 'Rhein – Main – Alpen', theme: 'alpen',
    fromShort: 'Frankfurt', toShort: 'München', seed: 7.7,
    description: 'Über die Rheinebene, den Neckar, die Schwäbische Alb und das Alpenvorland bis nach München.',
    waypoints: [
      'frankfurt', 'frankfurt-flughafen', [49.99, 8.52], 'gross-gerau', 'biblis', 'mannheim', [49.23, 8.76],
      'vaihingen', 'stuttgart', 'esslingen', 'goeppingen', 'geislingen', [48.51, 9.91], 'ulm', 'guenzburg',
      [48.41, 10.60], 'augsburg', 'mering', 'olching', 'muenchen-pasing', 'muenchen-hbf',
    ],
    regions: [
      { until: 'biblis', region: 'rhein', label: 'Rheinebene & Ried' },
      { until: 'vaihingen', region: 'lowmountain', label: 'Odenwald & Neckarland' },
      { until: 'stuttgart', region: 'lowmountain', label: 'Neckarbecken' },
      { until: 'goeppingen', region: 'franken', label: 'Mittlere Alb' },
      { until: 'guenzburg', region: 'uplands', label: 'Schwäbische Alb' },
      { until: 'augsburg', region: 'alpenvorland', label: 'Bayerisch-Schwäbisches Alpenvorland' },
      { until: 'mering', region: 'alpenvorland', label: 'Lechfeld' },
      { until: 'muenchen-hbf', region: 'alpenvorland', label: 'Münchner Umland' },
    ],
    rivers: [
      { name: 'Main', near: 'frankfurt', offset: 560, width: 52, angle: -0.2 },
      { name: 'Neckar', near: 'esslingen', offset: -260, width: 26, angle: 0.24 },
      { name: 'Fils', near: 'goeppingen', offset: 340, width: 16, angle: -0.32 },
      { name: 'Donau', near: 'ulm', offset: 620, width: 54, angle: 0.26 },
      { name: 'Lech', near: 'augsburg', offset: 820, width: 34, angle: -0.3 },
      { name: 'Amper', near: 'olching', offset: -420, width: 22, angle: 0.34 },
    ],
    lakes: [
      { name: 'Ammersee', near: 'olching', offset: 1500, d: -420, rx: 420, rz: 245 },
      { name: 'Starnberger See', near: 'muenchen-pasing', offset: -1700, d: -510, rx: 520, rz: 265 },
    ],
    alpine: true,
  },
  'muenchen-alpen': {
    id: 'muenchen-alpen', line: 'ALPEN', name: 'München – Mittenwald', region: 'Alpen', theme: 'alpen',
    fromShort: 'München', toShort: 'Mittenwald', seed: 11.4,
    description: 'Vom Münchner Hauptbahnhof durch das Alpenvorland und über drei Tunnel bis nach Mittenwald im Karwendel.',
    waypoints: [
      'muenchen-hbf', [48.045, 11.63], [47.975, 11.705], 'holzkirchen', [47.80, 11.70], [47.735, 11.645],
      'lenggries', [47.61, 11.42], [47.55, 11.25], 'garmisch-partenkirchen',
      [47.475, 11.18], [47.505, 11.27], [47.468, 11.31], 'mittenwald',
    ],
    regions: [
      { until: 'holzkirchen', region: 'alpenvorland', label: 'Münchner Umland & Holzkirchner Ebene' },
      { until: 'lenggries', region: 'alpen', label: 'Isarwinkel & Voralpen' },
      { until: 'garmisch-partenkirchen', region: 'alpen', label: 'Wetterstein & Ammergauer Alpen' },
      { until: 'mittenwald', region: 'alpen', label: 'Karwendel & Alpenrand' },
    ],
    rivers: [],
    lakes: [],
    // Tunnel: Beginn als Abstand hinter dem genannten Bahnhof, Länge in Metern,
    // height = Höhe des bewaldeten Hügels über dem Gleis, fade = Breite des Hügelfußes.
    tunnels: [
      { name: 'Tunnel Otterfing', near: 'holzkirchen', start: 560, length: 820, height: 36, fade: 72 },
      { name: 'Tunnel Isarwinkel', near: 'lenggries', start: 900, length: 1500, height: 46, fade: 92 },
      { name: 'Tunnel Klamm', near: 'garmisch-partenkirchen', start: 560, length: 820, height: 38, fade: 76 },
    ],
    // Sichtbares Höhenprofil im 1:10-Spielmaßstab (Meter über München Hbf).
    // Die echten Bahnhofshöhen stehen weiter oben in STATIONS; im Spielmaßstab wären
    // ihre Steigungen zu steil. Die Neigung wird daraus auf höchstens 22 ‰ begrenzt.
    heightProfile: { 'muenchen-hbf': 0, holzkirchen: 46, lenggries: 24, 'garmisch-partenkirchen': 97, mittenwald: 127 },
    alpine: true,
  },
}

// Reale Bahnstreckenlänge (ca., über die genannten Zwischenhalte) – für die Anzeige „real ca. … km“
export const LINE_REAL_KM = { 'nord-sued': 790, 'berlin-koeln': 570, 'frankfurt-muenchen': 420, 'muenchen-alpen': 110 }
