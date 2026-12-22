# ČAR 30 - Worker v8 sa Resend obaveštenjem

Kompletan samostalni kod: `car30-api-v8.mjs`. Kopija za Cloudflare editor: `../../worker-diagnostics/car30-api-v8.txt`. V7.1 je sačuvan neizmenjen. Nije izvršen deployment, push, promena Cloudflare konfiguracije ili stvarno slanje upita/emaila.

## Tok

Validacija, token potvrde cene, sveža dostupnost i Pricing Engine ostaju isti kao u v7.1. Tek kada postojeći Sympl Inquiry endpoint vrati HTTP 2xx, Worker može da izvrši **jedan** POST `https://api.resend.com/emails`. Sympl prijem se i dalje utvrđuje istim kriterijumom kao u stabilnoj verziji; ne izmišlja se Inquiry ID iz odgovora `Done.`.

Email koristi isključivo serverski validirane podatke i ponovo izračunat konačni obračun. Ima četiri sekcije: PODACI O GOSTU, DETALJI BORAVKA, OBRAČUN CENE i PORUKA GOSTA. Sadrži datume, broj gostiju i noćenja, međuzbir, postojeći popust/doplatu i istaknut UKUPNO. Originalna poruka čuva se u tekstualnoj alternativi; u HTML-u se svi podaci escape-uju za `& < > " '`, a tek zatim se prelomi pretvaraju u bezbedne `<br>` oznake. Nema proizvoljnog korisničkog HTML-a ili URL-ova.

HTML je samostalan, na srpskom, sa inline stilovima, ograničenom širinom i bez spoljnih slika, fontova, skripti ili tracking elemenata. Plain-text alternativa koristi postojeći format sa separatorima iz v7.1. Zadržane su napomene o informativnoj ceni i tome da upit nije potvrđena rezervacija. Nisu dodati avans, pravila naplate ili automatsko potvrđivanje rezervacije.

## Konfiguracija (uputstvo za kasnije, sada nije menjana)

| Naziv | Tip | Namena |
|---|---|---|
| `RESEND_API_KEY` | Secret, postojeći | Bearer autorizacija isključivo ka fiksiranom Resend URL-u. |
| `EMAIL_FROM` | Variable, postojeća | `onboarding@resend.dev`, jedna obična email adresa bez display-name sintakse. |
| `EMAIL_TO` | Secret, postojeći | Jedna testna adresa vlasnika Resend naloga. Ne dolazi sa frontenda. |
| `EMAIL_NOTIFICATION_ENABLED` | Variable, nova | Podrazumevano isključeno. Samo tačan string `true` omogućava obaveštenja. Izostavljena promenljiva ili `false` ne šalju email. |

Postojeći `SYMPL_API_KEY`, `INQUIRY_CONFIRMATION_SECRET`, `SEASON_END_MODE`, `INQUIRY_SUBMISSION_ENABLED` i opcioni `DIAGNOSTIC_PASSWORD` zadržavaju isti smisao. Ne treba unositi ključeve ili adrese u kod. Email flag ne uključuje slanje upita i ne uklanja zaštitu javnog frontenda.

Neispravna ili nedostajuća email konfiguracija daje email status `not_sent`, ali ne poništava prihvaćen Sympl upit. Podržan je jedan konfigurisan primalac; gost ne određuje `to`, `from`, `cc`, `bcc`, subject ili proizvoljne headere. Ne šalje se automatski email gostu.

## Resend zahtev i zaštite

- JSON polja: `from`, `to` (niz sa jednom adresom), fiksirani `subject`, `html`, `text`.
- `Authorization: Bearer ...` koristi samo Resend secret, bez Sympl ključa.
- `redirect: manual`: nema praćenja preusmeravanja i prosleđivanja autorizacije drugoj destinaciji.
- Rok od 8 sekundi obuhvata fetch i čitanje odgovora; telo odgovora ograničeno je na 16 KiB.
- Jedan pokušaj slanja, bez automatskog retry-a emaila ili upita, bez novih biblioteka ili infrastrukture.
- Sirovi Resend odgovor i tekst greške ne loguju se niti vraćaju frontendu. Resend ID se prihvata za log samo ako odgovara UUID formatu, da se u log ne bi uneo proizvoljan provider tekst.

## Odgovori i evidencija

Prihvaćen Sympl upit u svim email scenarijima zadržava HTTP **201**, `ok: true`, `code: INQUIRY_ACCEPTED`, `outcome: accepted`, `bookingConfirmed: false` i postojeći `quote`. Dodatno polje `emailNotification` sadrži samo status, bezbedni kod, `deliveryStatus: not_confirmed` i `automaticRetryAllowed: false`. Postojeći frontend ignoriše dodatnu metainformaciju i nastavlja da prikazuje uspešan prijem upita.

