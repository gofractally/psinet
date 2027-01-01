import { serviceStreams } from 'home-streams'

const page = window as any
const hex = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
const origin = location.origin.replace('home.', 'pit.')
const frame = document.querySelector('iframe')!.contentWindow!
const tell = (_: number, msg: object) => frame.postMessage(msg, origin)
const streams = serviceStreams(tell, () => ({
  hold: () => () => {},
  async send(service: string, app: string, kind: number, data: Uint8Array, instance: string) {
    if (service !== 'x-rooms' || app !== 'pit') throw Error('Unexpected route')
    await page.toIntro(kind, hex(data), instance)
    return 'accepted'
  },
}))
window.addEventListener('message', e => {
  if (e.origin !== origin || e.source !== frame || e.data?.dock !== 1) return
  if (e.data.type === 'ask-word') tell(1, {dock:1, type:'word', word:'fixture'})
  if (e.data.type === 'hello') tell(1, {dock:1, type:'hello', account: page.actor, supervisor: true, carries: ['peer']})
  if (e.data.type === 'service-stream') streams.from(1, 'pit', e.data, true)
})
page.deliver = (m: any) => streams.arrive({...m, data: new Uint8Array(m.data)})
