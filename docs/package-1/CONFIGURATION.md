# Konfiguraciona evidencija - bez vrednosti tajni

## Stanje pri predaji

Vlasnica je potvrdila da je Turnstile Secret rotiran i uspešno testiran, kao i sledeće runtime vrednosti. Nisu čitane/menjane preko Cloudflare API-ja u release postupku:

| Promenljiva | Potvrđena vrednost |
| --- | --- |
| INQUIRY_SUBMISSION_ENABLED | false |
| EMAIL_NOTIFICATION_ENABLED | false |
| GUEST_EMAIL_ENABLED | false |

Ove vrednosti su stringovi u Cloudflare konfiguraciji. Kod omogućava konkretan tok samo za tačan string `true`. Arhiviranje koda ne uključuje niti menja te zastavice.

## Secrets - samo imena

- SYMPL_API_KEY
- INQUIRY_CONFIRMATION_SECRET
- TURNSTILE_SECRET_KEY (rotiran; stara vrednost se ne čuva)
- RESEND_API_KEY
- EMAIL_TO
- GUEST_EMAIL_TEST_TO, kada je potreban testni guest režim

Ne unositi vrednosti u source, dokumentaciju, environment primere, screenshotove, HAR ili Git. Ključevi i privatne adrese se održavaju zasebno u Cloudflare Secrets. Ne vraćati stari ključ pri rollback-u.

## Ostala konfiguracija i javni podaci

- SEASON_END_MODE: inclusive, prethodno praktično potvrđena semantika za standardne sezonske tarife.
- MAX_PUBLIC_QUOTE_NIGHTS: lokalni default 366; stvarni eventualni override nije čitan. Ovo je GET resource guard, ne poslovni maksimum boravka.
- EMAIL_FROM: serverska konfiguracija; vrednost ovde nije arhivirana. Proveriti produkcijskog pošiljaoca pre javnog uključivanja.
- GUEST_EMAIL_MODE: default test; u testu samo eksplicitno konfigurisani primalac. Za production kod zahteva i GUEST_EMAIL_VERIFIED_DOMAIN. Stvarne runtime vrednosti nisu izvožene.
- Javni Site Key je u src/scripts/turnstile.ts i nije tajna. Action je `car30_inquiry`.
- Worker dozvoljava origin-e https://marijanacreator.github.io, http://127.0.0.1:4321 i http://localhost:4321. To je razvojni spisak, ne autentifikacija niti izolacija po Pages putanji.

## Native bindings

| Ime | Deklarisani prag | Key |
| --- | --- | --- |
| INQUIRY_RATE_LIMITER | 5 / 60 s | car30: + Cloudflare client IP |
| INQUIRY_LOCATION_LIMITER | 30 / 60 s | fiksan key po Cloudflare lokaciji |
| PUBLIC_GET_RATE_LIMITER | 60 / 60 s, zajednički GET | car30: + Cloudflare client IP |

Pravilna konfiguracija bindinga i praktični HTTP 429 potvrđeni su od vlasnice. `worker/rate-limits-v8.3.jsonc` je raniji predlog fragmenta: namespace brojevi u njemu su primeri, ne nezavisno izvezene stvarne vrednosti naloga. Ne primenjivati ga naslepo. Ne menjati aktuelne bindings ovim release-om.

## Hosting i runtime

Aktivni Worker kod za arhiviranje je v8.3.2; njegov compatibility date i kompletan Cloudflare deployment manifest nisu izvezeni. Nije pravljen lažni wrangler manifest sa pretpostavljenim vrednostima. Sačuvati postojeći nalog i bindings kada se kasnije odobri deployment.

Javni Pages build ima dodatni DEV guard. Lokalna forma može pripremiti POST, ali trenutni Worker flag sprečava stvarno prosleđivanje. Nijedan release test ne uključuje flagove ili stvarne servise.
