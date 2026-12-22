# ČAR 30 - Worker v8.2: vlasnički i gostujući email

Kompletan samostalni Worker: `car30-api-v8.2.mjs`. Kopija za Cloudflare editor: `../../worker-diagnostics/car30-api-v8.2.txt`.

Status: pripremljeno i testirano lokalno. Nisu izvršeni deployment, push, promene Cloudflare konfiguracije, stvarni upiti ili stvarni emailovi. Stabilni v8.1 nije menjan.

## Implementacija

Posle postojećeg uspešnog Sympl prijema (HTTP 2xx, isti kriterijum kao u v8.1), Worker pokreće dva nezavisna obaveštenja preko postojećeg Resend POST `/emails`:

1. `owner` - Dragan, adresa iz `EMAIL_TO`, postojeći srpski HTML i plain-text v8.1. Test poredi kompletan email payload sa v8.1: identičan je.
2. `guest` - gost, njegova validirana adresa iz forme, jezik `sr` ili `en`. Ima zaseban flag i zaštitu primaoca u testnom režimu.

`Promise.allSettled` pokreće obe operacije paralelno i izoluje i neočekivane greške. Neuspeh jednog slanja ne zaustavlja drugo; čak ni dva neuspešna emaila ne menjaju uspešan Sympl upit. Nema automatskog ponovnog slanja upita ili emaila. Ne koriste se batch endpoint, CC ili BCC; svaki email ima tačno jednog primaoca.

Preduslovi za oba obaveštenja ostaju isti: validan upit, dostupne noći, aktuelan serverski obračun i potvrda nove cene kada je potrebna. Odbijeni ili nepoznati Sympl ishodi ne šalju nijedan email. GET endpointi ne šalju emailove. Nema pravila avansa niti automatskog potvrđivanja rezervacije.

## Email gostu

Subject je `ČAR 30 - Vaš upit je primljen` odnosno `ČAR 30 - We have received your inquiry`. HTML i plain-text sadrže zahvalnost, dolazak/odlazak, noćenja/goste, unete kontakt podatke, obračun sa odgovarajućom korekcijom, ukupnu cenu i originalnu poruku samo ako postoji.

Srpska napomena glasi: „Vaša rezervacija još nije potvrđena. Kontaktiraćemo Vas u najkraćem mogućem roku radi potvrde dostupnosti i dogovora o rezervaciji.“ Engleska verzija prenosi isto značenje. Zadržana je napomena o informativnoj ceni. Potpis je Apartman ČAR 30 / ČAR 30 Apartment, Kraljevi Čardaci, Kopaonik.

Vizuelni identitet prati v8.1: HTML tabele i inline CSS, maksimum 560 px, Outlook MSO omotač, mobilna širina 100%, belo/bež/tamnosmeđe i diskretna zelena za popust. Nema slika, spoljnih fontova, skripti, stilskih fajlova ili novih zavisnosti. HTML podaci i atributi su escaped. Kontaktni linkovi koriste fiksirane `mailto:`/`tel:` šeme i validirane/normalizovane vrednosti. Originalna poruka nije interpretirana kao HTML.

## Frontend i ugovor zahteva

Forma sada dodaje `locale: 'sr' | 'en'` u postojeći POST `/inquiry`, uključujući ponovno slanje posle eksplicitne potvrde cene. Backend dozvoljava samo te dve vrednosti. Za stare klijente koji polje izostave koristi `sr`; eksplicitni `null`, `SR`, `en-US`, drugi jezik ili objekat odbijaju se sa `422 INVALID_LOCALE` pre Sympl slanja.

Ne dozvoljavaju se polja za proizvoljan subject, HTML, primaoca, pošiljaoca ili režim slanja. Email logika je isključivo serverska; frontend ne dobija API ključ, vlasničku/testnu adresu ili Resend ID.

