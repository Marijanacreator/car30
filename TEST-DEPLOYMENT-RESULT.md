# Test deployment - 18.12.2026.

Odobren test deployment frontenda. Worker nije ponovo deployovan niti izmenjen.

- Prethodni Pages commit za povratak: 73cfdc8429221ca2bd8d248b9aa429dc8d7a7c32.
- Objavljeni commit: 74c6f0529864b9179e76487305155eb7746702b8.
- GitHub Pages run 50178856135: completed/success.
- Link: https://marijanacreator.github.io/car30/sr/ (EN: /car30/en/).
- Objavljena su samo četiri pripremljena fajla: sr/index.html, en/index.html, novi CSS i ReservationInquiry JS. Postojeće slike/fontovi su ponovo upotrebljeni, bez promena dizajna ili poslovne logike. Nepotrebne lokalne fotografije nisu uploadovane.

## Provere

- Javni /rates, /calendar-rates i /quote: HTTP 200, ok=true, rates-calendar-v6, ispravan Access-Control-Allow-Origin za GitHub Pages. Bez API ključa u zahtevima.
- /calendar-rates za januar: 31 datum. Zbir noći 18. i 19. januara odgovara quote međuzbiru: 140 EUR. Doplata 25% = 35 EUR, ukupno 175 EUR.
- Javni SR browser: prikaz 70 EUR za 18. januar, izbor 18-20. januar daje 175 EUR. Produžavanje na 25. januar čuva dolazak i prikazuje 7 noći, 490 EUR, popust 49 EUR, ukupno 441 EUR.
- Javni EN browser, širina 390px: iste aktuelne cene i obračun 175 EUR, poseban Check-out datum, bez horizontalnog prelivanja.
- Tehnička Sympl/lokalna poruka nije prisutna u objavljenom UI; uputstva za novi izbor i zvezdica su prisutni.
- Produkcijska forma nema data-sympl-local. Test sa sintetičkim podacima i klikom na Pošaljite upit završava porukom: Upit je spreman za pregled. Podaci nisu poslati i rezervacija nije kreirana. Produkcijska grana prekida izvršavanje pre sendInquiry; slanje nije aktivirano. Nije kreirana rezervacija.

Frontend namerno poziva /calendar-rates i /quote; /rates je zasebno provereni administrativni/podatkovni endpoint i nije dodat nepotreban poziv iz UI. Provera je izvršena u browseru sa mobilnim viewportom; test na fizičkom telefonu ostaje korisnički acceptance test.
