# Rezultat lokalnih provera v8.3

Nije izvršen deployment, push, promena Cloudflare konfiguracije ili stvarni Sympl/Resend POST. Svi transporti u testovima su simulirani.

| Provera | Rezultat |
| --- | --- |
| Worker v8.3 inquiry regresija | 45/45 |
| Worker v8.3 owner email regresija | 37/37 |
| Worker v8.3 guest / dual email regresija | 53/53 |
| Novi v8.3 security scenariji | 50/50 |
| Turnstile frontend kontroler | loader failure/retry, SR/EN, compact/flexible, resize, expiry, timeout, error i consume prolaze |
| Stabilni v8.2 | 45 inquiry + 37 email + 53 dual-email prolaze |
| Starije verzije | v7.1 inquiry 45; v8 inquiry 45/email 33; v8.1 inquiry 45/email 38 prolaze |
| Pricing v5 i v6 | po 47 scenarija prolaze |
| Parser/diagnostics istorijskih verzija | oba originalna test seta prolaze; v8.3 dijagnostika posebno mora vratiti 404 |
| npm test | svi postojeći frontend/calendar/pricing/availability/form testovi prolaze za root i Pages build |
| npx tsc --noEmit | prolazi |
| npm run build | prolazi |
| Pages build /car30/ + check-deployment | prolazi: API URL-ovi, asset/font putanje, public form guard, odsustvo server secret markera |

Ukupno 185 serverskih scenarija za v8.3, uz dodatni frontend Turnstile test. Testovi odbijanja potvrđuju odsustvo Sympl i Resend POST poziva. Promena cene zahteva nov bezbednosni token i ručnu potvrdu. Nepoznat ishod ne pokreće automatsko ponavljanje.

SHA256 stabilnog v8.2 ostao je `A6FD8A2F4290B81CF40D227B9AF5B7114FC3BE6C83FBF8FD820BFA34825C98A5`. Upoređeni pricing, Sympl payload i email-template blokovi ostaju identični.

## Lokacije izmena

- `worker/car30-api-v8.3.mjs`: samostalni Worker.
- `../worker-diagnostics/car30-api-v8.3.mjs` i `.txt`: identične kopije za Cloudflare editor.
- `worker/rate-limits-v8.3.jsonc`: konfiguracioni fragment; nije primenjen na nalog.
- `worker/SECURITY-V8.3.md`: konfiguracija, izvori, deployment redosled i ograničenja.
- `src/scripts/turnstile.ts`: javni widget i upravljanje tokenom.
- `src/components/ReservationInquiry.astro`, `src/styles/reservation.css`: integracija u postojeću formu.
- `src/scripts/reservation.ts`, `worker-inquiry.ts`, `reservation-pricing.ts`: token u payload-u, SR/EN greške, regenerisanje i timeout.
- `scripts/check-worker-security.mjs`, `check-turnstile-client.mjs`, `worker-security-fixture.mjs`: novi simulirani testovi.
- `scripts/check-worker-inquiry.mjs`, `check-worker-email.mjs`, `check-worker-guest-email.mjs`, `check-worker-form.mjs`, `check-deployment.mjs`, `package.json`: proširene regresije i build provere.

## Šta nije potvrđeno ovim testovima

Pravi Managed widget u browseru, stvarni edge bindings, ponašanje na fizičkom telefonu i realan Cloudflare/Sympl/Resend E2E tok zahtevaju odobrenu kasniju verifikaciju. DOM harness nije screenshot/real-browser test. Tajni ključevi nisu čitani niti poređeni sa buildom po vrednosti; izvršena je provera zabranjenih server konfiguracionih markera i obrazaca privatnih ključeva u statičkom artefaktu.

Nema garancije stroge globalne jednokratnosti Turnstile tokena ili strict-global rate limita: zvanično dokumentovana eventualna konzistentnost ostaje ograničenje. Nije uvedena neodobrena trajna infrastruktura. Provera billing/dostupnosti native bindings u konkretnom Free nalogu ostaje obavezan preduslov deploymenta.
