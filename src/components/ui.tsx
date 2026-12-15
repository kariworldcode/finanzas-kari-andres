import type { ReactNode } from 'react'
import type { Category, LedgerType, PayMethod, Person } from '../types'
import { fmt } from '../logic/money'

export const CAT_LABEL: Record<Category, string> = {
  Car: 'Auto', Personal: 'Personal', Health: 'Salud', Memberships: 'Membresías', Gas: 'Bencina',
  'Food/Restaurants': 'Comida/Restaurantes', Groceries: 'Supermercado', Hotel: 'Hotel', Insurance: 'Seguros',
  'Shared items': 'Cosas compartidas', Fees: 'Comisiones', Transport: 'Transporte', Deposit: 'Depósito',
}
export const METHOD_LABEL: Record<PayMethod, string> = { cash: 'Efectivo', credit: 'Crédito', debit: 'Débito', transfer: 'Transferencia' }
export const PERSON_LABEL: Record<Person, string> = { kari: 'Kari', andres: 'Andrés' }
export const LEDGER_LABEL: Record<LedgerType, string> = {
  'Shared (Andres owes)': 'Compartido (debe Andrés)',
  'Shared (Kari owes)': 'Compartido (debe Kari)',
  '100% Andres': '100% Andrés',
  'Settlement - cash': 'Pago en efectivo',
  'Settlement - monthly transfer': 'Liquidación sueldo',
  'Kari lent Andres': 'Kari le prestó a Andrés',
  Adjustment: 'Ajuste',
}

export function Money({ n, signed, colored }: { n: number; signed?: boolean; colored?: boolean }) {
  const cls = colored ? (n > 0 ? 'pos' : n < 0 ? 'neg' : 'muted') : ''
  return <span className={`num ${cls}`}>{signed && n > 0 ? '+' : ''}{fmt(n)}</span>
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="row between"><h3>{title}</h3><button className="btn ghost" onClick={onClose} aria-label="Cerrar">✕</button></div>
        {children}
      </div>
    </div>
  )
}

export function Seg<T extends string>({ value, options, onChange, need }: { value: T | null | undefined; options: [T, string][]; onChange: (v: T) => void; need?: boolean }) {
  return (
    <div className={`seg${need && !value ? ' need' : ''}`}>
      {options.map(([v, l]) => <button type="button" key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div> }

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
