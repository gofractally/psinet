import { serviceStreams } from 'home-streams'

// Fixture for Home's tab registry and signed-in greeting. Two distinct origins
// share Home's real stream router and a single authenticated XIntro connection.
const page = window as any
const hex = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
const apps = ['pit', 'chat'].map(app => ({
  app, origin: location.origin.replace('home.', app + '.'),
  frame: document.querySelector<HTMLIFrameElement>('#' + app)!.contentWindow!,
}))
const tell = (i: number, msg: object) => apps[i].frame.postMessage(msg, apps[i].origin)
const streams = serviceStreams(tell, () => ({
  hold: () => () => {},
  async send(service: string, app: string, kind: number, data: Uint8Array, instance: string) {
    if (service !== 'x-rooms' || !apps.some(a => a.app === app)) throw Error('Unexpected route')
    await page.toIntro(app, kind, hex(data), instance)
    return 'accepted'
  },
}))
window.addEventListener('message', e => {
  const i = apps.findIndex(a => e.origin === a.origin && e.source === a.frame)
  if (i === -1 || e.data?.dock !== 1) return
  if (e.data.type === 'ask-word') tell(i, {dock:1, type:'word', word:'fixture'})
  if (e.data.type === 'hello') tell(i, {dock:1, type:'hello', account: page.actor, supervisor: true, carries: ['peer']})
  if (e.data.type === 'service-stream') streams.from(i, apps[i].app, e.data, true)
})
page.deliver = (m: any) => streams.arrive({...m, data: new Uint8Array(m.data)})
