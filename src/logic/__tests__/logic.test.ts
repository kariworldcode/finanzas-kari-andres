import { describe, expect, it } from 'vitest'
import { fmt, parseAmount, parseDate } from '../money'
import { computeSplit, defaultSplit } from '../split'
import { makeTransaction } from '../txn'
import { buildLedger, netBalance, txnLedgerAmount } from '../ledger'
import { parseQuick } from '../quickadd'
import { detectCuota, projection, remainingCuotas } from '../installments'
import { detectColumns, rowsFromSheet, rowsFromStatementLines } from '../importParse'
import type { SplitRule } from '../../types'

describe('money', () => {
  it('formats CLP', () => {
    expect(fmt(1234567)).toBe('$1.234.567')
    expect(fmt(-60000)).toBe('−$60.000')
  })
  it('parses amounts', () => {
    expect(parseAmount('120.000')).toBe(120000)
    expect(parseAmount('$ 1.234.567')).toBe(1234567)
    expect(parseAmount('35k')).toBe(35000)
    expect(parseAmount('1,5m')).toBe(1500000)
    expect(parseAmount('-3.990')).toBe(-3990)
    expect(parseAmount('abc')).toBeNull()
  })
  it('parses dates', () => {
    expect(parseDate('10/11/2026')).toBe('2026-11-10')
    expect(parseDate('10-11-26')).toBe('2026-11-10')
    expect(parseDate('5/1', 2027)).toBe('2027-01-05')
  })
})

describe('splits', () => {
  it('3-way: Kari 1/3, Andres 2/3 including Auryan', () => {
    expect(computeSplit(90000, 'shared_3way')).toEqual({ kariAmount: 30000, andresAmount: 60000, auryanAmount: 30000 })
  })
  it('50/50 keeps the total exact on odd amounts', () => {
    const s = computeSplit(10991, 'shared_50_50')
    expect(s.kariAmount + s.andresAmount).toBe(10991)
  })
  const rules: SplitRule[] = [
    { category: 'Gas', to: '2026-11-09', splitType: 'personal' },
    { category: 'Gas', from: '2026-11-10', splitType: 'shared_50_50' },
    { category: 'Food/Restaurants', to: '2026-11-25', splitType: 'shared_3way' },
    { category: 'Food/Restaurants', from: '2026-11-26', splitType: 'shared_50_50' },
  ]
  it('applies date-based rules', () => {
    expect(defaultSplit(rules, 'Gas', '2026-11-09').split).toBe('personal')
    expect(defaultSplit(rules, 'Gas', '2026-11-10').split).toBe('shared_50_50')
    expect(defaultSplit(rules, 'Food/Restaurants', '2026-11-25').split).toBe('shared_3way')
    expect(defaultSplit(rules, 'Food/Restaurants', '2026-11-26').split).toBe('shared_50_50')
    expect(defaultSplit(rules, 'Groceries', '2026-11-26').split).toBe('shared_50_50')
    expect(defaultSplit(rules, 'Groceries', '2026-11-26', 'andres').split).toBe('andres_100')
  })
})

describe('ledger', () => {
  const base = { date: '2026-12-01', description: 'x', totalAmount: 100000, paymentMethod: 'credit' as const, category: 'Groceries' as const }
  it('Kari pays shared → Andres owes his half (+)', () => {
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'kari', splitType: 'shared_50_50' }))).toBe(50000)
  })
  it('Andres pays shared → Kari owes her half (−)', () => {
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'andres', splitType: 'shared_50_50' }))).toBe(-50000)
  })
  it('Andres charge on Kari CMR additional card → +100%', () => {
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'kari', cardholder: 'andres', splitType: 'andres_100' }))).toBe(100000)
  })
  it('personal paid by Kari → 0; personal paid by Andres → −total', () => {
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'kari', splitType: 'personal' }))).toBe(0)
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'andres', splitType: 'personal' }))).toBe(-100000)
  })
  it('3-way paid by Kari → Andres owes 2/3', () => {
    expect(txnLedgerAmount(makeTransaction({ ...base, totalAmount: 90000, paidBy: 'kari', splitType: 'shared_3way' }))).toBe(60000)
  })
  it('not billed and skipped items do not count', () => {
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'kari', splitType: 'shared_50_50', notBilled: true }))).toBe(0)
    expect(txnLedgerAmount(makeTransaction({ ...base, paidBy: 'kari', splitType: 'shared_50_50', skipped: true }))).toBe(0)
  })
  it('running balance and partial settlement', () => {
    const t1 = { ...makeTransaction({ ...base, paidBy: 'andres', splitType: 'shared_50_50' }), id: 1 } // −50000
    const entries = [{ id: 1, date: '2026-12-05', description: 'liquidación', type: 'Settlement - monthly transfer' as const, amount: 30000, createdAt: 1 }]
    const rows = buildLedger([t1], entries)
    expect(rows.map(r => r.runningBalance)).toEqual([-50000, -20000])
    expect(netBalance([t1], entries)).toBe(-20000)
  })
})

