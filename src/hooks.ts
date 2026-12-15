import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, DEFAULT_SETTINGS } from './db'
import { netBalance } from './logic/ledger'
import { fmt } from './logic/money'

export function useTxns() { return useLiveQuery(() => db.transactions.toArray(), []) ?? [] }
export function useEntries() { return useLiveQuery(() => db.ledger.toArray(), []) ?? [] }
export function useRules() { return useLiveQuery(() => db.rules.toArray(), []) ?? [] }
export function useSettings() { return useLiveQuery(() => db.settings.get('main'), []) ?? DEFAULT_SETTINGS }
export function useNet(): number | undefined {
  return useLiveQuery(async () => netBalance(await db.transactions.toArray(), await db.ledger.toArray()), [])
}

// --- toast: "always show the new NET BALANCE after any change"
type Toast = { msg: string; net: number; before?: number; id: number }
let listeners: ((t: Toast | null) => void)[] = []
export async function changed(msg: string, before?: number) {
  const net = netBalance(await db.transactions.toArray(), await db.ledger.toArray())
  const t = { msg, net, before, id: Date.now() }
  listeners.forEach(l => l(t))
}
export async function currentNet() { return netBalance(await db.transactions.toArray(), await db.ledger.toArray()) }

export function useToast() {
  const [t, setT] = useState<Toast | null>(null)
  useEffect(() => {
    const l = (x: Toast | null) => setT(x)
    listeners.push(l)
    return () => { listeners = listeners.filter(f => f !== l) }
  }, [])
  useEffect(() => {
    if (!t) return
    const h = setTimeout(() => setT(null), 4500)
    return () => clearTimeout(h)
  }, [t])
  return [t, () => setT(null)] as const
}

export function netLabel(n: number) {
  if (n === 0) return 'A mano'
  return n > 0 ? `Andrés debe ${fmt(n)}` : `Kari debe ${fmt(-n)}`
}

export function useHashRoute(): [string, URLSearchParams] {
  const read = () => {
    const h = location.hash.replace(/^#/, '') || '/'
    const [path, q] = h.split('?')
    return [path, new URLSearchParams(q)] as [string, URLSearchParams]
  }
  const [r, setR] = useState(read)
  useEffect(() => {
    const f = () => { setR(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return r
}
export const go = (path: string) => { location.hash = path }
