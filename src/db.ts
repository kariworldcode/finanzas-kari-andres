import Dexie, { type EntityTable } from 'dexie'
import type { Debt, DebtPayment, FixedCost, Installment, LedgerEntry, Memo, Settings, Settlement, SplitRule, Transaction } from './types'

export const db = new Dexie('finanzas-kari-andres') as Dexie & {
  transactions: EntityTable<Transaction, 'id'>
  ledger: EntityTable<LedgerEntry, 'id'>
  rules: EntityTable<SplitRule, 'id'>
  installments: EntityTable<Installment, 'id'>
  debts: EntityTable<Debt, 'id'>
  debtPayments: EntityTable<DebtPayment, 'id'>
  fixedCosts: EntityTable<FixedCost, 'id'>
  settlements: EntityTable<Settlement, 'id'>
  memos: EntityTable<Memo, 'id'>
  settings: EntityTable<Settings, 'id'>
}

db.version(1).stores({
  transactions: '++id, date, periodMonth, category, dedupKey, billingStatus, installmentId',
  ledger: '++id, date, settlementId',
  rules: '++id, category',
  installments: '++id',
  debts: '++id, person',
  debtPayments: '++id, debtId',
  fixedCosts: '++id',
  settlements: '++id, date',
  memos: '++id, date',
  settings: 'id',
})

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  defaultSalary: 0,
  skipPatterns: ['PAGO TARJETA', 'PAGO CMR', 'PAGO TC', 'PAGO DE TARJETA', 'PAGO TARJ'],
  seeded: false,
}

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('main')) ?? DEFAULT_SETTINGS
}

export const ALL_TABLES = ['transactions', 'ledger', 'rules', 'installments', 'debts', 'debtPayments', 'fixedCosts', 'settlements', 'memos', 'settings'] as const

export async function exportJSON(): Promise<string> {
  const out: Record<string, unknown> = { app: 'finanzas-kari-andres', version: 1, exportedAt: new Date().toISOString() }
  for (const t of ALL_TABLES) out[t] = await db.table(t).toArray()
  return JSON.stringify(out, null, 1)
}

export async function importJSON(json: string): Promise<void> {
  const data = JSON.parse(json)
  if (data.app !== 'finanzas-kari-andres') throw new Error('Este archivo no es un respaldo de esta app')
  await db.transaction('rw', ALL_TABLES.map(t => db.table(t)), async () => {
    for (const t of ALL_TABLES) {
      await db.table(t).clear()
      if (Array.isArray(data[t])) await db.table(t).bulkAdd(data[t])
    }
  })
}

export async function wipeAll(): Promise<void> {
  await db.transaction('rw', ALL_TABLES.map(t => db.table(t)), async () => {
    for (const t of ALL_TABLES) await db.table(t).clear()
  })
}
