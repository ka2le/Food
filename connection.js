// A bearer identifies this browser, never the invitation or a room.
const DEVICE = 'food.device.v1'
const ACCESS = 'food.member.v1'
const CODE = /^[ilr]_[0-9a-f]{48}$/
export const SITE = 'https://ka2le.github.io/Food/'
export const RELAY = 'https://food.kalle-kindvall.workers.dev'

const worker = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2}workers\.dev(?:\/(?:#food=[irl]_[0-9a-f]{48})?)?$/
export function serverLink(text) {
  if (worker.test(text)) return new URL(text)
  if (text.startsWith(SITE + '#food=') && CODE.test(text.slice(SITE.length + 6))) return new URL(text)
  return null
}

function failure(message, status = 0) {
  return Object.assign(new Error(message), { status })
}

export class FoodConnection {
  constructor({ storage, origin = location.origin, fetchImpl = fetch } = {}) {
    this.storage = storage
    this.origin = origin === new URL(SITE).origin ? RELAY : origin
    this.site = this.origin === RELAY ? SITE : origin + '/'
    this.send = (...args) => fetchImpl(...args)
  }

  get hasAccess() {
    try {
      const store = this.storage ?? localStorage
      return !!store.getItem(DEVICE) && store.getItem(ACCESS) === 'yes'
    } catch { return false }
  }

  get androidRoute() {
    return this.origin !== RELAY && worker.test(this.origin) ? new URL(this.origin).hostname + '/' : ''
  }

  parseLink(value = location.hash) {
    const text = value.trim()
    const handoff = 'foodapp://join/' + this.androidRoute
    for (const prefix of ['#food=', this.site + '#food=', this.origin + '/#food=', handoff + '#food=']) {
      if (text.startsWith(prefix) && CODE.test(text.slice(prefix.length))) return text.slice(prefix.length)
    }
    return null
  }

  link(code) {
    if (!CODE.test(code)) throw failure('Check the Äta? link.')
    return this.site + '#food=' + code
  }

  async checkAccess() {
    if (!this.hasAccess) return false
    try {
      await this.request('access')
      return true
    } catch (error) {
      if (error.status === 401) return false
      throw error
    }
  }

  preview(code) { return this.request('preview', { code }) }
  accept(code) { return this.request('accept', { code }) }
  async defaults() { return (await this.request('defaults')).meals }
  async invite() { return this.link((await this.request('invite')).code) }
  async shareLibrary(meals) { return this.link((await this.request('library', { meals })).code) }
  async createRoom(meals, votes = {}) { return { ...await this.request('createRoom', { meals, votes }), meals } }
  filter(code, visible) { return this.request('filter', { code, visible }) }
  room(code) { return this.request('room', { code }) }
  poll(code) { return this.request('poll', { code }) }
  vote(code, itemId, choice) { return this.request('vote', { code, itemId, choice }) }

  async request(action, data = {}) {
    // Persist before claiming. Retrying after a lost reply must reopen the same seat.
    const device = () => {
      const store = this.storage ?? localStorage
      if (!store.getItem(DEVICE)) {
        const bytes = crypto.getRandomValues(new Uint8Array(32))
        store.setItem(DEVICE, Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''))
      }
      const key = store.getItem(DEVICE)
      if (!/^[0-9a-f]{64}$/.test(key)) throw new Error()
      return key
    }
    let token
    try {
      const locks = globalThis.navigator?.locks
      token = locks ? await locks.request(DEVICE, device) : device()
    } catch { throw failure('Allow site storage to open Äta? links on this device.') }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 60000)
    let response, body
    try {
      response = await this.send(this.origin + '/api/' + action, {
        method: 'POST', signal: controller.signal, redirect: 'error', credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(data)
      })
      body = await response.json()
    } catch {
      throw failure('Could not reach the Äta? server. Check your connection and try again.')
    } finally { clearTimeout(timer) }
    if (response.status === 401) (this.storage ?? localStorage).removeItem(ACCESS)
    if (!response.ok) throw failure(body.error || 'Could not open the Äta? app. Try again.', response.status)
    if (action === 'accept') {
      try { (this.storage ?? localStorage).setItem(ACCESS, 'yes') }
      catch { throw failure('Allow site storage, then reopen this link.') }
    }
    return body
  }
}
