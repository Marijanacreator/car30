# Worker v8.1 - HTML email za Dragana

Kompletan kod: `car30-api-v8.1.mjs`. Kopija za Cloudflare editor: `../../worker-diagnostics/car30-api-v8.1.txt`.

## Obim izmene

U odnosu na v8 promenjeni su samo oznaka verzije (`inquiry-email-v8.1`) i funkcija za prezentaciju emaila `ownerEmail`. Automatizovana provera poredi ostatak kompletnog koda i potvrđuje da je identičan. V8 je sačuvan byte-for-byte; SHA-256 ostaje `F6BC7BBC4CC33C38C94748B76D90E57BCD9B4BE5C83D11EB6EA7748EC9F2446F`.

Nisu menjani validacija upita, Pricing Engine, dostupnost, tokeni, Sympl/Resend endpointi, timeout, logovanje, email flag, CORS, frontend odgovori ili način slanja. Subject, primalac, pošiljalac i plain-text alternativa ostaju isti. Nema pravila avansa.

## Šablon

- Zaglavlje: `ČAR 30 | REZERVACIJE`, naslov `Novi upit za boravak`.
- Svetlobež pregled: datumi u dve kolone, broj noćenja i gostiju, veliki UKUPNO i primenjena korekcija samo ako postoji. Popust je diskretno zelen, doplata tamnosmeđa.
- Podaci gosta: ime i prezime, klikabilni email i telefon kada su bezbedni za generisanje kontaktnog linka.
- Detaljan obračun: međuzbir, korekcija i ukupno samo kada postoji korekcija; inače samo UKUPNO. Ova promena je isključivo u HTML-u, ne u plain-text poruci ili obračunu.
- Originalna poruka sa očuvanim prelomima i postojeće napomene o informativnoj ceni i nepotvrđenoj rezervaciji.

## HTML i sigurnost

Raspored koristi HTML tabele, `width=100%`, maksimalnu širinu 560 px, centriranje, cellpadding/cellspacing atribute i inline CSS. Outlook desktop dobija uslovni MSO omotač širine 560 px. Mobilni prikaz koristi raspoloživu širinu, bez fiksne minimalne širine; dva datuma dele prostor 50/50. Tekst i kontaktne adrese imaju pravila za prelamanje dugih vrednosti. Kompaktni razmaci i sistemski Arial/Georgia ne zahtevaju spoljne fontove. Nema slika, skripti, stilskih fajlova ili novih zavisnosti.

Svi korisnički podaci ostaju HTML-escaped. `mailto:` koristi samo jednostavnu ASCII email adresu sa proverenom strukturom, bez uzastopnih tačaka, a local/domain delovi su URL-encoded i zatim attribute-escaped. `tel:` se generiše samo iz proverenog formata telefona sa 6-15 cifara; razmaci, zagrade i crtice se uklanjaju samo iz linka, dok prikaz zadržava originalni validirani broj. Nestandardne adrese ostaju bezbedno prikazan tekst umesto rizičnog linka. Time nije promenjeno prihvatanje podataka u postojećoj serverskoj validaciji.

## Testiranje

```powershell
npm run test:worker-v8.1
npm run test:worker-v8
npm test
npx tsc --noEmit
```

Rezultati:

- Sintaksna provera v8.1: prošla.
- 45 postojećih scenarija upita nad v8.1: prošlo.
- 38 email scenarija nad v8.1: prošlo, uključujući svih 33 v8 scenarija i dodatne provere neizmenjenog v8, ograničenog diff-a, širine/tabela/inline stilova, bezbednih linkova, odsustva spoljnih resursa, identične plain-text alternative i uslovnih obračunskih redova.
- V8 regresija: 45 inquiry i 33 email scenarija prošlo.
- Postojeći kompletan `npm test` i TypeScript: prošli.

Sve mrežne operacije testova su simulirane. Nema stvarnih upita, emailova, deploymenta, push-a ili promena Cloudflare konfiguracije.

## Lokalni primeri sa sintetičkim podacima

- `../test-results/email-v8.1/discount.html` - sedam noći, popust 10%, ukupno 441 EUR.
- `../test-results/email-v8.1/surcharge.html` - dve noći, doplata 25%, ukupno 175 EUR.
- `../test-results/email-v8.1/none.html` - tri noći, bez korekcije, ukupno 210 EUR.
- `../test-results/email-v8.1/plain-text.txt` - neizmenjena tekstualna alternativa.

Ovo su generisani lokalni HTML primeri, ne poslati emailovi. Struktura i sadržaj provereni su automatizovano; stvarni Gmail/Outlook/mobile prikaz nije praktično verifikovan. Outlook može različito prikazivati tipografiju i prelamanje, pa kasniji odobreni test u konkretnim email klijentima ostaje potreban.

Konfiguracija i operativna ograničenja iz `EMAIL-V8.md` ostaju isti: email obaveštenja su podrazumevano isključena, Resend prihvatanje nije dokaz isporuke i nema automatskog ponavljanja zahteva.
