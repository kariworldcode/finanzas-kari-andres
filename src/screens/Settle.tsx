import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db'
import { changed, currentNet, useNet, useSettings, useTxns } from '../hooks'
import { fmt, fmtDate, fmtMonth, monthOf, parseAmount, todayISO } from '../logic/money'
import { Money, Seg } from '../components/ui'

export function Settle() {
  const net = useNet() ?? 0
  const settings = useSettings()
  const txns = useTxns()
  const history = useLiveQuery(() => db.settlements.orderBy('date').reverse().toArray(), []) ?? []
  const [salary, setSalary] = useState('')
  const [amount, setAmount] = useState('')
  const [dir, setDir] = useState<'deduct' | 'add'>('deduct')
  const [date, setDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [done, setDone] = useState<{ transfer: number; after: number } | null>(null)

  useEffect(() => { if (!salary && settings.defaultSalary) setSalary(String(settings.defaultSalary)) }, [settings.defaultSalary, salary])
  useEffect(() => { setDir(net > 0 ? 'add' : 'deduct'); setAmount(String(Math.abs(net))) }, [net])

  const sal = parseAmount(salary) ?? 0
  const x = parseAmount(amount) ?? 0
  // deduct: Andres keeps X from Kari's salary (Kari pays her debt) → ledger +X
  // add:    Andres gives X extra (Andres pays his debt)            → ledger −X
  const entry = dir === 'deduct' ? x : -x
  const transfer = dir === 'deduct' ? sal - x : sal + x
  const after = net + entry
  const pending = txns.filter(t => t.billingStatus === 'not_billed' && !t.skipped)

  async function confirmSettle() {
    const before = await currentNet()
    const id = await db.settlements.add({ date, salary: sal, netBefore: before, settledAmount: x, transferToKari: transfer, netAfter: before + entry, notes: notes.trim() || undefined, createdAt: Date.now() })
    await db.ledger.add({
      date, type: 'Settlement - monthly transfer', amount: entry, settlementId: id, createdAt: Date.now(),
      description: `Sueldo ${fmtMonth(monthOf(date))}: Andrés ${dir === 'deduct' ? 'descontó' : 'agregó'} ${fmt(x)}`,
    })
    if (sal && sal !== settings.defaultSalary) await db.settings.put({ ...settings, defaultSalary: sal })
    setDone({ transfer, after: before + entry })
    await changed('Mes liquidado', before)
  }

  if (done) return (
    <div className="card stack">
      <h2>Listo ✓</h2>
      <div>Andrés le transfiere a Kari: <b className="num">{fmt(done.transfer)}</b></div>
      <div>Queda pendiente: <b><Money n={done.after} colored /></b> · {done.after === 0 ? 'a mano' : done.after > 0 ? 'Andrés le debe a Kari' : 'Kari le debe a Andrés'}</div>
      {pending.length > 0 && <div className="callout">Además hay {pending.length} no facturado(s) por {fmt(pending.reduce((s, t) => s + t.totalAmount, 0))} que entrarán en la próxima revisión.</div>}
      <button className="btn block" onClick={() => setDone(null)}>Volver</button>
    </div>
  )

  return (
    <>
      <div className="card stack">
        <h2>Liquidar mes</h2>
        <div>Balance neto hoy: <b><Money n={net} colored /></b> <span className="muted small">({net === 0 ? 'a mano' : net > 0 ? 'Andrés le debe a Kari' : 'Kari le debe a Andrés'})</span></div>
        <label className="field">Sueldo de Kari depositado a Andrés<input inputMode="numeric" value={salary} onChange={e => setSalary(e.target.value)} /></label>
        <div>
          <div className="small muted">¿Qué hace Andrés?</div>
          <Seg value={dir} onChange={setDir} options={[['deduct', 'Descuenta lo que Kari debe'], ['add', 'Agrega lo que él debe']]} />
        </div>
        <label className="field">Monto que se liquida (puede ser parcial)<input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <div className="seg">
          <button type="button" onClick={() => setAmount(String(Math.abs(net)))}>Todo ({fmt(Math.abs(net))})</button>
          <button type="button" onClick={() => setAmount(String(Math.round(Math.abs(net) / 2)))}>La mitad</button>
          <button type="button" onClick={() => setAmount('0')}>Nada</button>
        </div>
        <div className="grid2">
          <label className="field">Fecha<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          <label className="field">Nota<input value={notes} onChange={e => setNotes(e.target.value)} /></label>
        </div>
        <div className="callout info">
          Transferencia a Kari: <b className="num">{fmt(transfer)}</b><br />
          Balance después: <b><Money n={after} colored /></b> {after !== 0 && <span>({after > 0 ? 'Andrés le debe a Kari' : 'Kari le debe a Andrés'})</span>}
        </div>
        {pending.length > 0 && <div className="callout">{pending.length} no facturado(s) por {fmt(pending.reduce((s, t) => s + t.totalAmount, 0))} quedan fuera de esta liquidación.</div>}
        <button className="btn primary block" disabled={!sal && !x} onClick={confirmSettle}>Registrar liquidación</button>
      </div>
      <div className="card">
        <h2>Historial</h2>
        {history.length === 0 ? <div className="muted small">Sin liquidaciones.</div> : (
          <ul className="list">{history.map(h => (
            <li key={h.id}><div className="grow"><div className="title">{fmtDate(h.date)} · sueldo {fmt(h.salary)}</div><div className="meta">antes <Money n={h.netBefore} signed /> → después <Money n={h.netAfter} signed />{h.notes && <span>· {h.notes}</span>}</div></div>
              <div className="num">{fmt(h.transferToKari)}</div></li>
          ))}</ul>
        )}
      </div>
    </>
  )
}
