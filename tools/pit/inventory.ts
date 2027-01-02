// Observe the app's actual RTC sends without substituting a transport or SDK.
import { inventory, MAX_PACKET } from 'inventory-wire'
import { hex } from 'room-codec'

export function observeInventory() {
  const traffic = { sent: 0, bytes: 0, offers: 0, wants: 0, replies: 0, invalid: 0 }
  const reader = inventory.validatedReader({ rejectUnknown: true })
  const send = RTCDataChannel.prototype.send
  RTCDataChannel.prototype.send = function (data) {
    try {
      if (!(data instanceof Uint8Array) || data.length > MAX_PACKET) throw Error('expected binary inventory')
      reader.read(data, packet => {
        if (!this.label.endsWith(hex(packet.get('scope').bytes()))) throw Error('wrong room')
        const replies = packet.get('replies')
        const offers = packet.get('offers').length + packet.get('exact_offers').length
        const wants = packet.get('wants').length + packet.get('exact_wants').length
        if (!offers && !wants && !replies.length) throw Error('empty inventory')
        if (packet.get('effort').byte(0) !== 1) throw Error('unexpected work request')
        for (let i = 0; i < replies.length; i++) {
          const reply = replies.at(i)
          if (reply.get('key').optional() || !reply.get('line').byteLength) throw Error('expected application body')
        }
        traffic.offers += offers
        traffic.wants += wants
        traffic.replies += replies.length
      })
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
