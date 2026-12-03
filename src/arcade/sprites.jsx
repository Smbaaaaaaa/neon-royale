// Pixel-Art-Grafiken als Zeichen-Raster. Jede Zeile ist eine Pixelreihe, '.' ist durchsichtig.
export const PAL = { r: '#ff3b5c', R: '#ff9aae', g: '#3ddc6a', G: '#1c8f3e', y: '#ffd93d', Y: '#fff4a8', o: '#d98b1e', k: '#14142b', w: '#f4f4ff', c: '#26e8ff', C: '#c9fbff', m: '#ff3df2', M: '#ffa6f8', n: '#a8672a', N: '#e0a45a', p: '#8a5cff', s: '#8b8fa8', b: '#5a5f8c', B: '#2c2e4d' }

export const SPR = {
  cherry: ['.....gg.', '....g.g.', '...g..g.', '..g...g.', '.rrr.rrr', 'rRrrrRrr', 'rrrrrrrr', '.rr..rr.'],
  lemon: ['........', '..yyyy..', '.yYyyyy.', 'yYyyyyyy', 'yyyyyyyy', 'yyyyyyoy', '.yyyyoy.', '..yyyy..'],
  bell: ['...yy...', '..yyyy..', '.yYyyyy.', '.yYyyyy.', '.yyyyyy.', 'yyyyyyyy', 'yyyyyyyy', '...oo...'],
  bar: ['........', '.kkkkkk.', 'kwwwwwwk', 'kwkwwkwk', 'kwkwwkwk', 'kwwwwwwk', '.kkkkkk.', '........'],
  seven: ['rrrrrrrr', 'rRRRRRrr', '.....rr.', '....rr..', '...rr...', '..rr....', '..rr....', '..rr....'],
  diamond: ['..cccc..', '.cCccCc.', 'cCcccccc', 'cccccccc', '.cccccc.', '..cccc..', '...cc...', '........'],
  coin: ['..yyyy..', '.yYYyyo.', 'yYyyyyyo', 'yYyyoyyo', 'yyyyoyyo', 'yyyyyyoo', '.yyyyoo.', '..oooo..'],
  bomb: ['.....yo.', '....o...', '..bbbb..', '.bwbbbB.', 'bwbbbbbB', 'bbbbbbbB', '.bbbbBB.', '..BBBB..'],
  basket: ['NNNNNNNNNNNNNNNN', 'nNnnNnnNnnNnnNnn', '.nnNnnNnnNnnNnn.', '.nNnnNnnNnnNnnn.', '..nnNnnNnnNnnn..', '..nnnnnnnnnnnn..', '...nnnnnnnnnn...'],
  crown: ['y..y..y.', 'yy.yy.yy', 'yyyyyyyy', 'yYyyyyYy', 'yyyyyyyy', 'oooooooo', '........', '........'],
  // Symbole für die Spielauswahl
  i_catch: ['..yy....', '.yYyy...', '..yy....', '........', '.n....n.', '.nnnnnn.', '..nnnn..', '...nn...'],
  i_memory: ['wwwww.....', 'wmmmw.....', 'wmmmwwwww.', 'wmmmwcccw.', '.wwwwcccw.', '.....cccw.', '.....wwww.', '..........'],
  i_timing: ['..rrrr..', '.rwwwwr.', 'rwwrrwwr', 'rwrkkrwr', 'rwrkkrwr', 'rwwrrwwr', '.rwwwwr.', '..rrrr..'],
  star: ['...y...', '...y...', 'yyyyyyy', '.yyyyy.', '..yyy..', '.yy.yy.', '.y...y.']
}

// Als SVG zeichnen (scharf, ohne Glättung)
export function Sprite({ name, rows, scale = 4, className = '', title }) {
  const g = rows || SPR[name], w = Math.max(...g.map(r => r.length)), h = g.length, rects = []
  g.forEach((row, y) => { let x = 0; while (x < row.length) { const ch = row[x]; if (ch === '.' || !PAL[ch]) { x++; continue } let e = x; while (e + 1 < row.length && row[e + 1] === ch) e++; rects.push(<rect key={x + '-' + y} x={x} y={y} width={e - x + 1} height={1} fill={PAL[ch]} />); x = e + 1 } })
  return <svg className={'px-sprite ' + className} width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" role={title ? 'img' : 'presentation'} aria-label={title} aria-hidden={title ? undefined : true}>{rects}</svg>
}

// Als kleine Canvas-Grafik, damit Spiele sie schnell zeichnen können
const cache = {}
export function spriteCanvas(name) {
  if (cache[name]) return cache[name]
  const g = SPR[name], w = Math.max(...g.map(r => r.length)), c = document.createElement('canvas'); c.width = w; c.height = g.length
  const x = c.getContext('2d'); g.forEach((row, yy) => [...row].forEach((ch, xx) => { if (PAL[ch]) { x.fillStyle = PAL[ch]; x.fillRect(xx, yy, 1, 1) } }))
  return (cache[name] = c)
}
