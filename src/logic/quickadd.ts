import type { Category, PayMethod, Person, SplitType } from '../types'
import { CATEGORIES } from '../types'
import { guessCategory } from './categorize'
import { parseAmount, parseDate, todayISO } from './money'

export interface QuickParse {
  description: string
  amount: number | null
  split: SplitType | null // null = use default (rules / 50-50)
  method: PayMethod | null // null = must ask
  paidBy: Person | null // null = must ask (cash) or default
  category: Category | null
  date: string
  notBilled: boolean
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const METHOD: Record<string, PayMethod> = {
  cash: 'cash', efectivo: 'cash', efe: 'cash',
  credit: 'credit', credito: 'credit', cmr: 'credit', tc: 'credit', tarjeta: 'credit', card: 'credit',
  debit: 'debit', debito: 'debit', td: 'debit',
  transfer: 'transfer', transferencia: 'transfer', transf: 'transfer',
}
const SPLIT: Record<string, SplitType> = {
  shared: 'shared_50_50', compartido: 'shared_50_50', compartida: 'shared_50_50', '50/50': 'shared_50_50', mitad: 'shared_50_50', '50': 'shared_50_50',
  '3way': 'shared_3way', '3-way': 'shared_3way', tres: 'shared_3way', trio: 'shared_3way', auryan: 'shared_3way', '3': 'shared_3way',
  personal: 'personal', mine: 'personal', mio: 'personal', mia: 'personal', kari: 'personal',
  andres: 'andres_100', andres100: 'andres_100', 'andres_100': 'andres_100', 'andres-100': 'andres_100',
}

/**
 * Parse e.g. "Costco 120000 shared cash", "Copec 35k debito", "sushi 42.000 3way andres pagó ayer",
 * "Netflix 9990 andres100 cmr", "farmacia 15000 mio 12/11".
 */
export function parseQuick(input: string, today = todayISO()): QuickParse {
  const out: QuickParse = { description: '', amount: null, split: null, method: null, paidBy: null, category: null, date: today, notBilled: false }
  let text = ' ' + input + ' '
  const n = norm(text)

  // "paid by" phrases first so "andres" isn't read as a split keyword
  const paidAndres = /\b(andres pago|pago andres|andres paid|paid by andres|paid andres|pagado por andres)\b/
  const paidKari = /\b(kari pago|pague|yo pague|kari paid|paid by kari|paid kari|i paid)\b/
  let work = n
  if (paidAndres.test(work)) { out.paidBy = 'andres'; work = work.replace(paidAndres, ' ') }
  else if (paidKari.test(work)) { out.paidBy = 'kari'; work = work.replace(paidKari, ' ') }
  if (/\b(no facturado|nofacturado|pendiente)\b/.test(work)) { out.notBilled = true; work = work.replace(/\b(no facturado|nofacturado|pendiente)\b/, ' ') }
  if (/\b100\s*%?\s*andres\b|\bandres\s*100\s*%?/.test(work)) { out.split = 'andres_100'; work = work.replace(/\b100\s*%?\s*andres\b|\bandres\s*100\s*%?/, ' ') }
  if (/\bayer\b|\byesterday\b/.test(work)) {
    const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() - 1)
    out.date = d.toISOString().slice(0, 10); work = work.replace(/\bayer\b|\byesterday\b/, ' ')
  } else if (/\b(hoy|today)\b/.test(work)) work = work.replace(/\b(hoy|today)\b/, ' ')

  const tokens = work.trim().split(/\s+/)
  const keep: string[] = []
  // keep original-cased tokens for the description where possible
  const origTokens = text.trim().split(/\s+/)
  const origMap = new Map(origTokens.map(t => [norm(t), t]))
  for (const tok of tokens) {
    if (!tok) continue
    if (out.method === null && METHOD[tok]) { out.method = METHOD[tok]; continue }
    if (out.split === null && SPLIT[tok] && !(/^\d+$/.test(tok) && out.amount === null)) { out.split = SPLIT[tok]; continue }
    if (/^\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?$/.test(tok)) {
      const d = parseDate(tok, +today.slice(0, 4)); if (d) { out.date = d; continue }
    }
    const cat = CATEGORIES.find(c => norm(c) === tok.replace(/^#/, ''))
    if (tok.startsWith('#') && cat) { out.category = cat; continue }
    if (out.amount === null && /^\$?[\d.,]+(k|m|mm)?$/.test(tok) && /\d/.test(tok)) {
      const a = parseAmount(tok); if (a !== null && a > 0) { out.amount = a; continue }
    }
    keep.push(origMap.get(tok) ?? tok)
  }
  out.description = keep.join(' ').trim()
  if (out.description) out.description = out.description[0].toUpperCase() + out.description.slice(1)
  out.category = out.category ?? guessCategory(out.description)
  // Card/debit/transfer: Kari's own accounts → Kari paid, unless said otherwise. Cash → ask.
  if (out.paidBy === null && out.method && out.method !== 'cash') out.paidBy = 'kari'
  return out
}
