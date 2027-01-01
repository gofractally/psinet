import { liveRoom } from 'chat-room'

const page = window as any
const send = RTCDataChannel.prototype.send
RTCDataChannel.prototype.send = function (data) {
  if (typeof data === 'string') throw Error('text frame')
  return send.call(this, data)
}
page.startChat = async () => {
  page.tips = []
  page.chat = await liveRoom('pit', 'lobby', status => { page.statusText = status },
    id => { page.tips.push(String(id)) })
}
