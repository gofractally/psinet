// Observe the app's actual RTC sends without substituting a transport or SDK.
import { inventory, MAX_PACKET } from 'inventory-wire'
import { hex } from 'room-codec'

export function observeInventory() {
  const traffic = { sent: 0, bytes: 0, offers: 0, wants: 0, replies: 0, invalid: 0 }
  const send = RTCDataChannel.prototype.send
  RTCDataChannel.prototype.send = function (data) {
    try {
      if (!(data instanceof Uint8Array) || data.length > MAX_PACKET) throw Error('expected binary inventory')
      const packet = inventory.decode(data, { rejectUnknown: true, borrowBytes: true })
      if (!this.label.endsWith(hex(packet.scope))) throw Error('wrong room')
      const replies = packet.replies
      const offers = packet.offers.length + packet.exact_offers.length
      const wants = packet.wants.length + packet.exact_wants.length
      if (!offers && !wants && !replies.length) throw Error('empty inventory')
      if (packet.effort !== 1) throw Error('unexpected work request')
      for (const reply of replies) {
        if (reply.key != null || !reply.line.length) throw Error('expected application body')
      }
      traffic.offers += offers
      traffic.wants += wants
      traffic.replies += replies.length
      traffic.sent++
      traffic.bytes += data.length
    } catch (e) {
      traffic.invalid++
      throw e
    }
    return send.call(this, data)
  }
  ;(window as any).inventoryTraffic = traffic
}
