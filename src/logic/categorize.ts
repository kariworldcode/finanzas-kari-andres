import type { Category } from '../types'

const KEYWORDS: [Category, RegExp][] = [
  ['Gas', /\b(copec|shell|petrobras|aramco|enex|bencina|gasolina|combustible|gas)\b/i],
  ['Groceries', /\b(costco|jumbo|lider|l[ií]der|unimarc|tottus|santa isabel|acuenta|supermercado|super|feria|mayorista|walmart|ok market|oxxo)\b/i],
  ['Food/Restaurants', /\b(rest(aurant|aurante)?|caf[eé]|coffee|starbucks|sushi|pizza|burger|mcdonald|kfc|rappi|uber ?eats|pedidos ?ya|almuerzo|cena|once|bar|cerveza|helado|juan maestro|dominos)\b/i],
  ['Transport', /\b(uber|cabify|didi|metro|bip|taxi|peaje|autopista|tag|estacionamiento|parking|bus|turbus|pullman|latam|sky|jetsmart|vuelo)\b/i],
  ['Health', /\b(farmacia|cruz verde|salcobrand|ahumada|cl[ií]nica|m[eé]dico|doctor|dentista|isapre|fonasa|examen|laboratorio|psic[oó]logo|kine)\b/i],
  ['Memberships', /\b(netflix|spotify|disney|hbo|max|prime|amazon prime|apple|icloud|google one|youtube|gym|gimnasio|smartfit|membres[ií]a|suscripci[oó]n|chatgpt|claude)\b/i],
  ['Insurance', /\b(seguro|insurance|soap|mapfre|bci seguros|sura|hdi|zurich)\b/i],
  ['Hotel', /\b(hotel|airbnb|booking|hostal|caba[ñn]a|lodge)\b/i],
  ['Car', /\b(mec[aá]nico|taller|neum[aá]tico|revisi[oó]n t[eé]cnica|permiso de circulaci[oó]n|lavado|auto|car)\b/i],
  ['Fees', /\b(comisi[oó]n|cargo|inter[eé]s|impuesto|mantenci[oó]n|fee|multa)\b/i],
  ['Shared items', /\b(sodimac|easy|ikea|homecenter|paris|falabella|ripley|casa|hogar|mueble)\b/i],
]

export function guessCategory(text: string): Category | null {
  for (const [cat, re] of KEYWORDS) if (re.test(text)) return cat
  return null
}
