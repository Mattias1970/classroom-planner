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

## Bra att veta

- Appen signeras med en nyckel som GitHub sparar mellan byggena. Har inget byggts på länge görs en ny nyckel; då
  vägrar telefonen uppdatera och appen måste avinstalleras först. Datan finns kvar på GitHub.
- Under **Larm i mobilen** i Översikt står det om telefonen saknar någon rättighet som larmen behöver.
- En liten klocksymbol visas i telefonens statusfält medan larm är ställda — så ser Android till att de går på minuten.

## Filerna

| Fil | Gör |
|---|---|
| `MainActivity` | Visar webbappen och säger till den när ett alarm har gått |
| `LarmBro` | Bron som webbappen anropar (`window.SuperTeachAndroid`) |
| `Larm` | Ställer, sparar och ställer om larmen |
| `LarmMottagare` | Tar emot ett alarm: vibration, meddelande, låsskärm, lampa |
| `StartMottagare` | Ställer om larmen efter en omstart |
