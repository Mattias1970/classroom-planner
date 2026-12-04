/**
 * Del 280 · I menyn Planering öppnas ämnet på Kortrad, och planeringsverktygen (egna rader, följ en annan klass,
 * ladda kapitel, schemabrytande aktiviteter …) ligger hopfällda under 🧰 Planeringsverktyg. Testerna som gäller
 * Lektionsplan går dit med den här hjälparen — så som läraren gör.
 */
import { act } from 'react';

/** Öppnar fliken 📝 Lektionsplan om en annan flik visas. */
export function tillLektionsplan(rot: ParentNode = document): void {
  const flik = [...rot.querySelectorAll<HTMLButtonElement>('button.flik')].find((b) => b.textContent?.includes('Lektionsplan'));
  if (flik !== undefined && !flik.classList.contains('act')) act(() => { flik.click(); });
}

/** Fäller ut planeringsverktygen om de är hopfällda. */
export function fallUtVerktygen(rot: ParentNode = document): void {
  const knapp = rot.querySelector<HTMLButtonElement>('[aria-label="Planeringsverktyg"][aria-expanded="false"]');
  if (knapp !== null) act(() => { knapp.click(); });
}

/** Lektionsplan med verktygen framme. */
export function lektionsplanMedVerktyg(rot: ParentNode = document): void {
  tillLektionsplan(rot); fallUtVerktygen(rot);
}
