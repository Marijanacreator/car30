# Phase 1 validation

## Advanced motion — 6 December 2026

GSAP/ScrollTrigger + Lenis build and browser checks are documented in MOTION.md. Verified desktop wheel/anchors, hero cleanup, filtered lightbox scroll lock and focus return, manual reduced-motion teardown/re-enable, and English mobile native scrolling/menu. Strict TypeScript validation of the motion module passed. No live Sympl workflow or exhaustive device performance audit claimed.

## Premium redesign — 6 December 2026

The later premium redesign supersedes the initial browser-access limitation below. Production build and six-page checks passed. Browser interaction and layout checks completed at 320/375/768/1024/1440px; no horizontal page overflow. SR and EN inspected. Gallery filter yielded seven complex photos; filtered lightbox next changed the counter to 2/7, Escape closed it and focus returned to its opener. Mobile menu expanded and closed on navigation. Both Sympl wrappers remained present without forms/iframes. All 18 gallery photographs remain; owner-selected hero and fir-tree location images preserved. Fonts loaded locally, Serbian Latin glyphs checked, and token contrast measured. See DESIGN.md for design references, exact contrast values and limits. No comprehensive WCAG or performance score claimed.

6 December 2026: Astro 5.18.2 production build passed (7 pages plus robots/sitemap endpoints). `npm test` passed for six localized content pages. Local Astro HTTP response verified as 200 using a no-proxy request. Built-in browser timed out reaching loopback, so desktop/mobile visual review and interactive browser checks remain UNVERIFIED. No accessibility or performance score is claimed. Dependency installation used Windows system CA trust; certificate validation was retained. Astro telemetry is disabled by the local CLI wrapper.

Automated: `npm run build` compiles Astro static routes; `npm test` verifies six localized pages, single h1, local references, home anchors, disabled indexing, no inquiry forms/iframes, structured-data markup, native dialog, robots and sitemap. Tests assert current prototype safeguards; revise indexing assertions when publication is approved.

Manual review required: responsive desktop/mobile layouts, gallery open/close, Escape/arrow keys, focus return and focus containment, menu state, FAQ, locale links, external links, zoom, reduced motion and long English copy. Run actual browser audits before claiming WCAG 2.2 AA or Core Web Vitals results. Confirm image rights, localized metadata with the final domain, structured-data eligibility and third-party behavior separately.

Sympl is not integrated; inquiry delivery, availability, notifications, channels, payments and confirmation workflows are not tested. These remain Phase 2/3 acceptance gates in INTEGRATION.md.
