import type { LanguageCode, NumeralStyle, UnitSystem } from '../types';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function toWesternDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

export function localizeDigits(input: string | number, style: NumeralStyle): string {
  const str = String(input);
  return style === 'fa' ? toPersianDigits(str) : toWesternDigits(str);
}

export function formatNumber(
  value: number,
  style: NumeralStyle,
  options?: Intl.NumberFormatOptions
): string {
  const formatted = new Intl.NumberFormat('en-US', options).format(value);
  return localizeDigits(formatted, style);
}

export function formatDuration(totalSeconds: number, style: NumeralStyle): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const raw = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return localizeDigits(raw, style);
}

export function formatBytes(bytes: number, style: NumeralStyle, lang: LanguageCode): string {
  if (bytes < 1024) {
    const unit = lang === 'fa' ? 'بایت' : 'B';
    return `${formatNumber(bytes, style)} ${unit}`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    const unit = lang === 'fa' ? 'کیلوبایت' : 'KB';
    return `${formatNumber(kb, style, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ${unit}`;
  }
  const mb = kb / 1024;
  const unit = lang === 'fa' ? 'مگابایت' : 'MB';
  return `${formatNumber(mb, style, { maximumFractionDigits: 2, minimumFractionDigits: 2 })} ${unit}`;
}

export function convertWeightFromKg(kg: number, system: UnitSystem): number {
  return system === 'imperial' ? kg * 2.20462 : kg;
}

export function formatWeight(
  kg: number,
  system: UnitSystem,
  style: NumeralStyle,
  lang: LanguageCode
): string {
  const value = convertWeightFromKg(kg, system);
  const unit = system === 'imperial' ? (lang === 'fa' ? 'پوند' : 'lb') : lang === 'fa' ? 'کیلوگرم' : 'kg';
  return `${formatNumber(value, style, { maximumFractionDigits: 1 })} ${unit}`;
}

export function formatHeight(
  cm: number,
  system: UnitSystem,
  style: NumeralStyle,
  lang: LanguageCode
): string {
  if (system === 'imperial') {
    const totalInches = cm / 2.54;
    const feet = Math.floor(totalInches / 12);
    const inches = Math.round(totalInches % 12);
    const text = `${feet}'${inches}"`;
    return localizeDigits(text, style);
  }
  const unit = lang === 'fa' ? 'سانتی‌متر' : 'cm';
  return `${formatNumber(cm, style, { maximumFractionDigits: 0 })} ${unit}`;
}

export function formatLocalDate(date: Date, lang: LanguageCode, style: NumeralStyle): string {
  try {
    const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
    const raw = new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
    return localizeDigits(raw, style);
  } catch {
    return localizeDigits(date.toISOString().slice(0, 10), style);
  }
}
