import { useEffect, useMemo, useState } from 'react'
import { db } from '../db'
import { changed, currentNet, useRules } from '../hooks'
import { txnLedgerAmount } from '../logic/ledger'
import { fmt, monthOf, parseAmount, todayISO } from '../logic/money'
import { defaultSplit, SPLIT_LABELS } from '../logic/split'
import { makeTransaction } from '../logic/txn'
import { CATEGORIES, type Category, type PayMethod, type Person, type SplitType, type Transaction } from '../types'
import { CAT_LABEL, METHOD_LABEL, Money, Seg } from './ui'

export interface Draft {
  date: string; description: string; amount: string; method: PayMethod | null; paidBy: Person | null
  cardholder: Person; category: Category | null; split: SplitType | null; splitTouched: boolean
  customKari: string; notBilled: boolean; skipped: boolean; isFixed: boolean; periodMonth: string; notes: string
}

export function draftFromTxn(t: Transaction): Draft {
  return {
    date: t.date, description: t.description, amount: String(t.totalAmount), method: t.paymentMethod, paidBy: t.paidBy,
    cardholder: t.cardholder ?? 'kari', category: t.category, split: t.splitType, splitTouched: true,
    customKari: String(t.kariAmount), notBilled: t.billingStatus === 'not_billed', skipped: t.skipped,
    isFixed: !!t.isFixed, periodMonth: t.periodMonth, notes: t.notes ?? '',
  }
}
export function emptyDraft(): Draft {
  return { date: todayISO(), description: '', amount: '', method: null, paidBy: null, cardholder: 'kari', category: null, split: null, splitTouched: false, customKari: '', notBilled: false, skipped: false, isFixed: false, periodMonth: '', notes: '' }
}

