/**
 * Classroom Planner v2 — domäntyper (Ring 1, ren kärna).
 *
 * Trädet:  Skolår ─ Tjänst ─ Klass ─ Ämne ─ (Bok, Planering)
 * Böcker är fristående: lektioner utan koppling till schema, lärare eller
 * klass. En planering uppstår när ett ämnes bok läggs på klassens schema.
 * En lärare kopplas till en tjänst; lärarens schema HÄRLEDS ur tjänstens
 * klassers ämnespass — det lagras aldrig separat.
 */

// ── Skolår ───────────────────────────────────────────────────
/** 'YYYY-MM-DD'. */
export type IsoDatum = string;

/** Avvikande dag i skolåret. Röda dagar beräknas och lagras inte här. */
export interface SkolarDag {
  datum: IsoDatum;
  /** T.ex. 'Höstlov', 'Temadag', 'Idrottsdag', 'Öppet hus'. */
  label: string;
  typ: 'lov' | 'heldag' | 'halvdag';
  /** Endast halvdag: pass som börjar vid/efter denna tid utgår ('HH:MM'). */
  slut?: string;
}

/**
 * Del 187 · Schemabrytande aktivitet mellan två klockslag (utflykt, prao-info, nationellt prov …).
 * Lektionspass som överlappar tiden används inte i planeringen — lektionerna flyttas till nästa pass.
 */
export interface SchemaAktivitet {
  id: string;
  datum: IsoDatum;
  /** 'HH:MM'. */
  start: string;
  /** 'HH:MM' (efter start). */
  slut: string;
  label: string;
  /** Klasserna som berörs; saknas = alla klasser i skolåret. */
  klassIds?: string[];
  /** Del 204 · Aktiviteter som lades in som en period (från–till datum) delar grupp — de tas bort tillsammans. */
  grupp?: string;
}

export interface Skolar {
  id: string;
  /** 'Läsåret 2026/2027'. */
  namn: string;
  start: IsoDatum;
  slut: IsoDatum;
  dagar: SkolarDag[];
  /** Del 187 · Schemabrytande aktiviteter. */
  aktiviteter?: SchemaAktivitet[];
}

// ── Personal & organisation ──────────────────────────────────
export interface Larare { id: string; namn: string; signatur: string; }

/** En tjänst hör till ett skolår och kan (men måste inte) ha en lärare. */
export interface Tjanst {
  id: string; skolarId: string; namn: string; larareId?: string;
  /** Återkommande stödpass (t.ex. Ma/NO-stöd) — öppen tid där elever gör klart obligatoriska uppgifter. */
  stodPass?: StodPass[];
}

/** Ett stödpass: ett namngivet veckopass utanför den ordinarie lektionsplaneringen. */
export interface StodPass { id: string; namn: string; dag: number; start: string; slut: string; }

export interface Klass { id: string; tjanstId: string; namn: string; }

/**
 * Elev i en klass. Varje klass är delad i Grupp A och Grupp B — halvklass-
 * ämnen (Biologi/Fysik/Kemi/Teknik) läses gruppvis med olika tider, så
 * gruppen avgör vilka lektioner som gäller för eleven.
 */
export interface Elev { id: string; klassId: string; namn: string; grupp: 'A' | 'B'; /** E-post (valfri) — används vid resultatmatchning. */ epost?: string; /** Student ID i Socratives roster (valfri) — säkraste matchningen. */ socrativeId?: string; /** Del 154: vårdnadshavarnas kontaktuppgifter (elevkortet). */ vardnadshavare?: Vardnadshavare[];
  /** Del 154: false = eleven ingår inte i klassen (av) — rapporteringen kring eleven avslutas. Saknas = på. */ aktiv?: boolean;
  /** Del 154: eleven börjar i klassen detta datum (YYYY-MM-DD). */ startDatum?: string;
  /** Del 154: eleven slutar i klassen detta datum (sista dagen, YYYY-MM-DD). */ slutDatum?: string;
  /** Del 157: tidigare namn — resultatfiler med det gamla namnet matchar fortfarande eleven. */ tidigareNamn?: string[]; }
/** Del 154 · En vårdnadshavare: e-post (krävs) och namn (valfritt). */
export interface Vardnadshavare { epost: string; namn?: string; }

/** Lektionspass: veckodag 1=mån … 5=fre, tider 'HH:MM'. */
export interface Pass { dag: number; start: string; slut: string; }

/**
 * Ett ämne som en klass läser inom tjänsten. Schemat ligger här:
 * klassens schema är unionen av dess ämnens pass (olika ämnen har olika
 * tider). Planering kan skapas utan lärare.
 */
