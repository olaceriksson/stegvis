# Stegvis – löparapp

En webbapp på svenska som bygger ett träningsupplägg för löpning utifrån din form, dina skador, ditt mål och din tid.

- **Frågeguide** om hälsa, löpbakgrund, skador, mål och tillgänglig tid.
- **Plan vecka för vecka** med faser (gång–löp, grund, uppbyggnad, specifik, nedtrappning), lugna pass, långpass, kvalitetspass och styrka.
- **Skadeförebyggande regler:** långpasset ökar högst 10 % mot de senaste fyra veckorna, volymen ökar 5–8 % per vecka, lättare vecka var 3:e–4:e vecka, cirka 80 % lugn löpning, styrkeövningar för dina skadeområden.
- **Logg och anpassning:** logga ansträngning och smärta, appen föreslår när du ska hålla igen.
- **Passtimer** med röst, pip och vibration för alla passtyper.
- **Installerbar** på hemskärmen och fungerar offline.

All data sparas lokalt i webbläsaren.

## Filer

| Fil | Innehåll |
| --- | --- |
| `plan.js` | Träningsmotorn: bedömning, planbygge, styrkeprogram, tidssegment, anpassning |
| `app.js` | Gränssnittet: frågeguide, veckovy, översikt, styrka, profil |
| `timer.js` | Passtimern |
| `index.html` | Sidan och all CSS |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offlinestöd och hemskärmsikon |

## Köra lokalt

```bash
python3 -m http.server 8765
```

Öppna sedan http://localhost:8765.

Stegvis ger generella träningsråd och ersätter inte vård.
