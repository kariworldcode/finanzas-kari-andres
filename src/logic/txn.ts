import type { Category, PayMethod, Person, Source, SplitType, Transaction } from '../types'
import { monthOf } from './money'
import { computeSplit } from './split'

export function dedupKey(date: string, description: string, amount: number): string {
  const d = description.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)
  return `${date}|${d}|${amount}`
}

export interface TxnInput {
  date: string
  description: string
  totalAmount: number
  paymentMethod: PayMethod
  source?: Source
  paidBy: Person
  cardholder?: Person
  category: Category
  splitType: SplitType
  customKariPct?: number
  customKariAmount?: number
  periodMonth?: string
  notBilled?: boolean
  skipped?: boolean
  isFixed?: boolean
  installmentId?: number
  cuotaInfo?: string
  importBatchId?: string
  notes?: string
}

export function sourceFor(method: PayMethod): Source {
  return method === 'cash' ? 'cash' : method === 'credit' ? 'card_statement' : 'debit_transfer'
}

export function makeTransaction(i: TxnInput): Transaction {
  let s = computeSplit(i.totalAmount, i.splitType, i.customKariPct)
  if (i.splitType === 'custom' && i.customKariAmount !== undefined) {
    const k = Math.max(0, Math.min(i.totalAmount, Math.round(i.customKariAmount)))
    s = { kariAmount: k, andresAmount: i.totalAmount - k }
  }
  const t: Transaction = {
    date: i.date,
    description: i.description,
    totalAmount: i.totalAmount,
    paymentMethod: i.paymentMethod,
    source: i.source ?? sourceFor(i.paymentMethod),
    paidBy: i.paidBy,
    category: i.category,
    splitType: i.splitType,
    kariAmount: s.kariAmount,
    andresAmount: s.andresAmount,
    periodMonth: i.periodMonth ?? monthOf(i.date),
    billingStatus: i.notBilled ? 'not_billed' : 'billed',
    skipped: !!i.skipped,
    dedupKey: dedupKey(i.date, i.description, i.totalAmount),
    createdAt: Date.now(),
  }
  if (s.auryanAmount !== undefined) t.auryanAmount = s.auryanAmount
  if (i.cardholder) t.cardholder = i.cardholder
  if (i.isFixed) t.isFixed = true
  if (i.installmentId !== undefined) t.installmentId = i.installmentId
  if (i.cuotaInfo) t.cuotaInfo = i.cuotaInfo
  if (i.importBatchId) t.importBatchId = i.importBatchId
  if (i.notes) t.notes = i.notes
  return t
}