/** Del 159 · Ett område på lektionskortet i detaljplaneringen. */
export type LektionsOmrade = 'tavlan' | 'laxforhor' | 'genomgang' | 'begrepp' | 'arbete' | 'magma' | 'filmer' | 'laxa' | 'exit' | 'provlapp' | 'detaljerad';

export interface Amne {
  id: string;
  klassId: string;
  /**
   * Del 246 · Samläsning: fler klasser som har ämnets lektioner tillsammans med hemklassen (t.ex. 8A och 8B på
   * samma MaNOTk-stöd). Ett ämne, en planering, ett pass — men passet står i alla klassernas scheman och kalendrar.
   */
  medKlassIds?: string[];
  namn: string;
  /** Fristående bok ur biblioteket; undefined = ingen bok vald ännu. */
  bokId?: string;
  /** Helklassens schema — eller Grupp A:s när ämnet läses i halvklass. */
  schema: Pass[];
  /** Halvklass (Biologi/Fysik/Kemi/Teknik): Grupp A och B har olika tider. */
  halvklass?: boolean;
  /** Grupp B:s schema (krävs när halvklass är satt). */
  schemaB?: Pass[];
  /**
   * Halvklasspass är laborationer för både A och B (NO-ämnen). Bokens lektioner läggs
   * bara på helklasspass — och på halvklasspass där laborationen tagits bort (labUndantag).
   */
  laborationsstandard?: boolean;
  /** Laborationsplaneringen — läggs ut i ordning på halvklasspassen. */
  laborationer?: Laboration[];
  /**
   * Genomförd planering rörs aldrig: pass före detta datum behåller den vanliga
   * lektionsföljden (bokens lektioner i tur och ordning i varje grupp), oavsett
   * laborationer eller passval. Sätts när laborationerna slås på.
   */
  planFrystTill?: string;
  /** Äldre form av passVal: halvklasspass (nyckel 'YYYY-MM-DD|HH:MM') som i stället får nästa teorilektion. */
  labUndantag?: string[];
  /**
   * Val per pass (nyckel = grupp A:s 'YYYY-MM-DD|HH:MM'). Standard utan val: helklasspass →
   * nästa teorilektion ur boken, halvklasspass → nästa laboration ur listan. Ett val byter:
   * teori på halvklasstid, laboration på helklasstid, eller en helt egen lektion/laboration.
   */
  passVal?: Record<string, PassVal>;
  /** NO+Tk-blockkurs: gemensamt id för de fyra delämnena som läses i följd. */
  noGrupp?: string;
  /** Position 0–3 i NO+Tk-blockens läsordning. */
  noOrder?: number;
  /** Del 205 · Delämnets period i NO+Tk-blocket satt av läraren (annars fyra lika block): passen från `fran` t.o.m. `till`. */
  noPeriod?: { fran: IsoDatum; till: IsoDatum };
  /** Egna rader (prov, diagnoser, övningar …) infogade i planeringen. */
  egnaRader?: EgenRad[];
  /**
   * Del 129: antal lektioner per delkapitel — som en logg med giltighet framåt. Varje
   * post gäller från lektionen `fran` (radnyckel) och framåt; saknas `fran` gäller den
   * från början. Senaste posten är ämnets inställning (1–4, standard 1). Delkapitel
   * som redan har fler lektioner i boken behåller dem. Loggen gör att det som redan
   * genomförts med en tidigare inställning aldrig ändras.
   */
  lektionerPerDelkapitel?: Array<{ fran?: string; antal: number }>;
  /** Del 129: antal lektioner för ett enskilt delkapitel (nyckel 'kapitel:kod', t.ex. '4:4.2'). */
  antalLektioner?: Record<string, number>;
  /** Del 129: borttagna och ersatta lektioner, per radnyckel ('kapitel:lektionsId', 'er:<id>' eller '…#2'). */
  lektionsVal?: Record<string, LektionsVal>;
  /**
   * Del 149: kursernas (delkapitlens) ordning i planeringen — gruppnycklar ('4:4.2', 'er:<id>')
   * i den följd de ska läsas. Nycklarna byter plats med varandra: kurser som inte står med
   * behåller sin plats i bokens ordning. Sätts av flyttaKurs.
   */
  kursOrdning?: string[];
  /**
   * Del 158: ett planeringsutkast som lagts in från ett datum. Pass före `fran` behåller
   * den vanliga planeringen; från `fran` läggs teorilektionerna och laborationerna ut i
   * utkastets ordning. En kopia — senare ändringar i utkastet påverkar inte förrän det läggs in igen.
   */
  planFranUtkast?: PlanFranUtkast;
  /** Del 159 · Områden på lektionskorten som läraren dolt för ämnet (visas inte, kan slås på igen). */
  doldaOmraden?: LektionsOmrade[];
}

