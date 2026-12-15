import { useEffect, useState } from 'react'
import { useHashRoute, useNet, useToast, netLabel } from './hooks'
import { seedIfEmpty } from './seed'
import { fmt } from './logic/money'
import { Dashboard } from './screens/Dashboard'
import { Movements } from './screens/Movements'
import { QuickAdd } from './screens/QuickAdd'
import { Ledger } from './screens/Ledger'
import { Settle } from './screens/Settle'
import { Installments } from './screens/Installments'
import { Debts } from './screens/Debts'
import { FixedCosts } from './screens/FixedCosts'
import { Memos } from './screens/Memos'
import { SettingsScreen } from './screens/Settings'
import { Import } from './screens/Import'

const MORE = [
  ['/importar', '📥', 'Importar estado de cuenta / cartola'],
  ['/liquidar', '💸', 'Liquidar mes'],
  ['/cuotas', '🗓️', 'Cuotas'],
  ['/medeben', '🤝', 'Le deben a Kari'],
  ['/fijos', '📌', 'Costos fijos'],
  ['/notas', '📝', 'Notas'],
  ['/ajustes', '⚙️', 'Ajustes, reglas y exportar'],
] as const

const TITLES: Record<string, string> = {
  '/': 'Finanzas', '/movimientos': 'Movimientos', '/agregar': 'Agregar', '/balance': 'Balance Andrés', '/mas': 'Más',
  '/importar': 'Importar', '/liquidar': 'Liquidar mes', '/cuotas': 'Cuotas', '/medeben': 'Le deben a Kari',
  '/fijos': 'Costos fijos', '/notas': 'Notas', '/ajustes': 'Ajustes',
}

export default function App() {
  const [ready, setReady] = useState(false)
  const [path, params] = useHashRoute()
  const net = useNet()
  const [toast, closeToast] = useToast()
  useEffect(() => { seedIfEmpty().then(() => setReady(true)) }, [])
  if (!ready) return null

  let screen
  switch (path) {
    case '/movimientos': screen = <Movements key={params.toString()} params={params} />; break
    case '/agregar': screen = <QuickAdd />; break
    case '/balance': screen = <Ledger />; break
    case '/importar': screen = <Import />; break
    case '/liquidar': screen = <Settle />; break
    case '/cuotas': screen = <Installments />; break
    case '/medeben': screen = <Debts />; break
    case '/fijos': screen = <FixedCosts />; break
    case '/notas': screen = <Memos />; break
    case '/ajustes': screen = <SettingsScreen />; break
    case '/mas': screen = <nav className="card menu">{MORE.map(([h, i, l]) => <a key={h} href={'#' + h}><span className="ico">{i}</span>{l}</a>)}</nav>; break
    default: screen = <Dashboard />
  }
  const tab = (p: string) => (path === p || (p === '/mas' && MORE.some(m => m[0] === path)) ? 'on' : '')

  return (
    <div className="app">
      <header className="topbar">
        <h1>{TITLES[path] ?? 'Finanzas'}</h1>
        {net !== undefined && path !== '/' && path !== '/balance' && (
          <a href="#/balance" className={`netpill ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}`} style={{ textDecoration: 'none' }}>{netLabel(net)}</a>
        )}
      </header>
      <main>{screen}</main>
      {toast && (
        <div className="toast" key={toast.id} onClick={closeToast} role="status">
          <div className="t1">{toast.msg}{toast.before !== undefined && toast.before !== toast.net && <> · antes {toast.before > 0 ? '+' : ''}{fmt(toast.before)}</>}</div>
          <div className="t2">Balance neto: {toast.net === 0 ? 'a mano' : toast.net > 0 ? `Andrés debe ${fmt(toast.net)}` : `Kari debe ${fmt(-toast.net)}`}</div>
        </div>
      )}
      <nav className="bottomnav">
        <a href="#/" className={tab('/')}><span className="ico">◉</span>Inicio</a>
        <a href="#/movimientos" className={tab('/movimientos')}><span className="ico">☰</span>Movimientos</a>
        <a href="#/agregar" className={`plus ${tab('/agregar')}`}><span className="ico">＋</span>Agregar</a>
        <a href="#/balance" className={tab('/balance')}><span className="ico">⇄</span>Balance</a>
        <a href="#/mas" className={tab('/mas')}><span className="ico">⋯</span>Más</a>
      </nav>
    </div>
  )
}
