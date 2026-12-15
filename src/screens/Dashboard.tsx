import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { go, useEntries, useTxns } from '../hooks'
import { buildLedger, counts } from '../logic/ledger'
import { addMonths, currentMonth, fmt, fmtMonth } from '../logic/money'
import { computeSplit } from '../logic/split'
import { CAT_LABEL, Money } from '../components/ui'
import type { Category } from '../types'

export function Dashboard() {
  const txns = useTxns()
  const entries = useEntries()
  const fixed = useLiveQuery(() => db.fixedCosts.toArray(), []) ?? []
  const [month, setMonth] = useState(currentMonth())

  const ledger = buildLedger(txns, entries)
  const net = ledger.length ? ledger[ledger.length - 1].runningBalance : 0
  const inMonth = ledger.filter(r => r.date.startsWith(month))
  const andresOwes = inMonth.filter(r => r.amount > 0).reduce((s, r) => s + r.amount, 0)
  const kariOwes = -inMonth.filter(r => r.amount < 0).reduce((s, r) => s + r.amount, 0)

  const monthTx = txns.filter(t => t.periodMonth === month && counts(t))
  const byCat = new Map<Category, number>()
  for (const t of monthTx) if (t.kariAmount > 0) byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.kariAmount)
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const maxCat = Math.max(1, ...cats.map(c => c[1]))
  const kariTotal = cats.reduce((s, c) => s + c[1], 0)

  const fixedSpent = monthTx.filter(t => t.isFixed).reduce((s, t) => s + t.kariAmount, 0)
  const variable = kariTotal - fixedSpent
  const fixedBudget = fixed.reduce((s, f) => s + computeSplit(f.frequency === 'annual' ? Math.round(f.amount / 12) : f.amount, f.splitType, f.customKariPct).kariAmount, 0)
  const pending = txns.filter(t => t.billingStatus === 'not_billed' && !t.skipped)

  return (
    <>
      <div className="card clickable" onClick={() => go('/balance')}>
        <div className="small muted">BALANCE NETO con Andrés</div>
        <div className={`hero num ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}`}>{fmt(Math.abs(net))}</div>
        <div className="hero-sub">{net === 0 ? 'Están a mano' : net > 0 ? 'Andrés le debe a Kari' : 'Kari le debe a Andrés'}</div>
        <div className="tiny muted" style={{ marginTop: 6 }}>{net > 0 ? 'Se suma' : net < 0 ? 'Se descuenta' : 'Nada que ajustar'} en la próxima transferencia del sueldo</div>
      </div>

      <div className="row between" style={{ marginTop: 4 }}>
        <button className="btn ghost" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mes anterior">‹</button>
        <b>{fmtMonth(month, true)}</b>
        <button className="btn ghost" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente">›</button>
      </div>

      <div className="card">
        <h2>Movimientos del mes en el balance</h2>
        <div className="grid2">
          <div className="tile"><div className="label">Andrés le debe a Kari</div><div className="value pos num">{fmt(andresOwes)}</div></div>
          <div className="tile"><div className="label">Kari le debe a Andrés</div><div className="value neg num">{fmt(kariOwes)}</div></div>
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>Neto del mes: <Money n={andresOwes - kariOwes} signed colored /></div>
      </div>

      {pending.length > 0 && (
        <div className="callout clickable" onClick={() => go('/movimientos?f=nofact')}>
          {pending.length} no facturado{pending.length > 1 ? 's' : ''} por {fmt(pending.reduce((s, t) => s + t.totalAmount, 0))}: no cuentan hasta la próxima revisión ›
        </div>
      )}

      <div className="card">
        <h2>Gasto de Kari por categoría <span className="muted">· {fmt(kariTotal)}</span></h2>
        {cats.length === 0 ? <div className="muted small">Sin gastos este mes.</div> : (
          <div className="bars">
            {cats.map(([c, v]) => (
              <div key={c} style={{ display: 'contents' }} title={`${CAT_LABEL[c]}: ${fmt(v)} (${Math.round(v / kariTotal * 100)}%)`}>
                <span>{CAT_LABEL[c]}</span>
                <div className="bar-track"><div className="bar" style={{ width: `${(v / maxCat) * 100}%` }} /></div>
                <span className="num small">{fmt(v)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Fijos vs variables <span className="muted">· parte de Kari</span></h2>
        {kariTotal > 0 && (
          <div className="segbar" role="img" aria-label={`Fijos ${fmt(fixedSpent)}, variables ${fmt(variable)}`}>
            {fixedSpent > 0 && <div style={{ flex: fixedSpent, background: 'var(--series-1)' }} title={`Fijos ${fmt(fixedSpent)}`} />}
            {variable > 0 && <div style={{ flex: variable, background: 'var(--series-2)' }} title={`Variables ${fmt(variable)}`} />}
          </div>
        )}
        <div className="grid2">
          <div className="tile"><div className="label"><span className="key" style={{ background: 'var(--series-1)' }} />Fijos cargados</div><div className="value num">{fmt(fixedSpent)}</div></div>
          <div className="tile"><div className="label"><span className="key" style={{ background: 'var(--series-2)' }} />Variables</div><div className="value num">{fmt(variable)}</div></div>
        </div>
        <div className="small muted clickable" style={{ marginTop: 8 }} onClick={() => go('/fijos')}>Presupuesto fijo mensual de Kari (anuales prorrateados): <b className="num">{fmt(fixedBudget)}</b> ›</div>
      </div>
    </>
  )
}
