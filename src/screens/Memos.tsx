import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { fmtDate, todayISO } from '../logic/money'
import { Empty } from '../components/ui'

export function Memos() {
  const memos = useLiveQuery(() => db.memos.orderBy('date').reverse().toArray(), []) ?? []
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  return (
    <>
      <div className="card stack">
        <h2>Nueva nota</h2>
        <textarea className="input" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Ej: desde hoy la bencina es 50/50" />
        <div className="row"><input className="input grow" type="date" value={date} onChange={e => setDate(e.target.value)} style={{ marginTop: 0 }} /><button className="btn primary" disabled={!note.trim()} onClick={async () => { await db.memos.add({ date, note: note.trim() }); setNote('') }}>Guardar</button></div>
        <div className="tiny muted">¿Es una regla de división? Agrégala también en Ajustes → Reglas por fecha, para que se aplique sola.</div>
      </div>
      <div className="card">
        {memos.length === 0 ? <Empty>Sin notas.</Empty> : (
          <ul className="list">{memos.map(m => <li key={m.id}><div className="grow"><div className="tiny muted">{fmtDate(m.date)}</div><div style={{ whiteSpace: 'pre-wrap' }}>{m.note}</div></div><button className="btn ghost" onClick={() => confirm('¿Eliminar nota?') && db.memos.delete(m.id!)}>✕</button></li>)}</ul>
        )}
      </div>
    </>
  )
}
