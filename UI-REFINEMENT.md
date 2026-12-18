# ČAR 30 - lokalna UI/UX optimizacija, 18.12.2026.

Izmene nisu objavljene. Javni sajt ostaje na prethodno odobrenoj testnoj verziji.

## Izmene

- Mobilni hero: CTA poravnat sa opisom, razmak povećan na 28-44 px u zavisnosti od visine ekrana (na 844 px visine izmeren 33,75 px). Posebna korekcija za niske ekrane; desktop split, fotografija i tipografija ostaju isti.
- Mobilni kalendar: ćelije visoke 66 px, cena najmanje 12 px, datumi 16 px. Oznaka odjave je svetla sa obrubom, bez cene noćenja. SR oznaka u ćeliji je „Odjava“ da bi stala i na 320 px; naziv polja i pristupačni opis nisu menjani. EN „Check-out“ može se prelomiti u dva reda.
- Crvena je samo zvezdica ispred tri napomene; tekst ostaje neutralan. Zvezdica uz noćne cene pojavljuje se samo kada su cene uspešno učitane, ne uz greške ili loading tekst.
- Osvežavanje i brisanje imaju male outline SVG ikonice, tekstualne oznake i mobilne dodirne zone od 48 px. Nema novih biblioteka.
- Ukupna cena ima jaču hijerarhiju. Na mobilnom je uz postojeći sažetak datuma i broja noći ispod kalendara. Isti ukupan iznos nije ponovljen u detaljnom mobilnom obračunu. Na desktopu ostaje u obračunu u desnoj koloni.
- Sažetak koristi već prihvaćen odgovor istog /quote zahteva: nema dodatnog API poziva, lokalnog računanja ili tarifnih pravila. Pri novom periodu/gostima odmah se sakriva do novog uspešnog odgovora; reset i greška ga takođe uklanjaju.
- Mobilni footer: manje vertikalnog praznog prostora, navigacija u dve kolone, kontaktna celina i rezervacija poravnati. Kontaktne veze ostaju dostupne. Desktop raspored footera je sačuvan.

## Provere

SR/EN: 320, 360, 375, 390, 430, tablet 768 i desktop 1440 px. Na svim testiranim širinama nema horizontalnog prelivanja; cene i oznake staju u ćelije. Dodatno je proverena stvarna širina teksta „Odjava“ na 320 px pomoću DOM Range-a. Na 320×568 px mobilni hero naslov ostaje ispod navigacije, CTA unutar hero sekcije, razmak opis/CTA je 24 px.

Footer na 390 px je približno 627 px visok, sa kontaktom i rezervacijom unutar širine ekrana. Fiksna navigacija, naslov meseca i fokusirani datumi su vizuelno pregledani posle punog učitavanja stranice. Anchor/fokus kontakt i rezervacija ostaju dostupni. Provera je u browser viewportima, ne na fizičkom uređaju.

Funkcionalne browser provere sa stvarnim GET podacima:

- 18-20.01.2027: 2 noći, 140 + 35 = 175 EUR.
- Produžavanje na 25.01: dolazak ostaje 18.01, 7 noći, 490 - 49 = 441 EUR.
- Skraćivanje ponovo na 20.01, zatim produžavanje do 05.02: dolazak ostaje isti; noći 01-04.02 su označene, 05.02 je odjava, ukupno 1071 EUR.
- Pokušaj proširenja perioda 08-10.01 do 14.01 preko zauzetih noći 11-13.01 čuva prethodni izbor i daje jasnu poruku. Direktne zauzete noći su onemogućene.
- Reset uklanja datume, izabrane ćelije i mobilni sažetak.
- Jedna noć daje grešku minimalnog boravka bez stare cene ili validnog sažetka. Promena broja gostiju sakriva sažetak do ažuriranja.
- SR i EN prikazuju isti iznos 175 EUR sa odgovarajućim lokalnim formatom. Crvene zvezdice i neutralni tekst provereni computed stilovima.

Automatske provere: `npm run build`, `npm test` (šest grupa), `npx tsc --noEmit`, `node scripts/check-deployment.mjs` - prolaze. Obuhvaćeni su izbor datuma, ICS dostupnost, checkout granice, HTTP/timeout greške, zastareli odgovori i zaštite produkcijske forme. Nije poslat stvarni upit.

Worker nije menjan: SHA256 ostaje 329F5B67BEA44B5ADBF6379A9B956E80E99650CB58AE096E09C15C2FF5335BE0. API URL-ovi, Pricing Engine, tarifa/pravila i mehanizam slanja su sačuvani. Produkcijska zaštita `import.meta.env.DEV` i prekid pre `sendInquiry` ostaju isti. Lokalna development forma i dalje ima prethodno postojeću mogućnost realnog slanja; u ovoj vizuelnoj proveri submit nije korišćen.

## Screenshotovi

- [Mobilni hero, SR 390](test-results/ui-refinement/mobile-hero-sr-390.jpg)
- [Mobilni kalendar i sažetak, SR 390](test-results/ui-refinement/mobile-calendar-sr-390.jpg)
- [Mobilni kalendar, EN 320](test-results/ui-refinement/mobile-calendar-en-320.jpg)
- [Mobilni footer, SR 390](test-results/ui-refinement/mobile-footer-sr-390.jpg)
- [Desktop kalendar i obračun, SR 1440](test-results/ui-refinement/desktop-calendar-sr-1440.jpg)
- [Sačuvan desktop hero, SR 1440](test-results/ui-refinement/desktop-hero-sr-1440.jpg)
- [Merenja responsive matrice](test-results/ui-refinement/responsive-checks.json)
