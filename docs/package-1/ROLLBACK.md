# Oporavak iz stabilnog taga

Nijedan korak ovde nije automatski deployment. Worker/frontend promene u budućnosti zahtevaju posebno odobrenje.

1. Sačuvati nepoznat ishod slanja kao unknown i proveriti postojeći zapis u Sympl-u pre ponovnog pokušaja. Ne raditi slepi retry.
2. Checkout stabilnog taga u odvojenom direktorijumu, na primer `git switch --detach package-1-v1.0.0` u čistom checkout-u. Ne resetovati main i ne pomerati tag.
3. Proveriti FILE-MANIFEST.sha256 i hash worker/car30-api-v8.3.2.mjs iz OVERVIEW.md. Vratiti kompletan odobren v8.3.2 artifact tek uz odobrenje i sa kompatibilnim bindings/runtime postavkama.
4. Zadržati rotirane aktuelne Secret vrednosti. Repo ne poseduje backup ključeva. Nikada ne vraćati ranije izloženi ključ. Privremeno/pri sigurnoj predaji ostaviti sve tri submission/email zastavice false.
5. Frontend i Worker protokol vraćati kao kompatibilan par. Stari frontend bez Turnstile tokena nije kompatibilan sa obaveznim v8.3.x server proverama. Public demo guard ostaje aktivan.
6. Paket 1 nije menjao Pages demo: njegov prethodni main commit je `2c6af5a97da26660b4d0ee9ced7617610fb9c9f7`. Ako budući odobren frontend deployment zahteva rollback, ponovo objaviti prethodno provereni artifact/commit kroz odobren postupak; ne raditi force push ili rewrite istorije.
7. Posle odobrenog oporavka izvršiti simulirane regresije i read-only provere. Pravi upiti/emailovi samo uz zasebno odobrenje. Konfiguraciju Booking/Airbnb ne dodirivati.

`package-1` i `package-1-v1.0.0` ostaju stabilni. Budući razvoj počinje na package-2 tek posle potvrde izdanja i zasebnog odobrenja; package-2 nije kreiran ovim release-om.
