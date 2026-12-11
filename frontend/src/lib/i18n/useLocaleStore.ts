import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// 'zh' is the app default (per product decision); users can switch to 'en'
// from the header toggle and the choice persists like the theme preference.
export type Locale = 'en' | 'zh';

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export const useLocaleStore = create<LocaleState>()(
  persist(
    (set, get) => ({
      locale: 'zh',
      setLocale: (locale) => set({ locale }),
      toggleLocale: () => set({ locale: get().locale === 'zh' ? 'en' : 'zh' }),
    }),
    {
      name: 'logsonic-locale',
      partialize: (state) => ({ locale: state.locale }),
    }
  )
);
