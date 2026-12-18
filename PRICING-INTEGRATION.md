# ČAR 30 - povezivanje cena, lokalna implementacija

Nije izvršen produkcijski deployment. Slanje upita nije promenjeno.

## Serverska strana

Kompletan Worker v6 nalazi se u `worker/car30-api.mjs`. U odnosu na v5 dodat je GET `/calendar-rates?start=2027-01-01&end=2027-02-01`. `start` je prva uključena noć, `end` prva isključena noć. Endpoint dozvoljava 1-93 datuma po zahtevu (resursno ograničenje mesečnog prikaza, ne maksimum boravka).

Odgovor: `ok`, `calendar.start/end`, `currency`, `minimumNights`, `maximumGuests`, `seasonEndMode`, `prices[{date,amount,amountCents}]`. To su osnovne pojedinačne noćne cene pre korekcije za dužinu boravka.

`/calendar-rates` i `/quote` pozivaju istu funkciju `nightlyPrices`. Svi prioriteti tarifa, inclusive završetak, validacija i doplate/popusti ostaju na serveru. Ne postoji klijentski obračun niti zahtev po svakom datumu. Jedan mesečni zahtev pravi jedan Sympl GET. `/rates`, `/quote` i zaštićena dijagnostika su sačuvani.

## Lokalno testiranje pre objave Workera v6

Astro razvojni middleware `scripts/pricing-dev.mjs` obezbeđuje `/__pricing/calendar-rates` i `/__pricing/quote` samo pri `npm run dev`:

- Kalendar koristi aktuelni javni odgovor deployovanog v5 `/rates` i identičnu izvezenu serversku funkciju Workera v6.
- Obračun prosleđuje GET deployovanom v5 `/quote`.
- Nema API ključa, hardkodovanih tarifa ili simuliranih cena u ovoj putanji.
- TLS provera ostaje uključena; Node koristi Windows sistemske i ugrađene pouzdane sertifikate.

Ovo proverava integraciju lokalno, ali nije tvrdnja da je `/calendar-rates` već deployovan. Produkcijski build direktno koristi `https://car30-api.marijana-zdravkovic01.workers.dev`. Razvojni middleware nije deo statičkog sajta i ne radi na GitHub Pages-u.

## Frontend

`src/scripts/reservation-pricing.ts` upravlja zahtevima, validacijom ugovora, loading/error prikazom, ponovnim pokušajem i formatiranjem. Jedan zahtev po novom prikazanom mesecu; jedan /quote po kompletnom validnom periodu i broju gostiju. Kratki debounce, AbortController i redni broj zahteva sprečavaju zastarele rezultate čak i kada transport ignoriše abort.

`ReservationInquiry.astro` dodaje diskretan cenovnik i sažetak cene. `reservation-pricing.css` prilagođava ćelije mobilnom prikazu. `reservation.ts` prosleđuje promenu stanja, bez promene transporta upita.

Cene za prošle i zauzete noći ne prikazuju se. Dostupnost ostaje nezavisna i učitava se preko postojećeg ICS mehanizma. Greška cena ne menja zauzetost. Kod neuspešnog obračuna prethodna ponuda je sakrivena; nema zamenske ili izmišljene cene.

Minimalni boravak prikazuje se kao dve noći. Za jednu noć Worker vraća 422 i nema validne ponude. Postojeći mehanizam slanja upita namerno nije dodatno uslovljen ovom prezentacijom cene; serversko povezivanje validacije sa stvarnim slanjem ostaje zasebna faza.

## Provere

`npm run build`, `npm test`, `npx tsc --noEmit`.

Dodati su `scripts/check-pricing-client.mjs` i `scripts/check-worker-calendar.mjs`: identitet quote odgovora, integritet novčanih vrednosti, API/offline/JSON greške, nepotpun mesečni odgovor, trke i otkazivanje zahteva, jedna serija cena po mesecu i isti noćni iznosi u kalendaru i obračunu.

Browser SR/EN: stvarni podaci 11-14.01.2027 = 250 EUR; 18-20.01 = 140 + 35 = 175 EUR; 18-25.01 = 490 - 49 = 441 EUR. Proverena izmena broja gostiju, brzi uzastopni izbori, skrivanje stare ponude i greška za jednu noć. Mobilne širine 320, 375, 390, 430 i desktop 1440: bez horizontalnog prelivanja; vizuelno pregledani mobilni i desktop prikaz. Testiranje nije slalo upite ili rezervacije.

## Uputstvo za kasniju objavu Workera

1. Kopirati kompletan sadržaj Worker v6 fajla u Cloudflare editor.
2. Zadržati Secrets `SYMPL_API_KEY` i `DIAGNOSTIC_PASSWORD`.
3. Zadržati Text promenljivu `SEASON_END_MODE=inclusive`.
4. Objaviti Worker tek po odobrenju. Ne objavljivati frontend dok novi endpoint nije dostupan.
5. Browser GET `/calendar-rates?start=2027-01-01&end=2027-02-01` treba da vrati 31 datum; prema trenutnim tarifama 12. januar je 90 EUR, a 13. januar 70 EUR.
6. Proveriti postojeći `/quote?arrival=2027-01-11&departure=2027-01-14&guests=2` i /rates.

Politike i ograničenja v5 (nepotvrđene promocije/dinamičke tarife, doplate po gostu i potpunost API paginacije) ostaju ista. Ne preskaču se serverske greške kako bi se dobila prividno validna cena.
