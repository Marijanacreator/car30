# Paket 1 - reprodukcija i evidencija provera

## Okruženje

Odvojeni novi checkout zasnovan na source/worker-v7.1-e2e, Windows PowerShell, Node.js 24.23.0, npm 11.21.3. Izvorni radni folder nije menjan. package.json, package-lock.json, aplikativni source, asset-i i Worker bajtovi preneti su bez izmene. Nema ažuriranja zavisnosti, poslovnih pravila ili Cloudflare konfiguracije.

Clean instalacija: `npm ci --no-audit --no-fund`, u checkout-u koji pre toga nije imao node_modules. Prošla je i dodala 279 paketa. Npm je prijavio postojeći deprecated tsconfck i upozorenje o install-script politici za esbuild/Sharp; to nisu izmene verzija. Funkcionalnost instalacije proverava se narednim buildom i regresijama. TLS verifikacija ostala je uključena; u okruženju sa sistemskim CA sertifikatima korišćen je privremeni NODE_USE_SYSTEM_CA=1, bez upisa u projektnu konfiguraciju.

Početni tsc u potpuno svežem checkout-u, pre generisanja Astro definicija, prijavio je TS2339 za ImportMeta.env u reservation-pricing.ts i reservation.ts. Postupak je zaustavljen, a korisnica je odobrila Astro sync. `node scripts/astro.mjs sync`, zatim `node node_modules/typescript/bin/tsc --noEmit --incremental false`, prošli su bez menjanja aplikativnog koda ili zavisnosti.

## Tačan osnovni redosled iz svežeg checkout-a

Pokretati iz korena repozitorijuma, zaustaviti se ako bilo koja komanda ne uspe:

```powershell
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Clean install failed' }

node scripts/astro.mjs sync
if ($LASTEXITCODE -ne 0) { throw 'Astro sync failed' }

node node_modules/typescript/bin/tsc --noEmit --incremental false
if ($LASTEXITCODE -ne 0) { throw 'TypeScript failed' }

npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }

npm test
if ($LASTEXITCODE -ne 0) { throw 'Frontend regression failed' }
```

`.astro` i dist se ne uzimaju iz starog workspace-a; dobijaju se ovim komandama. npm ci koristi lock fajl, nije npm update/audit fix. Poznati dependency rizici su u PRODUCTION-BLOCKERS.md. Podržanost drugog Node/runtime okruženja ne pretpostavlja se na osnovu ovih rezultata.

## Aktuelni Worker v8.3.2

```powershell
node --check worker/car30-api-v8.3.2.mjs
if ($LASTEXITCODE -ne 0) { throw 'Worker syntax failed' }
node scripts/check-worker-inquiry.mjs --v8.3.2
if ($LASTEXITCODE -ne 0) { throw 'Inquiry tests failed' }
node scripts/check-worker-email.mjs --v8.3.2
if ($LASTEXITCODE -ne 0) { throw 'Owner email tests failed' }
node --experimental-strip-types scripts/check-worker-guest-email.mjs --v8.3.2
if ($LASTEXITCODE -ne 0) { throw 'Guest email tests failed' }
node scripts/check-worker-security.mjs --v8.3.2
if ($LASTEXITCODE -ne 0) { throw 'Security tests failed' }
node scripts/check-siteverify-diagnostics.mjs --v8.3.2
if ($LASTEXITCODE -ne 0) { throw 'Siteverify tests failed' }
node --experimental-strip-types scripts/check-turnstile-client.mjs
if ($LASTEXITCODE -ne 0) { throw 'Turnstile client tests failed' }
```

Ove komande su postojeći runner-i; ne izmišljati nepostojeći npm script `test:worker-v8.3.2`. Svi servisni transporti u njima su simulirani. `scripts/test-sympl-live.mjs --send` se NE izvršava i nije deo redovnih testova.

## Istorijske regresije

Pokrenuti redom, uz proveru izlaznog koda posle svake komande:

```text
npm run test:worker-v8.3.1
npm run test:worker-v8.3
npm run test:worker-v8.2
npm run test:worker-v8.1
npm run test:worker-v8
node scripts/check-worker-inquiry.mjs
node archive/worker-diagnostics/check-pricing-v5.mjs
node archive/worker-diagnostics/check-pricing-v6.mjs
node archive/worker-diagnostics/check-worker-v4.mjs
node archive/worker-diagnostics/check-worker.mjs
```

Istorijski Worker fajlovi ostaju zbog stvarne regresione zavisnosti; njihove stare dijagnostičke rute nisu rute aktivnog v8.3.2.

## Pages artifact, samo lokalno

```powershell
$previousPagesBase = $env:PAGES_BASE_PATH
try {
  $env:PAGES_BASE_PATH = '/car30/'
  node scripts/build-pages.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Pages build failed' }
  npm test
  if ($LASTEXITCODE -ne 0) { throw 'Pages regression failed' }
  node scripts/check-deployment.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Pages guard/secret/asset check failed' }
} finally {
  if ($null -eq $previousPagesBase) {
    Remove-Item Env:PAGES_BASE_PATH -ErrorAction SilentlyContinue
  } else {
    $env:PAGES_BASE_PATH = $previousPagesBase
  }
}
```