| Email status | Značenje |
|---|---|
| `disabled` / `EMAIL_DISABLED` | Flag nije tačan string `true`; nema Resend poziva. |
| `not_sent` / `EMAIL_CONFIGURATION_INVALID` | Nedostaju ili nisu validne email postavke; nema Resend poziva. |
| `accepted` / `EMAIL_ACCEPTED` | Resend vratio HTTP 2xx i validan ID. To nije potvrda isporuke. |
| `rejected` / `EMAIL_REJECTED` | Resend vratio HTTP 4xx osim 408; nema retry-a. |
| `unknown` | Timeout, mrežna greška, preusmeravanje, 5xx/408 ili neispravan/nepotpun odgovor posle pokušaja slanja. Nema retry-a. |

Bezbedni log `stage: email_notification` sadrži `requestId`, `emailStatus`, `emailCode`, `emailHttpStatus`, `resendId` kada postoji i `deliveryStatus: not_confirmed`. Ne sadrži adresu primaoca, kontakte gosta, originalnu poruku, HTML/text payload ili API ključ. Resend ID nije izložen kroz javni frontend odgovor.

Odbijen/nepoznat Sympl ishod, nevalidni podaci, zauzet period, zahtev za potvrdu cene i isključeno slanje upita uopšte ne pozivaju Resend. GET endpointi ne pozivaju Resend.

## Testiranje i rezultati

Iz foldera `car30`:

```powershell
npm run test:worker-v8
npm test
npx tsc --noEmit
node ../worker-diagnostics/check-pricing-v6.mjs
```

- Sintaksna provera kompletne v8: prošla.
- **45** postojećih inquiry/kompatibilnost scenarija izvršenih nad v8: prošlo.
- **33** email scenarija: prošlo. Uspešno slanje nakon Sympl-a, ispravan iznos 441 EUR, popust 10%, doplata 25%, obračun bez korekcije, prazna poruka, HTML escape i očuvan tekst; isključen flag; HTTP 400/401/403/422/429; redirect, 408/500/503, mrežna greška, prevelik i neispravan odgovor; stvarno simulirano aktiviranje timeout-a i prekid čitanja tela; loša konfiguracija; odbijen/nepoznat Sympl ishod; nevalidni/zauzeti periodi i promena cene; identični GET rezultati i neizmenjen v7.1.
- Postojeći kompletan `npm test`: prošao, uključujući simulirani frontend tok i zaštitu javnog slanja.
- TypeScript: bez grešaka.
- **47** postojećih pricing/endpoint testova: prošlo.
- SHA-256 v7.1 ostaje `10C31B3FABD887D7796DE326BE45968CF25532E4778B50AEFC0F55DB1AECFCEE`.

Svi POST pozivi u testovima su simulirani. Testovi ne čitaju stvarne Resend ključeve/adrese i ne šalju emailove ili upite. Nema novog builda/deploymenta frontenda zato što njegov kod nije menjan.

## Ograničenja i sledeći odobreni test

- `onboarding@resend.dev` je testni pošiljalac i može slati na adresu povezanu sa Resend nalogom. Za druge primaoce potrebni su verifikovan domen i odgovarajući pošiljalac. Postojeća testna konfiguracija odgovara ovom režimu, ali nije praktično proveravana u ovom zadatku.
- HTTP prihvatanje i Resend ID ne dokazuju isporuku u inbox. Nisu dodati webhook, provera naknadnih statusa ili tvrdnja da je poruka isporučena. Isporuka se proverava kasnije u Resend dashboardu/primaočevom sandučetu.
- Obaveštenje je sinhroni best-effort korak posle prihvatanja upita; nema trajnog reda, automatskog oporavka ili garantovane isporuke. Prekid izvršavanja Workera može ostaviti prihvaćen Sympl upit bez emaila. Nema automatskog ponavljanja koje bi moglo napraviti duplikat.
- Ukupno čekanje može biti duže za najviše 8 sekundi. Ako browser izgubi vezu, i dalje važe postojeća pravila za nepoznat ishod upita: prvo proveriti Sympl, ne slati ponovo automatski.
- HTML je automatski proveren kao sadržaj, ne vizuelno u Gmail/Outlook/mobile klijentima. Posle odobrenja potrebno je proveriti stvarni prijem i prikaz jednog kontrolisanog obaveštenja.

## Zvanični izvori

- [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email): POST `/emails`, Bearer autorizacija, `from`, `to`, `subject`, `html`, `text` i odgovor sa ID-em.
- [Ograničenje resend.dev testnog pošiljaoca](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain): test slanja na adresu vlasnika naloga, verifikovan domen za druge primaoce.
- [Resend pregled slanja i dashboarda](https://resend.com/docs/dashboard/emails/introduction).
