# ČAR 30 - Phase II test deployment

Priprema završena 17.12.2026. U ovoj fazi nije izvršen deployment niti je poslat stvarni upit.

## Rezultati

- Izbor čuva dolazak i menja odlazak svakim validnim kasnijim datumom. Zauzet period čuva prethodni izbor. Noći su označene zasebno od odlaska. Reset, novi obračun, SR/EN i prelazak između meseci provereni prethodnom browser proverom.
- Tehničke lokalne poruke uklonjene; informativna cena i zvezdica ostaju.
- Build, TypeScript, svih šest grupa frontend/integration testova i 47 pricing/endpoint testova prolaze. Pricing testovi koriste sintetičke odgovore, bez rezervacija.
- Javni GET /rates, /calendar-rates i /quote već vraćaju HTTP 200 i version=rates-calendar-v6. CORS odgovor za Origin=https://marijanacreator.github.io je isti taj origin. OPTIONS vraća 204; neodobren origin vraća 403.
- Lokalni Worker fajl i worker-diagnostics/car30-api-v6.mjs imaju isti SHA256: 329F5B67BEA44B5ADBF6379A9B956E80E99650CB58AE096E09C15C2FF5335BE0. Verzija odgovora nije dokaz da je deployovan fajl identičan bajt po bajt; to proveriti u Cloudflare deployment istoriji pre zamene.
- Produkcijski build koristi HTTPS Worker direktno, ne /__pricing. Middleware je Vite apply:serve plugin; nije deo statičkog artefakta. U dist nema naziva secrets, Client API server URL-a, middleware koda niti privatnih ključeva. Nije učitavan stvarni secret radi poređenja.
- Produkcijski import.meta.env.DEV je false; forma nema data-sympl-local i ima onsubmit zaštitu. Postojeća grana pre sendInquiry vraća pregled bez slanja. Transport za upit može ostati u JS bundle-u, ali produkcijska grana ga ne poziva. Ovo nije deaktiviranje javnog Sympl endpointa.
- Proveren i konačan Pages artefakt za /car30/, uključujući lokalne linkove, JS/CSS/slike i .nojekyll. dist sadrži samo statički sajt, ne Worker ili node_modules.

## Redosled nakon odobrenja

1. Sačuvati prethodni Pages artefakt/commit i Worker deployment radi povratka. Ne uključivati .env, node_modules, Worker secrets ili dijagnostičke izlaze u javni repozitorijum.
2. Worker prvo: pošto javni endpoint već prijavljuje v6, proveriti aktivan deployment. Ako je odgovarajući v6 već aktivan i testovi ispod prolaze, preskočiti nepotreban ponovni deployment. Inače objaviti kompletan worker/car30-api.mjs, uz postojeći SYMPL_API_KEY secret i SEASON_END_MODE=inclusive. Ne unositi ključ u kod. Sačuvati postojeću zaštitu dijagnostike.
3. Pre objave sajta obavezno izvršiti testove Workera ispod. Zaustaviti objavu ako bilo koji test ne prođe.
4. Ponoviti lokalne komande ispod. Objaviti ISKLJUČIVO sadržaj dist u postojeći statički Pages repozitorijum ako ostajemo pri sadašnjem načinu objave. Ne slati ceo workspace. Ne menjati istovremeno Pages source na drugi način. Ako se kasnije koristi izvorni Astro repozitorijum, pripremljen manual workflow ima build/test/TypeScript/artefakt provere i pokreće se samo ručno.
5. Sačekati uspešan GitHub Pages deployment. Otvoriti https://marijanacreator.github.io/car30/sr/ i /en/ na telefonu u privatnom tabu.
6. Proveriti testove telefona ispod. Ako postoje regresije, vratiti prethodni Pages artefakt; zadržati kompatibilni Worker dok se ne utvrdi razlog.

## PowerShell: lokalna priprema