/** Del 158 · Ett eget kort i ett planeringsutkast: prov, repetition, diagnos, egen lektion eller egen laboration. */
export interface UtkastKort {
  id: string;
  rubrik: string;
  /** 'lektion' = tom lektion som läraren fyller i själv (BAM, genomgång, uppgifter …). */
  typ: 'lektion' | 'prov' | 'diagnos' | 'ovning' | 'annat' | 'lab';
  /** Kort beskrivning — blir lektionens genomgångstext. */
  beskrivning?: string;
  /**
   * Del 267 · Kortet är en kopia av en lektion ur boken och visas som en egen del av den (del 3, del 4 …):
   * bokens innehåll (uppgifter, sidor, begrepp …) följer med, bara delnumret är kortets eget.
   */
  kopia?: { kapitel: number; lektionId: number; del: number };
  /**
   * Del 270 · Kortet följer lektionsföljden i stället för sitt datum: flyttas lektionerna före, flyttas kortet med.
   * Används för diagnoser som ska ligga direkt efter ett avsnitt (egna prov och diagnoser ligger annars kvar på sitt datum).
   */
  foljer?: boolean;
  /** Del 270 · Kapitlet kortet hör till, när det inte ska ärvas av lektionen före (t.ex. en diagnos på kapitlets delkapitel). */
  kapitel?: number;
}

/** Del 158 · Lektionskortets delar i ett utkast — samma fält som en lektionsplan. */
export type LektionsDetaljer = Omit<LektionsPlan, 'id' | 'amneId' | 'lektionsIndex' | 'klar'>;

/** Del 158 · Utkastets innehåll: två köer från ett startdatum, valfritt med provdatum. */
export interface PlanFranUtkast {
  /** Utkastets namn (visas i planeringen). */
  namn: string;
  /** Första dagen utkastet gäller (YYYY-MM-DD). */
  fran: string;
  /** Provets datum: provet läggs på första teoripasset den dagen (eller närmast efter). */
  provDatum?: string;
  /** Teorilektionerna i ordning: bokens radnycklar ('4:12', '4:12#2', 'er:<id>') eller egna kort ('u:<id>'). */
  teori: string[];
  /** Laborationerna i ordning (halvklasspassen): 'lab:<laborationsId>' eller egna kort ('u:<id>'). */
  labbar: string[];
  /** Egna kort som används i köerna. */
  egna: UtkastKort[];
  /** Lektionskortens delar (BAM, genomgång, filmer …) per radnyckel — förs över till lektionsplanerna när utkastet läggs in. */
  detaljer?: Record<string, LektionsDetaljer>;
}

/** Del 158 · Ett namngivet, sparat planeringsutkast för ett ämne. */
export interface PlanUtkast extends PlanFranUtkast { id: string; amneId: string; skapad: string; }

/**
 * Del 129: vad som hänt med en lektion i planeringen.
 *  - bort: lektionen tas bort — efterföljande lektioner flyttas fram ett pass
 *  - ersatt: lektionen byts mot en egen lektion (rubrik/typ/beskrivning) eller en
 *    annan lektion ur boken (kapitel + lektionsId); den behåller sin plats
 */
export interface LektionsVal {
  bort?: boolean;
  ersatt?: { rubrik: string; typ?: EgenRad['typ']; beskrivning?: string } | { kapitel: number; lektionId: number };
}

/** Egen rad som läraren infogar i ämnets planering utöver bokens lektioner. */
/**
 * Vad ett pass ska innehålla när standarden inte gäller.
 *  - typ 'teori' + kalla 'nasta': nästa teorilektion i planeringen (ur boken)
 *  - typ 'lab'   + kalla 'nasta': nästa laboration i planeringen (ur listan)
 *  - kalla 'egen': en helt ny lektion/laboration med egen rubrik och egen detaljplanssida;
 *    tar inte något ur bokens eller listans kö.
 */
export interface PassVal {
  typ: 'teori' | 'lab';
  kalla: 'nasta' | 'egen';
  rubrik?: string;
  beskrivning?: string;
}

/** En laboration i NO-ämnets laborationsplanering. */
export interface Laboration {
  id: string;
  rubrik: string;
  /** Delkapitel laborationen hör till ('4.2'), om något. */
  delkapitel?: string;
  syfte?: string;
  material?: string;
  genomforande?: string;
  sakerhet?: string;
  /** Eleverna lämnar in labbrapport. */
  rapport?: boolean;
}

