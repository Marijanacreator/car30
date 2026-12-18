# Worker v7.1

Kompletan samostalni kod: `car30-api-v7.1.mjs`. Kopija za Cloudflare editor: `../../worker-diagnostics/car30-api-v7.1.txt`. Postojeće verzije v6 i v7 sačuvane su.

Jedine izmene u odnosu na v7 su oznaka verzije i format funkcije `draganMessage`. Četiri sekcije koriste `=== PODACI O GOSTU ===`, `=== DETALJI BORAVKA ===`, `=== OBRAČUN CENE ===` i `=== PORUKA GOSTA ===`. Pojedinačni kontaktni podaci, detalji boravka i obračunske stavke odvojeni su znakom ` | `. Konačni iznos koristi `>>> UKUPNO: ... <<<`. Prelomi redova, podaci, originalna poruka gosta i obe napomene ostaju sačuvani. Nije dodat HTML.

Konfiguracija, zaštite i ograničenja iz `INQUIRY-V7.md` ostaju isti. Nisu menjani validacija, Pricing Engine, API endpointi, slanje upita ili frontend.

Provere:

- `node --check worker/car30-api-v7.1.mjs`: prošao.
- `node scripts/check-worker-inquiry.mjs`: 45 scenarija prošlo; uključene dodatne provere četiri naslova, separatora, istaknutog ukupnog iznosa, originalne poruke i napomena.
- `node ../worker-diagnostics/check-pricing-v6.mjs`: 47 scenarija prošlo.
- Pojedinačno ponovljeni postojeći testovi reservation, sympl, availability, pricing-client i worker-calendar: svi prošli.
- `npm test`: ponovljena ranije postojeća greška statičkog `dist` testa za putanju `/car30/fonts/lora-latin-extended.woff2`. Frontend i build nisu menjani u ovom zadatku.

Svi upstream pozivi u testovima su simulirani. Nije bilo stvarnih POST zahteva, mrežnih testova, deploymenta ili promene Cloudflare konfiguracije. Prikaz separatora u stvarnom Sympl interfejsu ostaje za kasniji odobreni test.
