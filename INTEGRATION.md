# Official Sympl integration — not active

1. Confirm the owner's Sympl plan supports Calendar and Inquiry widgets, Serbian Latin and English. Obtain official embed code from the account or provider documentation; no guessed URL/API is used.
2. Review third-party requests, processors, cookies, retention, consent requirements and the privacy notice before enabling. Never put private API keys in browser code.
3. Insert reviewed official HTML in `src/config/sympl.ts`: `calendar.sr`, `calendar.en`, `inquiry.sr`, `inquiry.en`. Set `enabled: true` only after review and approval. These strings are trusted raw HTML and may execute vendor code. Only the developer/owner may edit them.
4. `SymplCalendar.astro` and `SymplInquiry.astro` wrap the shared `SymplWidget.astro`. Its responsive container supports iframe embeds. Set meaningful localized iframe titles in official code. An iframe load hides the loading message, an error or 15-second timeout shows an error state. An iframe load is NOT proof of provider health; verify real rendering and cross-origin restrictions. For script-based widgets, wire the provider's documented ready/error callbacks before enabling; the generic wrapper intentionally times out rather than claiming success.
5. Test both languages, 320/390/768/1440px widths, keyboard focus, zoom, validation, errors, loading, third-party consent and mobile scrolling. Check that vendor content does not create horizontal overflow or keyboard traps. Adjust iframe height only from documented provider behavior.

## Reservation acceptance tests — sandbox only

Obtain authorization before connecting live channels or creating real reservations. Confirm inquiry delivery and owner notifications. Owner checks availability and temporarily holds dates; verify propagation to Booking.com and Airbnb, actual latency and conflict handling. Verify seasonal rates, minimum stays, discounts, cancellation and hold expiry/release. Confirm advance instructions are sent only at the intended point. Owner verifies bank payment manually and sends the reservation confirmation. An inquiry, widget success screen or date hold must never be described as a confirmed reservation.

No payment collection or tracking, duplicate availability store, custom admin or independent booking engine is present. Sympl remains the intended single source of truth. Email/SMS/Viber capabilities and automation triggers are unverified.