To pravi lokalni dist; ne izvršava GitHub workflow, push ili Cloudflare deployment. Nema worker deployment komande u release proverama.

## Praktični rezultati koje je potvrdila vlasnica

Bez novih live testova tokom pripreme izdanja, evidentirana je potvrda korisnice:

- Stvarni upit je uspešno evidentiran u Sympl-u sa ispravnim podacima/obračunom.
- Resend email isporuka je potvrđena.
- Turnstile prihvata validnu proveru i odbija nevalidan token.
- Native limiter je stvarno vratio HTTP 429 na sedmom zahtevu.
- Turnstile Secret je rotiran i uspešno testiran.
- Sve tri submission/email zastavice zatim su postavljene na false.

Ne objavljuju se guest podaci, request payloadovi, Inquiry/Resend ID-evi, tokeni, IP, privatne adrese, HAR ili sirovi logovi. Nisu pretpostavljeni datumi, adrese, browseri ili detalji testova koje vlasnica nije dostavila.

## Konačni rezultati

Svih 23 provera završnog runner-a prošlo je u novom checkout-u, posle odobrenog Astro sync-a. Worker syntax provera takođe je prošla zasebno. Sirovi lokalni logovi ostaju u ignorisanom test-results, van snapshot-a.

| Provera | Rezultat |
| --- | --- |
| Clean instalacija iz lock-a | Prošla, 279 paketa; lock neizmenjen |
| Astro sync, zatim TypeScript | Prošlo bez source izmene |
| Normalni produkcijski build | Prošao |
| npm test | Svi lokalni frontend/calendar/ICS/quote/SR-EN form kontroler testovi prošli |
| v8.3.2 inquiry | 45 scenarija prošlo |
| v8.3.2 owner-email | 37 scenarija prošlo |
| v8.3.2 guest/dual-email | 53 scenarija prošlo |
| v8.3.2 security | 50 scenarija prošlo |
| v8.3.2 Siteverify dijagnostika | 60 scenarija prošlo |
| Turnstile frontend kontroler | Prošao |
| v8.3.1 istorijski runner | 45 + 37 + 53 + 50 + 31 serverskih scenarija i client test prošli |
| v8.3 istorijski runner | 45 + 37 + 53 + 50 i client test prošli |
| v8.2 istorijski runner | 45 + 37 + 53 prošlo |
| v8.1 istorijski runner | 45 + 38 prošlo |
| v8 istorijski runner | 45 + 33 prošlo |
| v7.1 inquiry | 45 prošlo |
| Istorijski pricing v5 / v6 | Po 47 scenarija prošlo |
| Istorijski parser v4 / legacy | Oba skupa prošla |
| Pages build /car30/, zatim npm test | Prošlo |
| check-deployment.mjs nad Pages artefaktom | Prošlo: API URL-ovi, javni form guard, odsustvo server secret markera, asset/font putanje |
| Integritet prenosa | Aplikativni source, asset-i, Worker bajtovi, package.json i lock jednaki pregledanom izvorniku; menjani su samo release dokumentacija i Git zaštitne postavke |

Aktuelni v8.3.2 ima ukupno **245 simuliranih serverskih scenarija**, uz client/front-end provere. Ne tvrdi se da mock testovi potvrđuju stvarnu email isporuku ili Cloudflare runtime; za to postoje odvojene navedene potvrde korisnice. Tokom pripreme nisu slati stvarni Siteverify, Sympl ili Resend zahtevi.

Git whitespace provera je proverena uz CRLF-aware podešavanje jer snapshot zadržava tačne izvorne bajtove; stvarni trailing razmaci nisu uklanjani iz aplikativnog koda radi prolaska testova. Poznata dependency upozorenja ostaju, bez samostalnog ažuriranja.

## Izričito odobreno usko Git whitespace izuzeće

Korisnica je odobrila zadržavanje isključivo postojećeg dodatnog praznog reda na kraju `archive/worker-diagnostics/check-pricing-v6.mjs` (Git upozorenje: red 98, `new blank line at EOF`). Razlog je verno arhiviranje originalnog istorijskog testa bez promene njegovih bajtova; test funkcionalno prolazi. SHA-256 neizmenjenog fajla je `6320dea6eab18a3c7042778d4ad49d930adb427d9239fcca74ef36731a0c7263`.

Nije uvedeno globalno isključivanje Git provera niti menjanje arhivskog fajla. Završna provera mora potvrditi da standardni `git diff --cached --check` daje tačno ovo jedno upozorenje, a za sve ostale putanje mora proći bez upozorenja. Izuzeće se prihvata samo uz poklapanje navedenog hash-a neizmenjenog arhivskog fajla. Druga upozorenja, greške testa, tajne ili promene poslovne logike nisu obuhvaćene izuzećem.
