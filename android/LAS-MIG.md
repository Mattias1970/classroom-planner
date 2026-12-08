# SuperTeach för Android

Ett skal runt webbappen (`https://mattias1970.github.io/classroom-planner/studio/`). Det appen lägger till är larmen:
webbappen lämnar de kommande larmen till telefonen, som ställer dem som riktiga alarm. De går därför också när
telefonen är låst och appen är stängd — telefonen vibrerar (också i tyst läge), lektionen öppnas på låsskärmen och
lampan blinkar om det är valt.

## Bygga och installera

Appen byggs av GitHub (`.github/workflows/android.yml`) när något under `android/` ändras, eller för hand under
**Actions → Bygg Android-appen → Run workflow**. Den färdiga appen hamnar under **Releases → android-senaste**.

1. Öppna `https://github.com/Mattias1970/classroom-planner/releases/tag/android-senaste` i telefonen.
2. Tryck på `SuperTeach.apk` och tillåt installationen (telefonen frågar om appar från webbläsaren får installeras).
3. Öppna SuperTeach, tillåt meddelanden och tryck på **Hämta från GitHub** — appen har sitt eget lagringsutrymme,
   skilt från Chrome.

## Inloggning med fingeravtryck (Del 292)

Appen är låst när den öppnas och när den har legat i bakgrunden längre än en minut. Telefonens skärmlås (PIN eller
mönster) fungerar som reserv, så att appen alltid går att öppna. En låst app visar bara lektionen som ett larm har
öppnat — med initialer men utan namn.

GitHub-inloggningen (token) ligger kvar i appen. Den tas bara bort när det har gått mer än sex månader mellan två
inloggningar med fingeravtrycket. GitHub kan dessutom själv stänga en token: välj **No expiration** när den skapas,
och tänk på att GitHub tar bort en token som inte har använts på ett år.

## Uppdateringar (Del 292)

Appen tittar själv efter en nyare version varje gång den öppnas (högst var femtonde minut) och frågar innan den uppdaterar. Knappen **Sök efter uppdatering av appen** i Översikt söker direkt. Det går också att installera den nya versionen från Releases-sidan över den gamla — inloggning och data ligger kvar. Första gången ber
Android om lov att låta SuperTeach installera appar. Webbappens innehåll uppdateras av sig självt.

## Den fasta signeringsnyckeln — görs en gång

Android installerar bara en uppdatering som är signerad med samma nyckel som den installerade appen. Utan en fast
nyckel kan en uppdatering därför kräva att appen avinstalleras, och då försvinner inloggningen. Gör så här en gång,
helst innan appen installeras första gången (kommandona står också i leveransen av Del 292):

1. Skapa nyckeln med de tre PowerShell-kommandona. Den hamnar i `superteach-nyckel.p12` i din hemmapp — spara filen.
2. Det sista kommandot lägger nyckeln som text i urklipp.
3. Öppna repot på GitHub → **Settings → Secrets and variables → Actions → New repository secret**.
   Namn: `ANDROID_NYCKEL`. Klistra in texten som värde och spara.
4. Kör **Actions → Bygg Android-appen → Run workflow**.

Nyckeln finns aldrig i repot — bara som hemlighet hos GitHub och som fil hos dig.

## Påminnelse om utskrifter (Del 317)

De dagar som har lektioner med startuppgift (eller material till en grupp) ställer appen ett larm på morgonen —
07:30 som standard, och senast en halvtimme före första lektionen. Meddelandet säger vad som ska skrivas ut och hur
många ex av varje version: grön till stödgruppen och Riskzon, blå till klassen, röd till högre nivå. Fäll ut
meddelandet för att se alla rader. Ett tryck öppnar Översikt med kortet **Skriv ut före lektionerna**, där filerna
öppnas på GitHub. Klockslaget ändras, eller påminnelsen stängs av, under **Larm i mobilen → Påminn om utskrifter**.

## Grupperna i lektionen (Del 318)

När en lektion är öppen (larmet har gått, eller ett pass är öppnat från schemat) visar **ett varv medsols med fingret**
de differentierade grupperna: först det gemensamma ur klassens planering (lektionen, målen, genomgången, materialet,
tavlans tider), sedan Grön 🟢 (stöd), klassen 🔵 och Röd 🔴 (högre nivå) med arbete, material, antal elever och startuppgiftens version.
**Ett varv motsols** går tillbaka till tavlan. Samma byte finns som knapparna Tavlan / Grupperna under rubriken, och
telefonen vibrerar kort vid bytet. Varvet kan ritas var som helst i lektionen, utom på initialerna (där håller man
fingret för att se namnet). Det här ligger i webbappen — appen behöver inte byggas om för det.

## Bra att veta

- Under **Larm i mobilen** i Översikt står det om telefonen saknar någon rättighet som larmen behöver.
- En liten klocksymbol visas i telefonens statusfält medan larm är ställda — så ser Android till att de går på minuten.
- Saknas hemligheten `ANDROID_NYCKEL` signeras appen med en tillfällig nyckel som GitHub sparar i sin cache. Den kan
  försvinna, och då måste appen avinstalleras före nästa uppdatering.

## Filerna

| Fil | Gör |
|---|---|
| `MainActivity` | Visar webbappen och säger till den när ett alarm har gått |
| `LarmBro` | Bron som webbappen anropar (`window.SuperTeachAndroid`) |
| `Larm` | Ställer, sparar och ställer om larmen |
| `LarmMottagare` | Tar emot ett alarm: vibration, meddelande, låsskärm, lampa |
| `StartMottagare` | Ställer om larmen efter en omstart |
| `Inloggning` | Fingeravtrycket, låset och tiderna för de senaste inloggningarna |
| `Uppdatering` | Tittar efter en ny version, frågar och installerar |