export interface EgenRad {
  id: string;
  /** Infogas på denna position i planeringen (0-baserad). Efterföljande lektioner skjuts framåt. */
  position: number;
  rubrik: string;
  typ: 'prov' | 'diagnos' | 'ovning' | 'annat';
  /** Kort beskrivning — visas som genomgångstext på lektionskortet. */
  beskrivning?: string;
}

// ── Bok (fristående bibliotek) ───────────────────────────────
/** Bokens namn på de tre uppgiftsnivåerna (intro / E / C–A). */
export interface NivaEtiketter { niva1: string; niva2: string; niva3: string; }

export type LektionsTyp = 'regular' | 'test' | 'repetition' | 'review' | 'ovaformagor' | 'exam' | 'laboration';

export interface Lektion {
  id: number;
  typ: LektionsTyp;
  /** Rubrik ur boken, t.ex. '4.6 Ekvationer' eller 'Blandade uppgifter'. */
  avsnitt: string;
  del: number;
  /** Uppgiftsintervall per nivå ('—' om saknas). */
  niva1: string; niva2: string; niva3: string;
  sidorTeori: string;
  begrepp: string;
  genomgang: string;
  /** Lank till genomgangsfilm ur boken (NO/flippat) - visas i Genomgang-ytan. */
  genomgangLank?: string;
  laxa: string;
  /** Exempel att räkna tillsammans under genomgången. */
  ex: string;
  /** Startuppgift/läxförhörsfråga (Socrative) om boken anger en. */
  /** Bokens mål för delkapitlet — 'Det här ska eleven lära sig' (radbrutna punkter). */
  mal?: string;
  /** Del 209 · Bokens sammanfattning av delkapitlet (kort text). */
  sammanfattning?: string;
  /** Del 209 · Exempel på djup (orsakssamband i flera led) för delkapitlet, ur bokens innehåll. */
  djup?: string;
  /** Del 209 · Exempel på bredd (flera exempel i ett led) för delkapitlet. */
  bredd?: string;
  /** Del 209 · Exempel på enkel laborationsbeskrivning på E-nivå (vad vi söker, hur vi ser resultatet, koppling). */
  labb?: string;
  /** Del 213 · Bokens "Testa dig själv"-frågor för delkapitlet (frågetexterna). */
  testaFragor?: string[];
  /**
   * Del 260 · Sidorna där uppgifterna på varje nivå står ('108', '109–110') — till provlappens checklista.
   * Läses ur bokfilens `sidor_uppgifter` eller ur `bam_gora` ('minst ETT (1–10, s. 108)').
   */
  uppgiftSidor?: { niva1?: string; niva2?: string; niva3?: string };
  socStart: string;
  /** Exit ticket-uppgift om boken anger en. */
  exit: string;
}

/** Delkapitel '4.6' med sina lektioner (del 1/2) och begrepp. */
export interface Delkapitel {
  kod: string;
  namn: string;
  sidor: string;
  begrepp: string[];
  lektioner: Lektion[];
}

/** Kapitelresurser — öppna listor som läraren fyller på. */
export interface KapitelResurser {
  filmer: Array<{ titel: string; url: string }>;
  /** Begreppsförklaringar ur boken: begrepp → kort beskrivning. */
  forklaringar?: Record<string, string>;
  /** Word-fil med teorisammanfattning för flippat klassrum. */
  flippSammanfattningUrl?: string;
  flippFilmUrl?: string;
  flippQuizUrl?: string;
}

export interface Kapitel {
  nr: number;
  namn: string;
  farg: string;
  /** Sammanfattat sidspann, t.ex. 's. 157–212'. */
  sidor: string;
  delkapitel: Delkapitel[];
  /** Lektioner utan delkapitelkod: blandade uppgifter, prov, träna … */
  extraLektioner: Lektion[];
  /** Kapitlets alla begrepp i bokordning (härledd, dedupad). */
  begreppslista: string[];
  /**
   * Kapitlets mål ur öppningsuppslagets "Här får du lära dig" — syftet i den
   * pedagogiska planeringen. Skilt från delkapitlens mål (sammanfattningarna).
   */
  mal?: string[];
  /** Sidan där "Här får du lära dig" står, t.ex. 's. 229'. */
  malSidor?: string;
  /** Del 218 · Öppningsuppslagets "Några viktiga begrepp" — bokens eget urval, i bokordning. */
  viktigaBegrepp?: string[];
  /**
   * Del 260 · Typiska uppgifter per förmåga och betygsnivå för kapitlet — till matematikens provlapp.
   * Bokfilen: kapitelMeta[nr].formagor = { problemlosning: { E: [...], C: [...], A: [...] }, resonemang: …, kommunikation: … }.
   */
  formagor?: Partial<Record<'begrepp' | 'metod' | 'problemlosning' | 'resonemang' | 'kommunikation', Partial<Record<'E' | 'C' | 'A', string[]>>>>;
  resurser: KapitelResurser;
}

