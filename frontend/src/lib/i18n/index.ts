import { useCallback } from 'react';

import { en } from './locales/en';
import { zh } from './locales/zh';

import { useLocaleStore, type Locale } from './useLocaleStore';

export type { Locale };

// Shape shared by every locale dictionary: one flat object per UI area
// ("namespace"). Keys inside a namespace are dot-free camelCase strings;
// the full lookup key is `<namespace>.<key>` (e.g. `header.import`).
type Dictionary = Record<string, Record<string, string>>;

const dictionaries: Record<Locale, Dictionary> = { en, zh };

/**
 * Resolve a dot-path key against the locale dictionary, falling back to the
 * English dictionary, then to the raw key itself (so a missing translation
 * degrades to visible-but-untranslated instead of crashing).
 * `{name}` placeholders are replaced from `vars` when provided.
 */
export function translate(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>
): string {
  const text = lookup(dictionaries[locale], key) ?? lookup(dictionaries.en, key);
  if (text === undefined) return key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) =>
    name in vars ? String(vars[name]) : `{${name}}`
  );
}

function lookup(dict: Dictionary | undefined, key: string): string | undefined {
  const node = key
    .split('.')
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined),
      dict
    );
  return typeof node === 'string' ? node : undefined;
}

/**
 * React hook returning a reactive `t(key, vars?)` bound to the persisted
 * locale. Components re-render automatically when the user switches language.
 */
export function useT() {
  const locale = useLocaleStore((s) => s.locale);
  return useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale]
  );
}