```powershell
Set-Location 'D:\Marijana\00000 DRAGAN APARTMAN\car30'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
npm test
if ($LASTEXITCODE -ne 0) { throw 'Tests failed' }
npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { throw 'TypeScript failed' }
node ..\worker-diagnostics\check-pricing-v6.mjs
if ($LASTEXITCODE -ne 0) { throw 'Worker tests failed' }
node scripts/check-deployment.mjs
if ($LASTEXITCODE -ne 0) { throw 'Production audit failed' }
$env:PAGES_BASE_PATH='/car30/'
try {
  node scripts/build-pages.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Pages build failed' }
  node scripts/check-deployment.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Pages audit failed' }
} finally { Remove-Item Env:PAGES_BASE_PATH }
```

## PowerShell: testovi između Workera i sajta

Bez API ključa; samo javni GET/OPTIONS zahtevi. Cene se ne hardkoduju jer vlasnik može promeniti tarife.

```powershell
$baseUrl='https://car30-api.marijana-zdravkovic01.workers.dev'
$headers=@{Origin='https://marijanacreator.github.io'}
$rates=Invoke-RestMethod "$baseUrl/rates" -Headers $headers
if (!$rates.ok -or $rates.version -ne 'rates-calendar-v6') { throw 'Wrong Worker version' }
$response=Invoke-WebRequest "$baseUrl/calendar-rates?start=2027-01-01&end=2027-02-01" -Headers $headers
$calendar=($response.Content|ConvertFrom-Json).calendar
if ($response.Headers['Access-Control-Allow-Origin'] -notcontains $headers.Origin) { throw 'CORS failed' }
if ($calendar.prices.Count -ne 31 -or $calendar.currency -ne 'EUR') { throw 'Calendar contract failed' }
$quote=Invoke-RestMethod "$baseUrl/quote?arrival=2027-01-18&departure=2027-01-20&guests=2" -Headers $headers
if (!$quote.ok -or $quote.quote.nights -ne 2) { throw 'Quote failed' }
$nightSum=($calendar.prices|Where-Object { $_.date -ge '2027-01-18' -and $_.date -lt '2027-01-20' }|Measure-Object amountCents -Sum).Sum
if ($quote.quote.subtotalCents -ne $nightSum) { throw 'Calendar/quote mismatch' }
$preflight=Invoke-WebRequest "$baseUrl/calendar-rates" -Method Options -Headers @{Origin=$headers.Origin;'Access-Control-Request-Method'='GET';'Access-Control-Request-Headers'='Accept'}
if ([int]$preflight.StatusCode -ne 204) { throw 'Preflight failed' }
'PASS: v6, CORS, calendar and quote'
```

Dodatno: nevalidan datum, jedna noć i četiri gosta moraju vratiti ne-2xx validacionu grešku, ne uspešnu ponudu. Neodobren Origin mora vratiti 403. Simulirane upstream greške i race conditions pokriva lokalni test suite.

## Testovi fizičkog telefona nakon Pages objave

- SR i EN: cene se učitavaju; navigacija meseci ne gubi izbor.
- Početni period, skraćivanje, produžavanje i prelazak meseca; dolazak ostaje isti.
- Odlazak ima poseban prikaz bez cene, sve naplative noći su označene.
- Zauzeta noć/range ne briše prethodni izbor; poruka je jasna. Proveriti prema tadašnjoj stvarnoj dostupnosti.
- Broj gostiju i period osvežavaju obračun; brzi klikovi ne prikazuju staru ponudu.
- Reset briše datume i cenu. Jedna noć ne dobija validnu ponudu.
- Offline prekida učitavanje cena uz jasnu grešku; Retry nakon povratka mreže uspeva.
- Testno popuniti formu sintetičkim podacima: dugme daje pregled bez slanja; u Network ne sme biti POST ka Sympl-u i u Sympl-u ne sme nastati novi upit. Ovo je ključna produkcijska acceptance provera.

Ograničenje: ova faza testira rezervacioni interfejs, dostupnost i server-side cenu. Ne omogućava javno slanje stvarnih upita i ne povezuje pricing validaciju sa slanjem. To ostaje posebna odobrena faza. Hero, footer i poslovna pravila nisu menjani.
