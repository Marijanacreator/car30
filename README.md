# ČAR 30 - Paket 1

Stabilni source snapshot: `package-1-v1.0.0`, frontend SR/EN i samostalni Worker **v8.3.2**. Ovo je razvojno/testno izdanje sa dokumentovanim produkcijskim blokerima, ne aktiviranje javnih rezervacija.

Sympl prijem, Resend isporuka, Turnstile i native Rate Limiting praktično su potvrđeni od vlasnice projekta. Privatni Turnstile ključ je rotiran. Pri predaji su `INQUIRY_SUBMISSION_ENABLED`, `EMAIL_NOTIFICATION_ENABLED` i `GUEST_EMAIL_ENABLED` postavljeni na `false`, prema potvrdi vlasnice. Vrednosti tajni nisu deo repozitorijuma.

**Počni od [pregleda Paketa 1](docs/package-1/OVERVIEW.md), [konfiguracije](docs/package-1/CONFIGURATION.md) i [rezultata testiranja](docs/package-1/TEST-RESULTS.md).** Poznata ograničenja i produkcijski blokeri su odvojeno evidentirani. `main` i aktivni GitHub Pages demo ostaju nepromenjeni.

Kompletan Worker za Cloudflare editor: [worker/car30-api-v8.3.2.mjs](worker/car30-api-v8.3.2.mjs). Stariji Worker fajlovi služe regresijama i istoriji; nisu alternativni aktuelni deployment-i.

Dvojezični prezentacioni sajt apartmana ČAR 30 (srpski latinicom i engleski).
Astro, TypeScript, GSAP / ScrollTrigger i Lenis. Fotografije i fontovi služe se lokalno.

## Lokalni rad

Ovaj snapshot je lokalno proveravan sa **Node.js 24.23.0 i npm 11.21.3**. Postojeći ručni Pages workflow navodi Node 22, ali matrica Node 22 nije dokaz ovog izdanja i workflow se tokom release-a ne pokreće. Python/Pillow služe samo ponovnoj pripremi fotografija, nisu uslov za instalaciju i build.

```sh
npm ci --no-audit --no-fund
node scripts/astro.mjs sync
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm run build
npm test
npm run preview
```

Za Worker v8.3.2 koristi eksplicitne komande iz [TEST-RESULTS.md](docs/package-1/TEST-RESULTS.md); postojeće `test:worker-v8.3.1` ime ostaje arhivsko. Ne izvršavati `scripts/test-sympl-live.mjs --send`: to je istorijski alat sa stvarnim POST-om, nije deo release provera.

U svežem checkout-u **Astro sync mora prethoditi TypeScript proveri**: generisani `.astro` tipovi nisu deo Git-a. Početni tsc pre sync-a u pripremi izdanja prijavio je nedostajući `ImportMeta.env`; posle sync-a je prošao bez promene source-a. Za razvoj umesto preview-a koristiti `npm run dev`. `--no-audit` ovde izbegava ponavljanje mrežnog advisory upita tokom reprodukcije; ne predstavlja potvrdu da nema poznatih ranjivosti.

Izgrađeni sajt je u direktorijumu `dist`. Početna stranica vodi na `/sr/`, engleska verzija je `/en/`.

## GitHub Pages

Ova source grana se ne objavljuje automatski i ne zamenjuje sadržaj `main` grane. Sledeći postojeći hosting postupak je samo referenca za budući, posebno odobren deployment; ne izvršavati ga pri arhiviranju Paketa 1.

1. Izabrati posebno odobren source/artifact i proveriti hosting konfiguraciju. Stari ZIP paketi nisu deo ovog izdanja.
2. U repozitorijumu otvorite Settings > Pages i izaberite GitHub Actions kao izvor.
3. Otvorite Actions > Publish website to GitHub Pages > Run workflow.
4. Nakon uspešne objave adresa se prikazuje u workflow-u i u Settings > Pages.

Workflow se pokreće ručno, ne automatski prilikom svakog commit-a. Gradi i proverava projekat, priprema putanje za `/ime-repozitorijuma/`, zatim objavljuje `dist`.
Za repozitorijum `Marijanacreator/car30` očekivana Pages putanja je `/car30/`. Korisnički sajt ili sopstveni domen zahtevaju `PAGES_BASE_PATH: /` u workflow-u.

## Drugi statički hosting

Za Netlify povezivanje sa GitHub-om pripremljen je `netlify.toml`: build `npm run build`, publish `dist`, Node 22.
Za ručno postavljanje koristite raspakovan sadržaj `car30-hosting.zip` na korenu sajta. Taj ZIP je već izgrađen i ne zahteva Node na hostingu. Nije namenjen poddirektorijumu GitHub Pages-a.

## Važno za pregled

Kalendar čita stvarnu dostupnost iz Sympl-a i cene preko Workera. Forma u lokalnom DEV režimu podržava Worker upit, ali trenutne serverske zastavice isključuju slanje i emailove. Javni produkcijski build dodatno zadržava DEV guard i ne šalje upite. Prihvaćen upit nije potvrđena rezervacija; sajt ne obrađuje plaćanja.
Stranice ostaju `noindex,nofollow` radi pregleda pre konačne javne objave. Kontakt podaci i Instagram nisu izmišljeni: dodaju se u `src/config/property.ts` kada budu potvrđeni.

Fontovi Lora, Manrope i originalni tipografski znak Cormorant Garamond imaju priložene licence u `public/fonts`. Fotografije za sajt nalaze se u `public/images`.

## Glavni fajlovi

- `src/sections/Home.astro`: sekcije početne stranice
- `src/layouts/Base.astro`: navigacija i futer
- `src/i18n/`: srpski i engleski tekstovi
- `src/components/ReservationInquiry.astro`: kalendar i forma
- `src/scripts/motion.ts`: animacije i skrolovanje
- `src/config/property.ts`: adresa, mapa i kontakt
- `src/styles/`: vizuelni stil

Snapshot ne sadrži `node_modules`, `dist`, `.astro`, lokalne tajne, sirove rezultate ili neobrađene originalne fotografije. Sadrži `package-lock.json` za ponovljivu instalaciju i licence javnih fontova. Drugi postojeći dokumenti o verzijama i ranijim deployment-ima ostaju istorijski zapisi; aktuelnu evidenciju predstavlja `docs/package-1/`.
