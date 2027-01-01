import type { LanguageCode, NumeralStyle } from '../../../core/types';
import { localizeDigits } from '../../../core/utils/format';
import type { CardSuit, CardValueUnit, PlayingCard } from '../types';

export function SuitSvg({
  suit,
  className,
}: {
  suit: CardSuit;
  className?: string;
}) {
  if (suit === 'diamonds') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 1.8L20.4 12L12 22.2L3.6 12Z" />
      </svg>
    );
  }
  if (suit === 'hearts') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 21.4l-1.5-1.35C5.2 15.2 1.8 12.1 1.8 8.2 1.8 5.05 4.25 2.6 7.4 2.6c1.82 0 3.55.86 4.6 2.22 1.05-1.36 2.78-2.22 4.6-2.22 3.15 0 5.6 2.45 5.6 5.6 0 3.9-3.4 7-8.7 11.85L12 21.4z" />
      </svg>
    );
  }
  if (suit === 'spades') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 1.6C9.2 5.4 3.2 9.4 3.2 13.7c0 2.65 2.05 4.55 4.55 4.55 1.45 0 2.7-.6 3.5-1.55-.25 1.9-.95 3.65-2.65 4.95h6.8c-1.7-1.3-2.4-3.05-2.65-4.95.8.95 2.05 1.55 3.5 1.55 2.5 0 4.55-1.9 4.55-4.55 0-4.3-6-8.3-8.8-12.1z" />
      </svg>
    );
  }
  if (suit === 'clubs') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <circle cx="12" cy="7.2" r="4.2" />
        <circle cx="7.1" cy="13.2" r="4.0" />
        <circle cx="16.9" cy="13.2" r="4.0" />
        <path d="M10.7 13.1h2.6l.3 5.2c.1 1.4.8 2.5 2 3.3H8.4c1.2-.8 1.9-1.9 2-3.3l.3-5.2z" />
      </svg>
    );
  }
  // Classic Jester Crown emblem for Jokers
  return (
    <svg viewBox="0 0 28 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="3.2" cy="6.2" r="2.1" />
      <circle cx="14" cy="3.2" r="2.3" />
      <circle cx="24.8" cy="6.2" r="2.1" />
      <path d="M3.8 8.3l5.1 5.6L14 5.5l5.1 8.4 5.1-5.6-2 10.7H5.8L3.8 8.3z" />
      <rect x="5.6" y="20.1" width="16.8" height="2.4" rx="1.2" />
    </svg>
  );
}

export function getCardInkClass(suit: CardSuit, jokerIndex?: 1 | 2): string {
  if (suit === 'diamonds' || suit === 'hearts') return 'text-[#C81E1E]';
  if (suit === 'joker') {
    return jokerIndex === 2 ? 'text-[#0F172A]' : 'text-[#B91C1C]';
  }
  return 'text-[#111827]';
}

export function getCardFrameBorderColor(suit: CardSuit, jokerIndex?: 1 | 2): string {
  if (suit === 'diamonds' || suit === 'hearts') return 'border-[#C81E1E]/25';
  if (suit === 'joker') {
    return jokerIndex === 2 ? 'border-[#B45309]/45' : 'border-[#B91C1C]/35';
  }
  return 'border-[#111827]/20';
}

export function getCardOuterBorderColor(suit: CardSuit, jokerIndex?: 1 | 2): string {
  if (suit === 'joker') {
    return jokerIndex === 2 ? 'border-[#B45309]/70' : 'border-[#B91C1C]/60';
  }
  return 'border-[#D6D3C9]';
}

export interface PlayingCardVisualProps {
  card: PlayingCard;
  exerciseName: string;
  suitLabel?: string;
  unitLabel: string;
  numeralStyle: NumeralStyle;
  language: LanguageCode;
  size?: 'hero' | 'compact';
  stacked?: boolean;
  remainingCards?: number;
  animateDeal?: boolean;
  onClick?: () => void;
}