export interface Bok {
  id: string;
  titel: string;
  forlag: string;
  amne: string;
  arskurs: number;
  nivaer: NivaEtiketter;
  kapitel: Kapitel[];
}

// ── Planering ────────────────────────────────────────────────
/** En bok utlagd på ett ämnes schema inom ett skolår. */
export interface Planering {
  id: string;
  amneId: string;
  bokId: string;
  skapad: string;
  /** Versionsnummer per ämne (1, 2, 3 …) — sätts av registreraPlanering. */
  version?: number;
  /** Unikt namn, t.ex. 'Matematik 8B · Prio Matematik 8 · v2 (2026-08-27)'. */
  namn?: string;
}

export interface PlaneradLektion {
  kapitel: number;
  lektion: Lektion;
  /** null = ryms inte inom skolåret (hamnar efter slutdatum). */
  datum: IsoDatum | null;
  vecka: number | null;
  start: string | null;
  slutTid: string | null;
  /**
   * Stabil nyckel för raden (Del 129): 'kapitel:lektionsId' för bokens lektioner,
   * '…#2' för extra lektioner på ett delkapitel, 'er:<id>' för egna rader,
   * 'lab:<id>' för laborationer, 'pass:<nyckel>' för egna passlektioner.
   * Lektionsplaner följer nyckeln när planeringen ändras.
   */
  nyckel?: string;
}

// ── Aggregat ─────────────────────────────────────────────────
/**
 * Detaljerad, redigerbar lektionsplan (NO-planering): presentation,
 * sammanfattning, mål, läxa, Socrative-rum, flippat underlag och laboration.
 * En overlay per (ämne, lektionsposition) ovanpå bokens lektion.
 */
/** Del 143 · En del av lektionens BAM-struktur, redigerad av läraren: namn, längd i minuter och ikon. */
export interface BamDel {
  namn: string;
  minuter: number;
  ikon?: string;
  /** Kort anteckning som visas på tavlan (rum, uppgifter …). */
  text?: string;
  /** Del 265 · Den här delen tar tiden som blir över när de andra delarna fått sina minuter (högst en del). */
  resten?: boolean;
}

/** Del 265 · Ämnesgruppen som delar BAM-mallar: all matematik, eller NO-ämnena (biologi, fysik, kemi, teknik). */
export type BamGrupp = 'matematik' | 'no';

/** Del 265 · En namngiven BAM — lektionens delar i ordning. Hör till en ämnesgrupp och kan laddas på en lektion. */
export interface BamMall {
  id: string;
  namn: string;
  grupp: BamGrupp;
  delar: BamDel[];
  /** Del 271 · Lektionstypen mallen är till för. En mall används aldrig på en annan typ av lektion. Saknas = teori. */
  typ?: BamTyp;
}

/** Del 271 · Lektionstyperna som har egna BAM-mallar. */
/** Del 274 · 'vikarie' = mallen för pass som en vikarie har — används i vikarieplaneringen, aldrig på lärarens egna lektioner. */
export type BamTyp = 'teori' | 'diagnos' | 'prov' | 'laboration' | 'vikarie';

/**
 * Del 271 · En mall som gäller ett helt kapitel eller vissa delkapitel i en bok — för lektionerna av mallens typ,
 * i ämnesgruppens alla klasser som läser boken. Går före standardmallen som gäller från ett datum.
 */
export interface BamOmfang {
  id: string;
  grupp: BamGrupp;
  bokId: string;
  kapitel: number;
  /** Delkapitlens koder ('3.1', '3.2'). Saknas = hela kapitlet. */
  delkapitel?: string[];
  mallId: string;
}

/**
 * Del 265 · Vilken BAM som gäller för ämnesgruppen från och med ett datum (alla klasser). Det senaste valet
 * på eller före lektionens datum gäller. Laborationer (halvklass) kan ha en egen mall.
 */
