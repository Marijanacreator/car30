# ČAR 30 — editorial alpine redesign

## Latest section rhythm and hero photograph

Owner's subsequent hospitality references now guide the apartment/seasonal sections. Replaced the abstract “room for simple things” lead with a centered, factual studio introduction, followed by one rounded apartment photo and a compact amenities area. Removed the standalone terrace figure and its “open door to a slower morning” caption from the story section; the terrace photograph remains in the approved gallery. Removed the unused terrace parallax animation.

Seasonal articles now alternate image/text rows with consistent spacing and 26px image radii (22px mobile). The pool frame, inset complex panel and fir-tree location photo also share the softened geometry. Existing complex and activity copy remains pending later editorial instructions. The approved 18-photo gallery is unchanged.

The owner supplied `01 SLIKE/SAJT SLIKE/hero.png` as the new hero. It is now served as `public/images/hero.webp` with 480px/900px responsive versions, correct source dimensions and a full-viewport sizes hint. Original untouched; social-preview metadata updated. Build/static safeguards and strict motion TypeScript check passed; hero loading, removed terrace figure, gallery count, image radii and mobile/tablet overflow checked in the browser.

## Photo mosaic correction — owner gallery references

The owner's two gallery screenshots supersede the earlier staggered, captioned grid. All 18 approved photographs and their order remain. Desktop uses a compact repeating mosaic: one large two-row frame, two small frames and one wide frame, then the mirrored arrangement. Mobile uses full-width lead images with paired smaller frames. Gaps are 8px desktop / 6px mobile and corners are softly rounded.

Removed visible gallery headings, marketing copy, filters, counts, plus controls and permanent captions. A hidden semantic heading and descriptive alt/button labels retain navigation and screen-reader context. Apartment images have no visual captions, including in the lightbox. Complex and surroundings have short on-image overlays that rise/fade only on precise-pointer hover or keyboard focus; they disappear otherwise. Touch visitors see the relevant extra-facility text after opening the lightbox. Spa/restaurant supplementary charges and the supplied photo credit remain in that context. Reduced-motion disables the overlay transition.

Production build and six-page safeguards passed. Desktop first mosaic measured 671×642px lead / 331×317px pair / 671×317px wide frame at the tested viewport. Browser confirmed no permanent captions or apartment overlays, apartment lightbox caption hidden, spa caption displayed in the lightbox, keyboard focus return and visible focus overlay. Mobile 375px settled without horizontal overflow. No owner source photographs were changed.

## Latest owner reference correction — 6 December 2026

The six owner-supplied screenshots in `02 INSPIRACIJA` now take precedence for the arrival experience. Hero is a full-bleed approved apartment photograph in a softly rounded frame, with restrained white serif copy and a transparent, centered-brand navigation. A circular menu opens a warm ivory navigation panel on desktop and mobile; the header gains an ivory surface after leaving the hero. Native links, Escape/focus return, and outside-click closure remain functional.

Palette updated to the supplied Warm Ivory `#F2EDE4`, Sand `#D4C5B2`, Oak `#A38B72`, Walnut `#68584A`, Espresso `#302C27` direction. Redundant hero footnote, photo caption, repeated welcome label and text-only fact strip were removed. Three restrained icon/label amenities replace the strip. The hero motion now gently settles the image instead of masking the full-bleed container. Owner has indicated that apartment/complex/gallery sections will receive separate instructions; their content, 18 gallery photographs and order remain preserved at this step.

Build, static checks and strict motion TypeScript check passed. Desktop/mobile menu, Escape focus return, SR/EN links and 320/375/768/1024/1440px overflow checks completed.

## Direction and diagnosis

The previous layout repeated an equal split hero, green feature panels, uniform gallery tiles and three-column amenities. The redesign uses chalk, walnut, chestnut and stone, expressive self-hosted Cormorant Garamond (regular/italic), readable Manrope, thin rules and a deliberately varied photographic rhythm. It presents a private studio rather than implying a luxury hotel classification.

