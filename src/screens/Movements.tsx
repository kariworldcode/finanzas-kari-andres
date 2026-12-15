import { useState } from 'react'
import { useTxns } from '../hooks'
import { txnLedgerAmount } from '../logic/ledger'
import { addMonths, currentMonth, fmtDate, fmtMonth } from '../logic/money'
import { SPLIT_SHORT } from '../logic/split'
import { CAT_LABEL, Empty, METHOD_LABEL, Money, PERSON_LABEL, Sheet } from '../components/ui'
import { draftFromTxn, TxnForm } from '../components/TxnForm'
import { CATEGORIES, type Transaction } from '../types'

export function Movements({ params }: { params: URLSearchParams }) {
  const txns = useTxns()
  const [month, setMonth] = useState<string>(params.get('f') === 'nofact' ? 'all' : currentMonth())
  const [filter, setFilter] = useState<string>(params.get('f') ?? 'all')
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Transaction | null>(null)

  const list = txns
    .filter(t => month === 'all' || t.periodMonth === month)
    .filter(t => filter === 'all' || (filter === 'nofact' ? t.billingStatus === 'not_billed' : filter === 'skip' ? t.skipped : filter === 'andres' ? t.paidBy === 'andres' : true))
    .filter(t => cat === 'all' || t.category === cat)
    .filter(t => !q || t.description.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)

  return (
    <>
      <div className="row between">
        <button className="btn ghost" onClick={() => setMonth(addMonths(month === 'all' ? currentMonth() : month, -1))}>‹</button>
        <b>{month === 'all' ? 'Todos los meses' : fmtMonth(month, true)}</b>
        <button className="btn ghost" onClick={() => setMonth(addMonths(month === 'all' ? currentMonth() : month, 1))}>›</button>
        <button className="btn ghost small" onClick={() => setMonth(month === 'all' ? currentMonth() : 'all')}>{month === 'all' ? 'Mes' : 'Todos'}</button>
      </div>
      <div className="grid2">
        <select className="input" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">Todos</option><option value="nofact">No facturados</option><option value="skip">Omitidos</option><option value="andres">Pagó Andrés</option>
        </select>
        <select className="input" value={cat} onChange={e => setCat(e.target.value)}>
          <option value="all">Todas las categorías</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
        </select>
      </div>
      <input className="input" placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} style={{ marginTop: 8 }} />
      <div className="card">
        {list.length === 0 ? <Empty>No hay movimientos.</Empty> : (
          <ul className="list">
            {list.map(t => {
              const eff = txnLedgerAmount(t)
              return (
                <li key={t.id} className={`clickable${t.skipped ? ' dim' : ''}`} onClick={() => setEdit(t)}>
                  <div className="grow">
                    <div className="title">{t.description}</div>
                    <div className="meta">
                      <span>{fmtDate(t.date)}</span><span>{CAT_LABEL[t.category]}</span><span>{METHOD_LABEL[t.paymentMethod]}</span>
                      <span>pagó {PERSON_LABEL[t.paidBy]}</span><span className="chip">{SPLIT_SHORT[t.splitType]}</span>
                      {t.billingStatus === 'not_billed' && <span className="chip warn">no facturado</span>}
                      {t.skipped && <span className="chip">omitido</span>}
                      {t.cuotaInfo && <span className="chip">cuota {t.cuotaInfo}</span>}
                      {t.isFixed && <span className="chip accent">fijo</span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="num"><Money n={t.totalAmount} /></div>
                    <div className="tiny">{eff !== 0 ? <Money n={eff} signed colored /> : <span className="muted">—</span>}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {edit && <Sheet title="Editar movimiento" onClose={() => setEdit(null)}><TxnForm initial={draftFromTxn(edit)} existing={edit} onDone={() => setEdit(null)} /></Sheet>}
    </>
  )
}
