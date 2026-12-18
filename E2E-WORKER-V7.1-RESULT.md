# ČAR 30 - lokalni end-to-end test Workera v7.1

## Rezultat koji je potvrdila Marijana

Marijana je potvrdila uspešan stvarni test lokalne rezervacione forme: upit je evidentiran u Sympl-u, a obračun i poslati podaci su ispravni. Potvrđen ukupan iznos: **441 EUR**.

Ovo je korisnička potvrda izvršenog testa, a ne novi POST izvršen tokom pripreme deploymenta. Period boravka, kontaktni podaci, Inquiry ID i vreme prijema nisu dostavljeni uz ovu potvrdu i nisu pretpostavljeni niti objavljeni. Prijem upita ne predstavlja potvrđenu rezervaciju.

## Stanje za testno objavljivanje

- Sačuvan frontend tok za Worker v7.1: token obračuna, eksplicitna potvrda promenjene/istekle cene, obrada grešaka i nepoznatog ishoda, sprečavanje dvostrukog klika, SR/EN podrška.
- Javni produkcijski build zadržava zaštitu: stvarno slanje upita isključeno je pomoću postojećeg DEV uslova. Nije aktiviran javni POST.
- Worker, runtime konfiguracija, Pricing Engine i poslovna pravila nisu menjani.
- Dokumentovan i otklonjen problem statičkog testa za prefiks `/car30/` u putanji fonta; resursi ostaju u korenu build foldera.
- Iz javnog builda i snimka izvornog projekta izostavljeni su `.env` fajlovi, lokalni test rezultati i runtime tajne. Ne objavljuju se lični podaci iz stvarnog upita.

## Ponovljive provere pre objavljivanja

`npx tsc --noEmit`, Pages build sa `PAGES_BASE_PATH=/car30/`, `npm test` i `node scripts/check-deployment.mjs`. Automatizovani POST scenariji koriste isključivo simulirane odgovore, uključujući proveru da produkcijski kontroler ne šalje POST.

Izvorni projekat čuva se u posebnoj Git grani; glavna grana ostaje statički GitHub Pages sajt. Time se zadržava postojeći način hostovanja bez objavljivanja izvornog Workera kao dela javnog Pages sadržaja. Worker kod u snimku je arhivirana verzija bez secret vrednosti, ne deployment.


Source snapshot: https://github.com/Marijanacreator/car30/commit/9abcfa0db5be46692c19d4194f2af70835a2b90a
