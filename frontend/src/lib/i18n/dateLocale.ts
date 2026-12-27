// date-fns Locale matching the app UI language, for react-day-picker's
// Calendar (month/weekday names) and date-fns format() calls. Components
// call useDateLocale() so a language switch re-renders with the right
// month names and date order.
import { enUS, zhCN, type Locale } from "date-fns/locale";

import { useLocaleStore, type Locale as AppLocale } from "./useLocaleStore";

const DATE_LOCALES: Record<AppLocale, Locale> = {
  en: enUS,
  zh: zhCN,
};

/** date-fns locale for the current UI language (reactive). */
export const useDateLocale = (): Locale => DATE_LOCALES[useLocaleStore((s) => s.locale)];

/** Same mapping for non-component code. */
export const dateLocaleFor = (locale: AppLocale): Locale => DATE_LOCALES[locale];