export function PlayingCardVisual({
  card,
  exerciseName,
  suitLabel,
  unitLabel,
  numeralStyle,
  language,
  size = 'hero',
  stacked = false,
  remainingCards = 0,
  animateDeal = false,
  onClick,
}: PlayingCardVisualProps) {
  const isCompact = size === 'compact';
  const isJoker = card.suit === 'joker';
  const jokerIdx = card.jokerIndex ?? 1;
  const ink = getCardInkClass(card.suit, jokerIdx);
  const frameBorder = getCardFrameBorderColor(card.suit, jokerIdx);
  const outerBorder = getCardOuterBorderColor(card.suit, jokerIdx);

  const cornerRank = isJoker
    ? 'JK'
    : localizeDigits(card.rank, numeralStyle === 'fa' && /^\d+$/.test(card.rank) ? 'fa' : 'en');
  const displayValue = localizeDigits(card.reps, numeralStyle);

  const unit: CardValueUnit = card.unit === 'seconds' ? 'seconds' : 'reps';

  const cardBody = (
    <div
      className={`yal-playing-card-stock relative w-full select-none overflow-hidden border-2 ${outerBorder} ${
        isCompact
          ? 'aspect-[5/7] rounded-[16px] shadow-[0_6px_18px_rgba(15,23,42,0.12)]'
          : 'aspect-[5/7] rounded-[24px] shadow-[0_18px_42px_rgba(15,23,42,0.24)]'
      } ${animateDeal ? 'animate-yal-card-deal' : ''} ${
        onClick
          ? 'cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.985]'
          : ''
      }`}
    >
      {/* Classic inner playing card frame border */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute border ${frameBorder} ${
          isCompact ? 'inset-2 rounded-[10px]' : 'inset-3.5 sm:inset-4 rounded-[15px]'
        }`}
      />

      {/* Secondary fine ornamental border line strictly on Joker cards */}
      {isJoker && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute border border-dashed ${
            jokerIdx === 2 ? 'border-[#0F172A]/20' : 'border-[#B45309]/35'
          } ${isCompact ? 'inset-[11px] rounded-[8px]' : 'inset-[21px] sm:inset-[23px] rounded-[12px]'}`}
        />
      )}

      {/* Subtle corner index background plates kept strictly on card-stock for crisp alignment */}
      <div
        dir="ltr"
        className={`absolute flex flex-col items-center leading-none ${ink} ${
          isCompact ? 'top-2.5 left-3' : 'top-4 left-4 sm:top-5 sm:left-5'
        }`}
      >
        <span
          className={`font-num font-black tracking-tight ${
            isCompact
              ? isJoker
                ? 'text-lg'
                : 'text-2xl'
              : isJoker
                ? 'text-3xl sm:text-4xl'
                : 'text-4xl sm:text-5xl'
          }`}
        >
          {cornerRank}
        </span>
        <SuitSvg
          suit={card.suit}
          className={
            isCompact
              ? 'w-4 h-4 mt-0.5'
              : 'w-7 h-7 sm:w-9 sm:h-9 mt-1'
          }
        />
      </div>

      {/* Pure classic playing card: corner indices and suit symbols only (no written suit names) */}

      {/* Center focal workout instruction — high contrast against ivory stock */}
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center text-center ${
          isCompact ? 'px-4 pt-4 pb-4 gap-1.5' : 'px-8 sm:px-10 pt-10 pb-10 gap-2.5 sm:gap-3.5'
        }`}
      >
        {/* Prominent center suit emblem */}
        <div className={`${ink} flex items-center justify-center`}>
          <SuitSvg
            suit={card.suit}
            className={
              isCompact
                ? isJoker
                  ? 'w-9 h-8'
                  : 'w-9 h-9'
                : isJoker
                  ? 'w-20 h-16 sm:w-24 sm:h-20'
                  : 'w-16 h-16 sm:w-20 sm:h-20'
            }
          />
        </div>

        {/* Enlarged bold exercise name */}
        <div
          dir={language === 'fa' ? 'rtl' : 'ltr'}
          className={`font-extrabold text-[#0F172A] leading-tight text-balance max-w-full ${
            isCompact
              ? 'text-sm sm:text-base line-clamp-2'
              : 'text-2xl sm:text-3xl line-clamp-2'
          }`}
        >
          {exerciseName}
        </div>

        {/* Enlarged bold rep or hold-seconds readout */}
        <div className="flex flex-col items-center leading-none mt-0.5">
          <span
            className={`font-num font-black tracking-tight ${
              unit === 'seconds' ? 'text-[#B45309]' : ink
            } ${
              isCompact ? 'text-3xl sm:text-4xl' : 'text-6xl sm:text-7xl'
            }`}
          >
            {displayValue}
          </span>
          <span
            className={`font-bold text-[#334155] ${
              isCompact ? 'text-[11px] mt-1' : 'text-sm sm:text-base mt-1.5'
            }`}
          >
            {unitLabel}
          </span>
        </div>
      </div>

      {/* Bottom-left subtle classic pip accent (diagonal balance on hero card) */}
      {!isCompact && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-5 left-5 sm:bottom-6 sm:left-6 opacity-35 ${ink}`}
        >
          <SuitSvg suit={card.suit} className="w-5 h-5" />
        </div>
      )}

      {/* Bottom-right mirrored corner index (180° classic playing card standard) */}
      <div
        dir="ltr"
        aria-hidden="true"
        className={`absolute flex flex-col items-center leading-none rotate-180 ${ink} ${
          isCompact ? 'bottom-2.5 right-3' : 'bottom-4 right-4 sm:bottom-5 sm:right-5'
        }`}
      >
        <span
          className={`font-num font-black tracking-tight ${
            isCompact
              ? isJoker
                ? 'text-lg'
                : 'text-2xl'
              : isJoker
                ? 'text-3xl sm:text-4xl'
                : 'text-4xl sm:text-5xl'
          }`}
        >
          {cornerRank}
        </span>
        <SuitSvg
          suit={card.suit}
          className={
            isCompact
              ? 'w-4 h-4 mt-0.5'
              : 'w-7 h-7 sm:w-9 sm:h-9 mt-1'
          }
        />
      </div>
    </div>
  );

  if (!stacked) {
    return (
      <div className={isCompact ? 'w-full' : 'w-full max-w-[330px] sm:max-w-[370px] mx-auto'}>
        {onClick ? (
          <button
            type="button"
            onClick={onClick}
            aria-label={`${suitLabel ? `${suitLabel} ` : ''}${exerciseName} ${displayValue} ${unitLabel}`}
            className="yal-focus block w-full rounded-[24px] text-start"
          >
            {cardBody}
          </button>
        ) : (
          cardBody
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-[330px] sm:max-w-[370px] mx-auto py-2 px-2">
      {remainingCards > 2 && (
        <div
          aria-hidden="true"
          className="absolute inset-x-4 inset-y-3 rounded-[24px] bg-[#E8E5DC] border border-[#C9C4B7] translate-x-2.5 translate-y-2 rotate-[2.2deg] shadow-md"
        />
      )}
      {remainingCards > 1 && (
        <div
          aria-hidden="true"
          className="absolute inset-x-3 inset-y-2.5 rounded-[24px] bg-[#F2EFE7] border border-[#D4CFC2] -translate-x-1.5 translate-y-1 rotate-[-1.4deg] shadow-md"
        />
      )}
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-label={`${suitLabel ? `${suitLabel} ` : ''}${exerciseName} ${displayValue} ${unitLabel}`}
          className="yal-focus relative block w-full rounded-[24px] text-start"
        >
          {cardBody}
        </button>
      ) : (
        <div className="relative">{cardBody}</div>
      )}
    </div>
  );
}
