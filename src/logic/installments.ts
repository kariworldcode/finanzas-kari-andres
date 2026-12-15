import type { Installment } from '../types'
import { addMonths, monthDiff } from './money'
import { computeSplit } from './split'

/** Number of the cuota billed in `month` (1-based), or 0 if not started / >total if finished. */
export function cuotaNumber(inst: Installment, month: string): number {
  return monthDiff(inst.firstMonth, month) + 1
}
/** Cuotas still to be paid counting from `month` inclusive (auto-decrements every month). */
export function remainingCuotas(inst: Installment, month: string): number {
  const n = cuotaNumber(inst, month)
  if (n < 1) return inst.totalCuotas
  return Math.max(0, inst.totalCuotas - n + 1)
}
export function lastMonth(inst: Installment): string {
  return addMonths(inst.firstMonth, inst.totalCuotas - 1)
}
export function kariShareOfCuota(inst: Installment): number {
  return computeSplit(inst.monthlyCuota, inst.splitType).kariAmount
}

export interface ProjectionMonth { month: string; total: number; kari: number; andres: number; items: { item: string; n: number; of: number; amount: number }[] }

export function projection(insts: Installment[], fromMonth: string, months = 12): ProjectionMonth[] {
  const out: ProjectionMonth[] = []
  for (let i = 0; i < months; i++) {
    const month = addMonths(fromMonth, i)
    const pm: ProjectionMonth = { month, total: 0, kari: 0, andres: 0, items: [] }
    for (const inst of insts) {
      const n = cuotaNumber(inst, month)
      if (n < 1 || n > inst.totalCuotas) continue
      const s = computeSplit(inst.monthlyCuota, inst.splitType)
      pm.total += inst.monthlyCuota
      pm.kari += s.kariAmount
      pm.andres += s.andresAmount
      pm.items.push({ item: inst.item, n, of: inst.totalCuotas, amount: inst.monthlyCuota })
    }
    out.push(pm)
  }
  return out
}

/** Detect "cuota 02/06" style patterns in a statement description. */
export function detectCuota(text: string): { n: number; of: number } | null {
  const m = text.match(/(?:cuota\s*)?\b(\d{1,2})\s*\/\s*(\d{1,2})\b(?!\s*\/)/i)
  if (!m) return null
  const n = +m[1], of = +m[2]
  if (of < 2 || n < 1 || n > of || of > 48) return null
  return { n, of }
}
