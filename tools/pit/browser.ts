import { publicRoom } from '../../apps/pit/ui/chat/public'
import { hex, bytes } from '../../apps/pit/ui/chat/codec'
import { orderAdmission } from '../../apps/pit/ui/admission'
import { batchPriority, orderPolicy } from '../../apps/pit/ui/batch'
import { marketPriority } from '../../apps/pit/ui/priority'
import { codecs } from '../../apps/chat/side-channels/tests/codec'

const test = window as any
const seen: string[] = []
let channel, accept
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
  open({ chain, base, quote }) {
    const id = bytes(chain)
    channel = publicRoom({
      chain,
      ref: {
        room: 'm-' + Math.min(base, quote) + '-' + Math.max(base, quote),
        protocolOwner: 'pit',
        protocolName: 'orders',
        major: 3,
      },
      policy: orderPolicy(),
      ice: async () => [],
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
      codec: {
        open: async (v) => codecs.join.encodeChecked(v),
        signal: async (p) =>
          codecs.signal.encodeChecked({
            ...p,
            peer: BigInt(p.peer),
            attempt: BigInt(p.attempt),
          }),
        read: async (v) => codecs.update.decode(v),
      },
      subscribe(service, receive, lost) {
        if (service !== 'roomlink') throw Error('unexpected service')
        accept = receive
        return {
          open: (d) => test.toIntro(240, hex(d)).catch(lost),
          write: (d) => test.toIntro(241, hex(d)).catch(lost),
          close: () => test.toIntro(242, '').catch(() => {}),
        }
      },
      update: ({ peers }) => (stats.links = peers),
      receive: async (d) => seen.push(hex(d)),
      report: (e) => stats.errors.push(e.message),
    })
  },
  deliver: (d) => accept(bytes(d)),
  publish: (d) => channel.publish(bytes(d), 15000),
  stop: () => channel?.close(),
}
