# Finanzas Kari & Andrés

Local-first personal finance tracker for a couple (CLP, Spanish UI, mobile first).
React + TypeScript + Vite, data in IndexedDB (Dexie) inside the browser. No login, no server.

```bash
npm install
npm run dev      # development
npm test         # balance engine / parser tests
npm run build    # static build in dist/ (installable PWA)
```

## How the balance works
- `+` = Andrés owes Kari, `−` = Kari owes Andrés. NET BALANCE = sum of the ledger.
- Ledger = entries derived from transactions (computed, never stored) + manual entries (settlements, loans, adjustments).
- Kari paid → `+andresAmount`. Andrés paid → `−kariAmount`. (Covers 50/50, 3-way, 100% Andrés on the CMR additional card, personal.)
- 3-way: Kari ⅓, Andrés ⅔ (includes Auryan).
- "No facturado" and skipped rows don't count until they are billed.
- Installments are projections only; the balance effect comes from the statement line each month (no double counting).
- Settlements are partial: they move the balance by any amount, in either direction.

## Code map
- `src/logic/` — pure logic + tests: `split.ts` (splits, date rules), `ledger.ts`, `quickadd.ts`, `importParse.ts` (CMR PDF / Falabella XLS-CSV), `installments.ts`, `export.ts`
- `src/screens/` — one file per screen
- `src/seed.ts` — example rows (Ajustes → "Borrar todo" to start clean)
