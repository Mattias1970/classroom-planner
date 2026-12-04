---
name: kernel-domanlogik
description: Konventioner för domänlogik i packages/kernel i Classroom Planner. Använd när kod ska skrivas, ändras eller granskas i kernel — nya funktioner i domain/, typer i typer.ts, eller tester i packages/kernel/test. Täcker I2-invarianten (ingen fetch/DOM/lagring), rena funktioner, svenska domäntermer och testupplägget med Vitest.
---

# Kernel — domänlogik (Ring 1)

`packages/kernel/src/domain/` innehåller all affärslogik. `packages/studio/src/App.tsx` är UI och får inte innehålla beräkningar som hör hemma i kernel.

## Hårda regler

- **I2**: ingen `fetch`, `window`, `document`, `localStorage` eller `google` i `packages/kernel/src`. ESLint bryter bygget. Filer läses i UI-lagret och skickas in som data (t.ex. `Cell[][]` från SheetJS).
- **Rena funktioner**: mutera aldrig indata. Ta `Struktur` in, returnera ny `Struktur` ut. Testa alltid att originalet är orört.
- **Inga TODO-stubbar.** Det som skrivs ska fungera.
- Osäkra värden sätts till `"—"`, värden som behöver kontrolleras mot källan till `"⚠ kontrollera"` — aldrig gissningar.

## Namngivning

Svenska domäntermer genomgående: `provTillfallen`, `narvaroLektioner`, `laxforhor`, `krav`, `snittProcent`. Engelska bara i tekniska hjälpfunktioner. Kommentarer på svenska och förklarar *varför*, inte vad koden gör.

Typer: `Iso8601 = string` (aldrig `Date` i modellen), datum alltid `YYYY-MM-DD`, klockslag `HH:MM` i svensk tid via `svenskTid`.

## Struktur på en ny modul

```ts
/**
 * SuperTeach · <namn> — en mening om vad modulen gör.
 * (Ring 1, I2: ingen fetch/DOM/lagring.)
 */
export interface Xxx { … }        // typerna först
export function xxx(s: Struktur, f: Filter): Xxx[] { … }
```

Exportera från `packages/kernel/src/index.ts` med `export * from './domain/<fil>.js'` (notera `.js`-ändelsen i importen — ESM).

## Delade värden och cachar (Del 241)

Strukturen är oföränderlig, och hastigheten bygger på det:

