import { forwardRef } from 'react'

// Der Spielautomat: Pixel-Art-Bild (public/arcade/automat.jpg) mit echtem Schriftzug und blinkenden Lichtern darüber.
// Alle Maße sind Prozent der Bildgröße (984 x 1329), damit sie auf jedem Gerät mitwachsen.
const Machine = forwardRef(function Machine({ screenRef }, ref) {
  return (
    <div className="px-machine" ref={ref}>
      <img src="/arcade/automat.jpg" alt="Arcade-Spielautomat" draggable="false" />
      <div className="px-marq" aria-hidden="true"><span>ROYAL</span><span>ARCADE</span></div>
      <div className="px-attract" aria-hidden="true"><span className="blink">INSERT COIN</span></div>
      <i className="px-led l1" /><i className="px-led l2" /><i className="px-led l3" />
      {/* unsichtbares Feld auf dem Bildschirm, darauf zielt der Kamera-Zoom */}
      <div className="px-screen-hit" ref={screenRef} style={{ left: '40.3%', top: '28.2%', width: '25.5%', height: '17.2%' }} />
    </div>
  )
})
export default Machine
