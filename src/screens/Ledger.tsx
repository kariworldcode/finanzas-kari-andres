import { useState } from 'react'
import { db } from '../db'
import { changed, currentNet, go, useEntries, useTxns } from '../hooks'
import { buildLedger } from '../logic/ledger'
import { fmt, fmtDate, parseAmount, todayISO } from '../logic/money'
import { Empty, LEDGER_LABEL, Money, Seg, Sheet } from '../components/ui'
import { draftFromTxn, TxnForm } from '../components/TxnForm'
import type { LedgerEntry, LedgerType, Transaction } from '../types'

const MANUAL_TYPES: [LedgerType, string][] = [
  ['Settlement - cash', 'Pago en efectivo entre ustedes'],
  ['Kari lent Andres', 'Kari le prestó a Andrés'],
  ['Settlement - monthly transfer', 'Liquidación sueldo'],
  ['Adjustment', 'Ajuste manual'],
]

export function Ledger() {
  const txns = useTxns()
  const entries = useEntries()
  const rows = buildLedger(txns, entries)
  const net = rows.length ? rows[rows.length - 1].runningBalance : 0
  const [adding, setAdding] = useState<LedgerEntry | 'new' | null>(null)
  const [editTx, setEditTx] = useState<Transaction | null>(null)

  return (
    <>
      <div className="card">
        <div className="small muted">BALANCE NETO</div>
        <div className={`hero num ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}`}>{fmt(Math.abs(net))}</div>
        <div className="hero-sub">{net === 0 ? 'Están a mano' : net > 0 ? 'Andrés le debe a Kari' : 'Kari le debe a Andrés'}</div>
        <div className="tiny muted" style={{ marginTop: 6 }}>+ = Andrés le debe a Kari · − = Kari le debe a Andrés</div>
        <div className="grid2" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => setAdding('new')}>＋ Movimiento</button>
          <button className="btn primary" onClick={() => go('/liquidar')}>Liquidar mes</button>
        </div>
      </div>
      <div className="card">
        <h2>Libro con Andrés</h2>
        {rows.length === 0 ? <Empty>Sin movimientos.</Empty> : (
          <ul className="list">
            {[...rows].reverse().map(r => (
              <li key={r.key} className="clickable" onClick={() => {
                if (r.entryId) setAdding(entries.find(e => e.id === r.entryId) ?? null)
                else setEditTx(txns.find(t => t.id === r.transactionId) ?? null)
              }}>
                <div className="grow">
                  <div className="title">{r.description}</div>
                  <div className="meta"><span>{fmtDate(r.date)}</span><span className={r.entryId ? 'chip accent' : 'chip'}>{LEDGER_LABEL[r.type]}</span></div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div><Money n={r.amount} signed colored /></div>
                  <div className="tiny muted num">saldo {r.runningBalance > 0 ? '+' : ''}{fmt(r.runningBalance)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {adding && <Sheet title={adding === 'new' ? 'Nuevo movimiento con Andrés' : 'Editar movimiento'} onClose={() => setAdding(null)}><EntryForm entry={adding === 'new' ? undefined : adding} onDone={() => setAdding(null)} /></Sheet>}
      {editTx && <Sheet title="Editar movimiento" onClose={() => setEditTx(null)}><TxnForm initial={draftFromTxn(editTx)} existing={editTx} onDone={() => setEditTx(null)} /></Sheet>}
    </>
  )
}

function EntryForm({ entry, onDone }: { entry?: LedgerEntry; onDone: () => void }) {
  const [type, setType] = useState<LedgerType>(entry?.type ?? 'Settlement - cash')
  const [dir, setDir] = useState<'andres' | 'kari'>(entry ? (entry.amount >= 0 ? 'andres' : 'kari') : 'kari')
  const [amount, setAmount] = useState(entry ? String(Math.abs(entry.amount)) : '')
  const [date, setDate] = useState(entry?.date ?? todayISO())
  const [desc, setDesc] = useState(entry?.description ?? '')
  const a = parseAmount(amount) ?? 0
  const forced = type === 'Kari lent Andres'
  const sign = forced ? 1 : dir === 'andres' ? 1 : -1

  async function save() {
    const before = await currentNet()
    const e: LedgerEntry = {
      date, type, amount: sign * a,
      description: desc.trim() || (MANUAL_TYPES.find(m => m[0] === type)?.[1] ?? type),
      createdAt: entry?.createdAt ?? Date.now(),
    }
    if (entry?.id) await db.ledger.put({ ...entry, ...e, id: entry.id }); else await db.ledger.add(e)
    await changed('Balance actualizado', before)
    onDone()
  }
  async function remove() {
    if (!entry?.id || !confirm('¿Eliminar?')) return
    const before = await currentNet()
    await db.ledger.delete(entry.id)
    if (entry.settlementId) await db.settlements.delete(entry.settlementId)
    await changed('Movimiento eliminado', before)
    onDone()
  }

  return (
    <div className="stack">
      <label className="field">Tipo
        <select value={type} onChange={e => setType(e.target.value as LedgerType)}>
          {MANUAL_TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
        </select>
      </label>
      {!forced && (
        <div>
          <div className="small muted">Efecto</div>
          <Seg value={dir} onChange={setDir} options={[['kari', 'Andrés le pagó a Kari / Kari debe más (−)'], ['andres', 'Kari le pagó a Andrés / Andrés debe más (+)']]} />
        </div>
      )}
      <div className="grid2">
        <label className="field">Monto<input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label className="field">Fecha<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      </div>
      <label className="field">Descripción<input value={desc} onChange={e => setDesc(e.target.value)} /></label>
      <div className="callout info">Efecto en el balance: <b><Money n={sign * a} signed /></b></div>
      <button className="btn primary block" disabled={a <= 0} onClick={save}>Guardar</button>
      {entry && <button className="btn danger block" onClick={remove}>Eliminar</button>}
    </div>
  )
}
