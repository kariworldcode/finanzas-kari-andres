export type Person = 'kari' | 'andres'
export type PayMethod = 'cash' | 'credit' | 'debit' | 'transfer'
export type Source = 'card_statement' | 'debit_transfer' | 'cash' | 'manual'
export type SplitType = 'personal' | 'shared_50_50' | 'shared_3way' | 'andres_100' | 'custom'
export type BillingStatus = 'billed' | 'not_billed'

export const CATEGORIES = [
  'Car', 'Personal', 'Health', 'Memberships', 'Gas', 'Food/Restaurants', 'Groceries',
  'Hotel', 'Insurance', 'Shared items', 'Fees', 'Transport', 'Deposit',
] as const
export type Category = (typeof CATEGORIES)[number]

export interface Transaction {
  id?: number
  date: string // YYYY-MM-DD
  description: string
  totalAmount: number // CLP integer, always positive
  paymentMethod: PayMethod
  source: Source
  paidBy: Person
  cardholder?: Person // CMR: 'andres' = additional card
  category: Category
  splitType: SplitType
  kariAmount: number
  andresAmount: number // includes Auryan's share when 3-way
  auryanAmount?: number // informational
  periodMonth: string // YYYY-MM the month it counts in
  billingStatus: BillingStatus
  skipped: boolean
  isFixed?: boolean
  installmentId?: number
  cuotaInfo?: string // e.g. "02/06" from statement
  importBatchId?: string
  dedupKey: string
  notes?: string
  createdAt: number
}

export const LEDGER_TYPES = [
  'Shared (Andres owes)',
  'Shared (Kari owes)',
  '100% Andres',
  'Settlement - cash',
  'Settlement - monthly transfer',
  'Kari lent Andres',
  'Adjustment',
] as const
export type LedgerType = (typeof LEDGER_TYPES)[number]

/** Manual ledger entry (settlements, loans, adjustments). Transaction-derived entries are computed. */
export interface LedgerEntry {
  id?: number
  date: string
  description: string
  type: LedgerType
  amount: number // + Andres owes Kari, − Kari owes Andres
  settlementId?: number
  createdAt: number
}

/** A row of the computed ledger (manual + derived). */
export interface LedgerRow {
  key: string
  date: string
  description: string
  type: LedgerType
  amount: number
  runningBalance: number
  transactionId?: number
  entryId?: number
  createdAt: number
}

export interface SplitRule {
  id?: number
  category: Category
  from?: string // inclusive YYYY-MM-DD
  to?: string // inclusive
  splitType: SplitType
  customKariPct?: number // 0-100, when custom
  note?: string
}

export interface Installment {
  id?: number
  item: string
  total: number
  monthlyCuota: number
  totalCuotas: number
  firstMonth: string // YYYY-MM of cuota 1
  paidBy: Person
  splitType: SplitType
  category: Category
  notes?: string
}

export interface Debt {
  id?: number
  person: string
  concept: string
  amountOriginal: number
  date: string
  notes?: string
}
export interface DebtPayment {
  id?: number
  debtId: number
  date: string
  amount: number
}

export interface FixedCost {
  id?: number
  concept: string
  amount: number
  frequency: 'monthly' | 'annual'
  splitType: SplitType
  customKariPct?: number
  category: Category
  notes?: string
}

export interface Settlement {
  id?: number
  date: string
  salary: number
  netBefore: number
  settledAmount: number // absolute amount moved
  transferToKari: number
  netAfter: number
  notes?: string
  createdAt: number
}

export interface Memo {
  id?: number
  date: string
  note: string
}

export interface Settings {
  id: 'main'
  defaultSalary: number
  skipPatterns: string[]
  seeded: boolean
}