describe('quick add', () => {
  it('parses the spec example', () => {
    const q = parseQuick('Costco 120000 shared cash', '2026-12-15')
    expect(q).toMatchObject({ description: 'Costco', amount: 120000, split: 'shared_50_50', method: 'cash', paidBy: null, category: 'Groceries' })
  })
  it('asks for method when missing', () => {
    expect(parseQuick('Copec 35k', '2026-12-15')).toMatchObject({ amount: 35000, method: null, category: 'Gas' })
  })
  it('understands Spanish, who paid and dates', () => {
    const q = parseQuick('sushi 42.000 3way andrés pagó efectivo ayer', '2026-12-15')
    expect(q).toMatchObject({ description: 'Sushi', amount: 42000, split: 'shared_3way', method: 'cash', paidBy: 'andres', date: '2026-12-14' })
  })
  it('card defaults to Kari paying; andres100', () => {
    expect(parseQuick('Mercado libre 45990 andres100 cmr', '2026-12-15')).toMatchObject({ split: 'andres_100', method: 'credit', paidBy: 'kari', description: 'Mercado libre' })
  })
})

describe('installments', () => {
  const inst = { item: 'Notebook', total: 600000, monthlyCuota: 100000, totalCuotas: 6, firstMonth: '2026-10', paidBy: 'kari' as const, splitType: 'personal' as const, category: 'Personal' as const }
  it('auto-decrements by month', () => {
    expect(remainingCuotas(inst, '2026-10')).toBe(6)
    expect(remainingCuotas(inst, '2026-12')).toBe(4)
    expect(remainingCuotas(inst, '2027-04')).toBe(0)
  })
  it('projects', () => {
    const p = projection([inst], '2026-12', 12)
    expect(p.filter(m => m.total > 0).length).toBe(4)
  })
  it('detects cuotas', () => {
    expect(detectCuota('COSTCO 02/06')).toEqual({ n: 2, of: 6 })
    expect(detectCuota('10/11/2026')).toBeNull()
  })
})

describe('import parsing', () => {
  it('reads a bank sheet with cargo/abono', () => {
    const rows = [
      ['Cartola'], [],
      ['Fecha', 'Descripción', 'Cargo', 'Abono', 'Saldo'],
      ['01/12/2026', 'PAGO TARJETA CMR', '350.000', null, 100],
      ['02/12/2026', 'COPEC', 35000, null, 100],
      ['03/12/2026', 'TRANSFERENCIA DE ANDRES', null, '50.000', 100],
    ]
    const map = detectColumns(rows)
    expect(map.headerRow).toBe(2)
    const out = rowsFromSheet(rows, map, 2026)
    expect(out).toHaveLength(3)
    expect(out[1]).toMatchObject({ date: '2026-12-02', description: 'COPEC', amount: 35000, isCredit: false })
    expect(out[2].isCredit).toBe(true)
  })
  it('reads statement lines with cuotas and the additional card section', () => {
    const lines = [
      'TITULAR KARINA',
      '15/11/2026 COSTCO ONLINE T $ 120.000 $ 120.000 01/01 $ 120.000',
      '20/11/2026 FALABELLA SANTIAGO $ 360.000 $ 360.000 02/06 $ 60.000',
      'ADICIONAL ANDRES',
      '22/11/2026 MERCADOLIBRE $ 45.990 $ 45.990 01/01 $ 45.990',
      '25/11/2026 PAGO TARJETA $ -350.000',
    ]
    const out = rowsFromStatementLines(lines, 2026)
    expect(out).toHaveLength(4)
    expect(out[0]).toMatchObject({ description: 'COSTCO ONLINE', amount: 120000, cardholderHint: undefined })
    expect(out[1]).toMatchObject({ amount: 60000, cuotaInfo: '02/06' })
    expect(out[2]).toMatchObject({ cardholderHint: 'andres', amount: 45990 })
    expect(out[3].isCredit).toBe(true)
  })
})

describe('readSheet CSV', () => {
  it('keeps Chilean thousands and day-first dates', async () => {
    const { readSheet } = await import('../importParse')
    const csv = 'Fecha;Descripción;Cargo;Abono\n01-12-2026;PAGO TARJETA CMR;350.000;\n11-12-2026;COPEC;42.000;\n'
    const rows = await readSheet(new TextEncoder().encode(csv).buffer as ArrayBuffer, 'x.csv')
    const out = rowsFromSheet(rows, detectColumns(rows), 2026)
    expect(out[0]).toMatchObject({ date: '2026-12-01', amount: 350000 })
    expect(out[1]).toMatchObject({ date: '2026-12-11', amount: 42000, description: 'COPEC' })
  })
})
