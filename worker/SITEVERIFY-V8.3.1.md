# Siteverify analiza i Worker v8.3.1

## Zaključak

Potvrđen je samo ulazak u v8.3 catch granu `TURNSTILE_UNAVAILABLE`, ne konkretan uzrok. Log `failedStage: turnstile` isključuje ranije greške enable zastavice, bindings, HMAC konfiguracije i kasnije Sympl tarifne/ICS greške kao neposredan izvor tog odgovora. Trajanje 24 ms isključuje normalno aktiviranje našeg roka od 5 s, ali ne razlikuje odmah odbijen fetch, HTTP grešku, neispravan odgovor ili provider internal-error. CPU 11 ms nije samostalan dokaz runtime CPU prekoračenja.

v8.3 i v8.2 su sačuvani neizmenjeni. v8.3.1 nije deployovan. Nije izvršen stvarni Siteverify/Sympl/Resend POST, push ili promena konfiguracije.

## Analiza poziva v8.3

| Stavka | Nalaz |
| --- | --- |
| URL | Tačan zvanični `https://challenges.cloudflare.com/turnstile/v0/siteverify` |
| Metoda | POST, ispravno |
| Headers | Content-Type: application/json, Accept: application/json; nema prosleđenih browser headers, Cookie ili Authorization |
| Body | JSON.stringify({secret, response: token, remoteip}); zvanična imena, remoteip je opciono dozvoljen |
| redirect | Već je `manual`, nije `error`. Redirect odgovor ne prati se i tretira se kao HTTP neuspeh. Raniji redirect:error problem ne treba ponovo pretpostaviti |
| signal | AbortController signal uz rok 5 s; podržan Workers obrazac |
| credentials | `omit` je browser opcija bez potrebne funkcije u serverskom pozivu. Cloudflare issue #2514 dokumentuje starije runtime-ove koji je odbijaju; noviji workerd main navodi ignorisanje. Kompatibilnost aktivne deployovane verzije nije proverena, pa ovo ostaje konkretan kandidat, a ne dokazan uzrok |
| HTTP | Svaki ne-2xx, uključujući redirect i 429, daje TURNSTILE_UNAVAILABLE |
| Body | Ograničen na 16 KiB stvarno pročitanih bajtova; ne koristi se samo Content-Length |
| JSON | Strogo UTF-8 dekodiranje i JSON.parse; v8.3 spaja greške čitanja, dekodiranja i parsiranja u isti kod |
| Provider | internal-error daje TURNSTILE_UNAVAILABLE; invalid/missing-input-secret daje TURNSTILE_NOT_CONFIGURED |
| Claims | Hostname/action/timestamp proveravaju se tek posle success:true; ne daju taj 503 nego 403 |

Konkretne v8.3 UNAVAILABLE grane su: ne-2xx; missing/preveliko/prekinuto/neispravno UTF-8 telo ili JSON parse; provider internal-error; fetch rejection, uključujući inicijalizaciju nepodržane opcije; AbortController timeout; druga neočekivana greška unutar te funkcije. Provider odbijen/istekao token je 403, a prazan ulazni token je 422.

## Minimalne izmene v8.3.1

- Uklonjen je samo `credentials:'omit'` iz Siteverify poziva. Workers nema browser cookie jar; kreiraju se novi headers, nema prenosa Cookie/Authorization i redirect ostaje manual. Frontend browser fetch zadržava credentials:omit. Ostali Sympl/Resend pozivi nisu menjani u ovom ciljanom zahvatu.
- Novi jedan strukturirani `turnstile_verification` log po proveri, sa istim requestId kao `inquiry_failed` i frontend odgovor.
- Postojeći javni error codes/statusi i fail-closed ponašanje ostaju. Interna dijagnostika je u logovima, ne u dodatnom javnom endpointu.
- Rok 5 s sada uključuje eksplicitni Promise.race uz abort i otkazivanje čitanja tela. Nema ponavljanja Siteverify ili poslovnih POST zahteva.
- Izričita provera strukture odgovora (object i boolean success) odbija neispravnu strukturu sa 503. Ograničenje 16 KiB, strogi UTF-8 i postojeće claims kontrole ostaju.
- Frontend razlikuje servis/config nedostupnost, istek/ponovnu upotrebu i odbijenu proveru u oba jezika. Ne prikazuje da je token istekao kada je servis nedostupan. Poznati not_sent odgovor i dalje resetuje token; nema automatskog POST retry-ja.

## Bezbedan log

Polja: version, requestId, stage=`turnstile_verification`, phase, result, reason, upstreamStatus (null dok nema HTTP odgovora), elapsedMs, timedOut, exceptionType, runtimeReason, providerCodes, unknownProviderCode.

`providerCodes` sadrži samo zvanične allowlisted oznake; nepoznati sadržaj postaje samo boolean unknownProviderCode. `exceptionType` je ograničen na poznate klase ili OtherError; ne loguje se slobodan error.message ili stack. runtimeReason može da prepozna fiksne poruke za nepodržani credentials/redirect bez kopiranja teksta poruke.

Nema Secret-a, tokena, IP-a, ličnih podataka, raw body-ja, response/request headers, stvarnog hostname-a, action vrednosti ili neproverenih tekstualnih provider polja u ovom logu. Ne uvodi se javni diagnostics endpoint.