export interface BamVal {
  id: string;
  grupp: BamGrupp;
  /** Från och med (ÅÅÅÅ-MM-DD). */
  fran: string;
  mallId: string;
  labMallId?: string;
  /** Del 271 · Standardmall för diagnoser och för prov (saknas = appens standard för den typen). */
  diagnosMallId?: string;
  provMallId?: string;
  /** Del 274 · Mallen för pass med vikarie. */
  vikarieMallId?: string;
}

export interface LektionsPlan {
  id: string;
  amneId: string;
  /** Position i ämnets planering (0-baserad). */
  lektionsIndex: number;
  /** Lärarens egna lektionsdelar med tider (Del 143). Saknas → standard-BAM ur passets längd. */
  bam?: BamDel[];
  /** Namn på presentationen som används på lektionen. */
  presentation?: string;
  /** Sammanfattning av delkapitlet. */
  sammanfattning?: string;
  /** Vad eleverna ska lära sig (ur kapitlets sammanfattning). */
  mal?: string;
  /** Läxa — default: delkapitlets begrepp. */
  laxa?: string;
  /** Socrative-rum för läxförhöret (t.ex. Biologi412 = begrepp 4.1–4.2). */
  laxforhorRum?: string;
  /** Namn på exit-quizet (rum = delkapitlets begreppsrum). */
  exitQuiz?: string;
  /** Flippat underlag: kort teoritext till eleven. */
  flippTeori?: string;
  /** Flippat underlag: länk till kort film. */
  flippFilm?: string;
  /** Flippat underlag: namn på quiz. */
  flippQuiz?: string;
  /** Laboration: länk till laborationen … */
  labLank?: string;
  /** … eller frågeställning som analyseras med systematisk undersökning. */
  labFraga?: string;
  /** Genomgångstext (det läraren berättar). */
  genomgang?: string;
  /** Filmlänkar för lektionen ('Titel|https://…'). */
  filmer?: string[];
  /** Magma-aktivitet (länk). */
  magma?: string;
  /** Anteckningar om klassen för lektionen. */
  anteckning?: string;
  /** Del 314 · Material att förbereda till lektionen — syns i veckans förberedelser. */
  material?: string;
  /** Överstyr bokens uppgiftsintervall (nivå 1/2/3), t.ex. 'Uppg. 1–8'. */
  uppgNiva1?: string;
  uppgNiva2?: string;
  uppgNiva3?: string;
  /** Lektionen är genomförd (avklarat-kryss i lektionsplanen). */
  klar?: boolean;
  /** Tavlan: Vad ska vi göra (kort instruktion till eleverna). */
  vadGora?: string;
  /** Tavlan: Vad ska vi lära oss (lärandemål/begrepp i klartext). */
  laraOss?: string;
  /** Tavlan: Exempel vi räknar tillsammans (överstyra bokens ex). */
  exempelRakna?: string;
  /** Överstyr teorisidorna i lektionshuvudet. */
  sidorTeori?: string;
  /** Överstyr BOKENS EXEMPEL-rutan i Genomgång. */
  bokExempel?: string;
  /** Överstyr lektionens begrepp (kommaseparerade) — kort, läxchips och quiz. */
  begreppText?: string;
  /** Överstyr lektionens namn (avsnitt) — för att rätta stavfel utan att röra boken. */
  avsnittText?: string;
  /** Del 151: lärarens egen text på provlappen (hjälpmedel, tid, extra råd) — bara på provlektioner. */
  provlappNotis?: string;
  /** Del 199: provlappens omfång som läraren skrivit ('6.1-6.5, 7.1-7.5') — tomt = hela kapitlet. */
  provlappOmfang?: string;
}

/**
 * Del 273 · En planeringsgrupp: en eller flera av klassens elever som följer klassens lektioner (samma lektioner
 * och datum) men kan ha egen BAM och eget arbete. Gruppen gäller i alla klassens ämnen; `perAmne` lägger till
 * eller tar bort elever i ett enskilt ämne.
 */
