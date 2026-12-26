# Huis Hennops: kalender en kamerkies

Twee bladsye wat op GitHub Pages loop en Firebase (Realtime Database + Auth) gebruik:

- `index.html`: die kalender en ledeportaal (events, opkoms met QR, blogs, profiele, HK-gereedskap).
- `kamers.html`: die kamerkies. `kamers.html?demo=1` wys 'n demo met voorbeelddata (HK-kode `1234`).

## Lêers

| Lêer | Wat dit doen |
|---|---|
| `shared.js` | Firebase-opstelling, `isHK()` en klein hulpfunksies wat albei bladsye gebruik. Verander dit net hier. |
| `ics.js` | Maak kalenderlêers en besluit wat oriëntering is. |
| `tools/maak-ics.mjs` | Maak `hennops.ics` en `hennops-orientering.ics` vir die foon se kalender. Loop elke uur op GitHub (`.github/workflows/kalender.yml`). |
| `rooster-lees.js` | Lees Akademia se klas- en HA-roosters uit die PDF's. |
| `tema.js` | Donker modus en groter letters: stel dit voor die bladsy teken. Kleure staan in `brand.css`. |
| `veilig.js` | Sif vir data uit die databasis: gooi HTML-kode weg wat iemand in sy eie rekords versteek. |
| `brand.css` | Die Hennops-handelsmerk: kleure (Sand, Roes, Groen, Diepgroen, Donkerblougroen) en Futura/Jost. Verander kleure net hier. |
| `sw.js` | Service worker: hou die app se lêers op die foon sodat dit vinnig en sonder sein oopmaak. Verhoog `WEERGAWE` as jy die lêerlys verander. |
| `manifest.json` | Laat mense die app op hul tuisskerm sit. |
| `assets/` | Prente (logo's, kentekens, terreinkaarte). Hulle was voorheen as teks in die HTML ingebou. |
| `database.rules.json` | Die Firebase-reëls: die enigste slot op die data. |
| `tests/rules.test.js` | Toetse vir die reëls. Loop op GitHub by elke push (`.github/workflows/toets.yml`). |

## Firebase-reëls

**Belangrik:** `database.rules.json` is uit die kode afgelei, nie uit die Firebase-konsole gekopieer nie.
Voor jy dit ontplooi:

1. Kopieer die huidige reëls uit die Firebase-konsole (Realtime Database → Rules) en vergelyk.
2. Hou wat die konsole het en hierdie lêer nie (of andersom) waar dit reg is, en laat die toetse slaag.
3. Ontplooi net van hier af: `npx firebase deploy --only database`.

Van nou af word reëls net hier verander, nie in die konsole nie.

## Toetse plaaslik

Het Node 20+ en Java 11+ nodig.

```
npm install
npm test
```
