import { parseAmount, parseDate } from './money'
import { detectCuota } from './installments'
import type { Person } from '../types'

export interface RawRow {
  date: string
  description: string
  amount: number // positive = charge/expense
  isCredit: boolean // abono / payment / refund
  cuotaInfo?: string
  cardholderHint?: Person
  rawLine: string
}

export type Cell = string | number | Date | null | undefined
export interface ColumnMap {
  headerRow: number // -1 = no header
  date: number
  description: number
  amount: number // -1 if using cargo/abono
  cargo: number
  abono: number
  cuotas: number
  titular: number
}

const H = {
  date: /fecha/i,
  description: /descrip|detalle|glosa|comercio|movimiento|concepto|nombre/i,
  amount: /^(monto|valor|importe|total|monto\s*\(?\$?\)?|monto operaci[oó]n|valor cuota)/i,
  cargo: /cargo|d[eé]bito|egreso|giro/i,
  abono: /abono|cr[eé]dito|ingreso|dep[oó]sito/i,
  cuotas: /cuota/i,
  titular: /titular|adicional|tarjetahabiente|tarjeta/i,
}

const str = (c: Cell) => (c instanceof Date ? c.toISOString() : String(c ?? '')).trim()

export function detectColumns(rows: Cell[][]): ColumnMap {
  const map: ColumnMap = { headerRow: -1, date: -1, description: -1, amount: -1, cargo: -1, abono: -1, cuotas: -1, titular: -1 }
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const cells = rows[r].map(str)
    const di = cells.findIndex(c => H.date.test(c))
    if (di < 0) continue
    const hasMoney = cells.some(c => H.amount.test(c) || H.cargo.test(c) || H.abono.test(c))
    if (!hasMoney) continue
    map.headerRow = r
    map.date = di
    const find = (re: RegExp, except: number[] = []) => cells.findIndex((c, i) => re.test(c) && !except.includes(i))
    map.description = find(H.description, [di])
    map.cargo = find(H.cargo, [di])
    map.abono = find(H.abono, [di, map.cargo])
    // valor cuota preferred when the sheet has both "monto" and "valor cuota" (what's billed this month)
    const vc = cells.findIndex(c => /valor\s*cuota|cuota\s*mes/i.test(c))
    map.amount = vc >= 0 ? vc : find(H.amount, [di, map.cargo, map.abono])
    map.cuotas = cells.findIndex((c, i) => H.cuotas.test(c) && i !== map.amount && !/valor/i.test(c))
    map.titular = find(H.titular, [di, map.description, map.amount])
    if (map.amount >= 0) { map.cargo = map.cargo === map.amount ? -1 : map.cargo }
    if (map.description < 0) {
      // longest text column
      const lens = cells.map((_, i) => rows.slice(r + 1, r + 15).reduce((s, row) => s + str(row[i]).length, 0))
      map.description = lens.indexOf(Math.max(...lens.filter((_, i) => i !== di)))
    }
    return map
  }
  // No header: guess by content of the first data-looking row
  const sample = rows.find(row => row.some(c => parseDate(c as never) !== null) && row.some(c => typeof c === 'number' || parseAmount(str(c)) !== null))
  if (sample) {
    map.date = sample.findIndex(c => parseDate(c as never) !== null)
    map.description = sample.findIndex((c, i) => i !== map.date && typeof c === 'string' && /[a-z]/i.test(c))
    for (let i = sample.length - 1; i >= 0; i--) {
      if (i !== map.date && (typeof sample[i] === 'number' || parseAmount(str(sample[i])) !== null)) { map.amount = i; break }
    }
  }
  return map
}

