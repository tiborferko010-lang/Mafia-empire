# 🩸 Podsvetie - Mafiánska Online Klikačka

Jednoduchá multiplayerová textová mafiánska klikačka postavená na Node.js, Express a čistom JavaScripte s integrovaným Admin Dashboardom.

## Štruktúra projektu
- `server.js` - Backend server, herná logika, API a správa hráčov
- `package.json` - Závislosti projektu
- `public/index.html` - Používateľské rozhranie a Admin Dashboard
- `public/style.css` - Vzhľad hry
- `public/app.js` - Klientská komunikácia so serverom

## Spustenie lokálne
1. Nainštaluj závislosti: `npm install`
2. Spusti server: `npm start`
3. Otvor v prehliadači: `http://localhost:3000`

## Admin Dashboard
Klikni na tlačidlo **Admin** v pravom hornom rohu hry. Predvolené heslo je nastavené v súbore `server.js` pod premennou `ADMIN_PASSWORD` (`boss123`).