export interface PlaneringsGrupp {
  id: string;
  klassId: string;
  /** Lärarens namn på gruppen — syns också i gruppens dokument. */
  namn: string;
  elevIds: string[];
  /** Per ämne: elever som är med bara där (`med`) eller inte är med just där (`utan`). */
  perAmne?: Record<string, { med?: string[]; utan?: string[] }>;
  /** Gruppens BAM-mall per ämne och lektionstyp, från och med ett datum. */
  bamVal?: GruppBamVal[];
  /** Del 313 · Gruppens nivå: stöd (enklare uppgifter, E-nivå — förvalt), ordinarie (klassens uppgifter) eller högre nivå. */
  niva?: GruppNiva;
  /**
   * Del 315 · Eleverna i resultatgruppen Riskzon (Resultat → Trendkluster) är med automatiskt — i varje ämne de som
   * är i Riskzon i just det ämnet. Räknas ur resultaten varje gång och sparas aldrig; `elevIds` är lärarens egna val.
   */
  automatisk?: 'riskzon';
}
/** Del 313 · Gruppens nivå. */
export type GruppNiva = 'stod' | 'ordinarie' | 'hogre';
export interface GruppBamVal { amneId: string; typ: BamTyp; mallId: string; fran: string }
/** Del 273 · Gruppens egna delar och eget arbete på en lektion (lektionens nyckel i planeringen). */
export interface GruppLektion {
  gruppId: string; amneId: string; nyckel: string; bam?: BamDel[]; arbete?: string;
  /** Del 313 · Material att förbereda till gruppen (utskrifter, laborationsmaterial …). */
  material?: string;
  /** Del 313 · Filmen gruppen ser i stället för genomgången (Binogi-filmens titel). */
  film?: string;
}
/** Del 313 · En elevs egen plan på en lektion: eget arbete och material att förbereda. Bär elevens id, aldrig namnet. */
export interface ElevLektion { elevId: string; amneId: string; nyckel: string; arbete?: string; material?: string }

