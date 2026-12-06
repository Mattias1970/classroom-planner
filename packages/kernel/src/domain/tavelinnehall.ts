/**
 * Del 299 · Vad tavlans delar innehåller när lektionen visas i mobilen: vilket läxförhör och vilken exit ticket som
 * körs (Socrative-rummet och quizet), vad eleverna arbetar med när boken saknar uppgiftsnivåer (NO: läsa och
 * besvara frågorna, laborationens frågeställning) och vilka begrepp genomgången tar upp.
 *
 * Reglerna följer den pedagogiska planeringen: matematiken har ett rum per klass och läxförhöret prövar begreppen
 * från förra lektionens delkapitel; NO-ämnena kör quizet som heter som begreppsrummet (Kemi712 = 7.1–7.2) i
 * klassens rum; laborationer har aldrig läxförhör.
 */
import { socrativeRum } from './amnen.js';
import { delkapitelKod } from './bok.js';
import { begreppForLektion } from './lektionskort.js';
import { arMatematik } from './provlappmatematik.js';
import { lektionsNamn } from './struktur.js';
import type { Bok, LektionsPlan, PlaneradLektion } from './typer.js';

const har = (t: string | undefined | null): t is string => typeof t === 'string' && t.trim() !== '' && t.trim() !== '—';

/** 'Kemi71 (läxförhör)' → 'Kemi71'; 'Matte8AA (8A) / Matte8BB (8B)' → 'Matte8AA'. */
export function quizUrText(text: string | undefined): string | null {
  if (!har(text)) return null;
  const m = /^([A-Za-zÅÄÖåäö]+\d+[A-Za-zÅÄÖåäö]*)/.exec(text.trim());
  return m === null ? null : m[1];
}

/** Delkapitlen ett begreppsrum täcker: Kemi712 → '7.1–7.2', Kemi1012 → '10.1–10.2'; null för klassrum som Matte8BB. */
export function quizetsDelkapitel(quiz: string): string | null {
  const m = /^[^\d]+(\d{2,})$/.exec(quiz.trim());
  if (m === null) return null;
  const siffror = m[1];
  // Kapitel 10 och uppåt: delkapitel 0 finns inte, så 'Kemi101' är 10.1
  const kapLangd = siffror.length >= 3 && siffror[1] === '0' ? 2 : 1;
  const kap = siffror.slice(0, kapLangd);
  const delar = siffror.slice(kapLangd).split('');
  if (delar.length === 0 || delar.includes('0')) return null;
  return delar.length === 1 ? `${kap}.${delar[0]}` : `${kap}.${delar[0]}–${kap}.${delar[delar.length - 1]}`;
}

export interface TavelQuiz {
  /** Rummet eleverna går in i på socrative.com: 'Kemi8BB', 'Matte8BB'. */
  rum: string;
  /** Quizet som körs: 'Kemi712', 'Begrepp 3.2'. */
  quiz: string;
  /** Omtag av ett tidigare läxförhör (FINALEN). */
  omtag: boolean;
}

export interface TavelInnehall {
  /** Läxförhöret — null när lektionen inte har något. */
  laxforhor: TavelQuiz | null;
  /** Exit ticketen — null när lektionen inte har någon. */
  exit: TavelQuiz | null;
  /** Arbetet när boken saknar uppgiftsnivåer (NO, laborationer) — null när nivåerna räcker eller inget står. */
  arbete: string | null;
  /** Begreppen genomgången tar upp. */
  begrepp: string[];
}

/** Quizet i läsbar form: 'socrative.com · Roomname: Kemi8BB · Quiz: Kemi712 (begrepp 7.1–7.2)'. */
export function quizText(q: TavelQuiz): string {
  const koder = quizetsDelkapitel(q.quiz);
  return `socrative.com · Roomname: ${q.rum} · Quiz: ${q.quiz}${koder !== null ? ` (begrepp ${koder})` : ''}${q.omtag ? ' · omtag' : ''}`;
}

/**
 * Tavlans innehåll för en planerad lektion. `forra` = delkapitlet närmast före i samma kapitel (matematikens
 * läxförhör prövar det), `klassNamn` = klassen som äger ämnet.
 */
export function tavelInnehall(bok: Bok, amnesNamn: string, klassNamn: string, r: PlaneradLektion, lp: LektionsPlan | null, forra: string | null): TavelInnehall {
  const typ = r.lektion.typ;
  const stod = /stöd/i.test(amnesNamn);
  const matte = arMatematik(bok.amne, amnesNamn);
  const rum = socrativeRum(amnesNamn, klassNamn);
  const kod = delkapitelKod(lektionsNamn(r.lektion, lp));
  /** Lärarens eget quiznamn — men inte när det bara är klassens rum. */
  const eget = (t: string | undefined) => (har(t) && t.trim().toUpperCase() !== rum.toUpperCase() ? t.trim() : null);
  let laxforhor: TavelQuiz | null = null;
  let exit: TavelQuiz | null = null;
  if (!stod && typ !== 'laboration') {
    if (matte) {
      const quiz = eget(lp?.laxforhorRum) ?? (har(r.lektion.socStart) && forra !== null ? `Begrepp ${kod !== null ? forra : `kapitel ${r.kapitel}`}` : null);
      if (quiz !== null) laxforhor = { rum, quiz, omtag: false };
      const exitQuiz = eget(lp?.exitQuiz) ?? (har(r.lektion.exit) && typ !== 'exam' ? `Begrepp ${kod ?? `kapitel ${r.kapitel}`}` : null);
      if (exitQuiz !== null) exit = { rum, quiz: exitQuiz, omtag: false };
    } else {
      const quiz = eget(lp?.laxforhorRum) ?? quizUrText(r.lektion.socStart);
      if (quiz !== null) laxforhor = { rum, quiz, omtag: har(lp?.laxforhorRum) ? false : /omtag/i.test(r.lektion.socStart) };
      const exitQuiz = typ === 'exam' ? null : eget(lp?.exitQuiz) ?? quizUrText(r.lektion.exit);
      if (exitQuiz !== null) exit = { rum, quiz: exitQuiz, omtag: false };
    }
  }
  // Arbetet när boken inte anger uppgifter per nivå
  let arbete: string | null = null;
  if (!stod) {
    if (typ === 'laboration') arbete = har(lp?.labFraga) ? `Frågeställning: ${lp.labFraga.trim()}` : null;
    else if (!matte && typ !== 'exam') {
      const sidor = har(lp?.sidorTeori) ? lp.sidorTeori.trim() : har(r.lektion.sidorTeori) ? r.lektion.sidorTeori.trim() : null;
      const fragor = har(r.lektion.ex) ? r.lektion.ex.trim() : null;
      arbete = kod !== null
        ? `${sidor !== null ? `Läs s. ${sidor} och besvara` : 'Besvara'} skriftligt: ${fragor ?? 'Testa dig själv'}`
        : [`${lektionsNamn(r.lektion, lp).replace(/^🧪\s*/u, '')}${sidor !== null ? ` s. ${sidor}` : ''}`, fragor].filter((x): x is string => x !== null).join(' · ');
    }
  }
  const begrepp = stod || typ === 'laboration' || typ === 'exam' ? []
    : har(lp?.begreppText) ? lp.begreppText.split(',').map((b) => b.trim()).filter((b) => b !== '') : begreppForLektion(bok, r.kapitel, r.lektion);
  return { laxforhor, exit, arbete, begrepp };
}
