import { documentLocale, ui } from '../i18n/ui';
import { localizeCarbonBadge } from '../lib/carbon';

const badge = document.querySelector<HTMLElement>('[data-carbon-badge]');
const pageUrl = badge?.dataset.pageUrl;

// Keep local previews out of the official measurement service.
if (badge && pageUrl && window.location.origin === new URL(pageUrl).origin) {
  const locale = documentLocale();
  const t = ui[locale];
  function loadBadge() {
    if (!badge) return;
    const placeholder = badge.querySelector<HTMLElement>('[data-carbon-value]');
    if (placeholder) placeholder.textContent = t.carbonLoading;
    badge.setAttribute('aria-busy', 'true');
    const observer = new MutationObserver(() => {
      const value = badge.querySelector<HTMLElement>('#wcb_g');
      const caption = badge.querySelector<HTMLElement>('#wcb_2');
      const link = badge.querySelector<HTMLAnchorElement>('#wcb_a');
      if (!value || !caption || !link) return;
      link.rel = 'noopener noreferrer';
      link.lang = 'en';
      link.setAttribute('aria-describedby', 'wcb_2');
      const text = localizeCarbonBadge(value.textContent ?? '', caption.textContent?.trim() ?? '', locale);
      if (!text) return;
      if (value.textContent !== text.value) value.textContent = text.value;
      if (caption.textContent !== text.caption) caption.textContent = text.caption;
      link.setAttribute('aria-label', `${text.value} Website Carbon`);
      if (text.busy) badge.setAttribute('aria-busy', 'true');
      else badge.removeAttribute('aria-busy');
    });
    observer.observe(badge, { childList: true, subtree: true, characterData: true });

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/website-carbon-badges@1.1.3/b.min.js';
    script.defer = true;
    script.addEventListener('error', () => {
      const value = badge.querySelector<HTMLElement>('[data-carbon-value]');
      const caption = badge.querySelector<HTMLElement>('[data-carbon-caption]');
      if (value) value.textContent = t.carbonUnavailable;
      if (caption) caption.textContent = t.carbonError;
      badge.removeAttribute('aria-busy');
      observer.disconnect();
    }, { once: true });
    document.body.append(script);
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      loadBadge();
    }, { rootMargin: '200px' });
    observer.observe(badge);
  } else {
    loadBadge();
  }
}