Frontend izmene su u `src/scripts/reservation.ts` i `src/scripts/worker-inquiry.ts`. Timeout jednog POST-a povećan je sa 60 na **75 sekundi**. Nisu menjani kalendar, poslovna pravila, dizajn forme ili zaštita javnog demoa.

**Redosled je važan:** nova forma šalje `locale`, koje stabilni v8.1 još ne prihvata. Prvo se, nakon odobrenja, postavlja Worker v8.2, a tek zatim koristi/objavljuje novi frontend. Do tada ne treba pokušavati stvarno slanje iz nove lokalne forme prema starom Workeru. Stari frontend je kompatibilan sa v8.2 jer je izostavljen locale podržan.

## Konfiguracija

U Cloudflare-u: Workers & Pages → `car30-api` → Settings → Variables and Secrets. Sledeće je uputstvo za kasnije; konfiguracija nije menjana tokom ovog zadatka.

| Naziv | Tip | Testna vrednost / ponašanje |
|---|---|---|
| `RESEND_API_KEY` | Secret, postojeći | Zadržati postojeći ključ; nikada u kod/frontendu. |
| `EMAIL_FROM` | Variable, postojeća | `onboarding@resend.dev` za postojeći test. |
| `EMAIL_TO` | Secret, postojeći | Testna adresa vlasnika Resend naloga. |
| `EMAIL_NOTIFICATION_ENABLED` | Variable, postojeća | Samo string `true` omogućava Draganov email; nije glavni prekidač za gosta. |
| `GUEST_EMAIL_ENABLED` | Variable, nova | Podrazumevano isključeno. Samo string `true` omogućava pokušaj emaila gostu. |
| `GUEST_EMAIL_MODE` | Variable, nova | Izostavljeno znači `test`. Preporučena eksplicitna testna vrednost: `test`. Druge vrednosti osim `test`/`production` blokiraju gostujući email. |
| `GUEST_EMAIL_TEST_TO` | Secret, nova | Jedna eksplicitna dozvoljena testna adresa. Sa `onboarding@resend.dev` treba da bude adresa vlasnika Resend naloga. |
| `GUEST_EMAIL_VERIFIED_DOMAIN` | Variable, opciona | Nije potrebna u testnom režimu. Samo za kasniji odobren produkcijski režim, nakon stvarne verifikacije domena. |

Zadržati postojeće `SYMPL_API_KEY`, `INQUIRY_CONFIRMATION_SECRET`, `SEASON_END_MODE=inclusive`, `INQUIRY_SUBMISSION_ENABLED` i opcioni `DIAGNOSTIC_PASSWORD` bez promene značenja. Novi email flagovi ne aktiviraju slanje upita.

### Precizno pravilo testnog režima

Adresa gosta iz forme mora biti potpuno identična `GUEST_EMAIL_TEST_TO` (uključujući velika/mala slova). Ako adresa nije eksplicitno dozvoljena, nema gostujućeg Resend poziva. Adresa se **ne zamenjuje** testnom adresom, čime se izbegava preusmeravanje podataka proizvoljnog gosta. Sympl upit i odvojeni Draganov email ostaju nezavisni.

Nedostajuća/neispravna testna adresa, lista primalaca ili nepoklapanje daju `not_sent / GUEST_TEST_RECIPIENT_NOT_ALLOWED`. Neispravna mailbox sintaksa daje `GUEST_EMAIL_ADDRESS_INVALID` ili bezbednu konfiguracionu grešku; očigledno nevalidan kontakt već postojeća validacija upita odbija pre Sympl-a. Gostujući email podržava jednostavne ASCII adrese, bez display-name sintakse ili lista; nestandardne adrese mogu ostati u prihvaćenom upitu bez gostujućeg emaila.

### Kasniji produkcijski režim - sada ne aktivirati

Za proizvoljne validirane gostujuće adrese moraju biti ispunjena sva tri uslova: `GUEST_EMAIL_ENABLED=true`, `GUEST_EMAIL_MODE=production` i `GUEST_EMAIL_VERIFIED_DOMAIN` mora odgovarati domenu pošiljaoca `EMAIL_FROM`. Domen `resend.dev` i njegovi poddomeni su zabranjeni za ovaj režim.

