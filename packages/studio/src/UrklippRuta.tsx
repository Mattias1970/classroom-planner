/**
 * Del 268 · Rutan som visar vad som ligger i urklippet och hur det klistras in — samma i Lektionsplan och Kortrad.
 */
import { nastaDelFor, type Struktur } from '@planner/kernel';
import { sattUrklipp, urklippText, type Urklipp } from './urklipp.js';

export function UrklippRuta({ s, amneId, idag, urklipp }: { s: Struktur; amneId: string; idag: string; urklipp: Urklipp }) {
  const en = urklipp.kopior.length === 1;
  const del = (() => { try { return en ? nastaDelFor(s, amneId, urklipp.kopior[0], idag) : null; } catch { return null; } })();
  return (
    <div className="urklipp no-print" role="status" aria-label={urklipp.klippt ? 'Urklippta lektioner' : 'Kopierad lektion'}>
      <span>{urklipp.klippt ? '✂' : '📋'} <b>{urklipp.klippt ? 'Urklippt' : en ? 'Kopierad' : 'Kopierade'}: {urklippText(urklipp)}</b>{en && urklipp.kopior[0].detaljer !== undefined ? ' med lektionskortet' : ''}.{' '}
        Klicka <b>📥 Klistra in</b> på {en ? 'raden som den' : 'raden som de'} ska ligga efter, eller markera raden och tryck <b>Ctrl+V</b>
        {urklipp.klippt ? <> — {en ? 'lektionen flyttas dit' : 'lektionerna flyttas dit'}</> : en ? (del !== null ? <> — den blir <b>del {del}</b></> : <> — den blir en egen lektion med samma rubrik</>) : <> — de blir nästa delar av sina avsnitt</>}. Lektionerna efter flyttas ett pass senare.</span>
      <button className="btn sec sm" onClick={() => sattUrklipp(null)} title={urklipp.klippt ? 'Töm urklippet utan att klistra in — de urklippta lektionerna är borta ur planeringen (ångra med ↩ eller Ctrl+Z för att få tillbaka dem)' : 'Töm urklippet — knapparna 📥 Klistra in försvinner'}>✕ {urklipp.klippt ? 'Töm urklippet' : 'Klar med kopian'}</button>
    </div>
  );
}
