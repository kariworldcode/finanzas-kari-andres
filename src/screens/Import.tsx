import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db'
import { changed, currentNet, go, useNet, useRules, useSettings, useTxns } from '../hooks'
import { guessCategory } from '../logic/categorize'
import { detectColumns, pdfToLines, readSheet, rowsFromSheet, rowsFromStatementLines, type Cell, type ColumnMap, type RawRow } from '../logic/importParse'
import { txnLedgerAmount } from '../logic/ledger'
import { addMonths, fmt, fmtDate, monthOf } from '../logic/money'
import { defaultSplit, SPLIT_SHORT } from '../logic/split'
import { dedupKey, makeTransaction } from '../logic/txn'
import { CAT_LABEL, Money, Seg } from '../components/ui'
import { CATEGORIES, type Category, type Installment, type Person, type SplitType, type Transaction } from '../types'

type Kind = 'cmr' | 'debit'
type Action = 'add' | 'skip' | 'dup' | 'bill'
interface Draft {
  raw: RawRow
  description: string
  category: Category | null
  split: SplitType
  splitTouched: boolean
  cardholder: Person
  action: Action
  notBilled: boolean
  matchId?: number // existing not-billed txn this row bills
  installmentId?: number
  createInstallment: boolean
  reason?: string
}

export function Import() {
  const rules = useRules()
  const settings = useSettings()
  const txns = useTxns()
  const net = useNet() ?? 0
  const insts = useLiveQuery(() => db.installments.toArray(), []) ?? []
  const [kind, setKind] = useState<Kind>('cmr')
  const [sheet, setSheet] = useState<Cell[][] | null>(null)
  const [map, setMap] = useState<ColumnMap | null>(null)
  const [lines, setLines] = useState<string[] | null>(null)
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [period, setPeriod] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [onlyTodo, setOnlyTodo] = useState(false)
  const [fileName, setFileName] = useState('')

  const year = new Date().getFullYear()

  function classify(rows: RawRow[]): Draft[] {
    const keys = new Set(txns.map(t => t.dedupKey))
    const pending = txns.filter(t => t.billingStatus === 'not_billed')
    const usedPending = new Set<number>()
    const skipRe = settings.skipPatterns.length ? new RegExp(settings.skipPatterns.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : null
    return rows.map(raw => {
      const cardholder: Person = kind === 'cmr' && raw.cardholderHint === 'andres' ? 'andres' : 'kari'
      const category = guessCategory(raw.description) ?? (cardholder === 'andres' ? 'Personal' : null)
      const ds = category ? defaultSplit(rules, category, raw.date, cardholder) : { split: cardholder === 'andres' ? 'andres_100' as SplitType : 'shared_50_50' as SplitType }
      const d: Draft = { raw, description: titleCase(raw.description), category, split: ds.split, splitTouched: false, cardholder, action: 'add', notBilled: false, createInstallment: false }
      // installment link
      if (raw.cuotaInfo) {
        const first = raw.description.toLowerCase().split(/\s+/)[0]
        const inst = insts.find(i => i.item.toLowerCase().includes(first) || raw.description.toLowerCase().includes(i.item.toLowerCase().split(/\s+/)[0]))
        if (inst) d.installmentId = inst.id
        else d.createInstallment = true
      }
      const match = pending.find(t => !usedPending.has(t.id!) && t.totalAmount === raw.amount && Math.abs(daysBetween(t.date, raw.date)) <= 7)
      if (raw.isCredit) { d.action = 'skip'; d.reason = 'abono / pago' }
      else if (skipRe?.test(raw.description)) { d.action = 'skip'; d.reason = 'pago de tarjeta' }
      else if (match) { d.action = 'bill'; d.matchId = match.id; usedPending.add(match.id!); d.reason = `ya estaba como no facturado: ${match.description}` }
      else if (keys.has(dedupKey(raw.date, d.description, raw.amount)) || keys.has(dedupKey(raw.date, raw.description, raw.amount))) { d.action = 'dup'; d.reason = 'ya importado' }
      return d
    })
  }

  async function onFile(f: File) {
    setError(''); setBusy(true); setDrafts(null); setSheet(null); setLines(null); setMap(null); setFileName(f.name)
    try {
      const buf = await f.arrayBuffer()
      let rows: RawRow[]
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        const ls = await pdfToLines(buf)
        setLines(ls)
        rows = rowsFromStatementLines(ls, year)
      } else {
        const sh = await readSheet(buf, f.name)
        const m = detectColumns(sh)
        setSheet(sh); setMap(m)
        rows = rowsFromSheet(sh, m, year)
      }
      start(rows)
    } catch (e) {
      setError('No pude leer el archivo: ' + (e instanceof Error ? e.message : String(e)))
    } finally { setBusy(false) }
  }
  function start(rows: RawRow[]) {
    const ds = classify(rows)
    setDrafts(ds)
    const months = rows.map(r => monthOf(r.date)).sort()
    setPeriod(months.length ? months[months.length - 1] : monthOf(new Date().toISOString()))
  }
  function remap(m: ColumnMap) { setMap(m); if (sheet) start(rowsFromSheet(sheet, m, year)) }
  const upd = (i: number, p: Partial<Draft>) => setDrafts(ds => ds!.map((d, j) => j === i ? { ...d, ...p } : d))
  function setCat(i: number, c: Category) {
    const d = drafts![i]
    const p: Partial<Draft> = { category: c }
    if (!d.splitTouched) p.split = defaultSplit(rules, c, d.raw.date, d.cardholder).split
    upd(i, p)
  }

  const built = useMemo(() => {
    if (!drafts) return []
    return drafts.map(d => d.action === 'add' && d.category ? makeTransaction({
      date: d.raw.date, description: d.description, totalAmount: d.raw.amount, paymentMethod: kind === 'cmr' ? 'credit' : 'debit',
      source: kind === 'cmr' ? 'card_statement' : 'debit_transfer', paidBy: 'kari', cardholder: kind === 'cmr' ? d.cardholder : undefined,
      category: d.category, splitType: d.split, notBilled: d.notBilled, periodMonth: period || undefined,
      cuotaInfo: d.raw.cuotaInfo, installmentId: d.installmentId, importBatchId: fileName,
    }) : null)
  }, [drafts, kind, period, fileName])

  const todo = drafts?.filter(d => d.action === 'add' && !d.category).length ?? 0
  const toAdd = built.filter(Boolean) as Transaction[]
  const billing = drafts?.filter(d => d.action === 'bill') ?? []
  const billEffect = billing.reduce((s, d) => { const t = txns.find(x => x.id === d.matchId); return s + (t ? txnLedgerAmount({ ...t, billingStatus: 'billed' }) : 0) }, 0)
  const effect = toAdd.reduce((s, t) => s + txnLedgerAmount(t), 0) + billEffect

  async function save() {
    if (!drafts) return
    const before = await currentNet()
    await db.transaction('rw', db.transactions, db.installments, async () => {
      for (let i = 0; i < drafts.length; i++) {
        const d = drafts[i], t = built[i]
        if (d.action === 'bill' && d.matchId) {
          await db.transactions.update(d.matchId, { billingStatus: 'billed', periodMonth: period })
          continue
        }
        if (!t) continue
        if (d.createInstallment && d.raw.cuotaInfo && !d.installmentId) {
          const [n, of] = d.raw.cuotaInfo.split('/').map(Number)
          const inst: Installment = { item: d.description, total: d.raw.amount * of, monthlyCuota: d.raw.amount, totalCuotas: of, firstMonth: addMonths(period, -(n - 1)), paidBy: 'kari', splitType: d.split === 'custom' ? 'shared_50_50' : d.split, category: d.category! }
          t.installmentId = await db.installments.add(inst)
        }
        await db.transactions.add(t)
      }
    })
    await changed(`Importados ${toAdd.length} movimientos${billing.length ? `, ${billing.length} facturados` : ''}`, before)
    setDrafts(null); setSheet(null); setLines(null)
    go('/movimientos')
  }

  return (
    <>
      <div className="card stack">
        <h2>Importar</h2>
        <Seg value={kind} onChange={k => { setKind(k); setDrafts(null) }} options={[['cmr', 'Tarjeta CMR (PDF / XLS)'], ['debit', 'Cuenta débito Falabella (XLS / CSV)']]} />
        <label className="btn primary block" style={{ textAlign: 'center' }}>
          {busy ? 'Leyendo…' : 'Elegir archivo'}
          <input type="file" hidden accept=".pdf,.xls,.xlsx,.csv,application/pdf" onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
        </label>
        <div className="tiny muted">Todo se lee aquí en el teléfono; el archivo no se sube a ningún lado. Cargos de la cuenta débito y de la CMR se toman como pagados por Kari. Los pagos a la tarjeta y los abonos quedan omitidos.</div>
        {error && <div className="callout">{error}</div>}
      </div>

      {map && sheet && <ColumnMapper sheet={sheet} map={map} onChange={remap} />}

      {drafts && drafts.length === 0 && (
        <div className="card"><div className="callout">No encontré filas con fecha y monto. {lines ? 'Este PDF tiene un formato distinto al esperado: mándame un ejemplo (con datos tapados) y ajusto el lector.' : 'Revisa las columnas arriba.'}</div>
          {lines && <details><summary className="small">Ver texto leído ({lines.length} líneas)</summary><pre className="tiny" style={{ whiteSpace: 'pre-wrap' }}>{lines.slice(0, 80).join('\n')}</pre></details>}
        </div>
      )}

      {drafts && drafts.length > 0 && (
        <>
          <div className="card stack">
            <div className="row between"><b>{drafts.length} filas</b><label className="check small"><input type="checkbox" checked={onlyTodo} onChange={e => setOnlyTodo(e.target.checked)} /> Solo sin categoría ({todo})</label></div>
            <label className="field">Mes en que cuentan<input type="month" value={period} onChange={e => setPeriod(e.target.value)} /></label>
          </div>
          <div className="stack">
            {drafts.map((d, i) => (onlyTodo && (d.action !== 'add' || d.category)) ? null : (
              <div key={i} className={`irow${d.action !== 'add' ? ' off' : ''}`}>
                <div className="row between">
                  <div className="grow">
                    <input className="input" style={{ marginTop: 0, padding: '6px 8px', fontSize: 15 }} value={d.description} onChange={e => upd(i, { description: e.target.value })} />
                  </div>
                  <b className="num">{fmt(d.raw.amount)}</b>
                </div>
                <div className="meta tiny muted row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  <span>{fmtDate(d.raw.date)}</span>
                  {d.raw.cuotaInfo && <span className="chip">cuota {d.raw.cuotaInfo}</span>}
                  {d.reason && <span className="chip warn">{d.reason}</span>}
                  {built[i] && <span>balance <Money n={txnLedgerAmount(built[i]!)} signed colored /></span>}
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  <select value={d.action} onChange={e => upd(i, { action: e.target.value as Action })}>
                    <option value="add">Agregar</option><option value="skip">Omitir</option>
                    {d.reason === 'ya importado' && <option value="dup">Duplicado</option>}
                    {d.matchId && <option value="bill">Marcar facturado</option>}
                  </select>
                  {d.action === 'add' && <>
                    <select value={d.category ?? ''} onChange={e => setCat(i, e.target.value as Category)} style={!d.category ? { borderColor: 'var(--warn)' } : undefined}>
                      <option value="" disabled>Categoría…</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
                    </select>
                    <select value={d.split} onChange={e => upd(i, { split: e.target.value as SplitType, splitTouched: true })}>
                      {(['shared_50_50', 'shared_3way', 'personal', 'andres_100'] as SplitType[]).map(s => <option key={s} value={s}>{SPLIT_SHORT[s]}</option>)}
                    </select>
                    {kind === 'cmr' && <select value={d.cardholder} onChange={e => { const c = e.target.value as Person; upd(i, { cardholder: c, split: c === 'andres' ? 'andres_100' : d.category ? defaultSplit(rules, d.category, d.raw.date).split : 'shared_50_50' }) }}>
                      <option value="kari">Titular Kari</option><option value="andres">Adicional Andrés</option>
                    </select>}
                  </>}
                </div>
                {d.action === 'add' && <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
                  <label className="check small"><input type="checkbox" checked={d.notBilled} onChange={e => upd(i, { notBilled: e.target.checked })} /> No facturado</label>
                  {d.raw.cuotaInfo && !d.installmentId && <label className="check small"><input type="checkbox" checked={d.createInstallment} onChange={e => upd(i, { createInstallment: e.target.checked })} /> Crear plan de cuotas</label>}
                  {d.installmentId && <span className="chip accent">→ {insts.find(x => x.id === d.installmentId)?.item}</span>}
                </div>}
              </div>
            ))}
          </div>
          <div className="card stack" style={{ position: 'sticky', bottom: 'calc(72px + env(safe-area-inset-bottom))' }}>
            <div className="small">Se agregan <b>{toAdd.length}</b>{billing.length > 0 && <> · se facturan <b>{billing.length}</b></>} · efecto <Money n={effect} signed colored /></div>
            <div className="small">Balance neto nuevo: <b><Money n={net + effect} colored /></b></div>
            {todo > 0 && <div className="callout small">Faltan {todo} por categorizar (o márcalas como omitidas).</div>}
            <button className="btn primary block" disabled={todo > 0 || (!toAdd.length && !billing.length)} onClick={save}>Guardar importación</button>
          </div>
        </>
      )}
    </>
  )
}