Ova promenljiva je eksplicitna administratorska deklaracija, ne automatska potvrda verifikacije. Domen mora prethodno stvarno biti verifikovan u Resend dashboardu; Resend i dalje odlučuje o prihvatanju pošiljaoca. Nije dodat management API pristup, DNS provera ili pretpostavka da je domen verifikovan. Javno slanje upita ostaje poseban, isključen frontend mehanizam i ovaj režim ga ne uključuje.

## Rezultati slanja i logovi

Prihvaćen upit i dalje vraća HTTP 201, `ok=true`, `code=INQUIRY_ACCEPTED`, `outcome=accepted`, `bookingConfirmed=false`, `automaticRetryAllowed=false` i server quote.

- `emailNotification` ostaje kompatibilan vlasnički rezultat.
- Novo `guestEmailNotification` nosi gostujući rezultat.
- Statusi su `disabled`, `not_sent`, `accepted`, `rejected`, `unknown`. U oba rezultata `deliveryStatus=not_confirmed`: prihvatanje API-ja nije potvrda isporuke u inbox.

Svaki rezultat ima zaseban strukturirani zapis `stage=email_notification`, `recipientType=owner|guest`, isti requestId, status/kod, HTTP status i validan Resend UUID kada postoji. Logovi ne sadrže adresu primaoca, kontakte, originalnu poruku, email payload ili ključeve. Resend ID se ne vraća javnom klijentu. Sirovi provider odgovor ili greška ne loguju se.

Bezbednosne postavke v8.1 ostaju: fiksni URL, manual redirect, bez prosleđivanja autorizacije drugom hostu, credentials omit, ograničen odgovor od 16 KiB, nezavisan timeout svakog emaila od 8 sekundi i bez retry-a.

## Vremenski budžet

Worker ima uzastopne rokove: tarife 15 s + dostupnost 15 s + Sympl POST 20 s, zatim paralelni emailovi najviše 8 s zajedno. Zbir tih I/O rokova je **58 s**, naspram frontend POST timeout-a od **75 s**, odnosno 17 s margine za obradu i mrežu. Prethodna klijentska provera dostupnosti odvija se pre POST-a i ima svoj rok.

To nije garancija ukupnog vremena prenosa tela zahteva ili mreže. Ako se veza prekine, ostaje postojeće pravilo: nepoznat ishod zahteva ručnu proveru Sympl-a pre novog pokušaja. Slanje je best-effort; nema trajnog reda, webhook potvrde isporuke ili trajne idempotency evidencije.

## Testovi i izveštaj

```powershell
npm run test:worker-v8.2
npm test
npx tsc --noEmit
npm run build
node scripts/check-deployment.mjs
```

Rezultati:

- 45 inquiry/GET kompatibilnost scenarija nad v8.2: prošlo.
- 37 postojećih vlasničkih email scenarija nad v8.2: prošlo. Provera da je v8.1 jedino template izmenjen u odnosu na v8 ostaje test istorijskog v8.1, ne primenjuje se na novu funkcionalnu v8.2.
- **53 nova guest/dual-email scenarija:** oba uspešna, jedan/ne oba neuspešna, mrežna greška/timeout/nečitljiv odgovor, paralelni početak slanja, Sympl odbijanje/nepoznat ishod, zauzet termin i nova cena bez emaila, SR/EN subject/HTML/text, locale validacija i legacy default, invalid email, HTML injection, isključeni flagovi, zabrana proizvoljnih test adresa i preusmeravanja, produkcijski fail-closed uslovi, kontrolisan simulirani produkcijski primer, neizmenjen Draganov dizajn i v8.1 hash, provera timeout budžeta.
- Ponovljena istorijska regresija: v7.1 45 scenarija; v8 45 inquiry + 33 email; v8.1 45 inquiry + 38 email; stari pricing engine 47 scenarija. Sve prošlo.
- `npm test`: sve prošlo, uključujući stvarni kontroler forme u simuliranom DOM-u, locale prenet kroz SR/EN i potvrdu cene i produkcijsku zaštitu sa nula POST poziva.
- TypeScript i produkcijski build: prošli. Provereni su običan `/` i Pages `/car30/` build.
- Produkcijski sken: nema Sympl/Resend secrets, testne adrese primaoca, razvojnog middleware-a ili server konfiguracionih oznaka u javnom buildu. Produkcijska forma nema `data-sympl-local` i stvarno slanje ostaje isključeno.
- V8.1 ostaje SHA-256 `B4713F9788B6256E7F9137BC7D1BDEDF8FE8E924C8480AE7C964160466A320E3`.

