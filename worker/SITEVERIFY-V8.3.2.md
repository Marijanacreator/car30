# Siteverify HTTP 400 - minimalna dijagnostička dopuna v8.3.2

## Potvrđeno i nepotvrđeno

Prijavljeni stvarni log (`upstreamStatus:400`, `phase:http_status`, `elapsedMs:4`, `timedOut:false`) potvrđuje da je fetch dobio HTTP odgovor. Konkretni pokušaj nije završio fetch izuzetkom niti našim timeoutom. Ne dokazuje sam po sebi neispravan Secret, token, IP ili JSON.

Potvrđen propust dijagnostike u v8.3.1: `if(!response.ok)` otkazuje response.body i baca HTTP_ERROR pre čitanja i parsiranja. Zato su providerCodes u tom logu prazni čak i ako ih je provider poslao u telu.

## Provera zahteva prema zvaničnoj dokumentaciji

| Deo | Implementacija | Ocena |
| --- | --- | --- |
| URL i metoda | POST https://challenges.cloudflare.com/turnstile/v0/siteverify | Ispravno |
| Content-Type | application/json | Zvanično podržan, kao i application/x-www-form-urlencoded; nema dokaza da JSON treba menjati |
| Accept | application/json | Odgovara očekivanom JSON odgovoru |
| Serijalizacija | Jedan JSON.stringify nad objektom; nije ručno spajanje, escape-ovanje ili dvostruka serijalizacija | Ispravan format; navodnici i specijalni znaci se JSON escape-uju |
| secret | secret.trim(), string; lokalno se odbijaju prazan sadržaj i CR/LF | Obavezno zvanično ime; vrednost i pripadnost widgetu nisu potvrđeni ovim logom |
| response | token, prethodno validiran neprazan string do 2048 znakova | Obavezno zvanično ime; nije `token` ili `turnstileToken` u upstream payload-u |
| remoteip | CF-Connecting-IP header, string nakon ranije provere | Zvanično opciono polje. Postojeća provera nije potpuni IP parser, ali to nije dokaz da je Cloudflare header ovog zahteva bio neispravan |
| idempotency_key | Ne šalje se | Opciono; nema automatskih retry zahteva |
| action / hostname | Ne šalju se u Siteverify body; porede se sa odgovorom | Ispravno, ostaju obavezne aplikativne provere pre prosleđivanja |
| redirect / signal | manual i AbortSignal | Bez automatskog praćenja redirect-a; credentials opcija je već uklonjena u v8.3.1 |

Format zahteva odgovara dokumentaciji. Stvarno značenje 400 treba utvrditi iz provider kodova, a ne promenom formata napamet. `bad-request` bi ukazao na malformed zahtev, `invalid-input-secret` na nevalidan Secret, `invalid-input-response` na problem sa tokenom, a `timeout-or-duplicate` na istekao/iskorišćen token. Sam status 400 ne potvrđuje nijedan od njih; kodovi i HTTP status nisu međusobno garantovano preslikavanje. Ni prisustvo `bad-request` samo po sebi ne identifikuje tačno neispravno polje.

## Minimalna izmena

Samostalna verzija je `car30-api-v8.3.2.mjs`; v8.3.1 je neizmenjen.

1. Uklonjen je prevremeni prekid pre čitanja tela neuspešnog HTTP odgovora.
2. Svi odgovori prolaze postojeće čitanje sa rokom od 5 s, limitom od 16 KiB i strogim UTF-8/JSON parsiranjem.
3. Iz JSON objekta se izdvajaju samo postojeći allowlisted error codes: missing-input-secret, invalid-input-secret, missing-input-response, invalid-input-response, bad-request, timeout-or-duplicate i internal-error. Duplikati se uklanjaju; nepoznati kodovi postaju samo unknownProviderCode:true. Iz drugih polja se ništa ne loguje.
4. Posle izdvajanja kodova svaki ne-2xx odgovor i dalje završava HTTP_ERROR, TURNSTILE_UNAVAILABLE, HTTP 503 i outcome:not_sent. Čak i telo sa success:true uz HTTP 400 se odbija. Provider kodovi su samo dijagnostika, ne dozvola za nastavak.
5. Za 2xx ostaju postojeća schema, provider, hostname, action i timestamp validacija. Request URL, headers i body nisu menjani.

Ako HTTP 400 telo nije JSON, novo ponašanje beleži upstreamStatus:400 uz JSON_PARSE_ERROR/parse_json. Za prazno, preveliko, nečitljivo ili sporo telo beleži se odgovarajući postojeći razlog uz sačuvan HTTP status. Kodovi se ne mogu izvući iz odgovora koji nije moguće bezbedno pročitati. Nema raw-body ili header logovanja i nema javnog dijagnostičkog endpointa.

Primer očekivanog dela loga, samo ilustracija:

```json
{"stage":"turnstile_verification","phase":"http_status","reason":"HTTP_ERROR","upstreamStatus":400,"providerCodes":["bad-request"],"unknownProviderCode":false,"result":"unavailable","timedOut":false}
```

Ovo nije rezultat stvarnog novog zahteva. Sledeći log posle eventualno odobrenog deploymenta i zasebno odobrenog testa treba pregledati po requestId, bez izvoza payload-a, tokena ili tajni. Nema novih konfiguracionih promenljivih niti promene postojeće zaštite javnog demoa.

## Testovi

- v8.3.2: 45 inquiry + 37 owner email + 53 guest/dual-email + 50 security + 60 Siteverify dijagnostičkih scenarija = **245 serverskih scenarija, svi prolaze**.
- Novi slučajevi: HTTP 400/403/429/500 sa dozvoljenim i nepoznatim kodovima, success:true uz 400, kodovi bez success polja, neispravna struktura kodova, ne-JSON 400, preveliko 400 telo i timeout 400 tela.
- Svaka odbijena Siteverify grana potvrđuje da nema Sympl/Resend POST-a. Logovi i javni odgovori ne otkrivaju osetljive/unknown provider vrednosti.
- Ponovljen ceo v8.3.1 test runner: postojeće regresije i frontend Turnstile test prolaze. Dodatni ne-JSON HTTP 400 scenario sada je pokriven i u tom istorijskom runner-u (31 dijagnostički scenario).
- Hash v8.3.1 ostaje C5F264A1CB3BFCB2DB933276E688AF8AA0A004A8CBE952912FED285832559417. Test potvrđuje da su jedine razlike Worker fajlova verzija i Siteverify funkcija.

Svi fetch transporti su simulirani. Nema stvarnih Siteverify poziva, upita, emailova ili deploymenta. Frontend, pricing, Sympl/Resend funkcije, CORS, bindings i konfiguracija nisu menjani. Build/TypeScript nisu ponavljani jer nema novih frontend ili TypeScript izmena; Worker sintaksa i regresije su provereni.

## Fajlovi

- `worker/car30-api-v8.3.2.mjs`: kompletan kod.
- `../worker-diagnostics/car30-api-v8.3.2.mjs` i `.txt`: identične kopije za editor.
- `scripts/check-siteverify-diagnostics.mjs`: podrška --v8.3.2 i nove HTTP-error provere.
- Postojeći inquiry/email/security test runner-i: podrška --v8.3.2. Nema izmena package.json ili runtime frontend komponenti.

## Izvor

[Zvanični Siteverify request format i error codes](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
