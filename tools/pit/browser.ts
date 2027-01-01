import { roomOpener } from '../../apps/pit/ui/rooms'
import { bytes } from '../../apps/pit/ui/peer'
const hex = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
import { orderAdmission } from '../../apps/pit/ui/admission'
import { batchPriority, orderPolicy } from '../../apps/pit/ui/batch'
import { marketPriority } from '../../apps/pit/ui/priority'

const test = window as any
const seen: string[] = []
let channel
const clock = () => Math.floor(Date.now() / 1000)
const stats = { links: 0, sent: 0, errors: [] as string[] }
const send = RTCDataChannel.prototype.send
RTCDataChannel.prototype.send = function (data) {
  if (typeof data === 'string') throw Error('text frame')
  stats.sent++
  return send.call(this, data)
}
test.market = {
  stats,
  seen,
  async open({ chain, base, quote }) {
    const openRoom = await roomOpener()
    if (!openRoom) throw Error("The app origin did not serve the XRooms SDK")
    const id = bytes(chain)
    channel = openRoom({
      chain,
      ref: {
        room: 'm-' + Math.min(base, quote) + '-' + Math.max(base, quote),
        protocolOwner: 'pit',
        protocolName: 'orders',
        major: 3,
      },
      policy: orderPolicy(),
      priority: batchPriority(marketPriority(id, base, quote, clock)),
      admit: orderAdmission(
        id,
        base,
        quote,
        clock,
        async () => {
          throw Error('expected device signature')
        },
        async (name) => bytes(await test.trader(name)),
      ),
      update: ({ peers }) => (stats.links = peers),
      receive: async (d) => seen.push(hex(d)),
      report: (e) => stats.errors.push(e.message),
    })
  },
  publish: (d) => channel.publish(bytes(d), 15000),
  stop: () => channel?.close(),
}
