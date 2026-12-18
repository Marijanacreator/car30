# ČAR 30

Dvojezični prezentacioni sajt apartmana ČAR 30 (srpski latinicom i engleski).
Astro, TypeScript, GSAP / ScrollTrigger i Lenis. Fotografije i fontovi služe se lokalno.

## Lokalni rad

Node.js 22.12+ i npm:

```sh
npm ci
npm run dev
npm run build
npm test
npm run preview
```

Izgrađeni sajt je u direktorijumu `dist`. Početna stranica vodi na `/sr/`, engleska verzija je `/en/`.

## GitHub Pages

1. Raspakujte `car30-github.zip` i postavite njegov sadržaj u koren repozitorijuma (uključujući `.github` i `.gitignore`). Nemojte postaviti samo ZIP kao jedan fajl.
2. U repozitorijumu otvorite Settings > Pages i izaberite GitHub Actions kao izvor.
3. Otvorite Actions > Publish website to GitHub Pages > Run workflow.
4. Nakon uspešne objave adresa se prikazuje u workflow-u i u Settings > Pages.

Workflow se pokreće ručno, ne automatski prilikom svakog commit-a. Gradi i proverava projekat, priprema putanje za `/ime-repozitorijuma/`, zatim objavljuje `dist`.
Za repozitorijum `Marijanacreator/car30` očekivana Pages putanja je `/car30/`. Korisnički sajt ili sopstveni domen zahtevaju `PAGES_BASE_PATH: /` u workflow-u.

## Drugi statički hosting

Za Netlify povezivanje sa GitHub-om pripremljen je `netlify.toml`: build `npm run build`, publish `dist`, Node 22.
Za ručno postavljanje koristite raspakovan sadržaj `car30-hosting.zip` na korenu sajta. Taj ZIP je već izgrađen i ne zahteva Node na hostingu. Nije namenjen poddirektorijumu GitHub Pages-a.

## Važno za pregled

Kalendar prikazuje ilustrativnu dostupnost. Forma radi lokalno: ne šalje lične podatke, ne kreira rezervacije i ne obrađuje plaćanja. Za sada nema backend-a ni aktivne Sympl integracije.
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

ZIP ne sadrži `node_modules`, `.astro`, lokalne tajne ni neobrađene originalne fotografije. Izvorni projekat sadrži `package-lock.json` za ponovljivu instalaciju.
