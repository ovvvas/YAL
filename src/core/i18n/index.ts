import type { LanguageCode } from '../types';
import { en, type TranslationKey } from './en';
import { fa } from './fa';

export type { TranslationKey };

const dictionaries: Record<LanguageCode, Record<TranslationKey, string>> = {
  en,
  fa,
};

export function translate(
  lang: LanguageCode,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = dictionaries[lang] ?? dictionaries.en;
  let template = dict[key] ?? dictionaries.en[key] ?? key;
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      template = template.replaceAll(`{${k}}`, String(v));
    });
  }
  return template;
}

export function getDirection(lang: LanguageCode): 'rtl' | 'ltr' {
  return lang === 'fa' ? 'rtl' : 'ltr';
}
