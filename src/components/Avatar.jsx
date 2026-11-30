import { useWallet } from '../context/Wallet.jsx'
import { ITEMS } from '../games/items.js'
import { ART } from './avatarArt.jsx'
import { ORN } from './frameOrn.jsx'
const rarityOf = v => ITEMS.find(i => i.type === 'avatar' && i.val === v)?.rarity || 'common'
export default function Avatar({ size = 44, frame, avatar }) {
  const { p } = useWallet(), a = avatar ?? p.eq.avatar, f = frame ?? p.eq.frame
  const Art = ART[a] || ART['ace-of-spades'], Orn = size >= 40 ? ORN[f] : null
  return <div className={'avatar frame-' + f} data-rar={rarityOf(a)} style={{ '--s': size + 'px' }}>{Orn && <Orn />}<Art /></div>
}
