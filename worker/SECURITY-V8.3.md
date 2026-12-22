# CAR30 Worker v8.3 - lokalna priprema, bez deploymenta

## Isporuka i obim

Kompletan samostalni kod: `car30-api-v8.3.mjs`. Može se nalepiti u Cloudflare editor, ali editor ne kreira potrebne rate-limit bindings samim lepljenjem JavaScript-a. Stabilni v8.2 ostaje neizmenjen. Nisu menjani algoritam cena, Sympl payload, email šabloni, nezavisno paralelno slanje emailova ili poslovna pravila.

Frontend dodaje Managed Turnstile na SR/EN formu. Site key je javna konfiguracija; privatni ključ ostaje isključivo postojeći Cloudflare Secret `TURNSTILE_SECRET_KEY`. Token se čuva samo u memoriji stranice, troši pri jednom pokušaju slanja i ponovo generiše nakon poznatog odgovora. PRICE_CHANGED/QUOTE_EXPIRED i dalje zahtevaju eksplicitnu potvrdu gosta i nov token. Nepoznat ishod slanja i dalje zaključava ponavljanje; nema automatskog POST retry-ja. Javni statički build zadržava zabranu stvarnog slanja.

## Cloudflare konfiguracija pre bilo kakvog odobrenog deploymenta

1. Sačuvati postojeću konfiguraciju i stabilni v8.2 za rollback. Ne kopirati tajne u JavaScript, Git ili terminalski output.
2. U postojećem Turnstile widgetu proveriti dozvoljene hostove: `marijanacreator.github.io`, a za lokalni stvarni test i `localhost` / `127.0.0.1`. Navode se hostovi bez protokola, putanje i porta. Ove postavke nisu menjane ovim zadatkom.
3. Zadržati postojeći Secret `TURNSTILE_SECRET_KEY`, vezan za isti widget kao javni site key u frontendu. Ne ubacivati ključ u kod. Action u aplikaciji je tačno `car30_inquiry`; ne dodaje se proizvoljna runtime zamena.
4. Kreirati tri nativna Workers Rate Limiting bindings sa imenima i parametrima iz `rate-limits-v8.3.jsonc`. Namespace ID mora biti nekorišćen pozitivan ceo broj u nalogu; ponuđeni 8301/8302/8303 su predlozi, ne potvrda stanja naloga.
5. Zadržati sve postojeće Sympl, HMAC i email secrets/variables. `SEASON_END_MODE=inclusive` ostaje. Email zastavice i testni primaoci ostaju kako su već konfigurisani.
6. Opcioni obični var `MAX_PUBLIC_QUOTE_NIGHTS=366` (podrazumevano 366). Ovo ograničava količinu rada javnog GET /quote zahteva, a nije maksimalna dozvoljena dužina rezervacije. Dozvoljena konfiguracija 2-10000; cenovna pravila ostaju ista. Duži javni zahtev dobija 413 i poruku da se gost obrati za duži boravak. Nema tihog skraćivanja perioda.

Bindings su obavezni: bez njih GET/POST vraća 503, bez upstream poziva. To je namerno fail-closed ponašanje. Ne menjati postojeći funkcionalni Worker pre pripreme bindings.

### Kako pripremiti bindings bez izmišljanja dashboard mogućnosti

Zvanična dokumentacija prikazuje `ratelimits` konfiguraciju kroz Wrangler >=4.36.0. Nakon odobrenja, u novom praznom radnom direktorijumu može se preuzeti postojeća konfiguracija pomoću `wrangler init --from-dash car30-api`, pa u preuzeti config pažljivo spojiti `ratelimits` iz priloženog JSONC fragmenta. Zadržati postojeće vars/routes/bindings i promeniti entry point na kompletan v8.3 fajl. Pregledati diff pre deploymenta. Nikakve Wrangler komande nisu izvršene ovim zadatkom; ne dodaje se nova projektna zavisnost.

Ne obećavamo dashboard dugme koje dokumentacija ne potvrđuje. Takođe nije izvršena provera dostupnosti/billinga bindings u konkretnom nalogu. Dokumentacija Rate Limiting API-ja ne navodi obavezni Paid plan, ali to nije potvrda komercijalnih uslova konkretnog naloga. Ako Cloudflare traži nadogradnju ili binding nije dostupan, stati i tražiti odluku; nema plaćene zamene ili memorijskog fallback-a.

Predloženi pragovi: POST 5/min/IP i 30/min/lokaciji; svi javni GET endpointi dele 60/min/IP. Brojači su Cloudflare-native, približni i odvojeni po Cloudflare lokacijama. Ograničenje od 30 nije globalni limit. IP se uzima samo iz Cloudflare `CF-Connecting-IP`, ne iz korisničkog X-Forwarded-For. 429 sadrži Retry-After: 60. Nedostupan limiter vraća 503. OPTIONS preflight se ne broji kao API obrada.

Free WAF ima ograničene zone rate-limit mogućnosti (jedno pravilo, 10-sekundni prozor). To nije direktna zamena za ovaj `workers.dev` endpoint: zone pravila zahtevaju domen/zonu koju kontrolišemo. Nije uveden novi domen, baza, Durable Object ili plaćeni servis. Workers Free kvote (uključujući dnevne zahteve i CPU) i dalje važe i rate limiting ne garantuje zaštitu od iscrpljenja svih kvota.

## Bezbednosni tok

POST: postojeće CORS/enable kontrole -> native limiter -> ograničeno JSON telo -> postojeća schema/quote validacija -> Siteverify -> aktuelne tarife -> aktuelna dostupnost -> potvrda promene cene ili jednokratni Sympl POST -> nezavisni emailovi.

