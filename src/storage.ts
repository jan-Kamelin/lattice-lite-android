import { android } from './native'

const snapshots = new Set(['home', 'history', 'trustReflections'])
const unreadable = new Set<string>()
export const storageWarnings = new Set<string>()

// Migrate each collection independently. Keep the WebView copy until the
// replacement has been written and read back, including when disk space runs out.
export function read<T>(key: string, fallback: T): T {
  const local = 'lite.' + key
  try {
    if (snapshots.has(key) && android?.readMemory && android.writeMemory) {
      const current = android.readMemory(key)
      if (current === null) throw new Error('Read failed')
      if (current !== '') {
        const value = JSON.parse(current)
        if (value == null) throw new Error('Invalid snapshot')
        return value
      }
      const legacy = localStorage.getItem(local)
      if (!legacy) return fallback
      const value = JSON.parse(legacy)
      try {
        if (android.writeMemory(key, legacy) && android.readMemory(key) === legacy)
          localStorage.removeItem(local)
        else storageWarnings.add(key)
      } catch {
        storageWarnings.add(key)
      }
      return value
    }
    return JSON.parse(localStorage.getItem(local) ?? 'null') ?? fallback
  } catch {
    if (snapshots.has(key)) {
      unreadable.add(key)
      storageWarnings.add(key)
    }
    return fallback
  }
}

export function write(key: string, data: unknown) {
  const local = 'lite.' + key
  if (unreadable.has(key)) throw new Error('Preserving unreadable memory')
  const json = JSON.stringify(data)
  if (snapshots.has(key) && android?.writeMemory && android.readMemory) {
    if (!android.writeMemory(key, json)) throw new Error('Write failed')
    localStorage.removeItem(local)
  } else localStorage.setItem(local, json)
  storageWarnings.delete(key)
}
