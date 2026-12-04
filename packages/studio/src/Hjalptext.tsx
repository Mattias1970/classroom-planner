/**
 * Del 268 · Tydliga hjälptexter. Allt i appen som har en hjälptext (`title`) visar den i en stor, läsbar ruta
 * direkt när pekaren hålls över knappen eller när den får fokus med Tab — i stället för webbläsarens lilla gula
 * ruta som dröjer. Medan rutan visas flyttas texten tillfälligt till `data-hjalp`, så att inte båda rutorna syns.
 */
import { useEffect } from 'react';

const VANTA_MS = 250;
const KNAPPAR = 'button, a, select, input, textarea, summary, label, th, [role="button"], [role="tab"]';
function fokusFranTangent(el: Element): boolean { try { return el.matches(':focus-visible'); } catch { return true; } }

export function Hjalptext() {
  useEffect(() => {
    const ruta = document.createElement('div');
    ruta.className = 'hjalptext';
    ruta.setAttribute('role', 'tooltip');
    ruta.hidden = true;
    document.body.appendChild(ruta);
    let aktiv: HTMLElement | null = null;
    let timer = 0;

    const dolj = () => {
      window.clearTimeout(timer);
      if (aktiv !== null) {
        const text = aktiv.getAttribute('data-hjalp');
        // Lägg tillbaka texten där den hörde hemma — om inte React har satt en ny under tiden
        if (text !== null && !aktiv.hasAttribute('title')) aktiv.setAttribute('title', text);
        aktiv.removeAttribute('data-hjalp');
        aktiv = null;
      }
      ruta.hidden = true;
    };
    const visa = (el: HTMLElement) => {
      if (el === aktiv) return;
      dolj();
      const text = (el.getAttribute('title') ?? '').trim();
      if (text === '') return;
      aktiv = el;
      el.setAttribute('data-hjalp', text);
      el.removeAttribute('title');
      timer = window.setTimeout(() => {
        if (aktiv !== el || !el.isConnected) { dolj(); return; }
        ruta.textContent = text;
        ruta.hidden = false;
        const r = el.getBoundingClientRect();
        const b = ruta.getBoundingClientRect();
        const under = r.bottom + 8 + b.height <= window.innerHeight;
        ruta.style.top = `${Math.max(8, under ? r.bottom + 8 : r.top - b.height - 8)}px`;
        ruta.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - b.width / 2, window.innerWidth - b.width - 8))}px`;
      }, VANTA_MS);
    };
    // Bara det man kan trycka på eller välja i får den stora rutan — tabellrader och andra ytor med en förklaring
    // behåller webbläsarens vanliga, så att inte en ruta följer med pekaren över hela tabellen
    const medHjalp = (m: EventTarget | null): HTMLElement | null => {
      const el = m instanceof Element ? m.closest<HTMLElement>('[title], [data-hjalp]') : null;
      return el !== null && el.matches(KNAPPAR) ? el : null;
    };
    const over = (e: Event) => { const el = medHjalp(e.target); if (el === null || el.getAttribute('aria-expanded') === 'true') dolj(); else visa(el); };
    // Fokus visar hjälptexten bara när det kom från tangentbordet (Tab) — efter ett klick ska rutan inte ligga i vägen
    const fokus = (e: Event) => { const m = e.target; if (m instanceof Element && fokusFranTangent(m)) over(e); };
    const ut = (e: MouseEvent) => { if (aktiv !== null && (!(e.relatedTarget instanceof Node) || !aktiv.contains(e.relatedTarget))) dolj(); };

    document.addEventListener('mouseover', over);
    document.addEventListener('mouseout', ut);
    document.addEventListener('focusin', fokus);
    document.addEventListener('focusout', dolj);
    document.addEventListener('mousedown', dolj, true);
    document.addEventListener('keydown', dolj, true);
    window.addEventListener('scroll', dolj, true);
    return () => {
      dolj();
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mouseout', ut);
      document.removeEventListener('focusin', fokus);
      document.removeEventListener('focusout', dolj);
      document.removeEventListener('mousedown', dolj, true);
      document.removeEventListener('keydown', dolj, true);
      window.removeEventListener('scroll', dolj, true);
      ruta.remove();
    };
  }, []);
  return null;
}