- `lasStruktur()` (studio/store.ts) lämnar **samma objekt** så länge lagringen är oförändrad. Ändra aldrig i det — bygg en ny struktur med spread och spara den.
- **Lagringen (Del 254)**: strukturen ligger i webbläsarens stora lagring (IndexedDB, `studio/storlagring.ts`) när `startaLagring()` körts — det gör `main.tsx` innan appen ritas. Då är **minnet sanningen**: `lasStruktur()` lämnar objektet direkt, `sparaStruktur()` byter det och skriver ut i bakgrunden (flera sparningar i samma klick = en skrivning; `vantaPaLagring()` i tester). Andra flikar får veta via en kanal och appen ritar om (`prenumereraStruktur`). Första starten flyttas det som låg i `localStorage` över, läses tillbaka och jämförs, och en reservkopia läggs undan (visas under Datarepo). Utan IndexedDB — och i testerna, där `startaLagring()` inte körs — gäller `localStorage` precis som förut, så tester som skriver `classroom-planner.studio.v2` i `localStorage` fungerar oförändrat. Inställningar ligger kvar i `localStorage`.
- **Packad struktur (Del 255)**: `packaStruktur`/`packaUpp` (`domain/packning.ts`) sparar varje fråge-, svars- och facittext en gång (`texter`), och frågornas ordning en gång per förhör (`fragelistor`); varje resultat bär `svar: { q, s, r }`. Förlustfritt — uppackat är strukturen densamma tecken för tecken; svar med okänd form (andra nycklar, annan ordning) lämnas opackade. Används av store.ts i den stora lagringen, i ⬇ Backup och i datarepots `studio/struktur.json` (**version 3**: `{ schema, version: 3, exportedAt, packad }`, en post per rad via `radvisJson`). `importJson` läser både version 3 och den äldre version 2 (`struktur`). Nya fält i `FragaSvar` kräver ingen ändring i packningen (de lämnas opackade) — men lägg till dem i `kanPackas` om de ska packas. I minnet och i all domänlogik är strukturen alltid uppackad.
- **Menyvalens beskrivningar (Del 257)**: varje menyval under Planering (ämnets flikar, Spara/Hämta, Kalender) har en enkel text i `PLANERINGSMENY` (`domain/planeringsmeny.ts`) som visas som `title` via `menyBeskrivning(val, saknas?)`. Ett nytt menyval ska in där — testet `del257` kräver att ingen flik saknar beskrivning.
- **Radens kapitel (Del 258)**: `radensKapitel(rad, bokensKapitel)` — delkapitelkoden i rubriken avgör ('3.1 …' → 3) när boken har kapitlet, annars `rad.kapitel`. Egna kort (`u:`) ärver annars kapitlet av raden före; `utkastTeoriRader` använder nu koden. Visa aldrig "aktuellt kapitel" ur `rad.kapitel` direkt — använd `radensKapitel`. Kapitelrubriken (`KapitelHeader`) visar kapitlet för dagens/nästa lektion med brickan "nästa lektion: …", och följer lektionen som visas i Detaljplanering.
- **Dra och släpp (Del 259)**: `flyttaKortTill(s, amneId, nycklar, efterNyckel, idag, tillatGenomford)` flyttar kort **positionsvis** — korten byter plats som de ligger, också prov, diagnoser och egna rader; bara passen mellan gammal och ny plats berörs. Resultatet säger vilka andra prov/diagnoser som fick nytt datum (`flyttadeFasta`) så att gränssnittet kan fråga först (`studio/flytt.ts` → `flyttaMedFragor`: fråga 1 om pass som har varit, fråga 2 om prov/diagnoser som följer med). `flyttaAvsnittEfter` flyttar ett helt avsnitt till höger om ett annat (rutorna i "Vägen till provet" på ämnessidan; åt höger samlas avsnittet där dess senare del redan ligger). Kortrad använder `flyttaKortTill`; den äldre `flyttaLektionEfter` (fasta kort ligger kvar, de fria flyter) finns kvar för annan kod. **Egna rader under ett inlagt utkast**: `laggTillEgenRad` ensam syns inte (utkastet visar bara nycklar det känner till) — använd `laggTillEgenRadIPlan`; `osynligaEgnaRader` / `laggInEgenRadIPlan` hittar och lägger in rader som redan hamnat utanför.
- **Provlapp i matematik (Del 260)**: `provlappmatematik.ts` → `matteLapp(bok, koder, lärarensUppgifter)`. När ämnet är matematik sätts `Provlapp.matte` och lappen (text, skärm, Word) följer de fem förmågorna i `FORMAGOR` — begrepp, metod, problemlösning, resonemang, kommunikation — med `REGEL_E` överst (alla fem på E-nivå för E) och en checklista per delkapitel sist. Delkapitlens mål sorteras till en förmåga av `malensFormaga` (förled i bokfilen `'Metod: …'`, annars hur målet börjar; okänt = metod). Bokfilen ger innehållet: `kapitelMeta[nr].forklaringar` (begreppens beskrivningar), `kapitelMeta[nr].formagor` (`{ problemlosning|resonemang|kommunikation: { E, C, A: [uppgifter] } }` → `Kapitel.formagor`), uppgifternas sidor ur `sidor_uppgifter: { ett, två, tre }` eller ur gör-raden `'ETT (1–10, s. 108)'` (→ `Lektion.uppgiftSidor`) och 'Förmågorna i fokus'-texten (`formagorIFokus`). Andra ämnen behåller den allmänna lappen (djup och bredd) och NO sin egen — testa dem med en bok vars ämne inte är matematik.
- **Pedagogisk planering i matematik (Del 261)**: `PedagogiskPlanering.matte` är samma `MatteLapp` som provlappens (`matteFor` → `matteLapp` med lärarens uppgiftsintervall), och Word-delen ritas av en gemensam modul, `studio/matteWord.ts` → `matteInnehall`, som både `provlappWord.ts` och `pedagogiskWord.ts` anropar — ändra där, så säger båda dokumenten samma sak. `arMatematik(bokens ämne, ämnets namn)` avgör. I matematik ersätter de fem förmågorna NO-delen (B, U, R, bindeord, laborationsmall), följt av `matteOvaInforProv` (råd per nivå) och `MATTE_STUDIETEKNIK`. Veckoplaneringen i matematik: läxförhör = förra lektionens delkapitel (efter sista delkapitlet hela kapitlets), läxa = bokfilens `laxa`-text (lektionsplanens går före), arbete = bokens exempel + 'Egen räkning: ETT … · TVÅ …', inga övningsrum (`socrativeRum`, `ovaRum`, `ovaRumAlla` tomma) och ingen NO-inlämning (Begrepp/Frågor).
- **BAM-mallar (Del 265)**: `bammall.ts`. `Struktur.bamMallar` är listorna (en per ämnesgrupp: `bamGruppFor(ämnesnamn)` → `'matematik'`, `'no'` eller null) och `Struktur.bamVal` säger vilken mall som gäller från och med ett datum (`sattBamVal`, senaste valet på eller före lektionens datum vinner; NO kan ha en egen `labMallId`). Läs alltid en lektions BAM med `lektionensBam(s, ämnesnamn, datum, typ, lp.bam)` — ordningen är lektionens egna delar → gällande mall → standard (`delar === undefined`); prov följer alltid standard. En del med `resten: true` får tiden som blir över (`bamMedResten`), så samma mall passar pass som är olika långa. Ett val med datum före idag ändrar hur lektioner som har varit visas — UI:t frågar först.
- **Öppna ett kapitel på Planeringstavlan (Del 265)**: `kapitelIPlan` listar planens kapitel med första/sista datum, `utkastForKapitel` ger ett utkast från kapitlets första lektion (också när den har varit — då räknas tavlan med `idag = undefined`). `genomfordaAndringar` listar passen före idag som får annat innehåll, och `tillampaUtkast(…, idag, tillatGenomford)` lägger in ett utkast som börjar före idag **bara** när läraren uttryckligen har godkänt det (`tillatGenomford = true`); utan flaggan kastas felet som förut.
- **Rätta lektioner som har varit (Del 266)**: `laggTillLektionPa` lägger ett moment på passet där en lektion ligger (lektionen och allt efter flyttas ett pass senare), `laggTillLektionEfter` lägger det på nästa pass och `flyttaKortTill` flyttar en lektion till efter en senare. Alla tre kräver `tillatGenomford` när pass som har varit berörs — UI:t sätter flaggan bara efter lärarens val: läget ”✏ Redigera lektioner som har varit” i Lektionsplan, eller ett ja på frågan. Lektionskort och avklarad-kryss följer sina lektioner.
- **Kopiera och klistra in en lektion (Del 267)**: `kopieraLektion` tar en ögonblicksbild (`LektionsKopia`: bokens lektion eller egen rubrik, del och lektionskortet utan `klar`), `klistraInLektion` lägger den efter en rad som ett eget kort (`u:…`) med `UtkastKort.kopia = { kapitel, lektionId, del }`. `utkastTeoriRader(rader, u, bok)` ger ett sådant kort bokens innehåll med kortets delnummer — också när förlagan är borttagen. Delnumret är alltid högsta delen av avsnittet i planeringen + 1 (`nastaDelFor`); i ett ämne med en annan bok blir kopian en egen lektion med samma rubrik. Skicka alltid med `bok` till `utkastTeoriRader`.
- **Antal lektioner på ett avsnitt, klipp ut och flera i urklippet (Del 268)**: `sattAntalPaAvsnitt(s, amneId, nyckel, antal, idag, tillatGenomford)` räknar avsnittets lektioner **i planeringen** (`avsnittetsLektioner`: samma kapitel + avsnitt) och lägger till delar efter den sista (bokens del om den finns, annars en kopia utan lektionskort) eller tar bort de sista — 1–8, också när lektionerna har varit (då krävs flaggan). `sattAntalIUtkast` gör samma sak i ett utkast på Planeringstavlan; lektionerna före utkastets startdatum räknas med men ändras inte. Den äldre inställningen `sattAntalLektionerIPlan` (1–4 per delkapitel, `antalLektioner`) finns kvar i kärnan men används inte längre av UI:t. `klippUtLektioner` = kopiera (med `klar`) + ta bort; `klistraInLektioner` klistrar in flera i följd. `nastaDelFor`: är kopians eget delnummer ledigt behåller den det (urklippt lektion), annars högsta + 1.
- **Ett kapitel i flera klasser (Del 269)**: `anvandKapitelIKlass(s, källämne, målämne, kapitel, idag)` lägger in källans planering av kapitlet i en annan klass med samma ämne och bok: kapitlets lektioner i källans ordning (bokens rader med samma nyckel, allt annat som egna kort — kopior behåller `kopia`), utlagda på målklassens egna pass med `laggUtTeori`, och källans lektionskort utom klassens egna delar (`laxforhorRum`, `anteckning`, `klar`). Målklassens lektioner som har varit ändras aldrig; källans lektioner som målet redan gjort hoppas över. Kapitlet ligger kvar på sin plats i målets kö, och målets fasta kort ligger kvar på sina datum. Funktionen är idempotent (`orsak: 'lika'`): egna kort med samma rubrik, sort och bokdel känns igen. UI:t (`KapitelTillKlasser`) förhandsvisar per klass och gör alla klasser i ett ångra-steg. Laborationer förs inte över.
- **Diagnosverktyget (Del 270)**: `diagnosOversikt` listar kapitlets delkapitel (lektioner, sista datum, diagnosen direkt efter), `forslagDiagnosPlatser(koder, varje, efterSista)` ger platserna och `laggInDiagnoser(s, amneId, kapitel, efterKoder, idag)` lägger in egna kort `u:dg<kapitel>-<kod>` av typen diagnos på passet efter delkapitlets sista lektion. Korten har `foljer: true` (de **följer lektionsföljden** — `arFastKort` är false, till skillnad från andra egna prov och diagnoser som ligger kvar på sitt datum) och `kapitel` (så att de inte ärver fel kapitel). Verktyget är idempotent: kommande egna diagnoser som inte längre är valda tas bort, namn rättas, och det som har varit, bokens diagnos och lärarens egna diagnoser rörs aldrig. Bokens diagnos efter sista delkapitlet räknas som slutdiagnos. `utkastTeoriRader(rader, u, bok, foreKapitel)`: utkastets första egna kort ärver kapitlet av lektionen före utkastet.
- **BAM per lektionstyp och per kapitel (Del 271)**: `BamMall.typ` (`BamTyp` = teori/diagnos/prov/laboration; äldre mallar utan typ: `mallensTyp` läser namnet). `bamTypFor(lektionstyp)` säger vilken sorts mall en lektion tar (test→diagnos, exam→prov, laboration→laboration, allt annat teori). **En mall används bara på sin egen lektionstyp och bara i sin ämnesgrupp** — `lektionensBam(s, ämnesnamn, datum, typ, egen?, plats?)` väljer i ordningen: lektionens egna delar → `BamOmfang` för delkapitlet → `BamOmfang` för hela kapitlet → `BamVal` på datumet (fälten `mallId`, `diagnosMallId`, `provMallId`, `labMallId`) → appens standard. `plats = { bokId, kapitel, avsnitt }` måste skickas med, annars syns inga kapitelval. `sattBamVal` och `sparaBamMall` vägrar fel typ; `sattBamOmfang`/`taBortBamOmfang` hanterar kapitelvalen; `bamFoljerText` ger texten "mallen ”X” (vald för kapitel 3 · 3.1)". `bamAvsnitt(grupp)` är avsnitten att bygga mallar av (matematik: Startuppgift 10, Läxförhör 10, Film 10, Genomgång 15, Arbete resten, Exit ticket 10, Avslutning 5). I studion frågar `varitSomAndras` (BamMallar.tsx) läraren innan ett kapitelval ändrar lektioner som har varit.
- Dyra, rena uträkningar sparas på objekten de beror på (`minne.ts`: `TrippelCache`, `delat`): `amnesPlan` (skolår + ämne + bok), `samlaSlots` (skolår + schema + klass), `helgdagar` (år), `foreslaBinogiFilmer` (bok + kapitel). Det som lämnas ut delas av alla anropare — kopiera (`[...x]`, `{ ...x }`) innan du sorterar, lägger till eller ändrar.
- En ny cache: nyckeln ska täcka **allt** resultatet beror på, och värdet ska gå genom `delat()`.
- I testerna är delade värden frysta (`test/setup.ts`) och `lasStruktur()` kontrollerar att strukturen inte ändrats på plats — ett `TypeError: Cannot add property …` eller "har ändrats på plats" betyder att koden muterar något delat.

