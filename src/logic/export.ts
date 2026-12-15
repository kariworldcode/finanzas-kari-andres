import { db } from '../db'
import { buildLedger } from './ledger'
import { remainingCuotas } from './installments'
import { currentMonth } from './money'

async function sheets(): Promise<Record<string, Record<string, unknown>[]>> {
  const [txns, entries, insts, debts, pays, fixed, memos, rules, settlements] = await Promise.all([
    db.transactions.toArray(), db.ledger.toArray(), db.installments.toArray(), db.debts.toArray(),
    db.debtPayments.toArray(), db.fixedCosts.toArray(), db.memos.toArray(), db.rules.toArray(), db.settlements.toArray(),
  ])
  const m = currentMonth()
  return {
    Transacciones: txns.sort((a, b) => a.date.localeCompare(b.date)).map(t => ({
      fecha: t.date, descripcion: t.description, monto_total: t.totalAmount, medio_pago: t.paymentMethod, origen: t.source,
      pago: t.paidBy, titular_tarjeta: t.cardholder ?? '', categoria: t.category, division: t.splitType,
      kari: t.kariAmount, andres: t.andresAmount, auryan: t.auryanAmount ?? '', mes: t.periodMonth,
      estado: t.billingStatus === 'not_billed' ? 'no facturado' : 'facturado', omitido: t.skipped ? 'sí' : '',
      fijo: t.isFixed ? 'sí' : '', cuota: t.cuotaInfo ?? '', notas: t.notes ?? '',
    })),
    'Balance Andres': buildLedger(txns, entries).map(r => ({ fecha: r.date, descripcion: r.description, tipo: r.type, monto: r.amount, saldo: r.runningBalance })),
    Cuotas: insts.map(i => ({ item: i.item, total: i.total, cuota_mensual: i.monthlyCuota, cuotas_totales: i.totalCuotas, cuotas_restantes: remainingCuotas(i, m), primer_mes: i.firstMonth, paga: i.paidBy, division: i.splitType })),
    'Le deben a Kari': debts.map(d => {
      const p = pays.filter(x => x.debtId === d.id)
      const paid = p.reduce((s, x) => s + x.amount, 0)
      return { persona: d.person, concepto: d.concept, monto_original: d.amountOriginal, pagos: p.map(x => `${x.date}: ${x.amount}`).join('; '), pendiente: d.amountOriginal - paid, estado: paid >= d.amountOriginal ? 'saldada' : 'pendiente' }
    }),
    'Costos fijos': fixed.map(f => ({ concepto: f.concept, monto: f.amount, frecuencia: f.frequency, division: f.splitType, categoria: f.category, notas: f.notes ?? '' })),
    Liquidaciones: settlements.map(s => ({ fecha: s.date, sueldo: s.salary, balance_antes: s.netBefore, liquidado: s.settledAmount, transferencia_kari: s.transferToKari, balance_despues: s.netAfter, notas: s.notes ?? '' })),
    'Reglas division': rules.map(r => ({ categoria: r.category, desde: r.from ?? '', hasta: r.to ?? '', division: r.splitType, pct_kari: r.customKariPct ?? '', nota: r.note ?? '' })),
    Notas: memos.map(x => ({ fecha: x.date, nota: x.note })),
  }
}

export async function exportExcel(): Promise<void> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(await sheets())) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name.slice(0, 31))
  XLSX.writeFile(wb, `finanzas-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export async function exportCSV(sheet: string): Promise<string> {
  const XLSX = await import('xlsx')
  const rows = (await sheets())[sheet] ?? []
  return XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows), { FS: ';' })
}
export const CSV_SHEETS = ['Transacciones', 'Balance Andres', 'Cuotas', 'Le deben a Kari', 'Costos fijos', 'Liquidaciones']
