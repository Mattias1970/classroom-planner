/**
 * Del 270 · Tydligt olika färger per kapitel i Kortraden. Bokens egna kapitelfärger ligger ofta nära varandra
 * (rött bredvid rostrött, blått bredvid lila), så Kortraden använder en egen palett där kapitel som följer på
 * varandra alltid har helt olika färgton. Varje färg har en stark ton (kant, märke) och en ljus (kortets bakgrund).
 */
export interface KapitelFarg { stark: string; ljus: string }

/** Starka toner med god kontrast mot vit text; grannar i listan har olika färgton. */
const PALETT = ['#c2410c', '#1d4ed8', '#15803d', '#7e22ce', '#b91c1c', '#0f766e', '#a16207', '#be185d', '#4d7c0f', '#334155'];
const OKANT: KapitelFarg = { stark: '#5c6b7a', ljus: '#f1f3f6' };

/** Blandar färgen med vitt: andel 0 = färgen själv, 1 = vitt. */
function ljusare(hex: string, andel: number): string {
  const tal = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${tal.map((v) => Math.round(v + (255 - v) * andel).toString(16).padStart(2, '0')).join('')}`;
}

/** Färgen för kapitlet på plats `index` i boken (0 = första kapitlet). Okända kapitel blir grå. */
export function kapitelFarg(index: number): KapitelFarg {
  if (!(index >= 0)) return OKANT;
  const stark = PALETT[index % PALETT.length];
  return { stark, ljus: ljusare(stark, 0.86) };
}