## Ämnen, klasser och kalender (Del 245–246)

- **Ett ämne kan ha flera klasser** (`Amne.medKlassIds`, samläsning): ett ämne, en planering, ett pass — men passet står i alla klassernas scheman och kalendrar som t.ex. `8A+8B`. Fråga aldrig `a.klassId === klassId` när du menar "klassens ämnen": använd `amnenForKlass`, `amnetGallerKlass` och `handelseGallerKlass`. `klassId` är hemklassen (där elever, resultat och schemabrytande tid hämtas).
- **Kalendern visar schemat, inte bara planeringen**: ett ämne med schema men utan planering läggs ut som `oplanerad` ("Ingen planering"); `amnenUtanPlanering` pekar ut dem.

## Tester

Vitest i `packages/kernel/test/<modul>.test.ts`. Ett `describe` per funktionsområde, `it`-texten beskriver beteendet på svenska: `it('halvklass A/B slås ihop till ett tillfälle')`.

- **Fejkade namn i fixturer**: Testsson, Provlund, Övnegård, Anna Berg, Omar Ali. Riktiga elevnamn får aldrig committas.
- Testa gränsfall: tom lista, saknat värde (`null`), dubbletter, orört original.
- Kör `npx vitest run packages/kernel/test/<fil>.test.ts` under arbetet, hela sviten före leverans.

## Kvalitetskedjan före varje leverans

```
npm run lint        # eslint, I2
npm run typecheck   # tsc i alla paket
npx vitest run      # hela sviten
cd packages/studio && npx vite build
```

Alla fyra ska passera. Ett fallerande test rättas i sak — förväntningar ändras bara när beteendet medvetet ändrats, och då med en kommentar om varför.
