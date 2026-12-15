import type { Category, SplitRule, SplitType, Person } from '../types'

export interface SplitAmounts { kariAmount: number; andresAmount: number; auryanAmount?: number }

export function computeSplit(total: number, split: SplitType, customKariPct = 50): SplitAmounts {
  switch (split) {
    case 'personal': return { kariAmount: total, andresAmount: 0 }
    case 'andres_100': return { kariAmount: 0, andresAmount: total }
    case 'shared_50_50': {
      const k = Math.round(total / 2)
      return { kariAmount: k, andresAmount: total - k }
    }
    case 'shared_3way': {
      const k = Math.round(total / 3)
      // Andres's share (2/3) includes Auryan's (his daughter)
      return { kariAmount: k, andresAmount: total - k, auryanAmount: Math.round(total / 3) }
    }
    case 'custom': {
      const k = Math.round((total * customKariPct) / 100)
      return { kariAmount: k, andresAmount: total - k }
    }
  }
}

/** Find the date-based rule for a category. The rule with the latest `from` (most recent) wins among matches. */
export function findRule(rules: SplitRule[], category: Category, date: string): SplitRule | undefined {
  const matches = rules.filter(r =>
    r.category === category && (!r.from || r.from <= date) && (!r.to || date <= r.to))
  matches.sort((a, b) => (b.from ?? '').localeCompare(a.from ?? '') || (a.to ?? '9999').localeCompare(b.to ?? '9999'))
  return matches[0]
}

export function defaultSplit(rules: SplitRule[], category: Category, date: string, cardholder?: Person): { split: SplitType; pct?: number; rule?: SplitRule } {
  if (cardholder === 'andres') return { split: 'andres_100' }
  const rule = findRule(rules, category, date)
  if (rule) return { split: rule.splitType, pct: rule.customKariPct, rule }
  if (category === 'Personal' || category === 'Deposit') return { split: 'personal' }
  return { split: 'shared_50_50' }
}

export const SPLIT_LABELS: Record<SplitType, string> = {
  personal: 'Personal (100% Kari)',
  shared_50_50: 'Compartido 50/50',
  shared_3way: '3 personas (⅓ Kari)',
  andres_100: '100% Andrés',
  custom: 'Personalizado',
}
export const SPLIT_SHORT: Record<SplitType, string> = {
  personal: 'Kari', shared_50_50: '50/50', shared_3way: '⅓·⅔', andres_100: 'Andrés', custom: 'Custom',
}