| phase / reason | Tumačenje |
| --- | --- |
| configuration / SECRET_NOT_CONFIGURED | Lokalna konfiguraciona provera pre fetch-a |
| fetch / FETCH_ERROR | Poziv je odbijen; status null. Mrežni ili inicijalizacioni uzrok; exceptionType i eventualni runtimeReason pomažu. Ne tvrditi automatski da je DNS/TLS |
| fetch ili read_body / TIMEOUT | Aktiviran zajednički rok 5 s; timedOut:true |
| http_status / HTTP_ERROR | Dostupan je tačan upstreamStatus; redirect se ne prati |
| read_body / EMPTY_BODY | Nema tela ili je prazno |
| read_body / RESPONSE_TOO_LARGE | Više od 16 KiB |
| read_body / BODY_READ_ERROR | Prekinut/nečitljiv stream |
| decode_body / INVALID_UTF8 | Neispravno UTF-8 kodiranje |
| parse_json / JSON_PARSE_ERROR | Tekst nije JSON |
| response_schema / INVALID_RESPONSE_SCHEMA | Nema object/boolean success strukture |
| provider_result / PROVIDER_ERROR | Pregledati allowlisted providerCodes: internal-error je servis; invalid/missing-input-secret konfiguracija; timeout-or-duplicate token |
| claims / HOSTNAME_MISMATCH, ACTION_MISMATCH, CHALLENGE_TIMESTAMP_INVALID | Odbijanje claims, 403; kontrola nije oslabljena |
| claims / VERIFIED | Siteverify i sve claims kontrole prošle; tek tada kreću postojeće provere cena/dostupnosti |

## Najkraća kasnija provera

Samo nakon odobrenja deploymenta: upotrebiti kompletan v8.3.1 kod uz nepromenjene postojeće bindings/secrets/flags. Nisu potrebne nove promenljive. Frontend i dalje ostaje zaštićen na javnom demou.

Za eventualni zasebno odobreni kontrolisani test pregledati samo `turnstile_verification` i `inquiry_failed` sa istim requestId. Ne izvoziti HAR ili request payload sa tokenom/kontaktima. Log sa phase, reason, upstreamStatus, timedOut, exceptionType, runtimeReason i providerCodes je dovoljan da se suzi konkretna grana.

Uklanjanje credentials opcije nije tvrdnja da je kvar rešen u produkciji. Ako i dalje nema HTTP statusa, novi log razlikuje runtime potpis od neodređenog fetch odbijanja; za definitivni DNS/TLS/platform uzrok možda će biti potreban Cloudflare trace/support. Ako Siteverify prođe, postojeći ostali upstream pozivi imaju sopstvenu obradu grešaka; nisu preventivno menjani ovim zadatkom.

## Regresije i granice dokaza

`npm run test:worker-v8.3.1`: 45 inquiry, 37 owner-email, 53 guest/dual-email, 50 security i 30 novih Siteverify dijagnostičkih scenarija, ukupno 215 serverskih scenarija, plus frontend Turnstile kontroler. Sve fetch funkcije su mockovane, bez stvarnih upita/emailova. Pokriveni su fetch/stream timeout, HTTP 302/403/429/500, network/runtime potpis, malformed/oversized/invalid UTF-8/empty body, provider codes i redakcija nepoznatih polja. Odbijene provere ne pozivaju Sympl ili Resend.

Frontend DOM harness proverava SR/EN poruke za UNAVAILABLE, NOT_CONFIGURED, EXPIRED_OR_DUPLICATE, REJECTED i HOSTNAME_MISMATCH, očuvanje podataka, svež token i odsustvo automatskog ponovnog POST-a. To nije stvarni browser/Cloudflare runtime E2E test.

Rezultat izvršavanja: svih 215 serverskih scenarija i frontend Turnstile test prolaze. Ponovljeni v8.3 (185 scenarija), v8.2 (135), v8 (78), v8.1 (83), v7.1 inquiry (45), oba pricing seta (po 47) i istorijski parser testovi takođe prolaze. `npm test`, `npx tsc --noEmit`, normalni produkcijski build i Pages build `/car30/` sa `check-deployment.mjs` prolaze. Javni demo guard i provera odsustva serverskih secret markera u buildu prolaze. Nikakva realna integracija sa servisima nije testirana ovim izvršavanjem.

Statičko poređenje potvrđuje da su jedine Worker razlike prema v8.3 verzija, Siteverify funkcija i prosleđivanje requestId toj funkciji. SHA256 v8.3 ostaje `8AA0D092F952A1B9FD6869A1D14A2D09AFDD2FA289A74DE286793A5239E1B9B8`. Poslovna pravila, engine, CORS, rate limiting, Sympl i email kod ostaju isti.

## Fajlovi

- `worker/car30-api-v8.3.1.mjs`: kompletna samostalna verzija.
- `../worker-diagnostics/car30-api-v8.3.1.mjs` i `.txt`: identične kopije za editor.
- `src/scripts/reservation.ts`: SR/EN mapiranje grešaka.
- `scripts/check-siteverify-diagnostics.mjs`: 30 novih simuliranih scenarija.
- Postojeći inquiry/email/security test runner-i podržavaju `--v8.3.1`; package.json ima odgovarajuću komandu.
- `scripts/check-worker-form.mjs`: dodatne SR/EN provere poruka i odsustva auto retry-ja.

## Izvori

- [Zvanični Siteverify format, kodovi i serverska verifikacija](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Workers Request opcije i redirect kompatibilnost](https://developers.cloudflare.com/workers/runtime-apis/request/)
- [Cloudflare issue #2514: credentials nije podržan u starijem runtime-u](https://github.com/cloudflare/workers-sdk/issues/2514)
- [Noviji workerd RequestInitializerDict: browser opcije se ignorišu](https://github.com/cloudflare/workerd/blob/main/src/workerd/api/http.h)

Main grana workerd-a nije dokaz verzije koja trenutno izvršava konkretan Worker.
