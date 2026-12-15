export function fmt(n: number): string {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (n < 0 ? '−$' : '$') + s
}

export function fmtSigned(n: number): string {
  return (n > 0 ? '+' : '') + fmt(n)
}

/** Parse CLP amounts: "120000", "120.000", "$120.000", "120k", "1,5m", "-3.990" */
export function parseAmount(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw) : null
  let s = raw.trim().toLowerCase().replace(/\s/g, '').replace(/^\$|clp$/g, '').replace(/^\$/, '')
  let neg = false
  if (s.startsWith('-') || s.startsWith('−')) { neg = true; s = s.slice(1).replace(/^\$/, '') }
  if (s.startsWith('(') && s.endsWith(')')) { neg = true; s = s.slice(1, -1) }
  let mult = 1
  if (/[0-9][k]$/.test(s)) { mult = 1000; s = s.slice(0, -1) }
  else if (/[0-9](m|mm)$/.test(s)) { mult = 1_000_000; s = s.replace(/m+$/, '') }
  if (!/^[0-9.,]+$/.test(s) || !/[0-9]/.test(s)) return null
  let n: number
  if (mult > 1) {
    n = parseFloat(s.replace(',', '.'))
  } else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    // 1.234.567 or 1.234,50 (Chilean)
    n = parseFloat(s.replace(/\./g, '').replace(',', '.'))
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    // 1,234,567 (US)
    n = parseFloat(s.replace(/,/g, ''))
  } else {
    n = parseFloat(s.replace(',', '.'))
  }
  if (!Number.isFinite(n)) return null
  return Math.round(n * mult) * (neg ? -1 : 1)
}

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const monthOf = (iso: string) => iso.slice(0, 7)
export const currentMonth = () => monthOf(todayISO())

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
export function monthDiff(from: string, to: string): number {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 * 12 + m2) - (y1 * 12 + m1)
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export function fmtMonth(ym: string, long = false): string {
  const [y, m] = ym.split('-').map(Number)
  return `${(long ? MESES_LARGO : MESES)[m - 1]} ${y}`
}
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MESES[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`
}

/** Parse dates: 2026-11-10, 10/11/2026, 10-11-26, 10/11 (current year), Excel serial numbers */
export function parseDate(raw: string | number | Date | null | undefined, refYear = new Date().getFullYear()): string | null {
  if (raw === null || raw === undefined || raw === '') return null
  if (raw instanceof Date) {
    if (isNaN(raw.getTime())) return null
    return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(2, '0')}-${String(raw.getDate()).padStart(2, '0')}`
  }
  if (typeof raw === 'number') {
    if (raw > 20000 && raw < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + raw * 86400000)
      return d.toISOString().slice(0, 10)
    }
    return null
  }
  const s = raw.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/) ?? s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/)
  if (m) {
    let y = m[3] ? +m[3] : refYear
    if (y < 100) y += 2000
    return iso(y, +m[2], +m[1])
  }
  return null
}
function iso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}
