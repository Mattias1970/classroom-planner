/**
 * Del 303 · Anonymt läge i mobilen: i stället för bandet med text och märket nere i hörnet finns en liten flik högst
 * upp till vänster. Ett tryck på fliken visar ”Anonymt läge” och knappen som stänger av läget — i Android-appen med
 * fingeravtrycket, så att de riktiga namnen inte visas av misstag eller av någon annan. I en vanlig webbläsare
 * (utan fingeravtryck) frågar knappen först, som på datorn.
 */
import React, { useState } from 'react';
import { sattAnonymtLage, useAnonymt } from '../store.js';
import { bekraftaMedFingeravtryck, kanBekrafta } from './android.js';

export function AnonymtFlik({ efterByte }: { efterByte?: (pa: boolean) => void }) {
  const pa = useAnonymt();
  const [oppen, setOppen] = useState(false);
  const [fragar, setFragar] = useState(false);
  const [besked, setBesked] = useState('');
  if (!pa) return null;
  const fingeravtryck = kanBekrafta();
  const stang = () => { setOppen(false); setFragar(false); setBesked(''); };
  const avslutaLaget = () => { sattAnonymtLage(false); efterByte?.(false); stang(); };
  const stangAv = async () => {
    setBesked('');
    if (!fingeravtryck) { setFragar(true); return; }
    const svar = await bekraftaMedFingeravtryck('Stäng av anonymt läge');
    if (svar === 'ok') avslutaLaget();
    else if (svar === 'nej') setBesked('Fingeravtrycket bekräftades inte — anonymt läge är kvar.');
    else setFragar(true);
  };
  return (
    <>
      <button type="button" className={`mb-anonymt-flik${oppen ? ' oppen' : ''}`} aria-label="Anonymt läge" aria-expanded={oppen}
        title="Anonymt läge är på — elevernas namn är utbytta. Tryck för att stänga av." onClick={() => (oppen ? stang() : setOppen(true))}>🕶</button>
      {oppen && (
        <div className="mb-anonymt-ruta" role="dialog" aria-label="Anonymt läge">
          <div className="mb-anonymt-huvud">
            <b>Anonymt läge</b>
            <button type="button" className="mb-anonymt-stang" aria-label="Stäng rutan" title="Stäng rutan — anonymt läge är kvar" onClick={stang}>✕</button>
          </div>
          {fragar
            ? (
              <div className="mb-anonymt-fraga" role="group" aria-label="Visa riktiga namn?">
                <span>Visa elevernas riktiga namn?</span>
                <button type="button" className="mb-knapp" title="De riktiga namnen visas igen i hela appen" onClick={avslutaLaget}>Ja, visa namnen</button>
                <button type="button" className="mb-knapp sek" title="Behåll anonymt läge" onClick={() => setFragar(false)}>Avbryt</button>
              </div>
            )
            : (
              <button type="button" className="mb-knapp" title={fingeravtryck ? 'Stäng av anonymt läge — telefonen frågar efter ditt fingeravtryck först' : 'Stäng av anonymt läge — du får bekräfta först'}
                onClick={() => { void stangAv(); }}>{fingeravtryck ? '🔒 Stäng av med fingeravtryck' : 'Stäng av anonymt läge'}</button>
            )}
          {besked !== '' && <small role="status">{besked}</small>}
        </div>
      )}
    </>
  );
}
