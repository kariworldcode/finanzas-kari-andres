import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { fmt, parseAmount } from '../logic/money'
import { computeSplit, SPLIT_SHORT, SPLIT_LABELS } from '../logic/split'
import { CAT_LABEL, Empty, Seg, Sheet } from '../components/ui'
import { CATEGORIES, type Category, type FixedCost, type SplitType } from '../types'

export const monthlyOf = (f: FixedCost) => (f.frequency === 'annual' ? Math.round(f.amount / 12) : f.amount)
export const kariMonthly = (f: FixedCost) => computeSplit(monthlyOf(f), f.splitType, f.customKariPct).kariAmount

export function FixedCosts() {
  const items = useLiveQuery(() => db.fixedCosts.toArray(), []) ?? []
  const [edit, setEdit] = useState<FixedCost | 'new' | null>(null)
  const total = items.reduce((s, f) => s + monthlyOf(f), 0)
  const kari = items.reduce((s, f) => s + kariMonthly(f), 0)
  return (
    <>
      <div className="card">
        <div className="grid2">
          <div className="tile"><div className="label">Total mensual</div><div className="value num">{fmt(total)}</div></div>
          <div className="tile"><div className="label">Parte de Kari / mes</div><div className="value num">{fmt(kari)}</div></div>
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>Los costos anuales se dividen por 12 solo para el presupuesto.</div>
      </div>
      <div className="card">
        <div className="row between"><h2>Costos fijos</h2><button className="btn ghost" onClick={() => setEdit('new')}>＋ Agregar</button></div>
        {items.length === 0 ? <Empty>Sin costos fijos.</Empty> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Concepto</th><th className="r">Monto</th><th>División</th><th className="r">Kari/mes</th></tr></thead>
            <tbody>{items.map(f => (
              <tr key={f.id} className="clickable" onClick={() => setEdit(f)}>
                <td>{f.concept}{f.notes && <div className="tiny muted">{f.notes}</div>}</td>
                <td className="r num">{fmt(f.amount)}{f.frequency === 'annual' && <div className="tiny muted">anual</div>}</td>
                <td>{SPLIT_SHORT[f.splitType]}</td>
                <td className="r num">{fmt(kariMonthly(f))}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
      {edit && <Sheet title={edit === 'new' ? 'Nuevo costo fijo' : 'Editar costo fijo'} onClose={() => setEdit(null)}><FixedForm item={edit === 'new' ? undefined : edit} onDone={() => setEdit(null)} /></Sheet>}
    </>
  )
}

function FixedForm({ item, onDone }: { item?: FixedCost; onDone: () => void }) {
  const [concept, setConcept] = useState(item?.concept ?? '')
  const [amount, setAmount] = useState(item ? String(item.amount) : '')
  const [freq, setFreq] = useState<'monthly' | 'annual'>(item?.frequency ?? 'monthly')
  const [split, setSplit] = useState<SplitType>(item?.splitType ?? 'shared_50_50')
  const [pct, setPct] = useState(String(item?.customKariPct ?? 50))
  const [cat, setCat] = useState<Category>(item?.category ?? 'Memberships')
  const [notes, setNotes] = useState(item?.notes ?? '')
  async function save() {
    const v: FixedCost = { concept: concept.trim(), amount: parseAmount(amount) ?? 0, frequency: freq, splitType: split, category: cat, notes: notes.trim() || undefined, customKariPct: split === 'custom' ? Number(pct) : undefined }
    if (item?.id) await db.fixedCosts.put({ ...v, id: item.id }); else await db.fixedCosts.add(v)
    onDone()
  }
  return (
    <div className="stack">
      <label className="field">Concepto<input value={concept} onChange={e => setConcept(e.target.value)} /></label>
      <label className="field">Monto<input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <Seg value={freq} onChange={setFreq} options={[['monthly', 'Mensual'], ['annual', 'Anual']]} />
      <Seg value={split} onChange={setSplit} options={Object.entries(SPLIT_LABELS) as [SplitType, string][]} />
      {split === 'custom' && <label className="field">% de Kari<input inputMode="numeric" value={pct} onChange={e => setPct(e.target.value)} /></label>}
      <label className="field">Categoría<select value={cat} onChange={e => setCat(e.target.value as Category)}>{CATEGORIES.map(x => <option key={x} value={x}>{CAT_LABEL[x]}</option>)}</select></label>
      <label className="field">Notas<input value={notes} onChange={e => setNotes(e.target.value)} /></label>
      <button className="btn primary block" disabled={!concept.trim() || !parseAmount(amount)} onClick={save}>Guardar</button>
      {item?.id && <button className="btn danger block" onClick={async () => { if (confirm('¿Eliminar?')) { await db.fixedCosts.delete(item.id!); onDone() } }}>Eliminar</button>}
    </div>
  )
}
