# ČAR 30 Worker v7 — lokalno pripremljen, nije deployovan

Kompletan samostalni kod: `car30-api-v7.mjs`. Postojeći `car30-api.mjs` (v6) nije promenjen. Frontend nije povezan sa novim endpointom. Nijedan stvarni POST nije izvršen.

## Arhitektura

`POST /inquiry` proverava telo zahteva, potpis prethodno prikazanog obračuna, zatim ponovo preuzima tarife i koristi isti `normalizePayload` / `priceQuote` kao GET `/quote`. Poslednje čitanje pre slanja je svež GET Sympl ICS kalendara. Ne koristi frontend dostupnost niti frontend iznose. DTSTART je uključen, DTEND isključen; otkazani i transparentni događaji ne blokiraju. Nepodržani ili nečitljivi kalendari zaustavljaju slanje.

GET `/rates`, `/quote`, `/calendar-rates` i zaštićena dijagnostika ostaju funkcionalni. `/quote` dobija samo dodatna polja `quoteToken` i `quoteTokenExpiresAt` kada je podešen novi signing secret. Sam obračun ostaje identičan v6. Valuta EUR, minimum 2 noći, najviše 3 gosta, inclusive kraj sezone i sve postojeće korekcije ostaju nepromenjeni.

## Konfiguracija za kasnije odobreno testiranje

- Zadržati postojeći Cloudflare secret `SYMPL_API_KEY`; ne upisivati ključ u kod.
- Zadržati `SEASON_END_MODE=inclusive` i postojeći opcioni `DIAGNOSTIC_PASSWORD`.
- Dodati zaseban Cloudflare **Secret** `INQUIRY_CONFIRMATION_SECRET`: kriptografski nasumična vrednost od najmanje 32 znaka, najviše 4096. Nije Sympl API ključ. Služi za HMAC-SHA256 potpis obračuna; vrednost se nikada ne šalje klijentu. Promena secreta poništava ranije tokene.
- `INQUIRY_SUBMISSION_ENABLED` je podrazumevano isključen. Samo tačna string vrednost `true` omogućava prosleđivanje. Ne uključivati bez odobrenja kontrolisanog stvarnog testa.
- CORS ostaje ograničen na postojeće GitHub Pages i dva lokalna origin-a. CORS nije autentifikacija i ne štiti od direktnih skriptovanih poziva.

Kod je fiksiran na postojeći **ČAR 30 – Test** rental/account. Klijent ne može da bira drugi rental ili upstream URL. Autorizacija odlazi samo na fiksirani Client API GET. Nijedan redirect se ne prati, posebno ne sa Authorization header-om.

## Ugovor za buduće povezivanje forme

1. GET `/quote?arrival=2030-03-01&departure=2030-03-04&guests=2` vraća obračun i potpisani `quoteToken` (važi 15 minuta).
2. POST `/inquiry`, `Content-Type: application/json`, telo:

```json
{
  "arrival": "2030-03-01",
  "departure": "2030-03-04",
  "guests": 2,
  "name": "Sintetički Gost",
  "email": "synthetic@example.invalid",
  "phone": "+381 60 0000000",
  "message": "Opciona originalna poruka gosta",
  "quoteToken": "TOKEN_IZ_GET_QUOTE"
}
```

Ovo je primer ugovora, ne poziv za stvarno slanje. Kontakt podaci su obavezni; poruka je opciona. Dodatna polja, uključujući cenu ili rental override, odbijaju se. Ograničenja: telo 16 KiB stvarnih UTF-8 bajtova; ime 120, email 180, telefon 40, poruka 2000 znakova. Datumi moraju biti stvarni YYYY-MM-DD, dolazak ne sme biti u prošlosti prema Europe/Belgrade. Postojeći zaštitni limit engine-a za veoma duge periode ostaje nepromenjen.

3. Ako se noćne cene, korekcija ili zbir promene, server vraća 409 `PRICE_CHANGED`, aktuelni `quote` i novi confirmation token. Frontend mora prvo prikazati novi obračun i tražiti jasnu korisničku potvrdu. Tek nakon nje ponavlja POST sa novim tokenom i `confirmPrice: true`. I tada se ponovo proveravaju tarife i dostupnost. Ako se cena opet promenila, slanje se ponovo zaustavlja. Istekli obračun takođe traži potvrdu. Token ne sadrži kontakt podatke i nije idempotency ključ.

