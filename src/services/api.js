import { mods, performanceStats, user } from '../mocks/mods'

const wait = (duration = 300) =>
  new Promise((resolve) => setTimeout(resolve, duration))

export const api = {
  async getMods() {
    await wait()
    return mods
  },
  async getMod(id) {
    await wait()
    return mods.find((mod) => mod.id === id) ?? null
  },
  async startDownload(id) {
    await wait(500)
    return { id, status: 'started' }
  },
  async getUser() {
    await wait()
    return user
  },
  async getStats() {
    await wait()
    return performanceStats
  },
}
