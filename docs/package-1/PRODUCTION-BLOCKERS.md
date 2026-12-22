# Pre javne produkcije

Paket 1 je stabilni razvojno/testni snapshot, ne produkcijsko odobrenje. Tri submission/email zastavice ostaju false. Rotacija izloženog Turnstile ključa je potvrđena i ne ostaje otvoren bloker.

| Stavka | Dokaz i posledica | Predloženi obim / procena |
| --- | --- | --- |
| Zavisnosti | Zaključane verzije uključuju Astro 5.18.2, esbuild 0.27.7 i Sharp 0.34.5. Prethodni audit prijavio je 8 pogođenih paketa. Poznati advisory-i ostaju; neposredna eksploatabilnost na ovom statičkom Pages sajtu nije dokazana. | Trijaža i posebno odobreno ažuriranje sa regresijama, okvirno 1-2 dana. Ne koristiti audit fix --force. Verzije se u ovom release-u ne menjaju. |
| Privatnost | src/i18n/translations.ts i dalje sadrži prototipski privacy tekst. Stvarni tok uključuje Cloudflare/Turnstile, Sympl i Resend. | Dopuniti SR/EN operatorom, svrhama, primaocima, rokovima i pravima/kontaktom; proveriti da javni ICS ne izlaže podatke gostiju. 2-4 h uz potvrdu vlasnika. Ovo nije pravni sertifikat. |
| Pravni/uslovi | Legal/FAQ tekst ostavlja podatke izdavaoca, otkazivanje i refund/avans uslove za potvrdu. | Vlasnička potvrda i usklađivanje sadržaja, 30-90 min plus odluka vlasnika. Nema automatskog obračuna avansa u ovom obimu. |
| Produkcijski email režim | Realni test potvrđuje isporuku testiranog toka, ne automatski dozvolu za proizvoljne stvarne primaoce. Private runtime config nije izvezen. | Pregled pošiljaoca/verifikovanog domena, režima, zastavica i primalaca bez prikazivanja tajni, 20-45 min. Ne ponavljati već potvrđene testove bez potrebe. |

Novi npm audit u završnom pregledu nije dao upotrebljiv rezultat. Broj 8 je iz prethodnog sačuvanog izveštaja, ne tvrdnja o svežoj potpunoj advisory bazi. Primeri izvora:

- https://github.com/advisories/GHSA-26w7-cxv4-gfx2
- https://github.com/advisories/GHSA-g7r4-m6w7-qqqr

Opcionalno kasnije: uključiti aktuelne Worker regresije u postojeći CI, strožu frontend response schema/CSP i kontrolisati canonical engine kopije. To nije opravdanje za novu infrastrukturu ili promenu poslovnih pravila u release-u.
