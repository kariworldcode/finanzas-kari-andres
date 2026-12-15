import { useState } from 'react'
import { db, exportJSON, importJSON, wipeAll } from '../db'
import { changed, useRules, useSettings } from '../hooks'
import { CSV_SHEETS, exportCSV, exportExcel } from '../logic/export'
import { fmtDate, parseAmount } from '../logic/money'
import { SPLIT_LABELS } from '../logic/split'
import { loadSeed } from '../seed'
import { CAT_LABEL, download, Empty, Sheet } from '../components/ui'
import { CATEGORIES, type Category, type SplitRule, type SplitType } from '../types'

export function SettingsScreen() {
  const rules = useRules()
  const settings = useSettings()
  const [edit, setEdit] = useState<SplitRule | 'new' | null>(null)
  const [patterns, setPatterns] = useState<string | null>(null)
  const sorted = [...rules].sort((a, b) => a.category.localeCompare(b.category) || (a.from ?? '').localeCompare(b.from ?? ''))

  return (
    <>
      <div className="card">
        <div className="row between"><h2>Reglas de división por fecha</h2><button className="btn ghost" onClick={() => setEdit('new')}>＋ Regla</button></div>
        <div className="tiny muted" style={{ marginBottom: 8 }}>Se aplican solas al agregar o importar. Sin regla, la división es 50/50.</div>
        {sorted.length === 0 ? <Empty>Sin reglas.</Empty> : (
          <ul className="list">{sorted.map(r => (
            <li key={r.id} className="clickable" onClick={() => setEdit(r)}>
              <div className="grow"><div className="title">{CAT_LABEL[r.category]} → {SPLIT_LABELS[r.splitType]}{r.splitType === 'custom' ? ` (${r.customKariPct}% Kari)` : ''}</div>
                <div className="meta">{r.from ? `desde ${fmtDate(r.from)}` : 'desde siempre'} · {r.to ? `hasta ${fmtDate(r.to)}` : 'sin fin'}{r.note && <span>· {r.note}</span>}</div></div>
            </li>))}</ul>
        )}
      </div>

      <div className="card stack">
        <h2>General</h2>
        <label className="field">Sueldo de Kari (por defecto al liquidar)
          <input inputMode="numeric" defaultValue={settings.defaultSalary || ''} onBlur={e => db.settings.put({ ...settings, defaultSalary: parseAmount(e.target.value) ?? 0 })} />
        </label>
        <label className="field">Omitir al importar (una por línea: pagos de tarjeta, etc.)
          <textarea rows={4} value={patterns ?? settings.skipPatterns.join('\n')} onChange={e => setPatterns(e.target.value)}
            onBlur={() => patterns !== null && db.settings.put({ ...settings, skipPatterns: patterns.split('\n').map(s => s.trim()).filter(Boolean) })} />
        </label>
      </div>

      <div className="card stack">
        <h2>Exportar y respaldar</h2>
        <button className="btn block" onClick={exportExcel}>Exportar a Excel (todas las hojas)</button>
        <div className="seg">{CSV_SHEETS.map(s => <button key={s} onClick={async () => download(`${s}.csv`, '﻿' + await exportCSV(s), 'text/csv')}>CSV: {s}</button>)}</div>
        <div className="callout small">Los datos viven solo en este navegador. Descarga un respaldo de vez en cuando (y antes de borrar datos del navegador).</div>
        <div className="grid2">
          <button className="btn" onClick={async () => download(`respaldo-finanzas-${new Date().toISOString().slice(0, 10)}.json`, await exportJSON(), 'application/json')}>Descargar respaldo</button>
          <label className="btn" style={{ textAlign: 'center' }}>Restaurar respaldo
            <input type="file" accept=".json,application/json" hidden onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return
              if (!confirm('Esto reemplaza TODOS los datos actuales por el respaldo. ¿Seguir?')) return
              try { await importJSON(await f.text()); await changed('Respaldo restaurado') } catch (err) { alert(String(err)) }
            }} />
          </label>
        </div>
      </div>

      <div className="card stack">
        <h2>Datos de ejemplo</h2>
        <div className="small muted">La app trae filas de ejemplo para ver cómo funciona. Cuando quieras empezar en serio, bórralas.</div>
        <button className="btn danger block" onClick={async () => { if (confirm('¿Borrar TODOS los datos (incluye ejemplos)? Descarga un respaldo antes si tienes datos reales.')) { await wipeAll(); await db.settings.put({ ...settings, seeded: true, defaultSalary: 0 }); await changed('Todo borrado') } }}>Borrar todo y empezar de cero</button>
        <button className="btn block" onClick={async () => { if (confirm('¿Reemplazar todo por los datos de ejemplo?')) { await wipeAll(); await loadSeed(); await changed('Ejemplos cargados') } }}>Volver a cargar ejemplos</button>
      </div>
      {edit && <Sheet title={edit === 'new' ? 'Nueva regla' : 'Editar regla'} onClose={() => setEdit(null)}><RuleForm rule={edit === 'new' ? undefined : edit} onDone={() => setEdit(null)} /></Sheet>}
    </>
  )
}

function RuleForm({ rule, onDone }: { rule?: SplitRule; onDone: () => void }) {
  const [cat, setCat] = useState<Category>(rule?.category ?? 'Gas')
  const [split, setSplit] = useState<SplitType>(rule?.splitType ?? 'shared_50_50')
  const [from, setFrom] = useState(rule?.from ?? '')
  const [to, setTo] = useState(rule?.to ?? '')
  const [pct, setPct] = useState(String(rule?.customKariPct ?? 50))
  const [note, setNote] = useState(rule?.note ?? '')
  async function save() {
    const v: SplitRule = { category: cat, splitType: split, from: from || undefined, to: to || undefined, note: note.trim() || undefined, customKariPct: split === 'custom' ? Number(pct) : undefined }
    if (rule?.id) await db.rules.put({ ...v, id: rule.id }); else await db.rules.add(v)
    onDone()
  }
  return (
    <div className="stack">
      <label className="field">Categoría<select value={cat} onChange={e => setCat(e.target.value as Category)}>{CATEGORIES.map(x => <option key={x} value={x}>{CAT_LABEL[x]}</option>)}</select></label>
      <label className="field">División<select value={split} onChange={e => setSplit(e.target.value as SplitType)}>{(Object.entries(SPLIT_LABELS) as [SplitType, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      {split === 'custom' && <label className="field">% de Kari<input inputMode="numeric" value={pct} onChange={e => setPct(e.target.value)} /></label>}
      <div className="grid2">
        <label className="field">Desde (vacío = siempre)<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="field">Hasta (vacío = sin fin)<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      </div>
      <label className="field">Nota<input value={note} onChange={e => setNote(e.target.value)} placeholder="Ej: restaurantes 50/50 desde el 26 nov" /></label>
      <div className="tiny muted">Solo afecta movimientos nuevos o importados. Los ya guardados no cambian.</div>
      <button className="btn primary block" onClick={save}>Guardar</button>
      {rule?.id && <button className="btn danger block" onClick={async () => { await db.rules.delete(rule.id!); onDone() }}>Eliminar</button>}
    </div>
  )
}
