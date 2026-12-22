# Paket 1 - stabilno razvojno/testno izdanje

Grana: `package-1`. Anotirani tag: `package-1-v1.0.0`. Izvorni roditelj: `source/worker-v7.1-e2e` na `9abcfa0db5be46692c19d4194f2af70835a2b90a`. Postojeći `main` ostaje `2c6af5a97da26660b4d0ee9ced7617610fb9c9f7`. Ne prepisivati tag niti postojeće reference.

## Obim

- Astro statički frontend, vanilla TypeScript, Lora/Manrope, GSAP i Lenis, SR/EN.
- Postojeći custom kalendar i forma; stvarni ICS, mesečne cene i server quote.
- Samostalni `worker/car30-api-v8.3.2.mjs`; GET /rates, /calendar-rates, /quote i kontrolisani POST /inquiry.
- Ponovno računanje cene i dostupnosti, potpisan quote/price-confirmation tok, Turnstile hostname/action provera, native rate limiting.
- Sympl upit i dva nezavisna Resend email pokušaja. Nema automatske potvrde rezervacije ili obračuna avansa.

Frontend koristi Worker base `https://car30-api.marijana-zdravkovic01.workers.dev`. Trenutni javni demo je `https://marijanacreator.github.io/car30/sr/` (EN `/en/`). Ovaj release ne menja ni Worker ni demo.

## Struktura

| Putanja | Namena |
| --- | --- |
| src/ | Frontend, prevodi, forme, stilovi |
| public/ | Odobrene website fotografije, fontovi, licence |
| scripts/ | Build i regresije; live alat se ne izvršava |
| worker/ | Aktuelni v8.3.2 i istorijske verzije za regresije |
| archive/worker-diagnostics/ | Devet istorijskih engine/test fajlova, bez zavisnosti od roditeljskog workspace-a |
| docs/package-1/ | Važeća release dokumentacija i manifest |

`worker/car30-api.mjs` je ranija canonical v6 kopija koju dev bridge i neke regresije još koriste. To nije preporuka da se ona deployuje umesto v8.3.2. Istorijska dokumentacija izvan ovog foldera može opisivati tadašnje, više neaktuelno stanje.

## Integritet

SHA-256 kompletnog aktuelnog Workera:

`5163359ec2c4960f46dda70e6d813598160a982da46e7e7e2271a94d0ee5b025`

`.gitattributes` isključuje Git EOL normalizaciju da bi tačni hash-evi pregledanih Worker verzija i manifest ostali isti na svim platformama. Ne menjaju se sadržaj engine-a ili test očekivanja radi prolaska provera.

`whitespace=cr-at-eol` označava postojeći CRLF kao dozvoljen završetak reda pri Git proveri whitespace-a. Početni generički diff --check prijavio je CR kao trailing whitespace; ista provera sa ispravnim CRLF tumačenjem je prošla, bez uklanjanja bajtova iz source-a ili maskiranja stvarnih trailing razmaka.

Za svež checkout obavezan redosled je clean npm instalacija -> `node scripts/astro.mjs sync` -> TypeScript -> build -> regresije. `.astro` je namerno ignorisan i ponovo se generiše. Početna TypeScript greška pre sync-a je zaustavila pripremu; nastavak sa sync-om posebno je odobren, a zatim je provera prošla. Detaljne komande su u TEST-RESULTS.md.

`FILE-MANIFEST.sha256` pokriva sve fajlove release stabla osim samog manifesta. Ne uključuje instalirane pakete ili generisane build/test rezultate. Manifest ne tvrdi da je privatni deployovani Cloudflare artifact nezavisno preuzet i poređen; aktivna verzija i realni testovi su potvrđeni od vlasnice.

## Predaja

Rotacija tajne i tri isključene zastavice potvrđene su od vlasnice tokom pripreme izdanja 22.12.2026. Secret vrednosti nisu preuzimane. Sačuvati ograničenja, produkcijske blokere i operativne postupke; stabilan testni snapshot nije odobrenje za javno slanje.

`package-2` nije deo ove predaje. Tek posle verifikacije taga i zasebnog odobrenja može nastati iz `package-1-v1.0.0^{commit}`. Nema merge-a u main, force push-a ili deploymenta u ovom release postupku.