The owner's chosen hero photograph remains. The apartment story now pairs a large living-room image with a smaller terrace image; descriptive amenity rows replace three matching columns. The gallery retains all 18 approved images and their order, but uses alternating scales, captions and text-tab filters. A panoramic pool photograph leads into an inset editorial description; complex facilities use native details/summary. Winter uses the approved snowy complex photograph. The location keeps the owner's requested fir-tree image. A single walnut-colored reservation chapter contains both isolated Sympl components; no live calendar or inquiry behavior is invented. The footer has a large typographic wordmark, compact navigation and operator/legal placeholders.

## Art-direction sources reviewed

- [The Brecon](https://thebrecon.com/en/): photography-led arrival and warm material tones.
- [Eriro](https://eriro.at/): negative space, expressive typography and off-center image composition. The text fetch was unavailable, but the rendered homepage was inspected.
- [7132](https://7132.com/en/): restrained navigation and immersive images.
- [Passalacqua](https://www.passalacqua.it/en/): clear reservation entry and image-led storytelling.
- [BEAUSiTE](https://www.beausitezermatt.ch/en/): distinction between property identity and seasonal photography.

Only broad principles informed the work. Their assets, branding, hotel claims, booking engines and full layouts were not copied.

## 21st.dev MCP research

Nine focused searches covered hospitality heroes, asymmetric editorial layouts, navigation, immersive photography, image galleries, typography, reservation interfaces, scroll motion and footers. Metadata, dependency requirements and selected visual previews were inspected.

| Reference | Assessment and use |
| --- | --- |
| [Editorial service list](https://21st.dev/@ibrandify/components/editorial-service-list) | Source fetched and preview inspected. Recreated its restrained row/accordion principle with Astro and native HTML details/summary for the complex facilities. No React state, Tailwind, numbering, arrows or demo animation copied. |
| [Minimal Two-Column Footer](https://21st.dev/@ln-dev7/components/footer-17) | Source fetched and preview inspected. Adapted the compact brand/navigation/legal hierarchy in Astro; expanded it with a locally typeset ČAR 30 wordmark. |
| [Classy Hero](https://21st.dev/@jatin-yadav05/components/classy-hero) | Preview inspected; rejected as a technology/agency visual with dark effects and Framer Motion dependencies. |
| [Die Cut Postcard Hero](https://21st.dev/@systra-tools/components/die-cut-postcard-hero) | Researched, not selected; Lucide React/Framer Motion requirements conflict with the static project. |
| [Immersive Full Screen Navigation](https://21st.dev/@hyperiux/components/immersive-full-screen-nav) / [Elevate Navbar](https://21st.dev/@hyperiux/components/elevate-navbar) | Researched, not installed; GSAP is unnecessary for the existing accessible menu. |
| [Immersive Scroll Gallery](https://21st.dev/@ishamsu/components/immersive-scroll-gallery) / [PhotoBox](https://21st.dev/@abushaidislam7/components/photo-box) | Researched, not installed; no Framer Motion introduced. Gallery composition is bespoke CSS Grid with the existing native dialog. |
| [Portfolio and Image Gallery](https://21st.dev/@iamsatish4564/components/portfolio-and-image-gallery) / [Image Gallery](https://21st.dev/@prebuiltui/components/image-gallery) | Researched; retained the project's accessible lightbox and filters rather than importing a React gallery. |
| [Editorial Testimonial](https://21st.dev/@jatin-yadav05/components/editorial-testimonial) / [Editorial Column Showcase](https://21st.dev/@abushaidislam7/components/editorial-column-showcase) | Researched but not used; no verified guest quotations exist and no Next/Framer dependency is needed. |
| Seat Picker / ReUI Field | Search results for reservation UI were not a fit. Sympl remains the only planned source of booking UI and data. |
| [Whisper Text](https://21st.dev/@kauasodreas/components/whisper-text) / [Text Gradient Scroll](https://21st.dev/@bundui/components/text-gradient-scroll) | Researched, rejected. No GSAP, gradients, hidden text or costly scroll effects added. |
| [Footer with Big Wordmark](https://21st.dev/@vilqor/components/wordmark-footer) | Researched but not imported; the final oversized wordmark is native text and CSS. |

## System and implementation

- Colors: chalk `#f2efe8`, paper `#fbf9f4`, stone `#e6e0d5`, ink `#302920`, muted `#6c6156`, chestnut `#79482f`, walnut `#352d26`.
- Font files and SIL Open Font Licenses are in `public/fonts`. Fonts are served locally; no visitor request to Google Fonts is needed. Serbian Latin glyphs ČĆŠŽĐ/čćšžđ were checked with Pillow glyph rendering against a missing-glyph reference.
- Fluid spacing: 5–10rem major section rhythm; 1.4rem mobile gutters; 12-column editorial grids. Main body copy is at least 16px; photo/legal metadata is smaller.
- Square, minimally styled controls; visible focus; a persistent reservation CTA (short localized label on phones with a full accessible name).
- Motion is limited to short arrival transitions and optional CSS view-timeline image cropping. Content remains visible without animation support. Reduced-motion media queries disable animation and smooth scrolling.
- No new npm dependencies. Astro 5/TypeScript/static output preserved. No React, Tailwind, Framer Motion, GSAP, booking backend or analytics added.
- Optimized WebP copies have 480px/900px responsive sources; gallery lightbox still uses the full approved website copy. Owner originals remain untouched. Run `scripts/responsive-images.py` with a Pillow-enabled Python after changing website image copies.

## Verification and limits

Production build and existing six-page checks passed. Browser checks covered 320, 375, 768, 1024 and 1440px widths without horizontal page overflow; SR and EN navigation; mobile open/close; category filtering; seven-image filtered lightbox, next control, Escape and focus return; 18 gallery images and two disabled Sympl adapters. No broken loaded images were observed.

Token contrast calculations: body/chalk 12.49:1, muted/chalk 5.25:1, CTA 7.18:1, booking text/walnut 8.44:1, chestnut/chalk 6.58:1. These are specific token-pair checks, not a complete WCAG certification. No measured Lighthouse/Core Web Vitals score is claimed. Final domain/indexing, operator details, contact, photo permissions and official Sympl integration remain pre-publication gates. Site stays local and unpublished.


## Full-width chapter backgrounds — 2026-12-07
Warm White #FCFBF8: apartment introduction, gallery, facilities, reviews and closing contact. Warm Ivory #F0EBE2: comfort/equipment, seasonal stories, location and FAQ. Natural Sand #E4DBCE: resort experience. Dark Espresso #302C26: availability/inquiry. Color is on each full-width section, with shared constrained reading gutters. Location and FAQ intentionally remain one continuous chapter. The resort copy no longer floats on a rounded card; it sits directly on the sand field. Existing photographic radii, hero, typography, animation, gallery and form interactions are retained.

The location link uses the public marker on the owner's Booking listing (43.274476206583, 20.766398720815), verified 2026-12-07, instead of a broad address search. The map opens externally; no tracking iframe was introduced.


## Architectural apartment composition — 2026-12-07
The apartment introduction retains its original copy. Its authentic dnevna-5 photograph and amenities now join the comfort descriptions in a single editorial section: photograph and reading column on desktop, then one thin divider and an integrated three-column amenities list. Tablet stacks the photograph and copy, while mobile amenities use two columns. All labels, descriptions and translations are retained. No amenity cards, shadows or dashed borders.

The pool/resort chapter is pure white #FFFFFF, with photographic corner radii reduced to 8px. Location stays #F0EBE2; FAQ now has its own #FFFFFF chapter with complete vertical padding, solid thin separators and a reduced-motion-aware answer reveal. Hero and inquiry/calendar are unchanged.

Visual verification: 1920×1080 desktop, 1366×768 laptop, 768×1024 tablet, 390×844 mobile; apartment, pool and FAQ layouts and transitions inspected, no horizontal overflow. Native FAQ click/keyboard expansion works, and the browser reports no console errors.