export function TxnForm({ initial, existing, onDone }: { initial: Draft; existing?: Transaction; onDone: () => void }) {
  const rules = useRules()
  const [d, setD] = useState<Draft>(initial)
  const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }))
  const amount = parseAmount(d.amount) ?? 0

  // smart default split from date-based rules, unless chosen explicitly
  const auto = useMemo(() => d.category ? defaultSplit(rules, d.category, d.date, d.method === 'credit' ? d.cardholder : undefined) : null, [rules, d.category, d.date, d.cardholder, d.method])
  useEffect(() => {
    if (!d.splitTouched && auto) set({ split: auto.split, customKari: auto.pct !== undefined ? String(Math.round(amount * auto.pct / 100)) : d.customKari })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, d.splitTouched])
  // non-cash: Kari's own accounts → Kari paid (changeable)
  useEffect(() => { if (d.method && d.method !== 'cash' && !d.paidBy) set({ paidBy: 'kari' }) }, [d.method, d.paidBy])

  const split = d.split ?? 'shared_50_50'
  const missing: string[] = []
  if (!d.description.trim()) missing.push('descripción')
  if (amount <= 0) missing.push('monto')
  if (!d.method) missing.push('medio de pago')
  if (!d.paidBy) missing.push('quién pagó')
  if (!d.category) missing.push('categoría')

  const preview = !missing.length ? makeTransaction({
    date: d.date, description: d.description.trim(), totalAmount: amount, paymentMethod: d.method!, paidBy: d.paidBy!,
    cardholder: d.method === 'credit' && d.cardholder === 'andres' ? 'andres' : undefined, category: d.category!, splitType: split,
    customKariAmount: split === 'custom' ? (parseAmount(d.customKari) ?? 0) : undefined, notBilled: d.notBilled, skipped: d.skipped,
    isFixed: d.isFixed, periodMonth: d.periodMonth || monthOf(d.date), notes: d.notes.trim() || undefined,
  }) : null
  const effect = preview ? txnLedgerAmount(preview) : 0

  async function save() {
    if (!preview) return
    const before = await currentNet()
    if (existing?.id) {
      await db.transactions.put({ ...preview, id: existing.id, createdAt: existing.createdAt, importBatchId: existing.importBatchId, installmentId: existing.installmentId, cuotaInfo: existing.cuotaInfo })
      await changed('Movimiento actualizado', before)
    } else {
      await db.transactions.add(preview)
      await changed(`Agregado: ${preview.description} ${fmt(preview.totalAmount)}`, before)
    }
    onDone()
  }
  async function remove() {
    if (!existing?.id || !confirm('¿Eliminar este movimiento?')) return
    const before = await currentNet()
    await db.transactions.delete(existing.id)
    await changed('Movimiento eliminado', before)
    onDone()
  }

  return (
    <div className="stack">
      <div className="grid2">
        <label className="field" style={{ gridColumn: '1 / -1' }}>Descripción<input value={d.description} onChange={e => set({ description: e.target.value })} /></label>
        <label className="field">Monto (CLP)<input inputMode="numeric" value={d.amount} onChange={e => set({ amount: e.target.value })} placeholder="120.000" /></label>
        <label className="field">Fecha<input type="date" value={d.date} onChange={e => set({ date: e.target.value })} /></label>
      </div>
      <div>
        <div className="small muted">Medio de pago {!d.method && <b className="warn">· ¿cómo se pagó?</b>}</div>
        <Seg need value={d.method} onChange={v => set({ method: v, paidBy: v === 'cash' && !existing ? null : d.paidBy })} options={Object.entries(METHOD_LABEL) as [PayMethod, string][]} />
      </div>
      {d.method === 'credit' && (
        <div>
          <div className="small muted">Tarjeta CMR: ¿quién la usó?</div>
          <Seg value={d.cardholder} onChange={v => set({ cardholder: v, splitTouched: false })} options={[['kari', 'Kari (titular)'], ['andres', 'Andrés (adicional)']]} />
        </div>
      )}
      <div>
        <div className="small muted">¿Quién pagó? {!d.paidBy && <b className="warn">· elige uno</b>}</div>
        <Seg need value={d.paidBy} onChange={v => set({ paidBy: v })} options={[['kari', 'Kari'], ['andres', 'Andrés']]} />
      </div>
      <label className="field">Categoría
        <select value={d.category ?? ''} onChange={e => set({ category: e.target.value as Category })}>
          <option value="" disabled>Elegir…</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
        </select>
      </label>
      <div>
        <div className="small muted">División {auto?.rule && !d.splitTouched && <span className="chip accent">regla: {auto.rule.note ?? CAT_LABEL[auto.rule.category]}</span>}</div>
        <Seg value={split} onChange={v => set({ split: v, splitTouched: true })} options={Object.entries(SPLIT_LABELS) as [SplitType, string][]} />
        {split === 'custom' && <label className="field" style={{ marginTop: 8 }}>Parte de Kari (CLP)<input inputMode="numeric" value={d.customKari} onChange={e => set({ customKari: e.target.value })} /></label>}
      </div>
      <label className="check"><input type="checkbox" checked={d.notBilled} onChange={e => set({ notBilled: e.target.checked })} /> No facturado (no cuenta hasta la próxima revisión)</label>
      <label className="check"><input type="checkbox" checked={d.skipped} onChange={e => set({ skipped: e.target.checked })} /> Omitir (no es gasto, ej. pago de tarjeta)</label>
      <label className="check"><input type="checkbox" checked={d.isFixed} onChange={e => set({ isFixed: e.target.checked })} /> Costo fijo</label>
      <div className="grid2">
        <label className="field">Mes en que cuenta<input type="month" value={d.periodMonth || monthOf(d.date)} onChange={e => set({ periodMonth: e.target.value })} /></label>
        <label className="field">Notas<input value={d.notes} onChange={e => set({ notes: e.target.value })} /></label>
      </div>

      {preview ? (
        <div className="callout info">
          Kari <Money n={preview.kariAmount} /> · Andrés <Money n={preview.andresAmount} />{preview.auryanAmount ? <> (incluye Auryan <Money n={preview.auryanAmount} />)</> : null}
          <br />Efecto en el balance: <b><Money n={effect} signed /></b>{effect === 0 && (preview.skipped || preview.billingStatus === 'not_billed' ? ' (no cuenta por ahora)' : ' (sin deuda)')}
        </div>
      ) : <div className="callout">Falta: {missing.join(', ')}</div>}
      <button className="btn primary block" disabled={!preview} onClick={save}>{existing ? 'Guardar cambios' : 'Guardar'}</button>
      {existing && <button className="btn danger block" onClick={remove}>Eliminar</button>}
    </div>
  )
}
