# Bezbednost i prihvaćena ograničenja MVP-a

## Kontrole koje ostaju

16 KiB JSON telo i rok čitanja 5 s, validacija dozvoljenih polja/kontakata/datuma/SR-EN, minimum 2 noći i kapacitet 3 gosta, potpisan server quote, sveže tarife/ICS pre prosleđivanja, eksplicitna potvrda promenjene/istekle cene, server Siteverify hostname/action/timestamp i fail-closed, native rate-limit bindings. Dijagnostička ruta /diagnostics/rates je uklonjena.

Email HTML escape-uje guest podatke; subject/sender ne dolaze od gosta. Vlasnički i gostujući email pokušaji su nezavisni i pokreću se tek posle Sympl prijema. Aplikativni logovi sadrže samo ograničene tehničke metapodatke, ne payload, Secret, token, IP ili guest podatke. Raw provider tekst se ne loguje. Public demo ne šalje upite.

## Prihvaćeno, ali ne rešeno

1. Nema trajne deduplikacije. Klijentski lock nije globalni idempotency zapis; dve kartice ili konkurentni zahtevi mogu dati duplikate. Pre postupanja vlasnik proverava postojeće upite.
2. Nema trajnog retry/outbox-a. Jedan ili oba emaila mogu izostati. Sympl je operativni izvor za pregled; ne ponavljati slepo upit ili email posle nepoznatog ishoda.
3. Dostupnost nije atomski zaključana: ICS provera prethodi kreiranju upita. Prihvaćen upit nije potvrđena rezervacija. Vlasnik proverava termin pre potvrđivanja.
4. Postojeći javni Sympl widget endpoint je spoljašnja ulazna tačka. Worker ne može garantovati da svaki upit u nalogu prolazi njegovu validaciju. CORS nije autentifikacija. Ne obećavati isključivi gateway.
5. Native rate limiting je približan i po Cloudflare lokaciji. HTTP 429 na sedmom zahtevu potvrđuje blokiranje, ne strogi globalni prag. Turnstile replay detekcija je takođe eventualno konzistentna, ne trajna deduplikacija.
6. Sympl acknowledgement prati postojeći HTTP 2xx ugovor; nema strukturiranog Inquiry ID-a u odgovoru ove integracije. Nepoznat ishod rešava se ručnom proverom.
7. Worker obračun se šalje u poruci i emailovima; native Sympl finansijska polja nisu prisilno sinhronizovana. Vlasnik mora koristiti dogovoreni konačni iznos.
8. Nepotvrđena/promotivna/day-specific pravila ili preklopljene tarife daju fail-closed odgovor. Ovaj release ne proširuje potvrđenu tarifnu semantiku. Posebna ponuda za celu sezonu i obračun avansa nisu implementirani.

Ne uvode se D1, Queues, dodatni Partner API ili druge usluge radi arhiviranja MVP-a. Poznati rizici se ne predstavljaju kao zatvoreni samo zato što su prihvaćeni.

## Obuhvat pregleda tajni

Predlog release-a je pattern-skeniran pre prenosa: stvarne tajne nisu nađene, credential literali u testovima su sintetički. Konačno Git stablo se proverava zasebno pre commit-a/push-a. Sirovi rezultati, test payloadovi, `.env*`, `.dev.vars*`, HAR i privatni logovi nisu deo izdanja. Javni property kontakt i licence fontova nisu guest podaci.

Prethodni pregled dostupne Git istorije obuhvatio je 23 reachable commit-a i 293 bloba (209 tekstualnih); nisu nađene potvrđene stvarne tajne. Nema tvrdnje da su obrisane reference, fork-ovi, cache-evi i administrativni logovi svih provajdera provereni.

Završni release skup ima 209 fajlova, od toga 122 tekstualna fajla pre samog manifesta. Skenirana su credential pravila i email literali; 23 credential nalaza su sintetički. Jedna dodatna email lokacija ručno je proverena: scripts/check-worker-guest-email.mjs:83 koristi rezervisani car30.example domen u mock produkcijskoj konfiguraciji, ne podatak stvarnog gosta. Neobjavljeni sirovi logovi ostaju ignorisani. Nije pronađen stvarni ključ ili neklasifikovan privatni email u pregledanom stablu.

Manifest i Git index proveravaju se byte-for-byte, uz odsustvo zabranjenih putanja; aplikativni source i package/lock fajlovi ostaju identični pregledanom izvorniku. Pattern scan nije apsolutna garancija protiv svake moguće vrste tajne, ali je dopunjen pregledom namene fajlova, fixtures i isključenjem stvarnih test artefakata.

## Izvori

- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://developers.cloudflare.com/turnstile/reference/turnstile-privacy-addendum/