export function rowsFromSheet(rows: Cell[][], map: ColumnMap, refYear: number): RawRow[] {
  const out: RawRow[] = []
  for (let r = map.headerRow + 1; r < rows.length; r++) {
    const row = rows[r]
    if (!row || map.date < 0) continue
    const date = parseDate(row[map.date] as never, refYear)
    if (!date) continue
    const description = str(row[map.description]).replace(/\s+/g, ' ')
    let amount: number | null = null
    let isCredit = false
    if (map.amount >= 0) {
      amount = parseAmount(row[map.amount] as never)
      if (amount !== null && amount < 0) { isCredit = true; amount = -amount }
    }
    if ((amount === null || amount === 0) && (map.cargo >= 0 || map.abono >= 0)) {
      const c = map.cargo >= 0 ? parseAmount(row[map.cargo] as never) : null
      const a = map.abono >= 0 ? parseAmount(row[map.abono] as never) : null
      if (c) { amount = Math.abs(c) } else if (a) { amount = Math.abs(a); isCredit = true }
    }
    if (!amount) continue
    const cuotaRaw = map.cuotas >= 0 ? str(row[map.cuotas]) : ''
    const cq = detectCuota(cuotaRaw) ?? detectCuota(description)
    const tit = map.titular >= 0 ? str(row[map.titular]) : ''
    out.push({
      date, description: description || '(sin descripción)', amount, isCredit,
      cuotaInfo: cq ? `${String(cq.n).padStart(2, '0')}/${String(cq.of).padStart(2, '0')}` : undefined,
      cardholderHint: /adicional|andr[eé]s/i.test(tit) ? 'andres' : undefined,
      rawLine: row.map(str).join(' | '),
    })
  }
  return out
}

const AMOUNT_RE = /-?\$?\s?-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\$\s?\d+/g
const DATE_START = /^\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s+/

/** Parse text lines from a credit card statement (e.g. CMR Falabella). */
export function rowsFromStatementLines(lines: string[], refYear: number): RawRow[] {
  const out: RawRow[] = []
  let section: Person | undefined
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (/adicional/i.test(line) && !DATE_START.test(line)) section = 'andres'
    else if (/titular/i.test(line) && !DATE_START.test(line)) section = undefined
    const dm = line.match(DATE_START)
    if (!dm) continue
    const date = parseDate(dm[1], refYear)
    if (!date) continue
    const rest = line.slice(dm[0].length)
    const amounts = [...rest.matchAll(AMOUNT_RE)]
    if (!amounts.length) continue
    const firstAmt = amounts[0].index!
    let description = rest.slice(0, firstAmt).trim().replace(/\s+[A-Z]$/, '')
    // strip a second date (fecha de proceso) at the start of the description
    description = description.replace(/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s+/, '')
    const last = parseAmount(amounts[amounts.length - 1][0].replace(/\s/g, ''))
    if (last === null || last === 0) continue
    const cq = detectCuota(rest.slice(firstAmt)) ?? detectCuota(description)
    const isCredit = last < 0 || /\b(pago|abono|devoluci[oó]n|reverso|nota de cr[eé]dito)\b/i.test(description)
    out.push({
      date, description: description || '(sin descripción)', amount: Math.abs(last), isCredit,
      cuotaInfo: cq ? `${String(cq.n).padStart(2, '0')}/${String(cq.of).padStart(2, '0')}` : undefined,
      cardholderHint: section, rawLine: line,
    })
  }
  return out
}

/** Lines of text from a PDF, rebuilt by grouping text items on the same baseline. */
export async function pdfToLines(data: ArrayBuffer): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data }).promise
  const lines: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const tc = await page.getTextContent()
    const rows = new Map<number, { x: number; s: string }[]>()
    for (const it of tc.items) {
      if (!('str' in it) || !it.str.trim()) continue
      const y = Math.round(it.transform[5] / 2.5)
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y)!.push({ x: it.transform[4], s: it.str })
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(rows.get(y)!.sort((a, b) => a.x - b.x).map(i => i.s).join('  '))
    }
  }
  return lines
}

export async function readSheet(data: ArrayBuffer, fileName = ''): Promise<Cell[][]> {
  const XLSX = await import('xlsx')
  let wb
  if (/\.(csv|txt)$/i.test(fileName)) {
    // CSV: keep text as-is so "350.000" and "01-12-2026" are read the Chilean way, not as US decimals/dates
    let text = new TextDecoder('utf-8').decode(data)
    if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(data)
    wb = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true })
  } else {
    wb = XLSX.read(data, { type: 'array', cellDates: true })
  }
  const ws = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null })
}