## Odgovori

| HTTP | Kod / ishod | Značenje |
|---|---|---|
| 201 | `INQUIRY_ACCEPTED`, `accepted` | Sympl vratio HTTP 2xx za jedini pokušaj slanja; rezervacija nije potvrđena. |
| 400 / 422 | konkretna greška polja/datuma/tokena, `not_sent` | Zahtev nije prosleđen. |
| 413 / 415 | preveliko telo / pogrešan format | Zahtev nije prosleđen. |
| 409 | `STAY_UNAVAILABLE`, `not_sent` | Boravak obuhvata zauzetu noć. |
| 409 | `PRICE_CHANGED`, `QUOTE_EXPIRED`, `PRICE_CONFIRMATION_REQUIRED` | Vraćen svež obračun i token; potrebna potvrda. |
| 503 | konfiguracija / nedostupne tarife ili kalendar | Slanje zaustavljeno; nema izmišljenih cena. |
| 502 | `SYMPL_INQUIRY_REJECTED`, `rejected` | Upstream vratio 4xx osim 408; ne ponavlja se automatski. |
| 502 | `INQUIRY_OUTCOME_UNKNOWN`, `unknown` | Timeout, mrežna greška, redirect ili 5xx/408 posle pokušaja slanja. Proveriti Sympl ručno; ne slati ponovo automatski. |

Odgovori sadrže `requestId`, bez kontakata ili sirovih upstream grešaka. `bookingConfirmed: false` i `automaticRetryAllowed: false` su eksplicitni. Logovi sadrže samo tehničku fazu, bezbedni kod, HTTP status i ishod. Originalna poruka gosta prenosi se na kraju strukturirane srpske poruke za Dragana, posle serverom izračunatog međuzbira, korekcije i ukupnog iznosa.

## Testiranje bez mreže

Iz foldera `car30`:

```powershell
node --check worker/car30-api-v7.mjs
node scripts/check-worker-inquiry.mjs
node ../worker-diagnostics/check-pricing-v6.mjs
```

Rezultat: 45 novih simuliranih scenarija i 47 postojećih testova engine-a prošlo. Nove provere uključuju prihvatanje upita, validaciju, veličinu/format tela, potpis/istek obračuna, promenu cene i potvrdu, ponovnu promenu, zauzete noći, odjavu, otkazivanje, nečitljiv ICS, greške tarifa, preklapanje sezona, neuspehe POST-a bez retry-a, CORS, privatnost logova i poređenje GET rezultata sa v6 kroz sve cenovne kategorije i sezonsku granicu od 250 EUR. Timeout scenario simulira prekid fetch-a; ne čeka stvarnih 20 sekundi.

Prošli su i postojeći funkcionalni testovi reservation, sympl, availability, pricing-client i worker-calendar. Puna komanda `npm test` nije prošla jer postojeći `dist` sadrži GitHub `/car30/` putanje koje statička provera traži direktno ispod `dist` (nedostaje `/car30/fonts/lora-latin-extended.woff2`). Frontend/build nisu menjani radi ovog Worker zadatka.

## Preostala ograničenja

- Nema trajne idempotency evidencije: ponovljen ručni POST može kreirati duplikat. HMAC potvrđuje obračun, ne sprečava replay. Nema D1/Queues niti tvrdnje o exactly-once isporuci. Posle nepoznatog ishoda obavezna je ručna provera pre novog pokušaja.
- Javnom widget endpointu nije potvrđen idempotency mehanizam. HTTP 2xx tretira se kao prihvaćen upit, kao u postojećem widget toku; ne izmišlja se Inquiry ID iz odgovora `Done.`.
- Svež ICS GET ne obezbeđuje atomsku rezervaciju niti uklanja moguće kašnjenje Sympl kalendara. Između provere i prijema upita stanje može da se promeni. Upit ne blokira datum i ne potvrđuje rezervaciju.
- CORS i ograničenja tela nisu zaštita od spama. Nije dodata nova infrastruktura za globalni rate limit, bot zaštitu ili trajno sprečavanje duplikata. Pre javnog uključivanja slanja treba dogovoriti taj operativni rizik.
- Nije izvršen deployment, stvarni upstream POST ili test stvarnog Cloudflare runtime-a. Browser forma još koristi postojeći mehanizam i zaštitu; nije povezana sa v7.