export interface Struktur {
  /** Del 272 · Vikarieplaneringen: lärarens egna texter per dag och pass ('datum|ämne|start|grupp'), 'datum|obs' och 'intro'. */
  vikarieTexter?: Record<string, string>;
  /** Del 276 · Vald BAM per pass i vikarieplaneringen (passets nyckel → mallens id eller 'ingen'). */
  vikarieBamVal?: Record<string, string>;
  /** Del 273 · Planeringsgrupper per klass, och gruppernas egna delar och arbete per lektion. */
  /** Del 288 · Elevernas anpassningar, och riskzonslarm som läraren har tystat. */
  anpassningar?: import('./anpassning.js').Anpassning[];
  riskTystnader?: import('./anpassning.js').RiskTystnad[];
  /** Del 285 · Stöd i studion: vilka elever som arbetar i studion vilken del av vilka pass. */
  studioStod?: import('./studiostod.js').StudioStod[];
  planeringsGrupper?: PlaneringsGrupp[];
  /** Del 315 · Klasser där läraren har tagit bort (eller stängt av) stödgruppen med Riskzon — den skapas inte igen automatiskt. */
  riskzonGruppAv?: string[];
  /**
   * Del 316 · Lärarens val av startuppgift per lektion ('ämnesId|radnyckel' → 'Kap 2 - Start Lektion 4' eller 'ingen').
   * Utan val gäller planeringens lektionsnummer inom kapitlet.
   */
  startuppgiftVal?: Record<string, string>;
  gruppLektioner?: GruppLektion[];
  /** Del 313 · Enskilda elevers egna planer per lektion. */
  elevLektioner?: ElevLektion[];
  /** Del 265 · BAM-mallar per ämnesgrupp, och vilken som gäller från vilket datum. */
  bamMallar?: BamMall[];
  bamVal?: BamVal[];
  /** Del 271 · Mallar som gäller ett kapitel eller vissa delkapitel. */
  bamOmfang?: BamOmfang[];
  /** Rapportmallar för rapportdesignern — sparas också som rapportmallar/<id>.json i datarepot. */
  rapportmallar?: import('./rapportmall.js').Rapportmall[];
  /** QR-koder för Socrative-rum (rumsnamn → bild som data-URL). */
  socrativeQr?: Record<string, string>;
  /** Delningslänkar till Socrative-rum (rumsnamn → https://api.socrative.com/rc/…). */
  socrativeLankar?: Record<string, string>;
  /** Arkiverade planeringsversioner — skrivs aldrig över, kan återställas. */
  planeringsarkiv?: Planering[];
  /** Del 139: lärarens lektionsregler per bok (overlay — bokdata rörs inte). */
  lektionsregler?: Record<string, import('./lektionsregler.js').Lektionsregel[]>;
  /** Del 138: namngivna sparade planeringar (namn + version) — kan öppnas igen eller ligga i datarepot. */
  sparadePlaneringar?: import('./sparat.js').SparadPlanering[];
  /** Del 138: namngivna sparade SuperTeach-data (resultat + filregister) med koppling till planering. */
  sparadSuperTeach?: import('./sparat.js').SparadSuperTeach[];
  /** SuperTeach: importerade provresultat (läxförhör, exit tickets, Magma, DigiExam). */
  resultat?: import('./resultat.js').Resultat[];
  /** SuperTeach: register över importerade resultatfiler per ämne. */
  filregister?: import('./resultat.js').FilPost[];
  /** Del 242 · Resultatfiler som läraren avvisat (t.ex. felstartade quiz med under 30 % svar) — laddas inte igen. */
  sparradeFiler?: import('./sparradefiler.js').SparradFil[];
  /** Del 244 · Rapportlistan från Socratives sida Reports — facit över vilka rapporter som finns (se rapportlista.ts). */
  socrativeRapporter?: import('./rapportlista.js').ListadRapport[];
  /** Del 158: namngivna planeringsutkast (planeringstavlan). */
  planUtkast?: PlanUtkast[];
  /** Del 164: lärarens egen status/text i utvärderingen inför utvecklingssamtal, per 'elevId|amneId'. */
  samtalsUtvarderingar?: Record<string, { status?: import('./utvecklingssamtal.js').SamtalsStatus; text?: string }>;
  /** Del 172: kapitelurval och egen gemensam text i rapporten inför utvecklingssamtal, per ämne. */
  samtalsKapitel?: Record<string, import('./samtalskapitel.js').SamtalsKapitelVal>;
  /** Del 191 · Perioden för rapporten inför utvecklingssamtal per ämne (från terminsstart/förra samtalet till samtalsdatumet). */
  samtalsPeriod?: Record<string, import('./samtalsperiod.js').SamtalsPeriodVal>;
  /** Del 193 · Arkiverade utvecklingssamtal: datum, gemensam text och elevernas texter som de var vid samtalet. */
  samtalsArkiv?: import('./utvecklingssamtal.js').SamtalsArkivPost[];
  /** Del 194 · Veckorapporter: veckonummer, en text per ämne och att-göra-listan (Teams, Magma, Socrative). */
  veckorapporter?: import('./veckorapport.js').Veckorapport[];
  /** Del 190 · Elevpar med snarlika namn som läraren sagt är olika personer ('idA|idB', sorterat) — appen frågar inte igen. */
  olikaElever?: string[];
  /** Del 203: resultatarkivet — resultatfiler uppladdade till datarepot (resultat/ak8/8B/Biologi/socrative/…) och vilka som importerats här. */
  resultatArkiv?: import('./resultatarkiv.js').ArkivFil[];
  /** Del 163: inlämningar ur Teams tilldelningsdata (elev × uppgift). */
  inlamningar?: import('./inlamningar.js').Inlamning[];
  /** Del 153: Magma-testens uppgifter ur testens PDF (en post per test). */
  magmaTester?: import('./magmauppgifter.js').MagmaTestDef[];
  /** Del 153: lärarens klassning av Magma-uppgifter (uppgiftsnyckel → delkapitel och förmågor) — gäller i alla test där uppgiften finns. */
  magmaKlassning?: Record<string, import('./magmauppgifter.js').MagmaKlass>;
  /** Del 319: lärarens typval för Magma-test (testnamnets nyckel → Exit, Diagnos eller Övning) — går före namnreglerna. */
  magmaTyper?: Record<string, import('./magmaprov.js').MagmaValbarTyp>;
  /** Del 319: Magmas Progression — en ögonblicksbild per klass och hämtningsdatum (färg per elev och kunskap). */
  magmaProgression?: import('./magmaprogression.js').MagmaProgression[];
  /** Del 321: elever som flyttats till Grön — temporärt, med utvärdering varannan vecka. */
  tempGron?: import('./fargniva.js').TempGron[];
  /** Del 321: samtal med elever i Röd som inte levt upp till Röd nivå (elev, ämne, datum). */
  rodSamtal?: import('./fargniva.js').RodSamtal[];
  /** Del 321: samtal med elever i Riskzon som stannar i sin grupp (förslaget om Grön vilar två veckor). */
  gronSamtal?: import('./fargniva.js').GronSamtal[];
  /** SuperTeach: sittplatsplaceringar importerade från PowerPoint. */
  sittplatser?: import('./sittplatser.js').Sittplatsering[];
  skolar: Skolar[];
  larare: Larare[];
  tjanster: Tjanst[];
  klasser: Klass[];
  elever: Elev[];
  amnen: Amne[];
  bocker: Bok[];
  planeringar: Planering[];
  lektionsplaner: LektionsPlan[];
}

export function tomStruktur(): Struktur {
  return { skolar: [], larare: [], tjanster: [], klasser: [], elever: [], amnen: [], bocker: [], planeringar: [], lektionsplaner: [] };
}
