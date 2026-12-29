import { localizeDigits } from '../../../core/utils/format';
import type { NumeralStyle } from '../../../core/types';

export interface ClockFormatOptions {
  showTenths?: boolean;
  showHoursWhenZero?: boolean;
  roundUpSeconds?: boolean;
}

export function formatClockMs(
  ms: number,
  numeralStyle: NumeralStyle,
  options: ClockFormatOptions = {}
): string {
  const { showTenths = false, showHoursWhenZero = false, roundUpSeconds = false } = options;
  const safeMs = Math.max(0, ms);

  if (showTenths) {
    const totalTenths = Math.floor(safeMs / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const base =
      hours > 0 || showHoursWhenZero
        ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    return localizeDigits(base, numeralStyle);
  }

  const totalSeconds = roundUpSeconds ? Math.ceil(safeMs / 1000) : Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const base =
    hours > 0 || showHoursWhenZero
      ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return localizeDigits(base, numeralStyle);
}

export function formatSplitMs(ms: number, numeralStyle: NumeralStyle): string {
  return formatClockMs(ms, numeralStyle, { showTenths: true });
}

export function formatTotalSecondsCompact(
  totalSec: number,
  numeralStyle: NumeralStyle
): string {
  const safe = Math.max(0, Math.round(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return localizeDigits(
      `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      numeralStyle
    );
  }
  return localizeDigits(`${mins}:${String(secs).padStart(2, '0')}`, numeralStyle);
}

export function splitSecondsToHms(totalSec: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(0, Math.round(totalSec));
  return {
    hours: Math.floor(safe / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}

export function hmsToSeconds(hours: number, minutes: number, seconds: number): number {
  const h = Math.max(0, Math.floor(Number.isFinite(hours) ? hours : 0));
  const m = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0));
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return h * 3600 + m * 60 + s;
}
