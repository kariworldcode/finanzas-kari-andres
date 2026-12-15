import type { LedgerEntry, LedgerRow, LedgerType, Transaction } from '../types'

/** Does this transaction affect the balance right now? */
export function counts(t: Transaction): boolean {
  return !t.skipped && t.billingStatus === 'billed'
}

/**
 * Balance effect of a transaction (+ = Andres owes Kari, − = Kari owes Andres).
 * Kari paid  → Andres owes his share (+andresAmount; for andres_100 that's the total, for personal it's 0).
 * Andres paid → Kari owes her share (−kariAmount; for personal it's the total, for andres_100 it's 0).
 */
export function txnLedgerAmount(t: Transaction): number {
  if (!counts(t)) return 0
  return t.paidBy === 'kari' ? t.andresAmount : -t.kariAmount
}

export function txnLedgerType(t: Transaction): LedgerType {
  if (t.paidBy === 'kari') return t.splitType === 'andres_100' ? '100% Andres' : 'Shared (Andres owes)'
  return 'Shared (Kari owes)'
}

export function buildLedger(txns: Transaction[], entries: LedgerEntry[]): LedgerRow[] {
  const rows: Omit<LedgerRow, 'runningBalance'>[] = []
  for (const t of txns) {
    const amount = txnLedgerAmount(t)
    if (amount === 0) continue
    rows.push({
      key: 't' + t.id, date: t.date, description: t.description, type: txnLedgerType(t),
      amount, transactionId: t.id, createdAt: t.createdAt,
    })
  }
  for (const e of entries) {
    rows.push({ key: 'e' + e.id, date: e.date, description: e.description, type: e.type, amount: e.amount, entryId: e.id, createdAt: e.createdAt })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  let bal = 0
  return rows.map(r => ({ ...r, runningBalance: (bal += r.amount) }))
}

export function netBalance(txns: Transaction[], entries: LedgerEntry[]): number {
  return txns.reduce((s, t) => s + txnLedgerAmount(t), 0) + entries.reduce((s, e) => s + e.amount, 0)
}

export function balanceText(n: number): string {
  if (n === 0) return 'Están a mano'
  return n > 0 ? 'Andrés le debe a Kari' : 'Kari le debe a Andrés'
}