Siteverify poziv je jedan POST na zvanični endpoint, sa timeoutom 5 s, ograničenim odgovorom, bez redirect praćenja i bez automatskog retry-ja. Proverava success, hostname iz dozvoljenih origin hostova (i podudaranje sa Origin-om kada postoji), action i challenge_ts do 300 s. Odbijena/istekla/duplirana verifikacija ne pokreće Sympl/Resend. Greška servisa je fail-closed. Nema logovanja tokena, ključa, IP-a ili ličnih podataka.

Ulazno JSON telo ima rok čitanja 5 s i postojeći limit 16 KiB. Istek vraća 408. Privremeni `/diagnostics/rates` više ne postoji (404, uključujući OPTIONS). Javne /rates, /quote i /calendar-rates funkcije ostaju, uz limiter.

Turnstile widget prelazi na compact format kad raspoloživa širina padne ispod 300 px, uz SR/EN poruke i ručni retry. Isticanje tokena, greška ili promena veličine poništavaju samo bezbednosni token, ne podatke gosta. Frontend timeout je 90 s; nominalni zbir ograničenih faza je oko 69,5 s (1,5 + 5 + 5 + 15 + 15 + 20 + 8 s), jer emailovi idu paralelno. Mrežno/runtimesko kašnjenje nije garancija i nepoznat ishod se ne tretira kao siguran neuspeh.

## Poznata ograničenja

- Cloudflare zvanično dokumentuje eventualno konzistentno otkrivanje ponovnog korišćenja tokena: veoma bliski ili istovremeni Siteverify zahtevi mogu oba uspeti. Worker odbija provider-označenu ponovnu upotrebu i frontend ne koristi isti token ponovo, ali stroga globalna jednokratnost nije ostvariva ovom stateless integracijom. Za čvrstu deduplikaciju potrebna je dodatna koordinisana trajna infrastruktura i zasebno odobrenje.
- Native limiter je približan, po lokaciji; nije globalna garancija protiv distribuiranog spama. CORS nije autentifikacija i ne zaustavlja direktne HTTP klijente.
- Javnim Sympl endpointom i dalje se može zaobići naš Worker. Provera dostupnosti i kreiranje upita nisu atomska operacija. Trajni retry i trajna deduplikacija nisu dodati.
- Stvarni Cloudflare bindings, pravi Managed challenge i produkcijski hostname/secret par nisu testirani ovde. Svi serverski POST testovi koriste mock transport; nema pravih upita/emailova.
- Postojeći nalazi audita van ovog obima, uključujući zavisnosti i usklađivanje politike privatnosti sa servisima, nisu automatski rešeni ovom verzijom.

## Redosled budućeg deploymenta (samo posle odobrenja)

1. Proveriti widget hostove, secrets i native bindings; pripremiti config uz postojeći Worker i rezervnu kopiju. Privremeno ostaviti `INQUIRY_SUBMISSION_ENABLED=false` tokom prelaza.
2. Objaviti v8.3 zajedno sa bindings. Proveriti GET /rates, /calendar-rates i /quote (CF-Connecting-IP postavlja edge), CORS za odobrene origin-e, dijagnostički 404 i očekivani odgovor isključenog POST-a. Ne praviti load test ili stvarni upit.
3. Lokalno proveriti pravi Managed widget na dozvoljenom hostu. Test stvarnog slanja zahteva zasebno odobrenje. Cloudflare dummy success ključ nije dokaz prolaska naših hostname/action kontrola i ne uvodimo bypass radi njega.
4. Tek zatim objaviti frontend sa v8.3 payloadom. Stari backend odbija novo polje; stari frontend nema obavezni token. Zato nije bezbedno menjati frontend pre backend-a.
5. Proveriti SR/EN i 320/375/390/430 prikaz pravog widgeta, reset/istek, eksplicitnu potvrdu nove cene i javni demo guard. Public GitHub Pages i dalje ne sme stvarno slati. Eventualno vraćanje serverske enable zastavice raditi samo u već odobrenom testnom režimu; to ne uključuje javnu formu.
6. Za rollback prvo vratiti frontend pa Worker/config na usklađeni stabilni par. Sačuvati secrets; ne objavljivati njihove vrednosti.

## Testovi

`npm run test:worker-v8.3`: postojeći inquiry, owner-email i guest-email scenariji plus 50 novih security scenarija, svi sa simuliranim servisima. Testovi potvrđuju da odbačeni zahtevi nemaju Sympl/Resend POST pozive, kao i identičnost pricing/payload/email blokova sa v8.2. `npm test` uključuje stvarni frontend kontroler u DOM harness-u, sve fetch pozive presreće, uključujući regenerisanje tokena u price-confirmation toku i istek pre slanja. TypeScript i oba static build režima se proveravaju zasebno. To nisu pravi E2E Cloudflare/Sympl/Resend testovi.

## Zvanični izvori

- [Turnstile Siteverify, rok i ograničenje ponovne upotrebe](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Workers Rate Limiting API, bindings i preciznost](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [Workers pricing i Free kvote](https://developers.cloudflare.com/workers/platform/pricing/)
- [WAF rate limiting dostupnost po planovima](https://developers.cloudflare.com/waf/rate-limiting-rules/)
- [Wrangler init --from-dash](https://developers.cloudflare.com/workers/wrangler/commands/workers/#init)
- [Turnstile test ključevi i očekivani odgovori](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)
