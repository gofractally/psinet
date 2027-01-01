import { observeInventory } from './inventory'
import { liveRoom } from 'chat-room'

const page = window as any
observeInventory()
page.startChat = async () => {
  page.tips = []
  page.chat = await liveRoom('pit', 'lobby', status => { page.statusText = status },
    id => { page.tips.push(String(id)) })
}
