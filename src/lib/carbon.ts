import { message, ui, type Locale } from '../i18n/ui.ts';

/** Translate the official script's rendered text; requests and caching belong to that script. */
export function localizeCarbonBadge(value: string, caption: string, locale: Locale) {
  const t = ui[locale];
  const unavailable = { value: t.carbonUnavailable, caption: t.carbonError, busy: false };
  if (value === 'No Result') return unavailable;
  if (value === 'Measuring CO2…') return { value: t.carbonLoading, caption: t.carbonEstimate, busy: true };
  if (!value.endsWith('g of CO2/view')) return null;

  const amount = value.slice(0, -'g of CO2/view'.length).trim();
  const grams = amount ? Number(amount) : NaN;
  // The official renderer appends its comparison to the current loading caption.
  const comparison = /Cleaner than ([\d.]+)% of pages tested$/.exec(caption);
  const percent = comparison ? Number(comparison[1]) : NaN;
  if (!Number.isFinite(grams) || grams < 0 || !Number.isFinite(percent) || percent < 0 || percent > 100) return unavailable;

  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return {
    value: `${grams > 0 && grams < 0.01 ? `<${number.format(0.01)}` : number.format(grams)} g CO₂ ${t.carbonPerView}`,
    caption: message(locale, 'carbonCleaner', { percent: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(percent) }),
    busy: false,
  };
}
