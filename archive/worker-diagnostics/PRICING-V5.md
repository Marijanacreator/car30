# ČAR 30 - Worker v5

Pripremljeno za pregled i lokalno testiranje. Nije izvršen deployment.
Kompletan kod: `car30-api-v5.mjs`; ista verzija za kopiranje: `car30-api-v5.txt`.

## Endpointi

- `GET /rates`: postojeći parser, prošireni podaci i kompatibilna lista tarifa.
- `GET /diagnostics/rates`: postojeća privremena dijagnostika sa Basic prijavom.
- `GET /quote?arrival=2027-02-01&departure=2027-02-04&guests=2`: obračun bez kreiranja bilo kakvog zapisa.

Parametri moraju biti navedeni tačno jednom. Datumi su YYYY-MM-DD, gosti ceo broj 1-3.
Datum odlaska nije naplaćena noć. Datumi se obrađuju kao UTC kalendarski dani.

## Podešavanja

- Secret `SYMPL_API_KEY`: postojeći ključ, ne upisivati u kod.
- Secret `DIAGNOSTIC_PASSWORD`: postojeća privremena lozinka.
- Obična runtime promenljiva `SEASON_END_MODE`: postaviti na `inclusive` u Cloudflare Settings > Variables and Secrets (tip Text, nije Secret). Vlasnica je praktično potvrdila ovaj režim za standardne sezonske tarife. Implementacija već podržava režim; algoritam nije menjan. Bez podešavanja i dalje ostaje zaštitni režim `unconfirmed`.

Bez potvrđenog završetka, obračun odbija boravak koji uključuje noćenje tačno na završnom datumu relevantne sezonske tarife (HTTP 409, `SEASON_END_SEMANTICS_UNCONFIRMED`). Odlazak na taj datum sam po sebi nije problem jer nije noćenje.

Praktični test vlasnice: dolazak 11.01.2027, odlazak 14.01.2027, dva gosta. Novogodišnja tarifa do i uključujući 12.01: 90 EUR. Zimska od 13.01: 70 EUR. Noćenja 11, 12. i 13. januara: 90 + 90 + 70 = 250 EUR, bez procentualne korekcije za tri noći. Potvrda se odnosi na testirane standardne sezonske tarife; ne dokazuje semantiku promocija i drugih vrsta tarifa.

Metapodatak `/rates` `capabilities.dateBoundarySemantics` sada prati stvarnu runtime varijablu. `dateBoundaryVerification` beleži opseg potvrde vlasnice. Sam metadata update nije potreban da već objavljeni v5 računa inclusive: za to je dovoljna runtime promenljiva. Cloudflare može tražiti Save and Deploy za aktivaciju promenjene konfiguracije; to izvršava vlasnica, nije automatski izvršeno.

## Pravila vlasnika

EUR, kategorija `default`, minimum 2 noći, najviše 3 gosta. Svaka noć koristi standardnu sezonsku cenu ili osnovnu cenu. Vikend, nedeljne i mesečne cene iz API-ja se ne primenjuju. Sympl minimum/maximum/maxguests ostaju sačuvani u /rates, ali /quote koristi novoodobreni ukupni minimum i kapacitet vlasnika. Nema posebnog maksimuma boravka kao poslovnog pravila.

Dve noći: +25%; 3-6: 0%; 7-13: -10%; 14+: -15%. Jedna korekcija celog zbira. Računanje u celim centima (BigInt), korekcija zaokružena jednom na najbliži cent, polovina naviše. Numeričke cene sa više od dve decimale se odbijaju umesto tihog zaokruživanja.

## Ograničenja i greške

- Više relevantnih standardnih tarifa za istu noć: `OVERLAPPING_SEASONAL_TARIFFS` (409).
- Relevantna promocija: `PROMOTION_RULES_UNCONFIRMED` (409), jer njen prioritet nije odobren.
- Relevantna dinamička tarifa: `UNSUPPORTED_TARIFF_TYPE` (409).
- Posebne dnevne cene ili doplate po gostu: odbijanje dok se ne definišu pravila; nema izmišljanja njihovog obračuna.
- Neprepoznata nova polja: `UNMAPPED_TARIFF_FIELDS`; nema tihog ignorisanja.
- Nedostajuća ili null cena za izabranu noć: `MISSING_TARIFF_DATA`. Nula ostaje stvarna vrednost.
- Konflikt eksplicitno vraćene valute i konfiguracije EUR: `TARIFF_CURRENCY_CONFLICT`.
- Jedan zahtev ograničen je na 10.000 noćenja radi veličine per-night JSON odgovora (HTTP 413). To je tehnička zaštita, ne maksimalan boravak apartmana.
- API koristi jedan podrazumevani GET. Paginacija nije automatski uvedena jer testirani limit/skip nisu promenili rezultat. Potpunost serverovog skupa nije garantovana.
- Dostupnost nije proveravana ovim endpointom: `availabilityChecked: false`. Ponuda nije rezervacija i ne kreira upit.
- Timeout 15 s, ograničeno čitanje API odgovora, postojeći CORS, ručna obrada redirect-a bez prosleđivanja ključa.

## Lokalni testovi (PowerShell)

```powershell
Set-Location 'D:\Marijana\00000 DRAGAN APARTMAN\worker-diagnostics'
node --check .\car30-api-v5.mjs
node .\check-pricing-v5.mjs
```

Testovi koriste simulirane API odgovore, bez ključa i bez poziva Sympl-u. Očekuje se PASS za 47 slučajeva, uključujući navedenu regresiju od 250 EUR i proveru runtime metapodataka.

## Test nakon zasebno odobrenog deploymenta

```powershell
$result = Invoke-RestMethod 'https://car30-api.marijana-zdravkovic01.workers.dev/quote?arrival=2027-02-01&departure=2027-02-04&guests=2'
$result.quote | ConvertTo-Json -Depth 12
```

Za ovu URL adresu koristimo stvarne tarife koje Sympl tada vrati. Ako su sve tri noći po 60 EUR, subtotal i total su 180 EUR; korekcija je nula.

Očekivani primeri u lokalnom testu za osnovnu cenu 60 EUR: 2 noći=150, 3=180, 6=360, 7=378, 13=702, 14=714 EUR. Te cene su isključivo fixture testa, nikada hardkodovane tarife Workera.
