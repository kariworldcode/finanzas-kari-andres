import { useState } from 'react'
import { go } from '../hooks'
import { parseQuick } from '../logic/quickadd'
import { TxnForm, emptyDraft, type Draft } from '../components/TxnForm'

const EXAMPLES = ['Costco 120000 shared cash', 'Copec 35k débito', 'sushi 54.000 3way crédito', 'Netflix 10990 cmr fijo', 'Mercado libre 45990 andres100 cmr', 'almuerzo 18000 efectivo andrés pagó ayer']

export function QuickAdd() {
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [k, setK] = useState(0)

  function parse(input = text) {
    const fixed = /\bfijo\b/i.test(input)
    const q = parseQuick(input.replace(/\bfijo\b/i, ''))
    setDraft({
      ...emptyDraft(), date: q.date, description: q.description, amount: q.amount ? String(q.amount) : '',
      method: q.method, paidBy: q.paidBy, category: q.category, split: q.split, splitTouched: q.split !== null,
      notBilled: q.notBilled, isFixed: fixed,
    })
    setK(k + 1)
  }

  return (
    <>
      <div className="card">
        <h2>Agregar rápido</h2>
        <form onSubmit={e => { e.preventDefault(); parse() }} className="row">
          <input className="input grow" style={{ marginTop: 0 }} autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Costco 120000 shared cash" enterKeyHint="go" />
          <button className="btn primary">→</button>
        </form>
        <div className="seg" style={{ marginTop: 10 }}>
          {EXAMPLES.map(x => <button key={x} type="button" onClick={() => { setText(x); parse(x) }}>{x}</button>)}
        </div>
        <details className="small muted" style={{ marginTop: 10 }}>
          <summary>Palabras que entiende</summary>
          <p>Medio: <b>cash/efectivo</b>, <b>crédito/cmr</b>, <b>débito</b>, <b>transfer</b>. División: <b>shared/compartido</b> (50/50), <b>3way/auryan</b>, <b>mío/personal</b>, <b>andres100</b>. Quién pagó: <b>andrés pagó</b>, <b>yo pagué</b>. Fecha: <b>ayer</b>, <b>12/11</b>. Otros: <b>no facturado</b>, <b>fijo</b>, <b>#Gas</b>. En efectivo siempre pregunta quién pagó. Si no dices la división, usa las reglas por fecha o 50/50.</p>
        </details>
      </div>
      {draft && (
        <div className="card">
          <h2>Confirmar</h2>
          <TxnForm key={k} initial={draft} onDone={() => { setDraft(null); setText(''); go('/') }} />
        </div>
      )}
    </>
  )
}
