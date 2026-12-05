import { forwardRef } from 'react'

// Der Automat ist ein Pixel-Art-Bild (144 x 248 Pixel, public/arcade/automat.png). Alles Bewegliche liegt als HTML darüber.
// Maße sind in "Kunstpixeln" (1 Kunstpixel = 1/144 der Automatenbreite) und wachsen mit dem Automaten mit.
export const ART = { W: 144, H: 248, screen: { x: 24, y: 60, w: 96, h: 120 }, marq: { x: 18, y: 9, w: 108, h: 26 }, lcd: { x: 44, y: 40, w: 56, h: 9 }, joy: { x: 26, y: 182, w: 24, h: 26 } }
export const BTN = [{ id: 'a', x: 72, c: '#ff3b5c', d: '#a8203c', l: 'START' }, { id: 'b', x: 88, c: '#ffd93d', d: '#b8861a', l: 'MENÜ' }, { id: 'c', x: 104, c: '#3ddc6a', d: '#1c8f3e', l: 'FX' }]
const box = r => ({ left: (r.x / ART.W) * 100 + '%', top: (r.y / ART.H) * 100 + '%', width: (r.w / ART.W) * 100 + '%', height: (r.h / ART.H) * 100 + '%' })
const at = (x, y, w, h) => box({ x, y, w, h })

const Machine = forwardRef(function Machine({ screenRef, className = '', style, lcd, children, fx = true, dim = false, live = false, tilt = '', down = [], onDir, onBtn }, ref) {
  const joy = e => { const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.55); onDir?.(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down') }
  const rot = tilt === 'left' ? -24 : tilt === 'right' ? 24 : 0, lean = tilt === 'up' ? -10 : tilt === 'down' ? 10 : 0
  return (
    <div className={'px px-machine ' + className + (dim ? ' dim' : '')} ref={ref} style={style} data-fx={fx ? 'on' : 'off'}>
      <div className="px-view" style={box(ART.screen)} ref={screenRef}>{children}{live && <div className="px-glass" aria-hidden="true" />}</div>
      <img className="px-art" src="/arcade/automat.png" alt="Arcade-Spielautomat" draggable="false" />
      <div className="px-marq" style={box(ART.marq)} aria-hidden="true"><span>ROYAL</span><span>ARCADE</span><i className="bulbs" /></div>
      <div className="px-lcd" style={box(ART.lcd)}>{lcd ?? 'INSERT COIN'}</div>
      <i className="px-neon l" style={at(6, 52, 1, 162)} /><i className="px-neon r" style={at(137, 52, 1, 162)} />
      {/* Joystick */}
      <div className="px-stick" style={{ ...at(37, 190, 2, 8), transform: `rotate(${rot}deg) translateY(${lean * 0.1}px)` }} aria-hidden="true"><b /></div>
      {onDir && <button className="px-joyhit" style={box(ART.joy)} onPointerDown={joy} aria-label="Joystick: tippe oben, unten, links oder rechts" />}
      {/* Knöpfe */}
      {BTN.map(b => <span key={b.id}>
        <button className={'px-cap' + (down.includes(b.id) ? ' on' : '')} style={{ ...at(b.x + 1, 192, 10, 10), '--c': b.c, '--d': b.d }} onPointerDown={() => onBtn?.(b.id)} aria-label={b.l} />
        <span className="px-lbl" style={at(b.x - 3, 207.5, 18, 5)}>{b.l}</span></span>)}
    </div>
  )
})
export default Machine
