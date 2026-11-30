// Verzierungen, die bei hochwertigen Rahmen über den Kreis hinausragen (Flügel, Klingen, Zacken, Strahlen)
const P = (deg, r) => [50 + r * Math.sin(deg * Math.PI / 180), 50 - r * Math.cos(deg * Math.PI / 180)]
const V = '-60 -60 220 220'
const Grad = ({ id, a = '#ffffff', b = '#b7bcc4', c = '#6d727b' }) => <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient></defs>
const ring = (n, r1, r2, fn) => Array.from({ length: n }, (_, i) => fn(i, (i * 360) / n, r1, r2))
export const ORN = {
  platinum: () => <svg className="orn" viewBox={V} aria-hidden="true"><Grad id="fo-pl" />
    {[0, 1].map(s => <g key={s} transform={s ? 'translate(100 0) scale(-1 1)' : undefined}>{[70, 50, 30, 10, -10, -30].map((a, i) =>
      <ellipse key={i} cx="-30" cy="0" rx={31 - i * 1.5} ry="6.5" transform={`translate(3 50) rotate(${a})`} fill="url(#fo-pl)" stroke="#5b5f67" strokeWidth=".6" />)}</g>)}</svg>,
  'silver-agent': () => <svg className="orn" viewBox={V} aria-hidden="true"><Grad id="fo-sa" a="#fff" b="#8d939c" c="#dfe3e8" />
    <polygon points="50,-40 60,-4 40,-4" fill="url(#fo-sa)" stroke="#000" strokeWidth=".8" />
    <polygon points="-40,50 -3,38 -3,62" fill="url(#fo-sa)" stroke="#000" strokeWidth=".8" /><polygon points="140,50 103,38 103,62" fill="url(#fo-sa)" stroke="#000" strokeWidth=".8" />
    <polygon points="14,-10 26,0 8,6" fill="url(#fo-sa)" stroke="#000" strokeWidth=".6" /><polygon points="86,-10 74,0 92,6" fill="url(#fo-sa)" stroke="#000" strokeWidth=".6" /></svg>,
  distortion: () => <svg className="orn" viewBox={V} aria-hidden="true"><Grad id="fo-di" a="#e8eaee" b="#8d939c" c="#3a3d44" />
    {ring(26, 50, 0, (i, deg) => { const [x0, y0] = P(deg - 4, 51), [x1, y1] = P(deg + 4, 51), [x2, y2] = P(deg + 1, 60 + (i % 3) * 4)
      return <polygon key={i} points={`${x0},${y0} ${x1},${y1} ${x2},${y2}`} fill="url(#fo-di)" stroke="#111" strokeWidth=".5" /> })}</svg>,
  'black-portal': () => <svg className="orn spin" viewBox={V} aria-hidden="true"><Grad id="fo-bp" a="#9a9ea6" b="#2a2c31" c="#050506" />
    {[0, 90, 180, 270].map(a => <path key={a} d="M50 -6A56 56 0 0 1 106 50" fill="none" stroke="url(#fo-bp)" strokeWidth="5" strokeLinecap="round" transform={`rotate(${a} 50 50)`} />)}
    {[45, 135, 225, 315].map(a => <path key={a} d="M50 -14A64 64 0 0 1 114 50" fill="none" stroke="#6b6e75" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${a} 50 50)`} />)}</svg>,
  eclipse: () => <svg className="orn spin slow" viewBox={V} aria-hidden="true">
    {ring(48, 0, 0, (i, deg) => { const [x0, y0] = P(deg, 54), [x1, y1] = P(deg, i % 2 ? 62 : 72); return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#e9eaee" strokeOpacity={i % 2 ? 0.45 : 0.8} strokeWidth={i % 2 ? 1 : 1.8} strokeLinecap="round" /> })}</svg>,
  'dark-chrome': () => <svg className="orn" viewBox={V} aria-hidden="true"><defs><radialGradient id="fo-dc" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#7d838c" /><stop offset="1" stopColor="#1c1d21" /></radialGradient></defs>
    {ring(8, 0, 0, (i, deg) => { const [x, y] = P(deg + 22.5, 57); return <circle key={i} cx={x} cy={y} r="3.4" fill="url(#fo-dc)" stroke="#111" strokeWidth=".6" /> })}</svg>,
  obsidian: () => <svg className="orn" viewBox={V} aria-hidden="true"><defs><linearGradient id="fo-ob" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5a5b66" /><stop offset=".5" stopColor="#0a0a0d" /><stop offset="1" stopColor="#33343c" /></linearGradient></defs>
    {[[-24, 15], [0, 24], [24, 15]].map(([a, h], i) => { const [x0, y0] = P(a - 7, 50), [x1, y1] = P(a + 7, 50), [x2, y2] = P(a, 52 + h)
      return <polygon key={i} points={`${x0},${y0} ${x1},${y1} ${x2},${y2}`} fill="url(#fo-ob)" stroke="#aeb2b9" strokeWidth=".7" /> })}</svg>,
  engraved: () => <svg className="orn" viewBox={V} aria-hidden="true"><Grad id="fo-en" a="#e3e5e9" b="#8d9096" c="#4a4c52" />
    {[1, -1].flatMap(s => Array.from({ length: 7 }, (_, i) => { const th = 100 + i * 11, a = (th * Math.PI) / 180, x = 50 + s * 58 * Math.sin(a), y = 50 - 58 * Math.cos(a)
      return <ellipse key={s + '-' + i} cx={x} cy={y} rx="3.6" ry="8" transform={`rotate(${s * (th - 90)} ${x} ${y})`} fill="url(#fo-en)" stroke="#3a3c42" strokeWidth=".6" /> }))}</svg>,
  crimson: () => <svg className="orn" viewBox={V} aria-hidden="true"><Grad id="fo-cr" a="#c4455a" b="#8a1c2b" c="#3a0a12" />
    <path d="M28 6C14 -2 8 -14 12 -30C20 -20 28 -12 36 -2Z" fill="url(#fo-cr)" stroke="#2a0a10" strokeWidth=".8" /><path d="M72 6C86 -2 92 -14 88 -30C80 -20 72 -12 64 -2Z" fill="url(#fo-cr)" stroke="#2a0a10" strokeWidth=".8" /></svg>,
  'razor-smile': () => <svg className="orn" viewBox={V} aria-hidden="true">
    {ring(22, 0, 0, (i, deg) => { const [x0, y0] = P(deg - 5, 51), [x1, y1] = P(deg + 5, 51), [x2, y2] = P(deg, 63); return <polygon key={i} points={`${x0},${y0} ${x1},${y1} ${x2},${y2}`} fill="#e9e0cc" stroke="#8a1220" strokeWidth=".9" /> })}</svg>,
}
