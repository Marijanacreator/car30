# Povezivanje rezervacione forme sa Workerom v7.1

Implementirano lokalno, bez deploymenta i bez stvarnih POST zahteva. Worker kod i produkciona konfiguracija nisu menjani.

## Tok forme

- GET `/quote` i dalje koristi postojeći cenovni prikaz i razvojni GET bridge. Dodatno se u memoriji čuvaju `quoteToken` i rok važenja. Token se ne stavlja u URL, logove ili trajno skladište.
- Nova transportna funkcija `src/scripts/worker-inquiry.ts` šalje tačno jedan POST na `https://car30-api.marijana-zdravkovic01.workers.dev/inquiry`. Forma više ne koristi direktno slanje na javni Sympl endpoint. Ne šalje klijentske iznose, samo kontakte, period, broj gostiju i potpisani token.
- Bez važećeg obračuna za izabrani period i broj gostiju slanje se ne pokreće. Istek tokena proverava Worker, koji vraća svež obračun za potvrdu.
- `PRICE_CHANGED`, `QUOTE_EXPIRED` i `PRICE_CONFIRMATION_REQUIRED` prikazuju novi obračun u oba postojeća prikaza, bez brisanja podataka gosta. Pojavljuje se eksplicitna potvrda putem checkbox-a. Potreban je novi klik na slanje; tek tada se šalju novi token i `confirmPrice: true`. Nema automatskog POST-a.
- Promena datuma ili broja gostiju uklanja prethodnu potvrdu. Automatsko osvežavanje dostupnosti ne zamenjuje obračun koji čeka saglasnost.
- Tokom slanja dugme je onemogućeno, kontaktna i datumska polja su read-only, broj gostiju zaključan; kontroler dodatno proverava stanje `pending`. Rok klijentskog čekanja je 60 sekundi, duži od ukupnih postojećih Worker upstream rokova.
- Obrađeni su zauzeti termini, nevalidni podaci, nevažeći token i nedostupni servisi. Podaci ostaju uneti.
- Uspešna poruka potvrđuje prijem upita, izričito navodi da rezervacija još nije potvrđena.
- Mrežna greška, timeout, nečitljiv odgovor ili nepoznat ishod zaključavaju slanje u toj otvorenoj stranici i traže proveru sa domaćinom. Konzervativno se isto radi i za upstream odbijen odgovor koji ne potvrđuje `not_sent`. Nema automatskog ponavljanja.
- Postojeći kalendar, kontrola dostupnosti, dizajn i SR/EN tekstovi ostaju očuvani. Dodata je samo diskretna potvrda cene koja se prikazuje po potrebi, sa prilagodljivim tekstom i klikabilnom labelom za telefon.

## Zaštita testnog okruženja

Postojeći `import.meta.env.DEV` / `data-sympl-local` uslov ostaje aktivan. Lokalna razvojna forma koristi Worker POST tok. Produkcijski statički build i dalje ne prosleđuje upite. Njegovo buduće uključivanje zahteva posebnu odobrenu izmenu; sadašnji zadatak ne objavljuje niti aktivira javno slanje. Nijedan API ključ nije potreban frontendu.

## Uzrok i ispravka putanje fonta

GitHub build namerno koristi URL `/car30/fonts/...`, dok se datoteka na disku nalazi u `dist/fonts/...`. Ranija statička provera pogrešno je tražila `dist/car30/fonts/...`. To nije bio nedostajući font.

`scripts/build-pages.mjs` sada beleži mount putanju u `dist/.pages-base`. `scripts/check.mjs` pri proveri disk datoteka uklanja taj prefiks, odnosno koristi `PAGES_BASE_PATH` ako je eksplicitno zadat. Običan lokalni build koristi `/`. Nisu menjani fontovi, njihovi URL-ovi niti tipografija.

## Automatizovane provere

- `npm run build`: uspešan lokalni build.
- `npx tsc --noEmit`: bez grešaka.
- `npm test`: kompletan skup prolazi i za lokalni build i za Pages build sa `/car30/`.
- `node scripts/check-deployment.mjs`: prolazi za `/` i `/car30/`; provereni API URL-ovi, odsustvo server tajni i razvojnog middleware-a u javnom buildu, zaštita forme i postojeće datoteke fontova/ostalih resursa.
- Novi `scripts/check-worker-form.mjs` koristi postojeći esbuild iz projektnih zavisnosti, bez novih biblioteka. Transport i stvarni kontroler forme testirani su simuliranim odgovorima u minimalnom DOM okruženju: SR/EN, token iz GET odgovora, promena i istek cene, neoznačena/označena potvrda, očuvanje originalne poruke, oba ukupna iznosa, novi period, sprečavanje dvostrukog klika i ponovljenog prihvaćenog upita, zaključavanje nepoznatog ishoda, validaciona/servisna greška i zauzet termin. Test produkcijskog kontrolera potvrđuje nula POST poziva.
- Postojeći testovi datuma, direktnog istorijskog Sympl payload-a, ICS dostupnosti, pricing klijenta i Worker kalendara ostaju u skupu. Istorijski `sympl-inquiry.ts` i njegovi testovi su sačuvani; forma ne poziva njegovu funkciju za slanje.

## Preostala ograničenja

Nije izvršen stvarni end-to-end test sa produkcionim Workerom ili Sympl-om, niti novo slanje upita. Nije obavljena vizuelna provera u stvarnom mobilnom browseru u ovom zadatku; automatizovani UI test je DOM simulacija, a ne provera fizičkog telefona. Postojeći responsive raspored nije menjan.

Zaštita od duplikata je u memoriji otvorene stranice. Reload, druga kartica ili drugi uređaj nisu obuhvaćeni trajnom idempotency evidencijom. Nakon nepoznatog ishoda ne treba osvežiti stranicu radi ponovnog slanja bez prethodne provere sa domaćinom. Ovo ne uvodi trajnu serversku deduplikaciju niti atomsku rezervaciju datuma.

Nije implementirana email integracija, nisu menjani Pricing Engine, poslovna pravila, Worker niti konfiguracija produkcije.
