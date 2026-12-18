import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

/** Progressive enhancement: HTML is visible before JS and after every teardown. */
export function mountMotion(forceReduced = false): () => void {
  const main = document.querySelector<HTMLElement>('main#main');
  if (forceReduced || !main?.querySelector('.hero')) return () => {};

  const media = gsap.matchMedia();
  let heroPlayed = false;
  media.add({
    allowed: '(prefers-reduced-motion: no-preference)',
    desktop: '(min-width: 1024px) and (hover: hover) and (pointer: fine)',
  }, (context) => {
    if (!context.conditions?.allowed) return;
    const desktop = Boolean(context.conditions.desktop);
    const cleanups: Array<() => void> = [];
    let disposed = false;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let lenis: Lenis | undefined;

    // Keep wheel scrolling continuous through the calendar and form. Only actual
    // nested scrollers and provider widgets need native wheel handling; clicks,
    // typing and date pickers are independent of Lenis wheel interpolation.
    const nativeArea = '[data-sympl-widget], [data-lenis-prevent], dialog, select, [contenteditable], iframe, nav';
    if (desktop) {
      lenis = new Lenis({
        autoRaf: false,
        lerp: 0.12,
        smoothWheel: true,
        allowNestedScroll: true,
        syncTouch: false,
        anchors: false,
        stopInertiaOnNavigate: true,
        respectReducedMotion: true,
        prevent: (node) => Boolean(node.closest(nativeArea)),
      });
      const instance = lenis;
      const tick = (seconds: number) => instance.raf(seconds * 1000);
      instance.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      const syncLock = () => {
        if (document.hidden || document.querySelector('dialog[open]')) instance.stop();
        else instance.start();
      };
      const dialogObserver = new MutationObserver(syncLock);
      document.querySelectorAll('dialog').forEach(dialog => dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
      document.addEventListener('visibilitychange', syncLock);
      // The browser owns hashes, history, skip links and keyboard focus. Only
      // reconcile Lenis's virtual position after the native navigation finishes.
      const syncNativePosition = () => {
        instance.scrollTo(window.scrollY, { immediate: true, force: true });
        ScrollTrigger.update();
      };
      window.addEventListener('hashchange', syncNativePosition);
      window.addEventListener('popstate', syncNativePosition);
      const stopWheelInertiaForKeyboard = (event: KeyboardEvent) => {
        if (!(event.target instanceof Element) || event.target.closest('input, textarea, select, [contenteditable]')) return;
        if (['Tab', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' '].includes(event.key)) {
          // Cancel only the remaining wheel interpolation. The browser still
          // performs the original key action; no preventDefault/focus override.
          instance.scrollTo(window.scrollY, { immediate: true, force: true });
        }
      };
      document.addEventListener('keydown', stopWheelInertiaForKeyboard);
      syncLock();
      cleanups.push(() => {
        dialogObserver.disconnect();
        document.removeEventListener('visibilitychange', syncLock);
        window.removeEventListener('hashchange', syncNativePosition);
        window.removeEventListener('popstate', syncNativePosition);
        document.removeEventListener('keydown', stopWheelInertiaForKeyboard);
        gsap.ticker.remove(tick);
        instance.off('scroll', ScrollTrigger.update);
        instance.destroy();
        gsap.ticker.lagSmoothing(500, 33);
      });
    }

    // No loader, split-character markup, pinning or scroll normalization.
    // Keep the header and every interactive control immediately available.
    if (!heroPlayed) {
      heroPlayed = true;
      const heroBounds = main.querySelector('.hero')!.getBoundingClientRect();
      const heroVisible = heroBounds.top < window.innerHeight && heroBounds.bottom > 0;
      const hero = gsap.timeline({ defaults: { ease: 'power2.out', duration: 1.8 }, ...(heroVisible ? {} : {scrollTrigger: { trigger: '.hero', start: 'top 80%', once: true }}) });
      hero.from('.hero h1 > span', { opacity: 0, y: desktop ? 20 : 12, clearProps: 'opacity,transform' }, 0.08)
        .from('.hero h1 > em', { opacity: 0, y: desktop ? 26 : 14, duration: 1.9, clearProps: 'opacity,transform' }, 0.3)
        .from('.hero-photo img', { scale: 1.035, duration: 2, clearProps: 'transform' }, 0)
        .from('.hero-intro', { opacity: 0, y: 12, clearProps: 'opacity,transform' }, 0.65);
      if (!desktop) hero.from('.hero-explore', {opacity:0,y:8,duration:1.1,clearProps:'opacity,transform'},.9);
      // Focusing text or controls must never wait for an entrance animation.
      const finishHero = () => { hero.progress(1); };
      main.querySelector('.hero')?.addEventListener('focusin', finishHero);
      cleanups.push(() => main.querySelector('.hero')?.removeEventListener('focusin', finishHero));
    }

    const belowArrival = (element: Element) => element.getBoundingClientRect().top > window.innerHeight * 0.9;
    const reservation = main.querySelector('.reservation-experience');
    if (reservation && belowArrival(reservation)) gsap.from(reservation.children, {
      opacity: 0.6, duration: 1.2, stagger: 0.18, ease: 'sine.out', clearProps: 'opacity',
      scrollTrigger: { trigger: reservation, start: 'top 94%', once: true },
    });
    // Authored line breaks stay semantic and stable before fonts or JS arrive.
    main.querySelectorAll<HTMLElement>('h2:not(.sr-only)').forEach(element => {
      if (!belowArrival(element) || element.closest('[data-sympl-widget]')) return;
      const lines = element.querySelectorAll('.heading-line-inner');
      gsap.from(lines.length ? lines : element, {
        yPercent: 105, opacity: desktop ? 1 : 0.3,
        duration: desktop ? 1.5 : 1, stagger: 0.2, ease: 'power3.out',
        clearProps: 'opacity,transform',
        scrollTrigger: { trigger: element, start: 'top 91%', once: true },
      });
    });
    // Reading passages dissolve in place; editorial rows unfold across the page.
    main.querySelectorAll<HTMLElement>('.about-intro, .location address, .complex-copy > p:not(.eyebrow)').forEach(element => {
      if (!belowArrival(element)) return;
      gsap.from(element, { opacity: 0.25, duration: 1.45, ease: 'sine.out', clearProps: 'opacity',
        scrollTrigger: { trigger: element, start: 'top 91%', once: true } });
    });
    // Seasonal stories share one trigger: photograph opens from the top,
    // then the reading column arrives from its own side of the composition.
    main.querySelectorAll<HTMLElement>('.season-grid article').forEach((article, index) => {
      if (!belowArrival(article)) return;
      const photo = article.querySelector('img');
      const copy = article.querySelector('.season-copy');
      const story = gsap.timeline({scrollTrigger:{trigger:article,start:'top 80%',once:true}});
      if (photo) story.from(photo, {
        clipPath:`inset(0% 0% ${desktop ? 48 : 25}% 0% round ${getComputedStyle(photo).borderRadius})`,
        duration:1.9,ease:'power2.inOut',clearProps:'clipPath',
      },0);
      if (copy) story.from(copy, {
        x:desktop ? (index % 2 ? -42 : 42) : 0,y:desktop ? 0 : 14,
        opacity:0,duration:1.65,ease:'power2.out',clearProps:'opacity,transform',
      },.22);
    });
    const rows = main.querySelector('.editorial-rows');
    if (rows && belowArrival(rows)) gsap.from(rows.querySelectorAll('article'), {
      x: desktop ? 22 : 0, opacity: 0.25, stagger: 0.18, duration: 1.2,
      ease: 'power2.out', clearProps: 'opacity,transform',
      scrollTrigger: { trigger: rows, start: 'top 90%', once: true },
    });
    const amenities = main.querySelector('.amenities');
    if (amenities && belowArrival(amenities)) gsap.from(amenities.children, {
      opacity: 0.25, stagger: 0.1, duration: 1, clearProps: 'opacity',
      scrollTrigger: { trigger: amenities, start: 'top 93%', once: true },
    });

    // Editorial images reveal once. Do not animate gallery buttons or live widgets.
    main.querySelectorAll<HTMLElement>('.apartment-photo img, .complex-image img, .location > img').forEach(element => {
      if (!belowArrival(element)) return;
      gsap.from(element, {
        clipPath: `inset(${desktop ? 12 : 4}% 0% 0% 0% round ${getComputedStyle(element).borderRadius || '0px'})`,
        duration: desktop ? 1.6 : 1.1,
        ease: 'power3.out',
        clearProps: 'clipPath',
        scrollTrigger: { trigger: element, start: 'top 95%', once: true },
      });
    });

    if (desktop) {
      // A small transform within an overflow-clipped photographic frame. No
      // pinned sections, fake scroll distance, image distortion or body transform.
      const landscape = main.querySelector<HTMLElement>('.complex-image img');
      if (landscape) gsap.fromTo(landscape, { yPercent: -1.5, scale: 1.04 }, {
        yPercent: 1.5, scale: 1.04, ease: 'none',
        scrollTrigger: { trigger: '.complex-image', start: 'top bottom', end: 'bottom top', scrub: 0.6 },
      });

    }

    // Filters, details, fonts, lazy images and provider widgets can change page
    // height. Re-measure after layout settles, never on every wheel event.
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (disposed) return;
        lenis?.resize();
        ScrollTrigger.refresh();
      }, 140);
    };
    const resizeObserver = new ResizeObserver(refresh);
    resizeObserver.observe(main);
    main.addEventListener('load', refresh, true);
    main.addEventListener('toggle', refresh, true);
    document.fonts.ready.then(() => { if (!disposed) refresh(); });
    refresh();
    cleanups.push(() => {
      clearTimeout(refreshTimer);
      resizeObserver.disconnect();
      main.removeEventListener('load', refresh, true);
      main.removeEventListener('toggle', refresh, true);
    });

    return () => {
      disposed = true;
      cleanups.reverse().forEach(cleanup => cleanup());
      // matchMedia itself reverts all GSAP styles, timelines and ScrollTriggers.
    };
  });
  return () => media.revert();
}
