import { useEffect, useState } from 'react';

export const landingIds = ['home', 'about', 'workflow', 'field', 'trust', 'access'] as const;
export type LandingId = (typeof landingIds)[number];

export function useLandingMotion() {
  const [activeId, setActiveId] = useState<LandingId>('home');

  useEffect(() => {
    document.body.classList.add('landing-mode');
    document.title = 'Meterix — Legal Metrology';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sheets = landingIds.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    let raf = 0;

    const navHeight = () => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 74;
    const update = () => {
      raf = 0;
      const viewport = window.innerHeight;
      const nav = navHeight();
      const marker = window.scrollY + Math.max(nav + 1, viewport * 0.44);
      let current = sheets[0];
      for (const sheet of sheets) {
        if (marker >= sheet.offsetTop) current = sheet;
        else break;
      }
      const nextActive = (current?.id || 'home') as LandingId;
      setActiveId(nextActive);
      document.body.classList.toggle('landing-dark-nav', nextActive === 'workflow' || nextActive === 'access');

      if (reducedMotion) return;
      const usable = Math.max(1, viewport - nav);
      sheets.forEach((sheet, index) => {
        const rect = sheet.getBoundingClientRect();
        const next = sheets[index + 1];
        const nextTop = next ? next.getBoundingClientRect().top : viewport;
        const covered = next ? Math.max(0, Math.min(1, (viewport - nextTop) / usable)) : 0;
        const progressIn = Math.max(0, Math.min(1, (viewport - rect.top) / usable));
        sheet.style.setProperty('--sheet-scale', String(1 - covered * 0.035));
        sheet.style.setProperty('--sheet-opacity', String(1 - covered * 0.14));
        sheet.style.setProperty('--section-progress', String(progressIn));
      });
    };

    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    const hash = location.hash.replace('#', '');
    const initialId = landingIds.includes(hash as LandingId) ? hash as LandingId : 'home';
    requestAnimationFrame(() => {
      if (initialId !== 'home') document.getElementById(initialId)?.scrollIntoView({ behavior: 'auto', block: 'start' });
      update();
    });

    return () => {
      document.body.classList.remove('landing-mode', 'landing-dark-nav');
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const goTo = (id: LandingId) => {
    history.replaceState(null, '', `#${id}`);
    document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  return { activeId, goTo };
}