function ColumnMapper({ sheet, map, onChange }: { sheet: Cell[][]; map: ColumnMap; onChange: (m: ColumnMap) => void }) {
  const header = map.headerRow >= 0 ? sheet[map.headerRow] : sheet.find(r => r.length > 2) ?? []
  const width = Math.max(...sheet.slice(0, 50).map(r => r.length))
  const opts = Array.from({ length: width }, (_, i) => [i, String(header[i] ?? `Col ${i + 1}`)] as const)
  const sel = (k: keyof ColumnMap, label: string) => (
    <label className="field">{label}
      <select value={map[k]} onChange={e => onChange({ ...map, [k]: Number(e.target.value) })}>
        <option value={-1}>—</option>{opts.map(([i, l]) => <option key={i} value={i}>{l}</option>)}
      </select>
    </label>
  )
  return (
    <details className="card">
      <summary className="small"><b>Columnas detectadas</b> (toca para corregir)</summary>
      <div className="grid2" style={{ marginTop: 10 }}>
        <label className="field">Fila de encabezado<input type="number" value={map.headerRow + 1} onChange={e => onChange({ ...map, headerRow: Number(e.target.value) - 1 })} /></label>
        {sel('date', 'Fecha')}{sel('description', 'Descripción')}{sel('amount', 'Monto')}{sel('cargo', 'Cargo')}{sel('abono', 'Abono')}{sel('cuotas', 'Cuotas')}{sel('titular', 'Titular/Adicional')}
      </div>
    </details>
  )
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
}
function daysBetween(a: string, b: string) {
  return (new Date(a).getTime() - new Date(b).getTime()) / 86400000
}
