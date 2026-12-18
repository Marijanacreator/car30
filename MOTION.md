# ČAR 30 — motion and scrolling

## Scope

Added at the owner's explicit request after the static premium redesign. Astro, TypeScript, native HTML and CSS remain the foundation. Only `gsap` 3.15.1 (including ScrollTrigger) and `lenis` 1.3.30 were added; no React, Tailwind or other UI framework.

`src/components/Motion.astro` is included only on the home pages. `src/scripts/motion.ts` owns initialization and teardown. There is no external CDN runtime request. The production motion chunk is approximately 142 kB / 53 kB gzip, measured by Vite. This is a bundle measurement, not a frame-rate or Core Web Vitals claim.

## Choreography

- Initial top-of-page arrival: eyebrow, two existing semantic heading lines, photograph mask and introduction overlap in a short 1.25-second sequence. Controls/header remain immediately usable. Keyboard focus in the hero finishes the entrance immediately.
- Selected editorial headings rise 14px on mobile / 26px on desktop with a one-time reveal. No split-character accessibility markup or font-dependent line splitting.
- Four editorial images open through a small inset mask once. Gallery buttons, caption filters, booking content and form controls are excluded.
- Fine-pointer desktop only: the large pool image moves ±1.5% within a clipped frame, and the terrace figure moves ±12px. No pinning, snapping, scroll normalization, horizontal scroll scenes or artificial page height.
- The former CSS arrival/view-timeline animations were removed to avoid competing animation engines.

## Scroll synchronization

Uses the [Lenis-maintained GSAP integration](https://github.com/darkroomengineering/lenis#gsap-scrolltrigger): a single GSAP ticker calls `lenis.raf(seconds * 1000)`, Lenis scroll events call `ScrollTrigger.update`, and GSAP lag smoothing is disabled while that instance is mounted. There is no second requestAnimationFrame loop and `autoRaf` is false.

Lenis is active only above 1024px with a fine pointer and hover. Touch remains native (`syncTouch: false`); mobile/tablet keep native scrolling. The browser owns anchors, URL hashes, history, skip links and focus. Anchor navigation stops wheel inertia and synchronizes Lenis after native hash/history movement. Keyboard scroll/focus-navigation keys cancel pending wheel inertia without preventing their native action.

ResizeObserver and debounced refreshes remeasure after gallery filters, details, lazy images, fonts or widget-driven layout changes. No layout measurement runs on each wheel event.

## Accessibility and isolation

- [GSAP matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/) scopes and reverts all animations/triggers when breakpoints or `prefers-reduced-motion` change. Reduced motion skips the effects and Lenis entirely.
- The localized footer control “Mirniji prikaz” / “Reduce motion” lets visitors opt out for the current document without storing data. When the OS requests reduced motion, the control is pressed and disabled so the site cannot override that preference.
- Base HTML/CSS remains visible without JavaScript. Styles applied by GSAP are reverted on teardown; one-time entrances clear temporary properties. No focusable controls are hidden or translated.
- Lenis excludes widgets, dialogs, forms, inputs, selects, textareas, contenteditable areas, iframes and navigation. Sympl wrappers and the lightbox carry `data-lenis-prevent`.
- Lenis's iframe pointer-events rule is explicitly overridden, preserving iframe interaction. Both Sympl components and their loading/error behavior are unchanged.
- A dialog-open observer stops background scrolling; close resumes it. Hidden documents stop the Lenis instance. `pagehide` cleanup and persisted `pageshow` remount support browser back/forward caching without accumulating tickers or listeners.

## Verification

Passed production build, six-page static safeguards and strict standalone TypeScript check of `motion.ts`. Browser checks: desktop Lenis initialization; completed hero styles cleared; wheel movement; gallery anchor position ~105px beneath the sticky header; category filtering; lightbox open/pause, Escape/resume and focus return; visitor reduced-motion toggle removes Lenis and all animated heading/parallax styles; restoring motion recreates Lenis. English mobile at 375px uses native scrolling, no horizontal overflow, and menu navigation closes correctly. No console errors/warnings observed.

Actual system-level reduced-motion emulation was unavailable in the browser tooling; its media-query lifecycle is implemented using GSAP's documented API and the same complete teardown path verified by the visitor control. No claim of device-wide frame-rate certification is made. Official live Sympl embeds are still unavailable, so their iframe interaction, internal scrolling and real reservation workflow require integration testing. No real inquiry, payment or booking was created.


## Typography and choreography refinement
Cormorant Garamond 400 regular/italic and Manrope 400/600 are self-hosted as WOFF2 under the included SIL OFL notices. Four files total 190,232 bytes (about 75% smaller than the TTF sources); only the two regular faces are preloaded. Font cmap verification includes č ć š ž đ and uppercase counterparts. No remote font runtime requests.

Authored heading lines use semantic server-rendered spans and padded clipping masks, with responsive clamp scales. GSAP reveals those lines sequentially, reading passages dissolve without displacement, equipment rows enter laterally on desktop, amenities stagger, and editorial images reveal via masks. Existing cinematic hero and restrained pool parallax remain. Gallery hover scales only the image inside its frame. Mobile keeps native scrolling and reduced travel; reduced motion reverts all GSAP styles and disables hover transforms. No new runtime dependencies.

Verification: production build, static checks, strict motion TypeScript; desktop 1280px and mobile 375px screenshots, no horizontal overflow or console errors. The visitor motion toggle restores heading opacity 1 and transform none. Actual OS reduced-motion switching was not emulated. Sympl remains an unconnected placeholder, so live provider interaction cannot yet be verified.


## Lora hero correction
Lora is now the primary editorial serif (400 for headings, 500 for h3). Manrope remains body/UI; the original Cormorant logo/wordmark is explicitly isolated from the serif token. Official Lora retains original glyph data and full Latin Extended coverage in one self-hosted WOFF2, with its OFL notice. Regular Lora and Manrope are preloaded. No dependencies or booking behavior changed.

Hero uses a continuous clamp scale, height-aware spacing, balanced line wrapping, a graduated contrast overlay and explicit mobile image crop. Logo center is independent of navigation track widths. Rendered checks: 2560, 1920, 1440, 1280, 1024, 768, 390 CSS px; additional 600px heights, SR/EN, no horizontal overflow, measured logo center offset 0px. Native browser zoom shortcut had no effect in the automation browser; 1152×720 and 720×450 effective viewports were checked as 125%/200% reflow equivalents, not an actual zoom validation. Sympl remains unconnected.


## Local availability and inquiry presentation
The booking section now renders a bilingual inline monthly calendar and complete local inquiry form instead of provider placeholders. Demonstration availability is relative to the visitor’s current date; occupied nights cannot be crossed, while checkout on the next occupied arrival date is allowed. Calendar and date fields synchronize, including across months. Keyboard arrows move by day/week. Form validation stays native; submission only shows a local status. No submission endpoint, personal-data serialization, network request, storage or reservation is created. The initial calendar also renders server-side. Existing provider adapters remain unused for a later integration.

Calendar/form panels have a restrained GSAP opacity entrance with matchMedia cleanup. All booking interactions use native scrolling. Verified desktop 1440px two-column and mobile 390px stacked layouts, SR/EN labels, date synchronization, unavailable-night rejection, month/year navigation and local submission feedback. Date logic checks cover invalid dates, checkout boundaries, leap days and year rollover.
