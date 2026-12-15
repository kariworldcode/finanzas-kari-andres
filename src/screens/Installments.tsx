import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { cuotaNumber, kariShareOfCuota, lastMonth, projection, remainingCuotas } from '../logic/installments'
import { currentMonth, fmt, fmtMonth, parseAmount } from '../logic/money'
import { SPLIT_LABELS } from '../logic/split'
import { CAT_LABEL, Empty, Money, PERSON_LABEL, Seg, Sheet } from '../components/ui'
import { CATEGORIES, type Category, type Installment, type Person, type SplitType } from '../types'

export function Installments() {
  const insts = useLiveQuery(() => db.installments.toArray(), []) ?? []
  const txns = useLiveQuery(() => db.transactions.where('installmentId').above(0).toArray(), []) ?? []
  const [edit, setEdit] = useState<Installment | 'new' | null>(null)
  const month = currentMonth()
  const active = insts.filter(i => remainingCuotas(i, month) > 0)
  const done = insts.filter(i => remainingCuotas(i, month) === 0)
  const proj = projection(insts, month, 12)
  const maxP = Math.max(1, ...proj.map(p => p.total))

  return (
    <>
      <div className="callout info small">Las cuotas se cobran en el estado de cuenta: el balance con Andrés sale de la línea importada de cada mes. Esta vista solo proyecta, así no se cuenta dos veces.</div>
      <div className="card">
        <div className="row between"><h2>Cuotas activas</h2><button className="btn ghost" onClick={() => setEdit('new')}>＋ Agregar</button></div>
        {active.length === 0 ? <Empty>Sin cuotas activas.</Empty> : (
          <ul className="list">{active.map(i => {
            const rem = remainingCuotas(i, month), n = cuotaNumber(i, month)
            const linked = txns.filter(t => t.installmentId === i.id).length
            return (
              <li key={i.id} className="clickable" onClick={() => setEdit(i)}>
                <div className="grow">
                  <div className="title">{i.item}</div>
                  <div className="meta"><span>{n >= 1 ? `cuota ${n}/${i.totalCuotas}` : `empieza ${fmtMonth(i.firstMonth)}`}</span><span>quedan {rem}</span><span>termina {fmtMonth(lastMonth(i))}</span><span className="chip">{SPLIT_LABELS[i.splitType]}</span>{linked > 0 && <span className="chip accent">{linked} en estados</span>}</div>
                  <div className="segbar" style={{ margin: '6px 0 0' }}><div style={{ flex: i.totalCuotas - rem, background: 'var(--series-1)' }} /><div style={{ flex: rem, background: 'var(--surface-2)' }} /></div>
                </div>
                <div style={{ textAlign: 'right' }}><div className="num">{fmt(i.monthlyCuota)}<span className="muted tiny">/mes</span></div><div className="tiny muted">Kari {fmt(kariShareOfCuota(i))}</div><div className="tiny muted">falta {fmt(rem * i.monthlyCuota)}</div></div>
              </li>
            )
          })}</ul>
        )}
      </div>
      <div className="card">
        <h2>Proyección 12 meses</h2>
        <div className="bars">
          {proj.map(p => (
            <div key={p.month} style={{ display: 'contents' }} title={p.items.map(x => `${x.item} ${x.n}/${x.of}: ${fmt(x.amount)}`).join('\n') || 'Sin cuotas'}>
              <span className="small">{fmtMonth(p.month)}</span>
              <div className="bar-track">{p.total > 0 && <div className="bar" style={{ width: `${p.total / maxP * 100}%` }} />}</div>
              <span className="num small">{fmt(p.total)}</span>
            </div>
          ))}
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="t"><thead><tr><th>Mes</th><th className="r">Total</th><th className="r">Kari</th><th className="r">Andrés</th></tr></thead>
            <tbody>{proj.map(p => <tr key={p.month}><td>{fmtMonth(p.month)}</td><td className="r num">{fmt(p.total)}</td><td className="r num">{fmt(p.kari)}</td><td className="r num">{fmt(p.andres)}</td></tr>)}</tbody></table>
        </div>
      </div>
      {done.length > 0 && <div className="card"><h2>Terminadas</h2><ul className="list">{done.map(i => <li key={i.id} className="clickable dim" onClick={() => setEdit(i)}><div className="grow">{i.item}</div><Money n={i.total} /></li>)}</ul></div>}
      {edit && <Sheet title={edit === 'new' ? 'Nueva compra en cuotas' : 'Editar cuotas'} onClose={() => setEdit(null)}><InstForm inst={edit === 'new' ? undefined : edit} onDone={() => setEdit(null)} /></Sheet>}
    </>
  )
}

function InstForm({ inst, onDone }: { inst?: Installment; onDone: () => void }) {
  const [item, setItem] = useState(inst?.item ?? '')
  const [total, setTotal] = useState(inst ? String(inst.total) : '')
  const [n, setN] = useState(inst ? String(inst.totalCuotas) : '6')
  const [cuota, setCuota] = useState(inst ? String(inst.monthlyCuota) : '')
  const [first, setFirst] = useState(inst?.firstMonth ?? currentMonth())
  const [paidBy, setPaidBy] = useState<Person>(inst?.paidBy ?? 'kari')
  const [split, setSplit] = useState<SplitType>(inst?.splitType ?? 'shared_50_50')
  const [cat, setCat] = useState<Category>(inst?.category ?? 'Shared items')
  const t = parseAmount(total) ?? 0, nn = parseInt(n) || 0
  const c = parseAmount(cuota) || (nn ? Math.round(t / nn) : 0)
  async function save() {
    const v: Installment = { item: item.trim(), total: t || c * nn, monthlyCuota: c, totalCuotas: nn, firstMonth: first, paidBy, splitType: split, category: cat }
    if (inst?.id) await db.installments.put({ ...v, id: inst.id }); else await db.installments.add(v)
    onDone()
  }
  return (
    <div className="stack">
      <label className="field">Compra<input value={item} onChange={e => setItem(e.target.value)} /></label>
      <div className="grid2">
        <label className="field">Total<input inputMode="numeric" value={total} onChange={e => setTotal(e.target.value)} /></label>
        <label className="field">N° de cuotas<input inputMode="numeric" value={n} onChange={e => setN(e.target.value)} /></label>
        <label className="field">Cuota mensual<input inputMode="numeric" value={cuota} placeholder={c ? String(c) : ''} onChange={e => setCuota(e.target.value)} /></label>
        <label className="field">Mes de la cuota 1<input type="month" value={first} onChange={e => setFirst(e.target.value)} /></label>
      </div>
      <div><div className="small muted">Paga</div><Seg value={paidBy} onChange={setPaidBy} options={[['kari', PERSON_LABEL.kari], ['andres', PERSON_LABEL.andres]]} /></div>
      <div><div className="small muted">División</div><Seg value={split} onChange={setSplit} options={(Object.entries(SPLIT_LABELS) as [SplitType, string][]).filter(([k]) => k !== 'custom')} /></div>
      <label className="field">Categoría<select value={cat} onChange={e => setCat(e.target.value as Category)}>{CATEGORIES.map(x => <option key={x} value={x}>{CAT_LABEL[x]}</option>)}</select></label>
      <button className="btn primary block" disabled={!item.trim() || !c || !nn} onClick={save}>Guardar</button>
      {inst?.id && <button className="btn danger block" onClick={async () => { if (confirm('¿Eliminar?')) { await db.installments.delete(inst.id!); onDone() } }}>Eliminar</button>}
    </div>
  )
}