Svi POST pozivi bili su simulirani. Testovi koriste sintetičke podatke i ne čitaju stvarne ključeve/adrese. Lokalni preview-i: `../test-results/email-v8.2/guest-sr.html`, `guest-en.html` i njihove `.txt` alternative. Prikaz u stvarnom Gmail/Outlook/mobile email klijentu nije praktično proveren.

## Redosled kasnijeg odobrenog deploymenta

1. Sačuvati postojeći v8.1 kod i prethodni frontend artifact radi povratka. Ne menjati Pricing Engine ili javnu zaštitu forme.
2. U Cloudflare-u pripremiti nove promenljive sa `GUEST_EMAIL_ENABLED=false`, `GUEST_EMAIL_MODE=test`, odgovarajućim Secret-om `GUEST_EMAIL_TEST_TO`. Za početnu read-only proveru držati i vlasnička obaveštenja isključena; postojeću inquiry konfiguraciju ne uključivati proizvoljno.
3. Postaviti kompletan v8.2 kod. To nije urađeno u ovom zadatku.
4. Isključivo GET provere `/rates`, `/calendar-rates` i `/quote` treba da vrate novu verziju, postojeće cene i token. Uporediti postojeći kontrolisani obračun; GET ne šalje emailove.
5. Tek tada pokrenuti novu lokalnu formu sa locale poljem. Stvarni POST test i uključivanje email flagova zahtevaju posebno odobrenje. Za odobreni test koristiti samo gostujuću adresu identičnu `GUEST_EMAIL_TEST_TO` i dozvoljenu za postojeći testni Resend pošiljalac. Proveriti Sympl zapis, dva odvojena requestId loga, Resend prihvatanje i stvarni inbox; prihvatanje nije isto što i isporuka.
6. Nakon odobrenja frontend deploymenta ponoviti build sa `PAGES_BASE_PATH=/car30/`, sve testove i `check-deployment.mjs`. Objaviti samo testni Pages build uz zadržan DEV guard. Ne aktivirati javno slanje.
7. Za povratak prvo vratiti prethodni frontend bez locale polja (ili zaustaviti lokalnu novu formu), pa vratiti stabilni Worker v8.1. Stari Worker odbija novo locale polje; ne vraćati samo backend dok nova forma aktivno šalje.

## Zvanični izvori i preostala ograničenja

- [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email): Bearer POST `/emails`, odvojena html/text polja i ID prihvaćene poruke.
- [Resend testni pošiljalac](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain): `onboarding@resend.dev` služi za test sa adresom vlasnika naloga; za druge primaoce potreban je verifikovan domen.

Nema automatskog retry-a pri 429, grešci ili nepoznatom ishodu, trajne deduplikacije, garantovane email isporuke, webhook-a ili obračuna avansa. Resend kvote/rate limit mogu nezavisno odbiti jedan od dva paralelna emaila. Dostupnost između provere i prijema upita nije atomski zaključana; uspešan upit nije potvrđena rezervacija. Novi frontend ne treba koristiti za stvarno slanje dok v8.2 backend nije odobreno postavljen.
