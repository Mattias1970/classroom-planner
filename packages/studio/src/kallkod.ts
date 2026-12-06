/**
 * Del 307 · Raderna källkod som räknades när appen byggdes (radrakning.ts via vite.config.ts). I testerna och när
 * appen körs utan bygge finns inga tal — då står det att de räknas när appen byggs.
 */
export interface Kallkoddel { filer: number; rader: number }
export interface Kallkod { webb: Kallkoddel; tester: Kallkoddel; android: Kallkoddel }

declare const __CP_KALLKOD__: Kallkod | undefined;

export const KALLKOD: Kallkod | null = typeof __CP_KALLKOD__ === 'object' && __CP_KALLKOD__ !== null ? __CP_KALLKOD__ : null;

/** Ett tal med mellanrum som tusentalsavgränsare: 46 567. */
export const tal = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Raderna som text: ”46 567 rader i 157 filer”. */
export const delText = (d: Kallkoddel): string => `${tal(d.rader)} rader i ${tal(d.filer)} ${d.filer === 1 ? 'fil' : 'filer'}`;
