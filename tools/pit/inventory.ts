// Observe the app's actual RTC sends without substituting a transport or SDK.
import { inventory, MAX_PACKET } from 'inventory-wire'
import { hex } from 'room-codec'

export function observeInventory() {
  const traffic = { sent: 0, bytes: 0, offers: 0, wants: 0, replies: 0, invalid: 0 }
  const send = RTCDataChannel.prototype.send
  RTCDataChannel.prototype.send = function (data) {
    try {
      if (!(data instanceof Uint8Array) || data.length > MAX_PACKET) throw Error('expected binary inventory')
      const valid = inventory.validate(data)
      if (!valid.ok || valid.hasUnknown) throw Error('invalid PSSZ inventory')
      const packet = inventory.view(data)
      if (!this.label.endsWith(hex(packet.get('scope')))) throw Error('wrong room')
      const replies = packet.get('replies')
      const offers = packet.get('offers').length + packet.get('exact_offers').length
      const wants = packet.get('wants').length + packet.get('exact_wants').length
      if (!offers && !wants && !replies.length) throw Error('empty inventory')
      if (packet.get('effort') !== 1) throw Error('unexpected work request')
      for (let i = 0; i < replies.length; i++) {
        const reply = replies.at(i)
        if (reply.get('key') != null || !reply.get('line').length) throw Error('expected application body')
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
