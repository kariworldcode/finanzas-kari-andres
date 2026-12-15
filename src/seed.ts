import { db, DEFAULT_SETTINGS } from './db'
import { makeTransaction, type TxnInput } from './logic/txn'
import type { LedgerEntry } from './types'

export async function seedIfEmpty(): Promise<void> {
  const s = await db.settings.get('main')
  if (s?.seeded) return
  await loadSeed()
}

export async function loadSeed(): Promise<void> {
  await db.transaction('rw', [db.transactions, db.ledger, db.rules, db.installments, db.debts, db.debtPayments, db.fixedCosts, db.settlements, db.memos, db.settings], async () => {
    await db.rules.bulkAdd([
      { category: 'Gas', to: '2026-11-09', splitType: 'personal', note: 'Bencina era solo de Kari' },
      { category: 'Gas', from: '2026-11-10', splitType: 'shared_50_50', note: 'Bencina compartida desde el 10 nov' },
      { category: 'Food/Restaurants', to: '2026-11-25', splitType: 'shared_3way', note: 'Restaurantes con Auryan' },
      { category: 'Food/Restaurants', from: '2026-11-26', splitType: 'shared_50_50', note: 'Restaurantes 50/50 desde el 26 nov' },
    ])

    const T = (i: TxnInput) => makeTransaction({ ...i, notes: i.notes ?? 'Ejemplo' })
    const txns = [
      T({ date: '2026-11-05', description: 'Copec', totalAmount: 30000, paymentMethod: 'debit', paidBy: 'kari', category: 'Gas', splitType: 'personal' }),
      T({ date: '2026-11-14', description: 'Copec', totalAmount: 40000, paymentMethod: 'debit', paidBy: 'kari', category: 'Gas', splitType: 'shared_50_50' }),
      T({ date: '2026-11-20', description: 'Sushi Nikkei', totalAmount: 54000, paymentMethod: 'credit', paidBy: 'kari', category: 'Food/Restaurants', splitType: 'shared_3way' }),
      T({ date: '2026-11-28', description: 'Costco', totalAmount: 120000, paymentMethod: 'cash', paidBy: 'andres', category: 'Groceries', splitType: 'shared_50_50' }),
      T({ date: '2026-12-01', description: 'PAGO TARJETA CMR', totalAmount: 350000, paymentMethod: 'debit', paidBy: 'kari', category: 'Fees', splitType: 'personal', skipped: true, notes: 'Pago de la tarjeta desde débito: no es gasto' }),
      T({ date: '2026-12-02', description: 'Jumbo', totalAmount: 86400, paymentMethod: 'credit', paidBy: 'kari', category: 'Groceries', splitType: 'shared_50_50' }),
      T({ date: '2026-12-05', description: 'Netflix', totalAmount: 10990, paymentMethod: 'credit', paidBy: 'kari', category: 'Memberships', splitType: 'shared_50_50', isFixed: true }),
      T({ date: '2026-12-07', description: 'Mercado Libre (adicional Andrés)', totalAmount: 45990, paymentMethod: 'credit', paidBy: 'kari', cardholder: 'andres', category: 'Personal', splitType: 'andres_100' }),
      T({ date: '2026-12-09', description: 'Farmacia Cruz Verde', totalAmount: 18500, paymentMethod: 'debit', paidBy: 'kari', category: 'Health', splitType: 'personal' }),
      T({ date: '2026-12-10', description: 'Restaurante Liguria', totalAmount: 62000, paymentMethod: 'credit', paidBy: 'andres', category: 'Food/Restaurants', splitType: 'shared_50_50', notes: 'Pagó Andrés con su tarjeta' }),
      T({ date: '2026-12-12', description: 'Uber', totalAmount: 8900, paymentMethod: 'debit', paidBy: 'kari', category: 'Transport', splitType: 'personal' }),
      T({ date: '2026-12-13', description: 'Sodimac', totalAmount: 79990, paymentMethod: 'credit', paidBy: 'kari', category: 'Shared items', splitType: 'shared_50_50', notBilled: true, notes: 'No facturado: entra en la próxima revisión' }),
    ]
    txns.forEach((t, i) => (t.createdAt = Date.now() - 100000 + i))
    await db.transactions.bulkAdd(txns)

    const now = Date.now()
    const entries: LedgerEntry[] = [
      { date: '2026-11-01', description: 'Saldo inicial (doc anterior)', type: 'Adjustment', amount: -150000, createdAt: now - 5 },
      { date: '2026-12-06', description: 'Kari le prestó a Andrés', type: 'Kari lent Andres', amount: 30000, createdAt: now - 3 },
      { date: '2026-12-08', description: 'Andrés pagó en efectivo', type: 'Settlement - cash', amount: -20000, createdAt: now - 2 },
    ]
    const settlementId = await db.settlements.add({
      date: '2026-11-30', salary: 1800000, netBefore: -154000, settledAmount: 100000, transferToKari: 1700000, netAfter: -54000,
      notes: 'Ejemplo: liquidación parcial de noviembre', createdAt: now - 4,
    })
    entries.push({ date: '2026-11-30', description: 'Sueldo nov: Andrés descontó $100.000', type: 'Settlement - monthly transfer', amount: 100000, settlementId, createdAt: now - 4 })
    await db.ledger.bulkAdd(entries)

    await db.installments.bulkAdd([
      { item: 'Notebook Lenovo', total: 899994, monthlyCuota: 149999, totalCuotas: 6, firstMonth: '2026-10', paidBy: 'kari', splitType: 'personal', category: 'Personal' },
      { item: 'Refrigerador', total: 720000, monthlyCuota: 60000, totalCuotas: 12, firstMonth: '2026-09', paidBy: 'kari', splitType: 'shared_50_50', category: 'Shared items', notes: 'En CMR' },
    ])

    const d1 = await db.debts.add({ person: 'Camila', concept: 'Entradas concierto', amountOriginal: 90000, date: '2026-11-02' })
    await db.debtPayments.add({ debtId: d1!, date: '2026-11-20', amount: 30000 })
    const d2 = await db.debts.add({ person: 'Papá', concept: 'Préstamo pasajes', amountOriginal: 200000, date: '2026-10-15' })
    await db.debtPayments.add({ debtId: d2!, date: '2026-11-15', amount: 200000 })

    await db.fixedCosts.bulkAdd([
      { concept: 'Netflix', amount: 10990, frequency: 'monthly', splitType: 'shared_50_50', category: 'Memberships' },
      { concept: 'Spotify Duo', amount: 6990, frequency: 'monthly', splitType: 'shared_50_50', category: 'Memberships' },
      { concept: 'Seguro auto', amount: 38000, frequency: 'monthly', splitType: 'personal', category: 'Insurance' },
      { concept: 'Membresía Costco', amount: 30000, frequency: 'annual', splitType: 'shared_50_50', category: 'Memberships', notes: 'Anual: prorrateado solo para el presupuesto' },
      { concept: 'Gastos comunes', amount: 85000, frequency: 'monthly', splitType: 'shared_50_50', category: 'Shared items' },
    ])

    await db.memos.bulkAdd([
      { date: '2026-11-10', note: 'Desde hoy la bencina se comparte 50/50.' },
      { date: '2026-11-25', note: 'Desde el 26 los restaurantes pasan de 3 personas a 50/50.' },
    ])

    await db.settings.put({ ...DEFAULT_SETTINGS, defaultSalary: 1800000, seeded: true })
  })
}
