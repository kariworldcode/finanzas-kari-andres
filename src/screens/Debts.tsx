import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { fmt, fmtDate, parseAmount, todayISO } from '../logic/money'
import { Empty, Sheet } from '../components/ui'
import type { Debt, DebtPayment } from '../types'

export function Debts() {
  const debts = useLiveQuery(() => db.debts.toArray(), []) ?? []
  const pays = useLiveQuery(() => db.debtPayments.toArray(), []) ?? []
  const [edit, setEdit] = useState<Debt | 'new' | null>(null)
  const [show, setShow] = useState(false)
  const rows = debts.map(d => {
    const p = pays.filter(x => x.debtId === d.id).sort((a, b) => a.date.localeCompare(b.date))
    const paid = p.reduce((s, x) => s + x.amount, 0)
    const pending = d.amountOriginal - paid
    return { d, p, paid, pending, settled: pending <= 0 }
  })
  const open = rows.filter(r => !r.settled)
  const totalPending = open.reduce((s, r) => s + r.pending, 0)

  return (
    <>
      <div className="card">
        <div className="small muted">Le deben a Kari (sin contar a Andrés)</div>
        <div className="hero num">{fmt(totalPending)}</div>
        <button className="btn block" style={{ marginTop: 8 }} onClick={() => setEdit('new')}>＋ Nueva deuda</button>
      </div>
      <div className="card">
        <h2>Pendientes</h2>
        {open.length === 0 ? <Empty>Nadie le debe a Kari.</Empty> : <DebtList rows={open} onPick={setEdit} />}
      </div>
      {rows.some(r => r.settled) && (
        <div className="card">
          <div className="row between"><h2>Saldadas</h2><button className="btn ghost" onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Ver'}</button></div>
          {show && <DebtList rows={rows.filter(r => r.settled)} onPick={setEdit} />}
        </div>
      )}
      {edit && <Sheet title={edit === 'new' ? 'Nueva deuda' : `${edit.person}: ${edit.concept}`} onClose={() => setEdit(null)}><DebtForm debt={edit === 'new' ? undefined : edit} payments={edit === 'new' ? [] : pays.filter(p => p.debtId === edit.id)} onDone={() => setEdit(null)} /></Sheet>}
    </>
  )
}

type Row = { d: Debt; p: DebtPayment[]; paid: number; pending: number; settled: boolean }
function DebtList({ rows, onPick }: { rows: Row[]; onPick: (d: Debt) => void }) {
  return <ul className="list">{rows.map(r => (
    <li key={r.d.id} className="clickable" onClick={() => onPick(r.d)}>
      <div className="grow"><div className="title">{r.d.person} · {r.d.concept}</div>
        <div className="meta"><span>{fmtDate(r.d.date)}</span><span>original {fmt(r.d.amountOriginal)}</span>{r.p.length > 0 && <span>{r.p.length} pago(s) · {fmt(r.paid)}</span>}<span className={r.settled ? 'chip accent' : 'chip warn'}>{r.settled ? 'saldada' : 'pendiente'}</span></div></div>
      <div className="num">{fmt(Math.max(0, r.pending))}</div>
    </li>))}</ul>
}

function DebtForm({ debt, payments, onDone }: { debt?: Debt; payments: DebtPayment[]; onDone: () => void }) {
  const [person, setPerson] = useState(debt?.person ?? '')
  const [concept, setConcept] = useState(debt?.concept ?? '')
  const [amount, setAmount] = useState(debt ? String(debt.amountOriginal) : '')
  const [date, setDate] = useState(debt?.date ?? todayISO())
  const [pay, setPay] = useState('')
  const [payDate, setPayDate] = useState(todayISO())
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  const pending = (debt?.amountOriginal ?? 0) - paid

  async function save() {
    const v = { person: person.trim(), concept: concept.trim(), amountOriginal: parseAmount(amount) ?? 0, date }
    if (debt?.id) await db.debts.put({ ...debt, ...v }); else await db.debts.add(v)
    onDone()
  }
  async function addPay(full = false) {
    const a = full ? pending : (parseAmount(pay) ?? 0)
    if (!debt?.id || a <= 0) return
    await db.debtPayments.add({ debtId: debt.id, date: payDate, amount: a })
    setPay('')
  }
  return (
    <div className="stack">
      {debt && (
        <div className="card" style={{ margin: 0 }}>
          <div className="row between"><span>Pendiente</span><b className="num">{fmt(Math.max(0, pending))}</b></div>
          {payments.length > 0 && <ul className="list small">{payments.map(p => <li key={p.id}><span className="grow">{fmtDate(p.date)}</span><span className="num">{fmt(p.amount)}</span><button className="btn ghost" onClick={() => db.debtPayments.delete(p.id!)}>✕</button></li>)}</ul>}
          {pending > 0 && <>
            <div className="grid2" style={{ marginTop: 8 }}>
              <label className="field">Abono<input inputMode="numeric" value={pay} onChange={e => setPay(e.target.value)} /></label>
              <label className="field">Fecha<input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} /></label>
            </div>
            <div className="grid2" style={{ marginTop: 8 }}><button className="btn" onClick={() => addPay()}>Registrar abono</button><button className="btn" onClick={() => addPay(true)}>Pagó todo</button></div>
          </>}
        </div>
      )}
      <div className="grid2">
        <label className="field">Persona<input value={person} onChange={e => setPerson(e.target.value)} /></label>
        <label className="field">Monto original<input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      </div>
      <label className="field">Concepto<input value={concept} onChange={e => setConcept(e.target.value)} /></label>
      <label className="field">Fecha<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <button className="btn primary block" disabled={!person.trim() || !parseAmount(amount)} onClick={save}>Guardar</button>
      {debt?.id && <button className="btn danger block" onClick={async () => { if (confirm('¿Eliminar deuda y sus abonos?')) { await db.debtPayments.where('debtId').equals(debt.id!).delete(); await db.debts.delete(debt.id!); onDone() } }}>Eliminar</button>}
    </div>
  )
}
